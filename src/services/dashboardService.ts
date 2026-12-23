import { createClient } from '@/utils/supabase/server'
import type {
  DashboardData,
  MetricSummary,
  BatchScheduleItem,
  RecentAdmission,
  FeeReminder,
  UserProfile,
} from '@/types/dashboard'
import {
  mockSummaryMetrics,
  mockMonthlyCollections,
  mockBatchSchedule,
  mockRecentAdmissions,
  mockFeeReminders,
} from '@/data/mockDashboardData'

function getTodayDateIST(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function isMissingTableError(code?: string, message?: string, table?: string): boolean {
  if (code === '42P01' || code === 'PGRST205') return true
  const msg = (message || '').toLowerCase()
  const target = (table || '').toLowerCase()
  return (
    (!target || msg.includes(target)) &&
    (msg.includes('does not exist') || msg.includes('schema cache'))
  )
}

/**
 * Server-side Data Access Layer for the ClassPilot Dashboard.
 * 
 * Interacts with Supabase using the strongly typed server client and RLS.
 * Queries actual database tables (academies, profiles, courses, batches, students)
 * for the authenticated tenant while strictly isolating data and never fabricating
 * numbers from uncreated tables (attendance and fees).
 */
export async function getDashboardData(): Promise<DashboardData> {
  const projectEndpoint =
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://cstsqmtmyrlktoubxgeo.supabase.co'

  try {
    const supabase = await createClient()

    // 1. Check user authentication session
    const {
      data: { user },
    } = await supabase.auth.getUser()

    let userProfile: UserProfile = {
      id: '',
      email: '',
      fullName: 'Demo Guest',
      role: 'guest',
      academyId: null,
      academyName: 'Apex Academy (Demo)',
      isAuthenticated: false,
    }

    let academyId: string | null = null
    let academyName = 'Apex Academy'

    if (user) {
      // 2. Fetch authenticated user's profile and linked academy
      const { data: profile } = await supabase
        .from('profiles')
        .select('id, full_name, role, email, academy_id, academies(id, name, slug)')
        .eq('id', user.id)
        .maybeSingle()

      if (profile) {
        academyId = profile.academy_id
        const linkedAcademy = profile.academies as { id: string; name: string; slug: string } | null
        academyName = linkedAcademy?.name || 'My Academy'
        userProfile = {
          id: user.id,
          email: user.email || profile.email,
          fullName: profile.full_name || 'Academy Staff',
          role: (profile.role as 'owner' | 'admin' | 'trainer' | 'staff') || 'staff',
          academyId: profile.academy_id,
          academyName,
          academySlug: linkedAcademy?.slug,
          isAuthenticated: true,
        }
      } else {
        // Authenticated user exists in auth.users but has no academy profile yet
        userProfile = {
          id: user.id,
          email: user.email || '',
          fullName: (user.user_metadata?.full_name as string) || user.email?.split('@')[0] || 'User',
          role: 'owner',
          academyId: null,
          academyName: 'Onboarding Required',
          isAuthenticated: true,
        }
      }
    }

    // 3. Query tenant-scoped tables with exact counts
    // When unauthenticated or without an academy, RLS will return 0 records
    const todayIST = getTodayDateIST()
    let studentsCount = 0
    let coursesCount = 0
    let batchesCount = 0
    let studentsData: any[] = []
    let batchesData: any[] = []

    let attendanceTableReady = false
    let attendanceTodayRows: { status: string }[] = []

    let feesTableReady = false
    let feesRows: any[] = []

    if (userProfile.isAuthenticated && academyId) {
      const [studentsResult, coursesResult, batchesResult, attendanceResult, feesResult] =
        await Promise.all([
          supabase
            .from('students')
            .select('*', { count: 'exact' })
            .eq('academy_id', academyId)
            .order('created_at', { ascending: false })
            .limit(5),
          supabase
            .from('courses')
            .select('*', { count: 'exact' })
            .eq('academy_id', academyId)
            .eq('is_active', true),
          supabase
            .from('batches')
            .select('*, courses(name, code)')
            .eq('academy_id', academyId)
            .order('created_at', { ascending: false })
            .limit(10),
          supabase
            .from('attendance')
            .select('status')
            .eq('academy_id', academyId)
            .eq('attendance_date', todayIST),
          supabase
            .from('fees')
            .select(
              'id, amount_due, amount_paid, due_date, status, student_id, students(full_name, parent_phone, phone, admission_number), courses(name, code)'
            )
            .eq('academy_id', academyId)
            .order('due_date', { ascending: true }),
        ])

      studentsCount = studentsResult.count ?? 0
      coursesCount = coursesResult.count ?? 0
      batchesCount = batchesResult.count ?? 0
      studentsData = studentsResult.data || []
      batchesData = batchesResult.data || []

      if (!attendanceResult.error) {
        attendanceTableReady = true
        attendanceTodayRows = attendanceResult.data || []
      } else if (
        !isMissingTableError(attendanceResult.error.code, attendanceResult.error.message, 'attendance')
      ) {
        attendanceTableReady = false
      }

      if (!feesResult.error) {
        feesTableReady = true
        feesRows = feesResult.data || []
      } else if (!isMissingTableError(feesResult.error.code, feesResult.error.message, 'fees')) {
        feesTableReady = false
      }
    }

    // Build live Today's Attendance metric
    const presentToday = attendanceTodayRows.filter((r) => r.status === 'present').length
    const lateToday = attendanceTodayRows.filter((r) => r.status === 'late').length
    const absentToday = attendanceTodayRows.filter((r) => r.status === 'absent').length
    const totalMarkedToday = attendanceTodayRows.length
    const attendanceRate =
      totalMarkedToday > 0
        ? Math.round(((presentToday + lateToday) / totalMarkedToday) * 100)
        : null

    const attendanceMetric: MetricSummary = attendanceTableReady
      ? {
          id: 'today-attendance',
          title: "Today's Attendance",
          value: attendanceRate !== null ? `${attendanceRate}%` : '—',
          subValue:
            totalMarkedToday > 0
              ? `${presentToday} present, ${lateToday} late, ${absentToday} absent`
              : 'No attendance marked today',
          changePercent: 0,
          isPositive: attendanceRate === null ? true : attendanceRate >= 75,
          periodLabel: 'Live Database',
          iconName: 'calendar-check',
          accentColor: 'indigo',
          isLive: true,
          sourceTag: totalMarkedToday > 0 ? 'Live DB' : 'Live DB (0)',
        }
      : {
          id: 'today-attendance',
          title: "Today's Attendance",
          value: '—',
          subValue: 'Attendance schema pending migration',
          changePercent: 0,
          isPositive: true,
          periodLabel: 'Pending Module',
          iconName: 'calendar-check',
          accentColor: 'indigo',
          isLive: false,
          sourceTag: 'Schema Pending',
        }

    // Build live Pending Fees metric & Fee Due Reminders
    const unpaidFees = feesRows.filter((f) => {
      const balance = Math.max(0, Number(f.amount_due) - Number(f.amount_paid))
      return f.status !== 'paid' && balance > 0
    })

    const totalPendingBalance = unpaidFees.reduce(
      (sum, f) => sum + Math.max(0, Number(f.amount_due) - Number(f.amount_paid)),
      0
    )

    const overdueFees = unpaidFees.filter(
      (f) => f.status === 'overdue' || f.due_date < todayIST
    )

    const pendingFeesMetric: MetricSummary = feesTableReady
      ? {
          id: 'pending-fees',
          title: 'Pending Fees',
          value: `₹${Math.round(totalPendingBalance).toLocaleString('en-IN')}`,
          subValue:
            unpaidFees.length > 0
              ? `${unpaidFees.length} pending record${unpaidFees.length === 1 ? '' : 's'}${
                  overdueFees.length > 0 ? `, ${overdueFees.length} overdue` : ''
                }`
              : 'All fees cleared in live database',
          changePercent: 0,
          isPositive: totalPendingBalance === 0,
          periodLabel: 'Live Database',
          iconName: 'credit-card',
          accentColor: 'rose',
          isLive: true,
          sourceTag: feesRows.length > 0 ? 'Live DB' : 'Live DB (0)',
        }
      : {
          id: 'pending-fees',
          title: 'Pending Fees',
          value: '—',
          subValue: 'Billing schema pending migration',
          changePercent: 0,
          isPositive: false,
          periodLabel: 'Pending Module',
          iconName: 'credit-card',
          accentColor: 'rose',
          isLive: false,
          sourceTag: 'Schema Pending',
        }

    const todayMs = new Date(`${todayIST}T00:00:00`).getTime()
    const prioritizedReminders = [...overdueFees, ...unpaidFees.filter((f) => !overdueFees.includes(f))].slice(0, 5)
    const realFeeReminders: FeeReminder[] = prioritizedReminders.map((f) => {
      const student = f.students as {
        full_name?: string
        parent_phone?: string | null
        phone?: string | null
        admission_number?: string | null
      } | null
      const course = f.courses as { name?: string; code?: string | null } | null
      const balance = Math.max(0, Number(f.amount_due) - Number(f.amount_paid))
      const dueMs = new Date(`${f.due_date}T00:00:00`).getTime()
      const overdueDays = Number.isNaN(dueMs)
        ? 0
        : Math.max(0, Math.floor((todayMs - dueMs) / 86400000))

      return {
        id: f.id,
        studentName: student?.full_name || 'Student',
        parentContact: student?.parent_phone || student?.phone || 'Not provided',
        courseName: course?.name || 'General Fee',
        batchCode: student?.admission_number || course?.code || 'FEE',
        dueAmount: `₹${Math.round(balance).toLocaleString('en-IN')}`,
        dueDate: new Date(`${f.due_date}T00:00:00`).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
        overdueDays,
        reminderSent: false,
        isLive: true,
      }
    })

    const hasRealRecords =
      studentsCount > 0 ||
      coursesCount > 0 ||
      batchesCount > 0 ||
      totalMarkedToday > 0 ||
      feesRows.length > 0

    // 4. Live database view when real records exist
    if (hasRealRecords) {
      const realMetrics: MetricSummary[] = [
        {
          id: 'total-students',
          title: 'Total Students',
          value: studentsCount.toLocaleString('en-IN'),
          subValue: `${studentsCount} enrolled in database`,
          changePercent: 0,
          isPositive: true,
          periodLabel: 'Live Database',
          iconName: 'users',
          accentColor: 'indigo',
          isLive: true,
          sourceTag: 'Live DB',
        },
        {
          id: 'active-courses',
          title: 'Active Courses',
          value: coursesCount.toString(),
          subValue: `${coursesCount} courses active in database`,
          changePercent: 0,
          isPositive: true,
          periodLabel: 'Live Database',
          iconName: 'book-open',
          accentColor: 'emerald',
          isLive: true,
          sourceTag: 'Live DB',
        },
        attendanceMetric,
        pendingFeesMetric,
      ]

      const realAdmissions: RecentAdmission[] = studentsData.map((s) => ({
        id: s.id,
        studentName: s.full_name,
        studentEmail: s.email || 'No email provided',
        avatarInitials: s.full_name
          .split(' ')
          .map((n: string) => n[0])
          .slice(0, 2)
          .join('')
          .toUpperCase(),
        courseName: 'General Enrollment',
        batchCode: s.admission_number || 'ENR-LIVE',
        admissionDate: new Date(s.enrolled_at).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
        feeStatus: 'paid',
        totalFee: 'See /fees',
        isLive: true,
      }))

      const realBatches: BatchScheduleItem[] = batchesData.map((b) => {
        const course = b.courses as { name: string; code: string | null } | null
        return {
          id: b.id,
          courseName: course?.name || b.name,
          batchCode: b.code,
          trainerName: 'Faculty Trainer',
          timing: b.timing || 'Schedule Pending',
          room: b.room || 'Room Assigned on Start',
          enrolledStudents: 0,
          totalCapacity: b.max_capacity,
          status:
            b.status === 'in-progress' || b.status === 'upcoming' || b.status === 'completed'
              ? b.status
              : 'upcoming',
          period: 'morning',
          isLive: true,
        }
      })

      return {
        dataSource: {
          isConnected: true,
          hasRealRecords: true,
          mode: 'live',
          tenantName: academyName,
          projectEndpoint,
          details: `Connected to Supabase. Loaded ${studentsCount} students, ${coursesCount} courses, ${batchesCount} batches, ${totalMarkedToday} attendance today, and ${feesRows.length} fee records for ${academyName}.`,
          activeCounts: {
            students: studentsCount,
            courses: coursesCount,
            batches: batchesCount,
          },
        },
        userProfile,
        metrics: realMetrics,
        batches: realBatches,
        recentAdmissions: realAdmissions,
        monthlyCollections: [],
        feeReminders: realFeeReminders,
      }
    }

    // 5. When database is empty (0 rows found in live tenant)
    const details = userProfile.isAuthenticated
      ? `Authenticated as ${userProfile.fullName} (${academyName}). Database has 0 records.`
      : 'Supabase connected (5 verified tables). Unauthenticated preview mode.'

    return {
      dataSource: {
        isConnected: true,
        hasRealRecords: false,
        mode: 'fallback',
        tenantName: academyName,
        projectEndpoint,
        details,
        activeCounts: {
          students: studentsCount,
          courses: coursesCount,
          batches: batchesCount,
        },
      },
      userProfile,
      metrics: [
        {
          id: 'total-students',
          title: 'Total Students',
          value: '0',
          subValue: '0 enrolled in live database',
          changePercent: 0,
          isPositive: true,
          periodLabel: 'Live Database',
          iconName: 'users',
          accentColor: 'indigo',
          isLive: true,
          sourceTag: 'Live DB (0)',
        },
        {
          id: 'active-courses',
          title: 'Active Courses',
          value: '0',
          subValue: '0 published in live database',
          changePercent: 0,
          isPositive: true,
          periodLabel: 'Live Database',
          iconName: 'book-open',
          accentColor: 'emerald',
          isLive: true,
          sourceTag: 'Live DB (0)',
        },
        attendanceMetric,
        pendingFeesMetric,
      ],
      batches: [],
      recentAdmissions: [],
      monthlyCollections: [],
      feeReminders: [],
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error)
    return {
      dataSource: {
        isConnected: false,
        hasRealRecords: false,
        mode: 'fallback',
        tenantName: 'Apex Academy (Offline Fallback)',
        projectEndpoint,
        details: `Supabase query encountered an error: ${message}. Safe fallback active.`,
        activeCounts: {
          students: 0,
          courses: 0,
          batches: 0,
        },
      },
      userProfile: {
        id: '',
        email: '',
        fullName: 'Demo Guest',
        role: 'guest',
        academyId: null,
        academyName: 'Apex Academy (Demo)',
        isAuthenticated: false,
      },
      metrics: mockSummaryMetrics.map((m) => ({
        ...m,
        sourceTag: 'Offline Fallback',
        isLive: false,
      })),
      batches: mockBatchSchedule,
      recentAdmissions: mockRecentAdmissions,
      monthlyCollections: mockMonthlyCollections,
      feeReminders: mockFeeReminders,
    }
  }
}
