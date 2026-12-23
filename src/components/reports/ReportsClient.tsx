'use client'

import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  BarChart3,
  Download,
  RefreshCw,
  ArrowLeft,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  Users,
  BookOpen,
  GraduationCap,
  CheckSquare,
  CreditCard,
  Lock,
  Calendar,
  FileSpreadsheet,
} from 'lucide-react'
import { Sidebar } from '@/components/dashboard/Sidebar'
import { createClient } from '@/utils/supabase/client'
import type { UserProfile } from '@/types/dashboard'

export interface ReportStudentRow {
  id: string
  full_name: string
  email: string | null
  admission_number: string | null
  status: string
  enrolled_at: string
}

export interface ReportAttendanceRow {
  id: string
  attendance_date: string
  batch_name: string
  batch_code: string
  student_name: string
  status: string
  notes: string | null
}

export interface ReportFeeRow {
  id: string
  student_name: string
  amount_due: number
  amount_paid: number
  due_date: string
  status: string
  payment_method: string | null
  paid_at: string | null
}

export interface ReportCounts {
  totalStudents: number
  activeStudents: number
  totalCourses: number
  activeCourses: number
  totalBatches: number
  activeBatches: number
  totalTrainers: number
  activeTrainers: number
  trainersTableReady: boolean
  attendanceTableReady: boolean
  feesTableReady: boolean
}

interface ReportsClientProps {
  initialStudents: ReportStudentRow[]
  initialAttendance: ReportAttendanceRow[]
  initialFees: ReportFeeRow[]
  initialCounts: ReportCounts
  academyId: string | null
  academyName: string
  academySlug?: string
  userProfile?: UserProfile
  initialError?: string | null
}

function formatINR(amount: number): string {
  const num = Number(amount)
  if (Number.isNaN(num)) return '₹0'
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value == null ? '' : String(value)
  // Guard against CSV formula injection in spreadsheet tools
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`
  }
  return safe
}

function downloadCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ]
  const csvContent = `\uFEFF${lines.join('\r\n')}`
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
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

export function ReportsClient({
  initialStudents,
  initialAttendance,
  initialFees,
  initialCounts,
  academyId,
  academyName,
  academySlug,
  userProfile,
  initialError = null,
}: ReportsClientProps) {
  const router = useRouter()
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  const [students, setStudents] = useState<ReportStudentRow[]>(initialStudents)
  const [attendance, setAttendance] = useState<ReportAttendanceRow[]>(initialAttendance)
  const [fees, setFees] = useState<ReportFeeRow[]>(initialFees)
  const [counts, setCounts] = useState<ReportCounts>(initialCounts)

  const [attendanceFromDate, setAttendanceFromDate] = useState('')
  const [attendanceToDate, setAttendanceToDate] = useState('')

  const [isRefreshing, setIsRefreshing] = useState(false)
  const [errorBanner, setErrorBanner] = useState<string | null>(initialError)
  const [successBanner, setSuccessBanner] = useState<string | null>(null)

  const filePrefix = (academySlug || academyName || 'classpilot')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'classpilot'

  const filteredAttendance = useMemo(() => {
    return attendance.filter((row) => {
      if (attendanceFromDate && row.attendance_date < attendanceFromDate) return false
      if (attendanceToDate && row.attendance_date > attendanceToDate) return false
      return true
    })
  }, [attendance, attendanceFromDate, attendanceToDate])

  const attendanceSummary = useMemo(() => {
    return filteredAttendance.reduce(
      (acc, r) => {
        acc.total += 1
        if (r.status === 'present') acc.present += 1
        else if (r.status === 'absent') acc.absent += 1
        else if (r.status === 'late') acc.late += 1
        return acc
      },
      { total: 0, present: 0, absent: 0, late: 0 }
    )
  }, [filteredAttendance])

  const attendanceRate =
    attendanceSummary.total > 0
      ? Math.round(((attendanceSummary.present + attendanceSummary.late) / attendanceSummary.total) * 100)
      : null

  const feeSummary = useMemo(() => {
    return fees.reduce(
      (acc, f) => {
        const due = Number(f.amount_due) || 0
        const paid = Number(f.amount_paid) || 0
        acc.totalDue += due
        acc.totalCollected += paid
        if (f.status !== 'paid') {
          acc.pendingBalance += Math.max(0, due - paid)
          acc.pendingCount += 1
        }
        if (f.status === 'overdue') {
          acc.overdueCount += 1
        }
        return acc
      },
      { totalDue: 0, totalCollected: 0, pendingBalance: 0, pendingCount: 0, overdueCount: 0 }
    )
  }, [fees])

  const handleRefresh = async () => {
    setErrorBanner(null)
    setSuccessBanner(null)

    if (!academyId) {
      setErrorBanner('Cannot refresh reports because no academy is linked to your profile.')
      return
    }

    setIsRefreshing(true)
    try {
      const supabase = createClient()
      const [studentsRes, coursesRes, batchesRes, trainersRes, attendanceRes, feesRes] =
        await Promise.all([
          supabase
            .from('students')
            .select('id, full_name, email, admission_number, status, enrolled_at')
            .eq('academy_id', academyId)
            .order('full_name', { ascending: true }),
          supabase.from('courses').select('id, is_active').eq('academy_id', academyId),
          supabase.from('batches').select('id, status').eq('academy_id', academyId),
          supabase.from('trainers').select('id, status').eq('academy_id', academyId),
          supabase
            .from('attendance')
            .select('id, attendance_date, status, notes, batches(name, code), students(full_name)')
            .eq('academy_id', academyId)
            .order('attendance_date', { ascending: false }),
          supabase
            .from('fees')
            .select('id, amount_due, amount_paid, due_date, status, payment_method, paid_at, students(full_name)')
            .eq('academy_id', academyId)
            .order('due_date', { ascending: true }),
        ])

      const warnings: string[] = []
      const nextCounts: ReportCounts = {
        ...counts,
        trainersTableReady: true,
        attendanceTableReady: true,
        feesTableReady: true,
      }

      if (studentsRes.error) {
        warnings.push(`Failed to refresh students: ${studentsRes.error.message}`)
      } else {
        const sRows = studentsRes.data || []
        setStudents(sRows)
        nextCounts.totalStudents = sRows.length
        nextCounts.activeStudents = sRows.filter((s) => s.status === 'active').length
      }

      if (coursesRes.error) {
        warnings.push(`Failed to refresh courses: ${coursesRes.error.message}`)
      } else {
        const cRows = coursesRes.data || []
        nextCounts.totalCourses = cRows.length
        nextCounts.activeCourses = cRows.filter((c) => c.is_active).length
      }

      if (batchesRes.error) {
        warnings.push(`Failed to refresh batches: ${batchesRes.error.message}`)
      } else {
        const bRows = batchesRes.data || []
        nextCounts.totalBatches = bRows.length
        nextCounts.activeBatches = bRows.filter(
          (b) => b.status === 'in-progress' || b.status === 'upcoming'
        ).length
      }

      if (trainersRes.error) {
        if (isMissingTableError(trainersRes.error.code, trainersRes.error.message, 'trainers')) {
          nextCounts.trainersTableReady = false
          warnings.push('The "trainers" table is not migrated yet.')
        } else {
          warnings.push(`Failed to refresh trainers: ${trainersRes.error.message}`)
        }
      } else {
        const tRows = trainersRes.data || []
        nextCounts.totalTrainers = tRows.length
        nextCounts.activeTrainers = tRows.filter((t) => t.status === 'active').length
      }

      if (attendanceRes.error) {
        if (
          isMissingTableError(attendanceRes.error.code, attendanceRes.error.message, 'attendance')
        ) {
          nextCounts.attendanceTableReady = false
          warnings.push('The "attendance" table is not migrated yet.')
        } else {
          warnings.push(`Failed to refresh attendance: ${attendanceRes.error.message}`)
        }
      } else {
        setAttendance(
          (attendanceRes.data || []).map((row) => {
            const batch = row.batches as { name: string; code: string } | null
            const student = row.students as { full_name: string } | null
            return {
              id: row.id,
              attendance_date: row.attendance_date,
              batch_name: batch?.name ?? '',
              batch_code: batch?.code ?? '',
              student_name: student?.full_name ?? '',
              status: row.status,
              notes: row.notes,
            }
          })
        )
      }

      if (feesRes.error) {
        if (isMissingTableError(feesRes.error.code, feesRes.error.message, 'fees')) {
          nextCounts.feesTableReady = false
          warnings.push('The "fees" table is not migrated yet.')
        } else {
          warnings.push(`Failed to refresh fees: ${feesRes.error.message}`)
        }
      } else {
        setFees(
          (feesRes.data || []).map((row) => {
            const student = row.students as { full_name: string } | null
            return {
              id: row.id,
              student_name: student?.full_name ?? '',
              amount_due: Number(row.amount_due),
              amount_paid: Number(row.amount_paid),
              due_date: row.due_date,
              status: row.status,
              payment_method: row.payment_method,
              paid_at: row.paid_at,
            }
          })
        )
      }

      setCounts(nextCounts)
      if (warnings.length > 0) {
        setErrorBanner(warnings.join(' | '))
      } else {
        setSuccessBanner('Synced all live report data from Supabase.')
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setErrorBanner(`Database error while refreshing reports: ${message}`)
    } finally {
      setIsRefreshing(false)
    }
  }

  const todayStamp = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())

  const handleExportStudents = () => {
    setErrorBanner(null)
    if (students.length === 0) {
      setErrorBanner('No student records available to export.')
      return
    }
    const headers = ['full_name', 'email', 'admission_number', 'status', 'enrolled_at']
    const rows = students.map((s) => [
      s.full_name,
      s.email ?? '',
      s.admission_number ?? '',
      s.status,
      s.enrolled_at,
    ])
    downloadCsv(`${filePrefix}-students-${todayStamp}.csv`, headers, rows)
    setSuccessBanner(`Exported ${students.length} student record(s) to CSV.`)
  }

  const handleExportAttendance = () => {
    setErrorBanner(null)
    if (attendanceFromDate && attendanceToDate && attendanceToDate < attendanceFromDate) {
      setErrorBanner('Attendance report end date cannot be earlier than start date.')
      return
    }
    if (filteredAttendance.length === 0) {
      setErrorBanner('No attendance records match the selected date range.')
      return
    }
    const headers = ['attendance_date', 'batch_name', 'batch_code', 'student_name', 'status', 'notes']
    const rows = filteredAttendance.map((r) => [
      r.attendance_date,
      r.batch_name,
      r.batch_code,
      r.student_name,
      r.status,
      r.notes ?? '',
    ])
    const rangeTag =
      attendanceFromDate || attendanceToDate
        ? `${attendanceFromDate || 'start'}-to-${attendanceToDate || 'latest'}`
        : todayStamp
    downloadCsv(`${filePrefix}-attendance-${rangeTag}.csv`, headers, rows)
    setSuccessBanner(`Exported ${filteredAttendance.length} attendance record(s) to CSV.`)
  }

  const handleExportFees = () => {
    setErrorBanner(null)
    if (fees.length === 0) {
      setErrorBanner('No fee records available to export.')
      return
    }
    const headers = [
      'student_name',
      'amount_due',
      'amount_paid',
      'due_date',
      'status',
      'payment_method',
      'paid_at',
    ]
    const rows = fees.map((f) => [
      f.student_name,
      f.amount_due,
      f.amount_paid,
      f.due_date,
      f.status,
      f.payment_method ?? '',
      f.paid_at ?? '',
    ])
    downloadCsv(`${filePrefix}-fees-${todayStamp}.csv`, headers, rows)
    setSuccessBanner(`Exported ${fees.length} fee record(s) to CSV.`)
  }

  return (
    <div className="min-h-screen bg-[#080d1a] text-slate-100 font-sans antialiased selection:bg-indigo-600 selection:text-white">
      <Sidebar
        activeTab="reports"
        onSelectTab={(tabId) => {
          if (tabId !== 'reports') {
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
              <span className="font-semibold text-white">Reports &amp; Exports</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden lg:inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full">
              <Lock className="h-3 w-3" />
              {academyName} &bull; RLS Active
            </span>

            <button
              onClick={handleRefresh}
              disabled={isRefreshing || !academyId}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold text-slate-300 border border-slate-800 transition-colors"
              title="Refresh live data from Supabase"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {/* Heading */}
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Reports &amp; CSV Export
              </h1>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full">
                <FileSpreadsheet className="h-3 w-3" />
                Live Database Snapshots
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Real-time academy summaries and downloadable CSV reports scoped strictly to{' '}
              {academyName}.
            </p>
          </div>

          {/* Error Banner */}
          {errorBanner && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200 flex items-start justify-between gap-3 shadow-lg">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                <div>
                  <span className="font-bold text-rose-300">Notice: </span>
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

          {/* Top Summary Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Total Students</span>
                <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <Users className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">{counts.totalStudents}</p>
              <p className="text-[11px] text-slate-500 mt-1">
                {counts.activeStudents} active in live database
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Active Courses &amp; Batches</span>
                <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <BookOpen className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">
                {counts.activeCourses} / {counts.activeBatches}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {counts.totalCourses} total courses &bull; {counts.totalBatches} total batches
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Total Trainers</span>
                <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <GraduationCap className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">
                {counts.trainersTableReady ? counts.totalTrainers : '—'}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {counts.trainersTableReady
                  ? `${counts.activeTrainers} active faculty`
                  : 'Trainers migration pending'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Attendance Rate</span>
                <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  <CheckSquare className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">
                {counts.attendanceTableReady
                  ? attendanceRate !== null
                    ? `${attendanceRate}%`
                    : '—'
                  : '—'}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {counts.attendanceTableReady
                  ? `${attendanceSummary.present}P / ${attendanceSummary.absent}A / ${attendanceSummary.late}L`
                  : 'Attendance migration pending'}
              </p>
            </div>
          </div>

          {/* Export Report Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* 1. Students Report */}
            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-6 shadow-xl backdrop-blur flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                      <Users className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-white">Students Report</h2>
                      <p className="text-[11px] text-slate-400">Complete enrollment roster</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                    {students.length} rows
                  </span>
                </div>

                {students.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 p-4 text-center">
                    <p className="text-xs font-medium text-slate-300">No students yet</p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Enroll students on{' '}
                      <Link href="/students" className="text-indigo-400 hover:underline">
                        /students
                      </Link>{' '}
                      to export them.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-800/70 bg-slate-950/40 p-3.5 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Total Records</span>
                      <span className="font-mono font-semibold text-white">{counts.totalStudents}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Active Students</span>
                      <span className="font-mono font-semibold text-emerald-400">
                        {counts.activeStudents}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Other Statuses</span>
                      <span className="font-mono text-slate-300">
                        {counts.totalStudents - counts.activeStudents}
                      </span>
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-slate-500 font-mono">
                  Columns: full_name, email, admission_number, status, enrolled_at
                </p>
              </div>

              <button
                onClick={handleExportStudents}
                disabled={students.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-md shadow-indigo-600/25 transition-all"
              >
                <Download className="h-4 w-4" />
                Download Students CSV
              </button>
            </div>

            {/* 2. Attendance Report */}
            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-6 shadow-xl backdrop-blur flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      <CheckSquare className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-white">Attendance Report</h2>
                      <p className="text-[11px] text-slate-400">Filterable by date range</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                    {filteredAttendance.length} rows
                  </span>
                </div>

                {/* Optional Date Range Filter */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="att-from"
                      className="block text-[10px] font-semibold text-slate-400 mb-1"
                    >
                      From Date
                    </label>
                    <div className="relative">
                      <Calendar className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-slate-500" />
                      <input
                        id="att-from"
                        type="date"
                        value={attendanceFromDate}
                        onChange={(e) => setAttendanceFromDate(e.target.value)}
                        className="w-full h-9 pl-7 pr-2 rounded-lg bg-slate-950/60 border border-slate-800 text-[11px] text-white focus:outline-none focus:border-indigo-500 [color-scheme:dark]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="att-to"
                      className="block text-[10px] font-semibold text-slate-400 mb-1"
                    >
                      To Date
                    </label>
                    <div className="relative">
                      <Calendar className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-slate-500" />
                      <input
                        id="att-to"
                        type="date"
                        value={attendanceToDate}
                        onChange={(e) => setAttendanceToDate(e.target.value)}
                        className="w-full h-9 pl-7 pr-2 rounded-lg bg-slate-950/60 border border-slate-800 text-[11px] text-white focus:outline-none focus:border-indigo-500 [color-scheme:dark]"
                      />
                    </div>
                  </div>
                </div>

                {(attendanceFromDate || attendanceToDate) && (
                  <button
                    type="button"
                    onClick={() => {
                      setAttendanceFromDate('')
                      setAttendanceToDate('')
                    }}
                    className="text-[11px] text-indigo-400 hover:text-indigo-300 font-medium"
                  >
                    Clear date range filter
                  </button>
                )}

                {filteredAttendance.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 p-4 text-center">
                    <p className="text-xs font-medium text-slate-300">
                      {!counts.attendanceTableReady
                        ? 'Attendance table pending migration'
                        : attendance.length === 0
                        ? 'No attendance records yet'
                        : 'No records in selected date range'}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {counts.attendanceTableReady && attendance.length === 0 && (
                        <>
                          Mark attendance on{' '}
                          <Link href="/attendance" className="text-indigo-400 hover:underline">
                            /attendance
                          </Link>
                          .
                        </>
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-800/70 bg-slate-950/40 p-3.5 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Present</span>
                      <span className="font-mono font-semibold text-emerald-400">
                        {attendanceSummary.present}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Absent</span>
                      <span className="font-mono font-semibold text-rose-400">
                        {attendanceSummary.absent}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Late</span>
                      <span className="font-mono font-semibold text-amber-400">
                        {attendanceSummary.late}
                      </span>
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-slate-500 font-mono">
                  Columns: attendance_date, batch_name, batch_code, student_name, status, notes
                </p>
              </div>

              <button
                onClick={handleExportAttendance}
                disabled={filteredAttendance.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-md shadow-indigo-600/25 transition-all"
              >
                <Download className="h-4 w-4" />
                Download Attendance CSV
              </button>
            </div>

            {/* 3. Fees Report */}
            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-6 shadow-xl backdrop-blur flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20">
                      <CreditCard className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-white">Fees Report</h2>
                      <p className="text-[11px] text-slate-400">Dues, payments &amp; balances</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                    {fees.length} rows
                  </span>
                </div>

                {fees.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 p-4 text-center">
                    <p className="text-xs font-medium text-slate-300">
                      {!counts.feesTableReady ? 'Fees table pending migration' : 'No fee records yet'}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {counts.feesTableReady && (
                        <>
                          Add fee records on{' '}
                          <Link href="/fees" className="text-indigo-400 hover:underline">
                            /fees
                          </Link>{' '}
                          to export them.
                        </>
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-800/70 bg-slate-950/40 p-3.5 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Total Due</span>
                      <span className="font-mono font-semibold text-white">
                        {formatINR(feeSummary.totalDue)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Total Collected</span>
                      <span className="font-mono font-semibold text-emerald-400">
                        {formatINR(feeSummary.totalCollected)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Pending / Overdue</span>
                      <span className="font-mono font-semibold text-rose-400">
                        {formatINR(feeSummary.pendingBalance)}
                      </span>
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-slate-500 font-mono">
                  Columns: student_name, amount_due, amount_paid, due_date, status, payment_method, paid_at
                </p>
              </div>

              <button
                onClick={handleExportFees}
                disabled={fees.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-md shadow-indigo-600/25 transition-all"
              >
                <Download className="h-4 w-4" />
                Download Fees CSV
              </button>
            </div>
          </div>

          {/* Info Note */}
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4 flex items-center gap-3 text-xs text-slate-400">
            <BarChart3 className="h-4 w-4 text-indigo-400 shrink-0" />
            <span>
              All CSV exports are generated locally in your browser from live tenant-isolated
              Supabase records with UTF-8 encoding and formula-injection escaping for Excel and
              Google Sheets.
            </span>
          </div>
        </main>

        {/* Footer */}
        <footer className="mt-auto border-t border-slate-800/80 bg-[#0b1329]/80 px-6 py-5 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-300">ClassPilot SaaS</span>
            <span>&bull;</span>
            <span>Reports &amp; Exports</span>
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

