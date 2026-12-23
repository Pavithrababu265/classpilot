import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import {
  ReportsClient,
  type ReportStudentRow,
  type ReportAttendanceRow,
  type ReportFeeRow,
  type ReportCounts,
} from '@/components/reports/ReportsClient'
import type { UserProfile } from '@/types/dashboard'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Reports | ClassPilot',
  description: 'View live academy summaries and export CSV reports for students, attendance, and fees.',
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

export default async function ReportsPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, full_name, role, email, academy_id, academies(name, slug)')
    .eq('id', user.id)
    .maybeSingle()

  const linkedAcademy = profile?.academies as { name: string; slug: string } | null
  const academyId = profile?.academy_id ?? null
  const academyName = linkedAcademy?.name || 'My Academy'

  const userProfile: UserProfile = profile
    ? {
        id: user.id,
        email: user.email || profile.email,
        fullName: profile.full_name || 'Academy Staff',
        role: (profile.role as UserProfile['role']) || 'staff',
        academyId: profile.academy_id,
        academyName,
        academySlug: linkedAcademy?.slug,
        isAuthenticated: true,
      }
    : {
        id: user.id,
        email: user.email || '',
        fullName: (user.user_metadata?.full_name as string) || user.email?.split('@')[0] || 'User',
        role: 'owner',
        academyId: null,
        academyName: 'Onboarding Required',
        isAuthenticated: true,
      }

  let students: ReportStudentRow[] = []
  let attendance: ReportAttendanceRow[] = []
  let fees: ReportFeeRow[] = []
  let counts: ReportCounts = {
    totalStudents: 0,
    activeStudents: 0,
    totalCourses: 0,
    activeCourses: 0,
    totalBatches: 0,
    activeBatches: 0,
    totalTrainers: 0,
    activeTrainers: 0,
    trainersTableReady: true,
    attendanceTableReady: true,
    feesTableReady: true,
  }
  const warnings: string[] = []

  if (profileError) {
    warnings.push(`Failed to load academy profile: ${profileError.message}`)
  } else if (!academyId) {
    warnings.push(
      'No academy is linked to your account yet. Please complete academy setup before viewing reports.'
    )
  } else {
    const [studentsRes, coursesRes, batchesRes, trainersRes, attendanceRes, feesRes] =
      await Promise.all([
        supabase
          .from('students')
          .select('id, full_name, email, admission_number, status, enrolled_at')
          .eq('academy_id', academyId)
          .order('full_name', { ascending: true }),
        supabase
          .from('courses')
          .select('id, is_active')
          .eq('academy_id', academyId),
        supabase
          .from('batches')
          .select('id, status')
          .eq('academy_id', academyId),
        supabase
          .from('trainers')
          .select('id, status')
          .eq('academy_id', academyId),
        supabase
          .from('attendance')
          .select('id, attendance_date, status, notes, batches(name, code), students(full_name)')
          .eq('academy_id', academyId)
          .order('attendance_date', { ascending: false }),
        supabase
          .from('fees')
          .select('id, amount_due, amount_paid, due_date, status, payment_method, paid_at, students(full_name)')
          .eq('academy_id', academyId)
          .order('due_date', { ascending: true }),
      ])

    if (studentsRes.error) {
      warnings.push(`Failed to load students: ${studentsRes.error.message}`)
    } else {
      students = studentsRes.data || []
      counts.totalStudents = students.length
      counts.activeStudents = students.filter((s) => s.status === 'active').length
    }

    if (coursesRes.error) {
      warnings.push(`Failed to load courses: ${coursesRes.error.message}`)
    } else {
      const courseRows = coursesRes.data || []
      counts.totalCourses = courseRows.length
      counts.activeCourses = courseRows.filter((c) => c.is_active).length
    }

    if (batchesRes.error) {
      warnings.push(`Failed to load batches: ${batchesRes.error.message}`)
    } else {
      const batchRows = batchesRes.data || []
      counts.totalBatches = batchRows.length
      counts.activeBatches = batchRows.filter(
        (b) => b.status === 'in-progress' || b.status === 'upcoming'
      ).length
    }

    if (trainersRes.error) {
      if (isMissingTableError(trainersRes.error.code, trainersRes.error.message, 'trainers')) {
        counts.trainersTableReady = false
        warnings.push(
          'The "trainers" table is not migrated yet. Run supabase/migrations/20261223170000_add_trainers_table.sql in Supabase SQL Editor.'
        )
      } else {
        warnings.push(`Failed to load trainers: ${trainersRes.error.message}`)
      }
    } else {
      const trainerRows = trainersRes.data || []
      counts.totalTrainers = trainerRows.length
      counts.activeTrainers = trainerRows.filter((t) => t.status === 'active').length
    }

    if (attendanceRes.error) {
      if (
        isMissingTableError(attendanceRes.error.code, attendanceRes.error.message, 'attendance')
      ) {
        counts.attendanceTableReady = false
        warnings.push(
          'The "attendance" table is not migrated yet. Run supabase/migrations/20261223160000_add_attendance_table.sql in Supabase SQL Editor.'
        )
      } else {
        warnings.push(`Failed to load attendance: ${attendanceRes.error.message}`)
      }
    } else {
      attendance = (attendanceRes.data || []).map((row) => {
        const batch = row.batches as { name: string; code: string } | null
        const student = row.students as { full_name: string } | null
        return {
          id: row.id,
          attendance_date: row.attendance_date,
          batch_name: batch?.name ?? '',
          batch_code: batch?.code ?? '',
          student_name: student?.full_name ?? '',
          status: row.status,
          notes: row.notes,
        }
      })
    }

    if (feesRes.error) {
      if (isMissingTableError(feesRes.error.code, feesRes.error.message, 'fees')) {
        counts.feesTableReady = false
        warnings.push(
          'The "fees" table is not migrated yet. Run supabase/migrations/20261223163000_add_fees_table.sql in Supabase SQL Editor.'
        )
      } else {
        warnings.push(`Failed to load fees: ${feesRes.error.message}`)
      }
    } else {
      fees = (feesRes.data || []).map((row) => {
        const student = row.students as { full_name: string } | null
        return {
          id: row.id,
          student_name: student?.full_name ?? '',
          amount_due: Number(row.amount_due),
          amount_paid: Number(row.amount_paid),
          due_date: row.due_date,
          status: row.status,
          payment_method: row.payment_method,
          paid_at: row.paid_at,
        }
      })
    }
  }

  return (
    <ReportsClient
      initialStudents={students}
      initialAttendance={attendance}
      initialFees={fees}
      initialCounts={counts}
      academyId={academyId}
      academyName={academyName}
      academySlug={linkedAcademy?.slug}
      userProfile={userProfile}
      initialError={warnings.length > 0 ? warnings.join(' | ') : null}
    />
  )
}

