'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Building2,
  User,
  ShieldCheck,
  ArrowLeft,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Save,
  Lock,
  Copy,
  Check,
  Users,
  BookOpen,
  CalendarDays,
  GraduationCap,
  CreditCard,
  Info,
} from 'lucide-react'
import { Sidebar } from '@/components/dashboard/Sidebar'
import { createClient } from '@/utils/supabase/client'
import type { UserProfile } from '@/types/dashboard'

export interface AcademyInfo {
  id: string
  name: string
  slug: string
}

export interface TenantCounts {
  students: number
  courses: number
  batches: number
  trainers: number | null
  fees: number | null
}

interface SettingsClientProps {
  initialAcademy: AcademyInfo | null
  initialUserProfile: UserProfile
  initialCounts: TenantCounts
  initialError?: string | null
}

const SLUG_REGEX = /^[a-z0-9-]+$/

const ROLE_LABELS: Record<string, string> = {
  owner: 'Academy Owner',
  admin: 'Administrator',
  trainer: 'Faculty Trainer',
  staff: 'Academic Staff',
  guest: 'Demo Guest',
}

export function SettingsClient({
  initialAcademy,
  initialUserProfile,
  initialCounts,
  initialError = null,
}: SettingsClientProps) {
  const router = useRouter()
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  const [userProfile, setUserProfile] = useState<UserProfile>(initialUserProfile)
  const [academy, setAcademy] = useState<AcademyInfo | null>(initialAcademy)

  // Academy form state
  const [academyName, setAcademyName] = useState(initialAcademy?.name ?? '')
  const [academySlug, setAcademySlug] = useState(initialAcademy?.slug ?? '')
  const [isSavingAcademy, setIsSavingAcademy] = useState(false)

  // User profile form state
  const [fullName, setFullName] = useState(initialUserProfile.fullName ?? '')
  const [isSavingProfile, setIsSavingProfile] = useState(false)

  // Banners & utility state
  const [errorBanner, setErrorBanner] = useState<string | null>(initialError)
  const [successBanner, setSuccessBanner] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState(false)

  const isAdmin = userProfile.role === 'owner' || userProfile.role === 'admin'
  const academyId = academy?.id ?? userProfile.academyId

  const handleCopyAcademyId = async () => {
    if (!academyId) return
    try {
      await navigator.clipboard.writeText(academyId)
      setCopiedId(true)
      setTimeout(() => setCopiedId(false), 2000)
    } catch {
      setErrorBanner('Could not copy academy ID to clipboard.')
    }
  }

  const handleSaveAcademy = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorBanner(null)
    setSuccessBanner(null)

    if (!academyId) {
      setErrorBanner('Missing academy context. Cannot update academy settings.')
      return
    }

    if (!isAdmin) {
      setErrorBanner('Only academy owners and administrators can update academy settings.')
      return
    }

    const trimmedName = academyName.trim()
    const normalizedSlug = academySlug.trim().toLowerCase()

    if (!trimmedName) {
      setErrorBanner('Academy name is required.')
      return
    }

    if (!normalizedSlug || !SLUG_REGEX.test(normalizedSlug)) {
      setErrorBanner(
        'Academy slug must contain only lowercase letters, numbers, and hyphens (e.g. apex-academy).'
      )
      return
    }

    setIsSavingAcademy(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('academies')
        .update({
          name: trimmedName,
          slug: normalizedSlug,
        })
        .eq('id', academyId)
        .select('id, name, slug')
        .maybeSingle()

      if (error) {
        if (error.code === '23505') {
          setErrorBanner(
            `The slug "${normalizedSlug}" is already taken by another academy. Please choose a unique slug.`
          )
        } else if (error.code === '23514') {
          setErrorBanner(
            'Invalid slug format. Use only lowercase letters, numbers, and hyphens.'
          )
        } else {
          setErrorBanner(`Failed to update academy profile: ${error.message}`)
        }
        return
      }

      if (!data) {
        setErrorBanner(
          'Academy profile was not updated. Verify you are an owner or admin of this academy.'
        )
        return
      }

      setAcademy(data)
      setAcademyName(data.name)
      setAcademySlug(data.slug)
      setUserProfile((prev) => ({
        ...prev,
        academyName: data.name,
        academySlug: data.slug,
      }))
      setSuccessBanner(`Updated academy profile to "${data.name}" (${data.slug}).`)
      router.refresh()
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setErrorBanner(`Unexpected error updating academy profile: ${message}`)
    } finally {
      setIsSavingAcademy(false)
    }
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorBanner(null)
    setSuccessBanner(null)

    if (!academyId) {
      setErrorBanner('Missing academy context. Cannot update user profile without tenant isolation.')
      return
    }

    const trimmedFullName = fullName.trim()
    if (!trimmedFullName) {
      setErrorBanner('Full name is required.')
      return
    }

    setIsSavingProfile(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('profiles')
        .update({
          full_name: trimmedFullName,
        })
        .eq('id', userProfile.id)
        .eq('academy_id', academyId)
        .select('id, full_name')
        .maybeSingle()

      if (error) {
        setErrorBanner(`Failed to update user profile: ${error.message}`)
        return
      }

      if (!data) {
        setErrorBanner(
          'User profile was not updated. Please verify your session and academy membership.'
        )
        return
      }

      setFullName(data.full_name)
      setUserProfile((prev) => ({
        ...prev,
        fullName: data.full_name,
      }))
      setSuccessBanner(`Updated your profile name to "${data.full_name}".`)
      router.refresh()
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setErrorBanner(`Unexpected error updating user profile: ${message}`)
    } finally {
      setIsSavingProfile(false)
    }
  }

  const roleLabel = ROLE_LABELS[userProfile.role] || userProfile.role

  const countItems = [
    {
      label: 'Students',
      value: initialCounts.students,
      href: '/students',
      icon: Users,
    },
    {
      label: 'Courses',
      value: initialCounts.courses,
      href: '/courses',
      icon: BookOpen,
    },
    {
      label: 'Batches',
      value: initialCounts.batches,
      href: '/batches',
      icon: CalendarDays,
    },
    {
      label: 'Trainers',
      value: initialCounts.trainers,
      href: '/trainers',
      icon: GraduationCap,
    },
    {
      label: 'Fee Records',
      value: initialCounts.fees,
      href: '/fees',
      icon: CreditCard,
    },
  ]

  return (
    <div className="min-h-screen bg-[#080d1a] text-slate-100 font-sans antialiased selection:bg-indigo-600 selection:text-white">
      <Sidebar
        activeTab="settings"
        onSelectTab={(tabId) => {
          if (tabId !== 'settings') {
            router.push('/')
          }
        }}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        userProfile={userProfile}
      />

      <div className="md:pl-64 flex flex-col min-h-screen">
        {/* Sticky Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-800/80 bg-[#080d1a]/90 px-4 sm:px-6 lg:px-8 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileSidebarOpen(true)}
              className="md:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              aria-label="Open sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800/80 border border-slate-800 transition-colors shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Dashboard</span>
            </Link>

            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 truncate">
              <span className="text-slate-600">/</span>
              <span className="font-semibold text-white">Settings</span>
            </div>
          </div>

          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full">
            <Lock className="h-3 w-3" />
            {userProfile.academyName} &bull; RLS Active
          </span>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-5xl w-full mx-auto">
          {/* Heading */}
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Academy Settings &amp; Profile
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Manage your academy identity, personal profile details, and inspect tenant security
              status.
            </p>
          </div>

          {/* Error Banner */}
          {errorBanner && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200 flex items-start justify-between gap-3 shadow-lg">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                <div>
                  <span className="font-bold text-rose-300">Error: </span>
                  <span>{errorBanner}</span>
                </div>
              </div>
              <button
                onClick={() => setErrorBanner(null)}
                className="p-1 rounded-lg text-rose-300 hover:text-white hover:bg-rose-500/20 transition-colors"
                aria-label="Dismiss error"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Success Banner */}
          {successBanner && (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-200 flex items-start justify-between gap-3 shadow-lg">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
                <span>{successBanner}</span>
              </div>
              <button
                onClick={() => setSuccessBanner(null)}
                className="p-1 rounded-lg text-emerald-300 hover:text-white hover:bg-emerald-500/20 transition-colors"
                aria-label="Dismiss success message"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Academy Profile Section */}
            <section className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-6 shadow-xl backdrop-blur space-y-5">
              <div className="flex items-center gap-3 pb-4 border-b border-slate-800/80">
                <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">Academy Profile</h2>
                  <p className="text-xs text-slate-400">
                    Organization name and URL slug for your tenant
                  </p>
                </div>
              </div>

              {!isAdmin && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2.5">
                  <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                  <p>
                    Read-only view: only academy owners and administrators can modify academy
                    name or slug.
                  </p>
                </div>
              )}

              <form onSubmit={handleSaveAcademy} className="space-y-4">
                <div>
                  <label
                    htmlFor="academy-name"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Academy Name *
                  </label>
                  <input
                    id="academy-name"
                    type="text"
                    required
                    value={academyName}
                    onChange={(e) => setAcademyName(e.target.value)}
                    disabled={!isAdmin || !academyId || isSavingAcademy}
                    placeholder="e.g. Apex Academy"
                    className="w-full h-10 px-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                </div>

                <div>
                  <label
                    htmlFor="academy-slug"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Academy Slug *
                  </label>
                  <input
                    id="academy-slug"
                    type="text"
                    required
                    value={academySlug}
                    onChange={(e) => setAcademySlug(e.target.value.toLowerCase())}
                    disabled={!isAdmin || !academyId || isSavingAcademy}
                    placeholder="e.g. apex-academy"
                    className="w-full h-10 px-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Lowercase letters, numbers, and hyphens only. Must be unique across ClassPilot.
                  </p>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={!isAdmin || !academyId || isSavingAcademy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold text-white shadow-md shadow-indigo-600/25 transition-all"
                  >
                    {isSavingAcademy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    {isSavingAcademy ? 'Saving...' : 'Save Academy'}
                  </button>
                </div>
              </form>
            </section>

            {/* User Profile Section */}
            <section className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-6 shadow-xl backdrop-blur space-y-5">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                    <User className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-white">User Profile</h2>
                    <p className="text-xs text-slate-400">Your signed-in account details</p>
                  </div>
                </div>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 capitalize shrink-0">
                  {roleLabel}
                </span>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div>
                  <label
                    htmlFor="profile-full-name"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Full Name *
                  </label>
                  <input
                    id="profile-full-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    disabled={!academyId || isSavingProfile}
                    placeholder="Your display name"
                    className="w-full h-10 px-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-email"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Email Address (read-only)
                  </label>
                  <input
                    id="profile-email"
                    type="email"
                    readOnly
                    value={userProfile.email}
                    className="w-full h-10 px-3.5 rounded-xl bg-slate-950/40 border border-slate-800/70 text-xs text-slate-400 cursor-not-allowed"
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={!academyId || isSavingProfile}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold text-white shadow-md shadow-indigo-600/25 transition-all"
                  >
                    {isSavingProfile ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    {isSavingProfile ? 'Saving...' : 'Save Profile'}
                  </button>
                </div>
              </form>
            </section>
          </div>

          {/* Tenant Info Card */}
          <section className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-6 shadow-xl backdrop-blur space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">Tenant Information &amp; Security</h2>
                  <p className="text-xs text-slate-400">
                    Isolated multi-tenant workspace verified against Supabase RLS
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-full self-start sm:self-auto">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                RLS Isolation Active
              </span>
            </div>

            {/* Academy ID row */}
            <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                  Academy ID (Tenant Key)
                </p>
                <p className="mt-1 font-mono text-xs sm:text-sm text-indigo-300 break-all">
                  {academyId || 'Not linked'}
                </p>
              </div>
              {academyId && (
                <button
                  type="button"
                  onClick={handleCopyAcademyId}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700 transition-colors shrink-0 self-start sm:self-auto"
                >
                  {copiedId ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy ID
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Live Record Counts */}
            <div>
              <p className="text-xs font-semibold text-slate-300 mb-3">
                Live Tenant Record Counts
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {countItems.map((item) => {
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.label}
                      href={item.href}
                      className="rounded-xl border border-slate-800/80 bg-slate-950/40 hover:border-indigo-500/40 hover:bg-slate-900/80 p-3.5 transition-colors group"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-slate-400 group-hover:text-slate-200">
                          {item.label}
                        </span>
                        <Icon className="h-3.5 w-3.5 text-indigo-400" />
                      </div>
                      <p className="mt-2 text-xl font-extrabold text-white font-mono">
                        {item.value !== null ? item.value : '—'}
                      </p>
                      {item.value === null && (
                        <p className="text-[10px] text-amber-400/90 mt-0.5">Pending migration</p>
                      )}
                    </Link>
                  )
                })}
              </div>
            </div>
          </section>
        </main>

        {/* Footer */}
        <footer className="mt-auto border-t border-slate-800/80 bg-[#0b1329]/80 px-6 py-5 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-300">ClassPilot SaaS</span>
            <span>&bull;</span>
            <span>Academy Settings</span>
          </div>
          <div className="flex items-center gap-3 text-slate-400">
            <span className="text-emerald-400 font-medium">Tenant Isolated (RLS)</span>
            <span>&bull;</span>
            <span>Supabase Live DB</span>
          </div>
        </footer>
      </div>
    </div>
  )
}

