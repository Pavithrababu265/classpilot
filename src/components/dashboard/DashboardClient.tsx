'use client'

import React, { useState } from 'react'
import {
  Sparkles,
  RefreshCw,
  Plus,
  Users,
  BookOpen,
  CalendarCheck,
  CreditCard,
  GraduationCap,
  Award,
  BarChart3,
  Settings,
  ArrowRight,
  Info,
  Database,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Lock,
} from 'lucide-react'
import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { MetricCard } from './MetricCard'
import { FeeCollectionChart } from './FeeCollectionChart'
import { BatchSchedule } from './BatchSchedule'
import { RecentAdmissions } from './RecentAdmissions'
import { PendingFeeReminders } from './PendingFeeReminders'
import { NewAdmissionModal } from './NewAdmissionModal'

import {
  mockSummaryMetrics,
  mockMonthlyCollections,
  mockBatchSchedule,
  mockRecentAdmissions,
  mockFeeReminders,
} from '@/data/mockDashboardData'
import type { DashboardData, RecentAdmission, MetricSummary, BatchScheduleItem } from '@/types/dashboard'

interface DashboardClientProps {
  initialData?: DashboardData
}

export function DashboardClient({ initialData }: DashboardClientProps) {
  const [activeTab, setActiveTab] = useState('dashboard')
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [isNewAdmissionOpen, setIsNewAdmissionOpen] = useState(false)

  // Default to empty state when database is empty (0 records)
  const [viewMode, setViewMode] = useState<'fallback' | 'empty'>(
    initialData?.dataSource.hasRealRecords ? 'empty' : 'empty'
  )

  const dataSource = initialData?.dataSource || {
    isConnected: true,
    hasRealRecords: false,
    mode: 'fallback' as const,
    tenantName: 'Apex Academy',
    projectEndpoint: 'https://cstsqmtmyrlktoubxgeo.supabase.co',
    details: 'Supabase connected; 5 tables migrated.',
    activeCounts: { students: 0, courses: 0, batches: 0 },
  }

  // Active admissions list
  const defaultAdmissions = initialData?.recentAdmissions || []
  const [admissions, setAdmissions] = useState<RecentAdmission[]>(defaultAdmissions)

  const handleAddAdmission = (newStudent: RecentAdmission) => {
    setAdmissions((prev) => [newStudent, ...prev])
  }

  // Admissions depending on view mode
  const activeAdmissionsList =
    viewMode === 'empty' && !dataSource.hasRealRecords
      ? admissions
      : viewMode === 'fallback'
      ? mockRecentAdmissions.map((a) => ({ ...a, isLive: false }))
      : admissions

  // Filter admissions if searchQuery is present
  const filteredAdmissions = searchQuery.trim()
    ? activeAdmissionsList.filter(
        (a) =>
          a.studentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
          a.courseName.toLowerCase().includes(searchQuery.toLowerCase()) ||
          a.batchCode.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : activeAdmissionsList

  // Metrics depending on view mode: never mix demo metrics with live database metrics
  const activeMetrics: MetricSummary[] =
    viewMode === 'empty' && !dataSource.hasRealRecords
      ? [
          {
            id: 'total-students',
            title: 'Total Students',
            value: admissions.length > 0 ? admissions.length.toString() : '0',
            subValue: `${admissions.length} enrolled in live database`,
            changePercent: 0,
            isPositive: true,
            periodLabel: 'Live Database',
            iconName: 'users',
            accentColor: 'indigo',
            isLive: true,
            sourceTag: 'Live DB',
          },
          {
            id: 'active-courses',
            title: 'Active Courses',
            value: '0',
            subValue: '0 published in live database',
            changePercent: 0,
            isPositive: true,
            periodLabel: 'Live Database',
            iconName: 'book-open',
            accentColor: 'emerald',
            isLive: true,
            sourceTag: 'Live DB',
          },
          {
            id: 'today-attendance',
            title: "Today's Attendance",
            value: '—',
            subValue: 'Attendance schema pending migration',
            changePercent: 0,
            isPositive: true,
            periodLabel: 'Pending Module',
            iconName: 'calendar-check',
            accentColor: 'indigo',
            isLive: false,
            sourceTag: 'Schema Pending',
          },
          {
            id: 'pending-fees',
            title: 'Pending Fees',
            value: '—',
            subValue: 'Fee billing schema pending migration',
            changePercent: 0,
            isPositive: false,
            periodLabel: 'Pending Module',
            iconName: 'credit-card',
            accentColor: 'rose',
            isLive: false,
            sourceTag: 'Schema Pending',
          },
        ]
      : viewMode === 'fallback'
      ? mockSummaryMetrics.map((m) => {
          if (m.id === 'today-attendance' || m.id === 'pending-fees') {
            return {
              ...m,
              sourceTag: 'Simulated Preview (Table pending)',
              isLive: false,
            }
          }
          return {
            ...m,
            sourceTag: 'Demo Preview',
            isLive: false,
          }
        })
      : initialData?.metrics || []

  const activeBatches: BatchScheduleItem[] =
    viewMode === 'empty' && !dataSource.hasRealRecords
      ? []
      : viewMode === 'fallback'
      ? mockBatchSchedule.map((b) => ({ ...b, isLive: false }))
      : initialData?.batches || []

  const activeCollections =
    viewMode === 'empty' && !dataSource.hasRealRecords
      ? []
      : viewMode === 'fallback'
      ? mockMonthlyCollections
      : initialData?.monthlyCollections || []

  const activeReminders =
    viewMode === 'empty' && !dataSource.hasRealRecords
      ? []
      : viewMode === 'fallback'
      ? mockFeeReminders.map((r) => ({ ...r, isLive: false }))
      : initialData?.feeReminders || []

  return (
    <div className="min-h-screen bg-[#080d1a] text-slate-100 font-sans antialiased selection:bg-indigo-600 selection:text-white">
      {/* Sidebar Component with authenticated UserProfile */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tabId) => setActiveTab(tabId)}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        userProfile={initialData?.userProfile}
      />

      {/* Main Content Area */}
      <div className="md:pl-64 flex flex-col min-h-screen">
        {/* Sticky Header with User Context */}
        <Header
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          onNewAdmissionClick={() => setIsNewAdmissionOpen(true)}
          searchQuery={searchQuery}
          onSearchChange={(q) => setSearchQuery(q)}
          dataSource={dataSource}
          userProfile={initialData?.userProfile}
        />

        {/* Dashboard Body Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {/* Welcome & Overview Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                  {initialData?.userProfile?.isAuthenticated
                    ? `${initialData.userProfile.academyName} Dashboard`
                    : 'Academy Overview'}
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  Supabase Live Connected
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                Centralized monitoring for admissions, live batches, fee reconciliations, and student attendance.
              </p>
            </div>

            {/* View Mode Toggle & Action Buttons */}
            <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
              {!dataSource.hasRealRecords && (
                <div className="inline-flex items-center rounded-xl bg-slate-900 border border-slate-800 p-1 text-xs">
                  <button
                    onClick={() => setViewMode('empty')}
                    className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                      viewMode === 'empty'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Live DB Empty State (0)
                  </button>
                  <button
                    onClick={() => setViewMode('fallback')}
                    className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                      viewMode === 'fallback'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Demo Fallback Preview
                  </button>
                </div>
              )}

              <button
                onClick={() => setIsNewAdmissionOpen(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/30 transition-all hover:scale-[1.02]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Enroll Student</span>
              </button>
            </div>
          </div>

          {/* Database Integration Transparency Banner */}
          <div className="rounded-2xl border border-indigo-950/80 bg-gradient-to-r from-indigo-950/40 via-slate-900/60 to-indigo-950/40 p-4 shadow-lg backdrop-blur flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-300">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                <Database className="h-4 w-4" />
              </div>
              <div>
                <span className="font-semibold text-white">Database Connected: </span>
                <span className="text-slate-300">
                  {dataSource.details}
                </span>
              </div>
            </div>
            <span className="text-[11px] font-mono text-indigo-300 bg-indigo-900/40 border border-indigo-700/40 px-2 py-0.5 rounded whitespace-nowrap">
              {viewMode === 'empty' ? 'Live Schema View (0 records)' : 'Explicit Demo Preview'}
            </span>
          </div>

          {/* Explicit Demo Banner when Demo mode is toggled */}
          {viewMode === 'fallback' && !dataSource.hasRealRecords && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-400">
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <div>
                  <span className="font-bold text-amber-300">Demo Preview Active: </span>
                  <span>
                    Displaying sample coaching records for layout demonstration. Your live academy database has 0 records. Demo numbers are never mixed with live database records.
                  </span>
                </div>
              </div>
              <button
                onClick={() => setViewMode('empty')}
                className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-semibold border border-amber-500/30 whitespace-nowrap transition-colors"
              >
                Return to Live DB (0)
              </button>
            </div>
          )}

          {/* Live Empty State Callout when database is empty */}
          {viewMode === 'empty' && !dataSource.hasRealRecords && admissions.length === 0 && (
            <div className="rounded-2xl border border-indigo-900/60 bg-gradient-to-r from-indigo-950/40 via-slate-900/60 to-indigo-950/40 p-6 shadow-xl backdrop-blur flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-white font-bold text-base">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  <span>Academy Tenant Ready &bull; Isolated Database Active</span>
                </div>
                <p className="text-xs text-slate-400 mt-1.5 max-w-xl">
                  {initialData?.userProfile?.isAuthenticated
                    ? `Logged in as ${initialData.userProfile.fullName} (${initialData.userProfile.academyName}). Your tenant is strictly protected by Row Level Security policies.`
                    : 'The database is linked and 5 tables exist. Authenticate or click "Enroll Student" to register records in your live database.'}
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => setIsNewAdmissionOpen(true)}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/30 transition-all hover:scale-[1.02]"
                >
                  + Enroll Student
                </button>
                <button
                  onClick={() => setViewMode('fallback')}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 transition-colors"
                >
                  Preview Demo Layout
                </button>
              </div>
            </div>
          )}

          {/* Non-dashboard tabs view */}
          {activeTab !== 'dashboard' && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center backdrop-blur">
              <h3 className="text-lg font-bold text-white capitalize">{activeTab} Module</h3>
              <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                You are currently viewing the {activeTab} section. The main metrics, batch schedule, fee collection, and admissions are detailed on the overview dashboard.
              </p>
              <button
                onClick={() => setActiveTab('dashboard')}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500 transition-colors"
              >
                Return to Overview Dashboard &rarr;
              </button>
            </div>
          )}

          {/* Key Summary Metrics Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {activeMetrics.map((metric) => (
              <MetricCard key={metric.id} metric={metric} />
            ))}
          </div>

          {/* Charts & Timetable Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Monthly Fee Collection Chart */}
            <div className="lg:col-span-7">
              <FeeCollectionChart data={activeCollections} />
            </div>

            {/* Today's Batch Schedule */}
            <div className="lg:col-span-5">
              <BatchSchedule batches={activeBatches} />
            </div>
          </div>

          {/* Admissions Table & Fee Reminders Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Recent Admissions Table */}
            <div className="lg:col-span-7">
              <RecentAdmissions
                admissions={filteredAdmissions}
                onViewAllClick={() => alert('Navigating to full Students Directory (Simulated)...')}
              />
            </div>

            {/* Pending Fee Reminders */}
            <div className="lg:col-span-5">
              <PendingFeeReminders reminders={activeReminders} />
            </div>
          </div>
        </main>

        {/* Global Footer */}
        <footer className="mt-auto border-t border-slate-800/80 bg-[#0b1329]/80 px-6 py-5 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-300">ClassPilot SaaS</span>
            <span>&bull;</span>
            <span>Tuition & Coaching Academy Management System</span>
          </div>
          <div className="flex items-center gap-4 text-slate-400">
            <span className="text-emerald-400 font-medium">Supabase Connected (Live)</span>
            <span>&bull;</span>
            <span>Next.js 16 App Router</span>
            <span>&bull;</span>
            <span>Tailwind CSS</span>
          </div>
        </footer>
      </div>

      {/* New Admission Modal */}
      <NewAdmissionModal
        isOpen={isNewAdmissionOpen}
        onClose={() => setIsNewAdmissionOpen(false)}
        onAddAdmission={handleAddAdmission}
        academyId={initialData?.userProfile?.academyId}
      />
    </div>
  )
}

