import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import {
  FeesClient,
  type FeeRecord,
  type FeeStudentOption,
  type FeeCourseOption,
} from '@/components/fees/FeesClient'
import type { UserProfile } from '@/types/dashboard'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Fees & Payments | ClassPilot',
  description: 'Track student fee dues, installments, payments, and overdue balances.',
}

function getTodayDateIST(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function isMissingFeesTableError(code?: string, message?: string): boolean {
  if (code === '42P01' || code === 'PGRST205') return true
  const msg = (message || '').toLowerCase()
  return msg.includes('fees') && (msg.includes('does not exist') || msg.includes('schema cache'))
}

export default async function FeesPage() {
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
  let fees: FeeRecord[] = []
  let students: FeeStudentOption[] = []
  let courses: FeeCourseOption[] = []
  let initialError: string | null = null

  if (profileError) {
    initialError = `Failed to load academy profile: ${profileError.message}`
  } else if (!academyId) {
    initialError =
      'No academy is linked to your account yet. Please complete academy setup before managing fees.'
  } else {
    const [feesRes, studentsRes, coursesRes] = await Promise.all([
      supabase
        .from('fees')
        .select(
          'id, student_id, course_id, amount_due, amount_paid, due_date, status, payment_method, notes, paid_at, created_at, students(full_name, email, admission_number), courses(name, code)'
        )
        .eq('academy_id', academyId)
        .order('due_date', { ascending: true })
        .order('created_at', { ascending: false }),
      supabase
        .from('students')
        .select('id, full_name, email, admission_number')
        .eq('academy_id', academyId)
        .order('full_name', { ascending: true }),
      supabase
        .from('courses')
        .select('id, name, code, base_fee, is_active')
        .eq('academy_id', academyId)
        .order('name', { ascending: true }),
    ])

    const errors: string[] = []

    if (feesRes.error) {
      if (isMissingFeesTableError(feesRes.error.code, feesRes.error.message)) {
        errors.push(
          'The "fees" table does not exist in Supabase yet. Please run supabase/migrations/20261223163000_add_fees_table.sql in your Supabase SQL Editor.'
        )
      } else {
        errors.push(`Failed to load fees: ${feesRes.error.message}`)
      }
    } else {
      fees = (feesRes.data || []).map((row) => ({
        id: row.id,
        student_id: row.student_id,
        course_id: row.course_id,
        amount_due: Number(row.amount_due),
        amount_paid: Number(row.amount_paid),
        due_date: row.due_date,
        status: row.status,
        payment_method: row.payment_method,
        notes: row.notes,
        paid_at: row.paid_at,
        created_at: row.created_at,
        students: row.students as {
          full_name: string
          email: string | null
          admission_number: string | null
        } | null,
        courses: row.courses as { name: string; code: string | null } | null,
      }))
    }

    if (studentsRes.error) {
      errors.push(`Failed to load students: ${studentsRes.error.message}`)
    } else {
      students = studentsRes.data || []
    }

    if (coursesRes.error) {
      errors.push(`Failed to load courses: ${coursesRes.error.message}`)
    } else {
      courses = coursesRes.data || []
    }

    if (errors.length > 0) {
      initialError = errors.join(' | ')
    }
  }

  return (
    <FeesClient
      initialFees={fees}
      students={students}
      courses={courses}
      initialDate={initialDate}
      academyId={academyId}
      academyName={academyName}
      userProfile={userProfile}
      initialError={initialError}
    />
  )
}

