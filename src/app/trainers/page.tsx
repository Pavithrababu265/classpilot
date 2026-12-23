import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { TrainersClient, type TrainerRecord } from '@/components/trainers/TrainersClient'
import type { UserProfile } from '@/types/dashboard'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Trainers | ClassPilot',
  description: 'Manage faculty trainers, specializations, contacts, and active status.',
}

function isMissingTrainersTableError(code?: string, message?: string): boolean {
  if (code === '42P01' || code === 'PGRST205') return true
  const msg = (message || '').toLowerCase()
  return msg.includes('trainers') && (msg.includes('does not exist') || msg.includes('schema cache'))
}

export default async function TrainersPage() {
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

  let trainers: TrainerRecord[] = []
  let initialError: string | null = null

  if (profileError) {
    initialError = `Failed to load academy profile: ${profileError.message}`
  } else if (!academyId) {
    initialError =
      'No academy is linked to your account yet. Please complete academy setup before managing trainers.'
  } else {
    const { data, error: trainersError } = await supabase
      .from('trainers')
      .select('id, full_name, email, phone, specialization, status, created_at')
      .eq('academy_id', academyId)
      .order('created_at', { ascending: false })

    if (trainersError) {
      if (isMissingTrainersTableError(trainersError.code, trainersError.message)) {
        initialError =
          'The "trainers" table does not exist in Supabase yet. Please run supabase/migrations/20261223170000_add_trainers_table.sql in your Supabase SQL Editor.'
      } else {
        initialError = `Failed to load trainers from database: ${trainersError.message}`
      }
    } else {
      trainers = data || []
    }
  }

  return (
    <TrainersClient
      initialTrainers={trainers}
      academyId={academyId}
      academyName={academyName}
      userProfile={userProfile}
      initialError={initialError}
    />
  )
}

