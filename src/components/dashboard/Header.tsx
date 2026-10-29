'use client'

import React from 'react'
import {
  Menu,
  Search,
  Bell,
  Plus,
  Calendar,
  Database,
  CheckCircle2,
} from 'lucide-react'
import Link from 'next/link'
import type { DashboardData, UserProfile } from '@/types/dashboard'
import { LogIn, User } from 'lucide-react'

interface HeaderProps {
  onOpenMobileSidebar: () => void
  onNewAdmissionClick: () => void
  searchQuery: string
  onSearchChange: (q: string) => void
  dataSource?: DashboardData['dataSource']
  userProfile?: UserProfile
}

export function Header({
  onOpenMobileSidebar,
  onNewAdmissionClick,
  searchQuery,
  onSearchChange,
  dataSource,
  userProfile,
}: HeaderProps) {
  const isConnected = dataSource?.isConnected ?? true
  const isLive = dataSource?.mode === 'live'

  const badgeText = isLive
    ? 'Supabase Live Database'
    : isConnected
    ? 'Supabase Connected • Fallback Mode'
    : 'Supabase Offline'

  const badgeTitle =
    dataSource?.details ||
    'Connected to Supabase project cstsqmtmyrlktoubxgeo with 5 active tables.'

  return (
    <header className="sticky top-0 z-20 flex h-16 w-full items-center justify-between border-b border-slate-800/80 bg-[#0b1329]/90 px-4 sm:px-6 lg:px-8 backdrop-blur-md">
      {/* Left: Mobile Toggle & Search */}
      <div className="flex items-center gap-3 lg:gap-5 flex-1 max-w-xl">
        <button
          onClick={onOpenMobileSidebar}
          className="md:hidden p-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800/80 border border-slate-800 transition-colors"
          aria-label="Open sidebar menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Global Search */}
        <div className="relative w-full max-w-md hidden sm:block">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search students, batches, courses, or fees..."
            className="w-full h-9 pl-9 pr-14 rounded-xl bg-slate-900/90 border border-slate-800 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500/80 focus:ring-1 focus:ring-indigo-500/30 transition-all"
          />
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none hidden md:flex items-center gap-0.5 text-[10px] text-slate-500 bg-slate-800/80 px-1.5 py-0.5 rounded border border-slate-700/50">
            <span>⌘</span>
            <span>K</span>
          </div>
        </div>
      </div>

      {/* Right: Actions, Badges & Notifications */}
      <div className="flex items-center gap-2.5 sm:gap-4">
        {/* Supabase Connection Status Badge */}
        <div
          title={badgeTitle}
          className={`hidden lg:flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-medium transition-all ${
            isLive
              ? 'border-emerald-500/30 bg-emerald-950/40 text-emerald-300'
              : isConnected
              ? 'border-indigo-500/30 bg-indigo-950/40 text-indigo-300'
              : 'border-rose-500/30 bg-rose-950/40 text-rose-300'
          }`}
        >
          <Database className={`h-3.5 w-3.5 ${isLive ? 'text-emerald-400' : 'text-indigo-400'}`} />
          <span>{badgeText}</span>
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isLive
                ? 'bg-emerald-400 animate-pulse'
                : isConnected
                ? 'bg-amber-400'
                : 'bg-rose-400'
            }`}
          />
        </div>

        {/* Academic Session Pill */}
        <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400 bg-slate-900/70 border border-slate-800 px-3 py-1.5 rounded-xl">
          <Calendar className="h-3.5 w-3.5 text-slate-400" />
          <span className="font-medium text-slate-300">Session 2026-27</span>
        </div>

        {/* Notifications Button */}
        <div className="relative">
          <button
            title="Notifications"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 border border-slate-800/80 transition-colors"
          >
            <Bell className="h-4 w-4" />
            <span className="absolute top-1.5 right-1.5 flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-75"></span>
              <span className="relative inline-flex h-2 w-2 rounded-full bg-indigo-500"></span>
            </span>
          </button>
        </div>

        {/* User Auth Status / Sign In Button */}
        {userProfile?.isAuthenticated ? (
          <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-900 border border-slate-800 text-xs">
            <div className="h-6 w-6 rounded-lg bg-indigo-500/20 text-indigo-300 font-bold flex items-center justify-center text-[10px]">
              {userProfile.fullName
                .split(' ')
                .filter(Boolean)
                .map((n) => n[0])
                .slice(0, 2)
                .join('')
                .toUpperCase() || 'U'}
            </div>
            <span className="text-slate-300 font-medium max-w-[100px] truncate">
              {userProfile.fullName}
            </span>
          </div>
        ) : (
          <Link
            href="/login"
            className="flex items-center gap-1.5 h-9 px-3 rounded-xl border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 text-xs font-semibold transition-all hover:scale-[1.02]"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>Sign In</span>
          </Link>
        )}

        {/* New Admission Action Button */}
        <button
          onClick={onNewAdmissionClick}
          className="flex items-center gap-2 h-9 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/30 transition-all hover:scale-[1.02] active:scale-95"
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">New Admission</span>
          <span className="sm:hidden">Add</span>
        </button>
      </div>
    </header>
  )
}
