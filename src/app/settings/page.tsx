import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import {
  SettingsClient,
  type TenantCounts,
  type AcademyInfo,
} from '@/components/settings/SettingsClient'
import type { UserProfile } from '@/types/dashboard'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Settings | ClassPilot',
  description: 'Manage your academy profile, user profile, and tenant security information.',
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

export default async function SettingsPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, full_name, role, email, academy_id, academies(id, name, slug)')
    .eq('id', user.id)
    .maybeSingle()

  const linkedAcademy = profile?.academies as { id: string; name: string; slug: string } | null
  const academyId = profile?.academy_id ?? null
  const academyName = linkedAcademy?.name || 'My Academy'

  const userProfile: UserProfile = profile
    ? {
        id: user.id,
        email: user.email || profile.email,
        fullName: profile.full_name || '',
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

  const academyInfo: AcademyInfo | null = linkedAcademy
    ? {
        id: linkedAcademy.id,
        name: linkedAcademy.name,
        slug: linkedAcademy.slug,
      }
    : null

  const counts: TenantCounts = {
    students: 0,
    courses: 0,
    batches: 0,
    trainers: null,
    fees: null,
  }

  const warnings: string[] = []

  if (profileError) {
    warnings.push(`Failed to load profile: ${profileError.message}`)
  } else if (!academyId) {
    warnings.push(
      'No academy is linked to your account yet. Complete academy setup before updating settings.'
    )
  } else {
    const [studentsRes, coursesRes, batchesRes, trainersRes, feesRes] = await Promise.all([
      supabase
        .from('students')
        .select('id', { count: 'exact', head: true })
        .eq('academy_id', academyId),
      supabase
        .from('courses')
        .select('id', { count: 'exact', head: true })
        .eq('academy_id', academyId),
      supabase
        .from('batches')
        .select('id', { count: 'exact', head: true })
        .eq('academy_id', academyId),
      supabase
        .from('trainers')
        .select('id', { count: 'exact', head: true })
        .eq('academy_id', academyId),
      supabase
        .from('fees')
        .select('id', { count: 'exact', head: true })
        .eq('academy_id', academyId),
    ])

    if (studentsRes.error) {
      warnings.push(`Students count unavailable: ${studentsRes.error.message}`)
    } else {
      counts.students = studentsRes.count ?? 0
    }

    if (coursesRes.error) {
      warnings.push(`Courses count unavailable: ${coursesRes.error.message}`)
    } else {
      counts.courses = coursesRes.count ?? 0
    }

    if (batchesRes.error) {
      warnings.push(`Batches count unavailable: ${batchesRes.error.message}`)
    } else {
      counts.batches = batchesRes.count ?? 0
    }

    if (trainersRes.error) {
      if (!isMissingTableError(trainersRes.error.code, trainersRes.error.message, 'trainers')) {
        warnings.push(`Trainers count unavailable: ${trainersRes.error.message}`)
      }
      counts.trainers = null
    } else {
      counts.trainers = trainersRes.count ?? 0
    }

    if (feesRes.error) {
      if (!isMissingTableError(feesRes.error.code, feesRes.error.message, 'fees')) {
        warnings.push(`Fees count unavailable: ${feesRes.error.message}`)
      }
      counts.fees = null
    } else {
      counts.fees = feesRes.count ?? 0
    }
  }

  return (
    <SettingsClient
      initialAcademy={academyInfo}
      initialUserProfile={userProfile}
      initialCounts={counts}
      initialError={warnings.length > 0 ? warnings.join(' | ') : null}
    />
  )
}

