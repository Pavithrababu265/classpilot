import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { CoursesClient, type CourseRecord } from '@/components/courses/CoursesClient'
import type { UserProfile } from '@/types/dashboard'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Courses | ClassPilot',
  description: 'Manage courses, fees, durations, and active status for your academy.',
}

export default async function CoursesPage() {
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

  let courses: CourseRecord[] = []
  let initialError: string | null = null

  if (profileError) {
    initialError = `Failed to load academy profile: ${profileError.message}`
  } else if (!academyId) {
    initialError =
      'No academy is linked to your account yet. Please complete academy setup before managing courses.'
  } else {
    const { data, error: coursesError } = await supabase
      .from('courses')
      .select('id, name, code, description, duration_weeks, base_fee, is_active, created_at')
      .eq('academy_id', academyId)
      .order('created_at', { ascending: false })

    if (coursesError) {
      initialError = `Failed to load courses from database: ${coursesError.message}`
    } else {
      courses = data || []
    }
  }

  return (
    <CoursesClient
      initialCourses={courses}
      academyId={academyId}
      academyName={academyName}
      userProfile={userProfile}
      initialError={initialError}
    />
  )
}

