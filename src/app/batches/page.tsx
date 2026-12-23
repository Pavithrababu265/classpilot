import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import {
  BatchesClient,
  type BatchRecord,
  type CourseOption,
} from '@/components/batches/BatchesClient'
import type { UserProfile } from '@/types/dashboard'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Batches | ClassPilot',
  description: 'Manage class schedules, capacities, rooms, and batch statuses for your academy.',
}

export default async function BatchesPage() {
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

  let batches: BatchRecord[] = []
  let courses: CourseOption[] = []
  let initialError: string | null = null

  if (profileError) {
    initialError = `Failed to load academy profile: ${profileError.message}`
  } else if (!academyId) {
    initialError =
      'No academy is linked to your account yet. Please complete academy setup before managing batches.'
  } else {
    const [batchesResult, coursesResult] = await Promise.all([
      supabase
        .from('batches')
        .select(
          'id, name, code, course_id, timing, room, max_capacity, start_date, end_date, status, created_at, courses(name, code)'
        )
        .eq('academy_id', academyId)
        .order('created_at', { ascending: false }),
      supabase
        .from('courses')
        .select('id, name, code, is_active')
        .eq('academy_id', academyId)
        .order('name', { ascending: true }),
    ])

    const errors: string[] = []
    if (batchesResult.error) {
      errors.push(`Failed to load batches: ${batchesResult.error.message}`)
    } else {
      batches = (batchesResult.data || []).map((row) => ({
        id: row.id,
        name: row.name,
        code: row.code,
        course_id: row.course_id,
        timing: row.timing,
        room: row.room,
        max_capacity: row.max_capacity,
        start_date: row.start_date,
        end_date: row.end_date,
        status: row.status,
        created_at: row.created_at,
        courses: row.courses as { name: string; code: string | null } | null,
      }))
    }

    if (coursesResult.error) {
      errors.push(`Failed to load courses for dropdown: ${coursesResult.error.message}`)
    } else {
      courses = coursesResult.data || []
    }

    if (errors.length > 0) {
      initialError = errors.join(' | ')
    }
  }

  return (
    <BatchesClient
      initialBatches={batches}
      courses={courses}
      academyId={academyId}
      academyName={academyName}
      userProfile={userProfile}
      initialError={initialError}
    />
  )
}

