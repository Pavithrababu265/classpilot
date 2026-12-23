import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import {
  ExamsClient,
  type ExamRecord,
  type ExamResultRecord,
  type ExamCourseOption,
  type ExamBatchOption,
  type ExamStudentOption,
} from '@/components/exams/ExamsClient'
import type { UserProfile } from '@/types/dashboard'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Exams & Results | ClassPilot',
  description: 'Schedule exams, enter student marks, and track pass/fail results.',
}

function getTodayDateIST(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function isMissingExamTableError(code?: string, message?: string): boolean {
  if (code === '42P01' || code === 'PGRST205') return true
  const msg = (message || '').toLowerCase()
  return (
    (msg.includes('exams') || msg.includes('exam_results')) &&
    (msg.includes('does not exist') || msg.includes('schema cache'))
  )
}

export default async function ExamsPage() {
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
  let exams: ExamRecord[] = []
  let initialResults: ExamResultRecord[] = []
  let courses: ExamCourseOption[] = []
  let batches: ExamBatchOption[] = []
  let students: ExamStudentOption[] = []
  let initialError: string | null = null

  if (profileError) {
    initialError = `Failed to load academy profile: ${profileError.message}`
  } else if (!academyId) {
    initialError =
      'No academy is linked to your account yet. Please complete academy setup before managing exams.'
  } else {
    const [examsRes, coursesRes, batchesRes, studentsRes] = await Promise.all([
      supabase
        .from('exams')
        .select(
          'id, title, course_id, batch_id, exam_date, max_marks, passing_marks, created_at, courses(name, code), batches(name, code)'
        )
        .eq('academy_id', academyId)
        .order('exam_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('courses')
        .select('id, name, code')
        .eq('academy_id', academyId)
        .order('name', { ascending: true }),
      supabase
        .from('batches')
        .select('id, name, code, course_id')
        .eq('academy_id', academyId)
        .order('name', { ascending: true }),
      supabase
        .from('students')
        .select('id, full_name, email, admission_number')
        .eq('academy_id', academyId)
        .order('full_name', { ascending: true }),
    ])

    const errors: string[] = []

    if (examsRes.error) {
      if (isMissingExamTableError(examsRes.error.code, examsRes.error.message)) {
        errors.push(
          'The "exams" / "exam_results" tables do not exist in Supabase yet. Please run supabase/migrations/20261223173000_add_exams_table.sql in your Supabase SQL Editor.'
        )
      } else {
        errors.push(`Failed to load exams: ${examsRes.error.message}`)
      }
    } else {
      exams = (examsRes.data || []).map((row) => ({
        id: row.id,
        title: row.title,
        course_id: row.course_id,
        batch_id: row.batch_id,
        exam_date: row.exam_date,
        max_marks: Number(row.max_marks),
        passing_marks: Number(row.passing_marks),
        created_at: row.created_at,
        courses: row.courses as { name: string; code: string | null } | null,
        batches: row.batches as { name: string; code: string } | null,
      }))
    }

    if (coursesRes.error) errors.push(`Failed to load courses: ${coursesRes.error.message}`)
    else courses = coursesRes.data || []

    if (batchesRes.error) errors.push(`Failed to load batches: ${batchesRes.error.message}`)
    else batches = batchesRes.data || []

    if (studentsRes.error) errors.push(`Failed to load students: ${studentsRes.error.message}`)
    else students = studentsRes.data || []

    if (exams.length > 0) {
      const { data: resultsData, error: resultsError } = await supabase
        .from('exam_results')
        .select('id, exam_id, student_id, marks_obtained, remarks, updated_at')
        .eq('academy_id', academyId)
        .eq('exam_id', exams[0].id)

      if (resultsError) {
        if (isMissingExamTableError(resultsError.code, resultsError.message)) {
          errors.push(
            'The "exam_results" table does not exist in Supabase yet. Please run supabase/migrations/20261223173000_add_exams_table.sql.'
          )
        } else {
          errors.push(`Failed to load exam results: ${resultsError.message}`)
        }
      } else {
        initialResults = (resultsData || []).map((r) => ({
          id: r.id,
          exam_id: r.exam_id,
          student_id: r.student_id,
          marks_obtained: Number(r.marks_obtained),
          remarks: r.remarks,
          updated_at: r.updated_at,
        }))
      }
    }

    if (errors.length > 0) {
      initialError = errors.join(' | ')
    }
  }

  return (
    <ExamsClient
      initialExams={exams}
      initialResults={initialResults}
      courses={courses}
      batches={batches}
      students={students}
      initialDate={initialDate}
      academyId={academyId}
      academyName={academyName}
      userProfile={userProfile}
      initialError={initialError}
    />
  )
}

