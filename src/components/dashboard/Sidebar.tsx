'use client'

import React from 'react'
import Link from 'next/link'
import {
  LayoutDashboard,
  Users,
  BookOpen,
  CalendarDays,
  CheckSquare,
  CreditCard,
  GraduationCap,
  Award,
  BarChart3,
  Settings,
  X,
  Sparkles,
  ChevronRight,
  LogOut,
  LogIn,
} from 'lucide-react'
import type { SidebarNavItem, UserProfile } from '@/types/dashboard'
import { createClient } from '@/utils/supabase/client'
import { useRouter } from 'next/navigation'

interface SidebarProps {
  activeTab: string
  onSelectTab: (tabId: string) => void
  mobileOpen: boolean
  onCloseMobile: () => void
  userProfile?: UserProfile
}

const navItems: SidebarNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', href: '/', icon: LayoutDashboard },
  { id: 'students', label: 'Students', href: '/students', icon: Users },
  { id: 'courses', label: 'Courses', href: '#courses', icon: BookOpen, badge: '18' },
  { id: 'batches', label: 'Batches', href: '#batches', icon: CalendarDays },
  { id: 'attendance', label: 'Attendance', href: '#attendance', icon: CheckSquare },
  { id: 'fees', label: 'Fees & Payments', href: '#fees', icon: CreditCard, badge: '23' },
  { id: 'trainers', label: 'Trainers', href: '#trainers', icon: GraduationCap },
  { id: 'exams', label: 'Exams & Results', href: '#exams', icon: Award },
  { id: 'reports', label: 'Reports', href: '#reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', href: '#settings', icon: Settings },
]

export function Sidebar({
  activeTab,
  onSelectTab,
  mobileOpen,
  onCloseMobile,
  userProfile,
}: SidebarProps) {
  const router = useRouter()
  const supabase = createClient()

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const isAuth = userProfile?.isAuthenticated ?? false
  const fullName = userProfile?.fullName || (isAuth ? 'Academy User' : 'Demo Guest')
  const academyName = userProfile?.academyName || 'Apex Academy'
  const initials =
    fullName
      .split(' ')
      .filter(Boolean)
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'CP'

  const roleLabels: Record<string, string> = {
    owner: 'Academy Owner',
    admin: 'Administrator',
    trainer: 'Faculty Trainer',
    staff: 'Academic Staff',
    guest: 'Demo Guest',
  }
  const roleLabel = roleLabels[userProfile?.role || 'guest'] || 'Staff'

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0b1329] border-r border-slate-800/90 text-slate-300">
      {/* Top Header / Brand */}
      <div>
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-800/80">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-violet-500 font-extrabold text-white shadow-lg shadow-indigo-600/30 group-hover:scale-105 transition-transform">
              CP
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-white text-lg tracking-tight">ClassPilot</span>
                <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                  Pro
                </span>
              </div>
              <p className="text-[11px] text-slate-400">Academy Management</p>
            </div>
          </Link>

          {/* Close button for mobile drawer */}
          <button
            onClick={onCloseMobile}
            className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Academy selector pill */}
        <div className="mx-4 my-4 p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`h-2 w-2 rounded-full shrink-0 ${
                isAuth ? 'bg-emerald-400 animate-pulse' : 'bg-indigo-400'
              }`}
            ></div>
            <div className="truncate">
              <p className="text-xs font-semibold text-slate-200 truncate">{academyName}</p>
              <p className="text-[10px] text-slate-500 truncate">
                {isAuth ? 'Verified Tenant • RLS Active' : 'Demo Preview • Offline'}
              </p>
            </div>
          </div>
          <Sparkles className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
        </div>

        {/* Navigation Items */}
        <nav className="px-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon
            const isActive = activeTab === item.id
            const className = `w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all ${
              isActive
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30 font-semibold'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
            }`
            const content = (
              <>
                <div className="flex items-center gap-3">
                  <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : item.id === 'fees'
                        ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                        : 'bg-slate-800 text-slate-400 border border-slate-700/50'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </>
            )

            if (item.href.startsWith('/')) {
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => {
                    onSelectTab(item.id)
                    onCloseMobile()
                  }}
                  className={className}
                >
                  {content}
                </Link>
              )
            }

            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectTab(item.id)
                  onCloseMobile()
                }}
                className={className}
              >
                {content}
              </button>
            )
          })}
        </nav>
      </div>

      {/* Bottom Profile Section */}
      <div className="p-4 border-t border-slate-800/80">
        <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/70">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 font-bold text-xs">
              {initials}
            </div>
            <div className="truncate">
              <p className="text-xs font-semibold text-slate-200 truncate">{fullName}</p>
              <p className="text-[10px] text-slate-400 truncate">{roleLabel}</p>
            </div>
          </div>
          {isAuth ? (
            <button
              onClick={handleSignOut}
              title="Sign Out"
              className="text-slate-400 hover:text-rose-400 p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <LogOut className="h-4 w-4" />
            </button>
          ) : (
            <Link
              href="/login"
              title="Sign In"
              className="text-indigo-400 hover:text-indigo-300 p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <LogIn className="h-4 w-4" />
            </Link>
          )}
        </div>

        <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 px-1">
          <span>ClassPilot v2.4</span>
          {isAuth ? (
            <button
              onClick={handleSignOut}
              className="flex items-center gap-1 hover:text-rose-400 cursor-pointer transition-colors"
            >
              <LogOut className="h-3 w-3" /> Log out
            </button>
          ) : (
            <Link
              href="/login"
              className="flex items-center gap-1 text-indigo-400 hover:text-indigo-300 font-semibold cursor-pointer transition-colors"
            >
              <LogIn className="h-3 w-3" /> Sign in &rarr;
            </Link>
          )}
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop Sidebar (hidden on mobile/tablet screens < md) */}
      <aside className="hidden md:flex w-64 flex-col fixed inset-y-0 left-0 z-30 shadow-xl">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/80 backdrop-blur-sm md:hidden transition-opacity"
          onClick={onCloseMobile}
        />
      )}

      {/* Mobile Drawer Content */}
      <div
        className={`fixed inset-y-0 left-0 z-50 w-72 transform transition-transform duration-300 ease-in-out md:hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebarContent}
      </div>
    </>
  )
}
