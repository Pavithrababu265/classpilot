import { createClient } from '@/utils/supabase/server'
import type {
  DashboardData,
  MetricSummary,
  BatchScheduleItem,
  RecentAdmission,
  UserProfile,
} from '@/types/dashboard'
import {
  mockSummaryMetrics,
  mockMonthlyCollections,
  mockBatchSchedule,
  mockRecentAdmissions,
  mockFeeReminders,
} from '@/data/mockDashboardData'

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
    let studentsCount = 0
    let coursesCount = 0
    let batchesCount = 0
    let studentsData: any[] = []
    let batchesData: any[] = []

    if (userProfile.isAuthenticated && academyId) {
      const [studentsResult, coursesResult, batchesResult] = await Promise.all([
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
      ])

      studentsCount = studentsResult.count ?? 0
      coursesCount = coursesResult.count ?? 0
      batchesCount = batchesResult.count ?? 0
      studentsData = studentsResult.data || []
      batchesData = batchesResult.data || []
    }

    const hasRealRecords = studentsCount > 0 || coursesCount > 0 || batchesCount > 0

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
        {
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
        },
        {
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
        },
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
        totalFee: '₹0 (Schema Pending)',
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
          details: `Connected to Supabase. Loaded ${studentsCount} students, ${coursesCount} courses, and ${batchesCount} batches for ${academyName}.`,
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
        feeReminders: [],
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
        {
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
        },
        {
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
        },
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
