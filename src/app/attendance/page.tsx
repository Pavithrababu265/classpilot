import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import {
  AttendanceClient,
  type AttendanceBatchOption,
  type AttendanceStudentItem,
  type AttendanceRecord,
} from '@/components/attendance/AttendanceClient'
import type { UserProfile } from '@/types/dashboard'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Attendance | ClassPilot',
  description: 'Mark and review daily student attendance across batches for your academy.',
}

function getTodayDateIST(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function isMissingAttendanceTableError(code?: string, message?: string): boolean {
  if (code === '42P01' || code === 'PGRST205') return true
  const msg = (message || '').toLowerCase()
  return msg.includes('attendance') && (msg.includes('does not exist') || msg.includes('schema cache'))
}

export default async function AttendancePage() {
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

  const initialDate = getTodayDateIST()
  let batches: AttendanceBatchOption[] = []
  let students: AttendanceStudentItem[] = []
  let initialRecords: AttendanceRecord[] = []
  let initialError: string | null = null

  if (profileError) {
    initialError = `Failed to load academy profile: ${profileError.message}`
  } else if (!academyId) {
    initialError =
      'No academy is linked to your account yet. Please complete academy setup before tracking attendance.'
  } else {
    const [batchesRes, studentsRes] = await Promise.all([
      supabase
        .from('batches')
        .select('id, name, code, timing, status, courses(name, code)')
        .eq('academy_id', academyId)
        .order('name', { ascending: true }),
      supabase
        .from('students')
        .select('id, full_name, email, admission_number, status')
        .eq('academy_id', academyId)
        .order('full_name', { ascending: true }),
    ])

    const errors: string[] = []

    if (batchesRes.error) {
      errors.push(`Failed to load batches: ${batchesRes.error.message}`)
    } else {
      batches = (batchesRes.data || []).map((b) => ({
        id: b.id,
        name: b.name,
        code: b.code,
        timing: b.timing,
        status: b.status,
        courseName: (b.courses as { name: string; code: string | null } | null)?.name ?? null,
      }))
    }

    if (studentsRes.error) {
      errors.push(`Failed to load students: ${studentsRes.error.message}`)
    } else {
      students = studentsRes.data || []
    }

    if (batches.length > 0) {
      const { data: attData, error: attError } = await supabase
        .from('attendance')
        .select('id, batch_id, student_id, attendance_date, status, notes, updated_at')
        .eq('academy_id', academyId)
        .eq('batch_id', batches[0].id)
        .eq('attendance_date', initialDate)

      if (attError) {
        if (isMissingAttendanceTableError(attError.code, attError.message)) {
          errors.push(
            'The "attendance" table does not exist in Supabase yet. Please run supabase/migrations/20261223160000_add_attendance_table.sql in your Supabase SQL Editor.'
          )
        } else {
          errors.push(`Failed to load attendance records: ${attError.message}`)
        }
      } else {
        initialRecords = attData || []
      }
    }

    if (errors.length > 0) {
      initialError = errors.join(' | ')
    }
  }

  return (
    <AttendanceClient
      batches={batches}
      students={students}
      initialRecords={initialRecords}
      initialDate={initialDate}
      academyId={academyId}
      academyName={academyName}
      userProfile={userProfile}
      initialError={initialError}
    />
  )
}

