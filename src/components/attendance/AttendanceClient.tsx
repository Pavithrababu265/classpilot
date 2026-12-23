'use client'

import React, { useCallback, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  CheckSquare,
  Search,
  RefreshCw,
  ArrowLeft,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Save,
  Users,
  UserCheck,
  UserX,
  Clock,
  Calendar,
  Lock,
  Check,
  RotateCcw,
} from 'lucide-react'
import { Sidebar } from '@/components/dashboard/Sidebar'
import { createClient } from '@/utils/supabase/client'
import type { UserProfile } from '@/types/dashboard'

export const ATTENDANCE_STATUSES = ['present', 'absent', 'late'] as const
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number]

export interface AttendanceBatchOption {
  id: string
  name: string
  code: string
  timing: string | null
  status: string
  courseName: string | null
}

export interface AttendanceStudentItem {
  id: string
  full_name: string
  email: string | null
  admission_number: string | null
  status: string
}

export interface AttendanceRecord {
  id: string
  batch_id: string
  student_id: string
  attendance_date: string
  status: string
  notes: string | null
  updated_at: string
}

interface DraftEntry {
  status: AttendanceStatus | ''
  notes: string
}

interface AttendanceClientProps {
  batches: AttendanceBatchOption[]
  students: AttendanceStudentItem[]
  initialRecords: AttendanceRecord[]
  initialDate: string
  academyId: string | null
  academyName: string
  userProfile?: UserProfile
  initialError?: string | null
}

function isValidAttendanceStatus(value: string): value is AttendanceStatus {
  return (ATTENDANCE_STATUSES as readonly string[]).includes(value)
}

function isMissingAttendanceTableError(code?: string, message?: string): boolean {
  if (code === '42P01' || code === 'PGRST205') return true
  const msg = (message || '').toLowerCase()
  return msg.includes('attendance') && (msg.includes('does not exist') || msg.includes('schema cache'))
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'ST'
  )
}

function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return '—'
  const parsed = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return dateStr
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function buildMapFromRecords(records: AttendanceRecord[]): Record<string, DraftEntry> {
  const map: Record<string, DraftEntry> = {}
  for (const r of records) {
    map[r.student_id] = {
      status: isValidAttendanceStatus(r.status) ? r.status : '',
      notes: r.notes ?? '',
    }
  }
  return map
}

export function AttendanceClient({
  batches,
  students,
  initialRecords,
  initialDate,
  academyId,
  academyName,
  userProfile,
  initialError = null,
}: AttendanceClientProps) {
  const router = useRouter()
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  const [selectedBatchId, setSelectedBatchId] = useState<string>(batches[0]?.id ?? '')
  const [attendanceDate, setAttendanceDate] = useState<string>(initialDate)
  const [searchQuery, setSearchQuery] = useState('')

  const [savedMap, setSavedMap] = useState<Record<string, DraftEntry>>(() =>
    buildMapFromRecords(initialRecords)
  )
  const [draftMap, setDraftMap] = useState<Record<string, DraftEntry>>(() =>
    buildMapFromRecords(initialRecords)
  )

  const [isLoadingRecords, setIsLoadingRecords] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [errorBanner, setErrorBanner] = useState<string | null>(initialError)
  const [successBanner, setSuccessBanner] = useState<string | null>(null)

  const activeRequestRef = useRef(0)

  const selectedBatch = useMemo(
    () => batches.find((b) => b.id === selectedBatchId) ?? null,
    [batches, selectedBatchId]
  )

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return students
    return students.filter(
      (s) =>
        s.full_name.toLowerCase().includes(q) ||
        (s.email ?? '').toLowerCase().includes(q) ||
        (s.admission_number ?? '').toLowerCase().includes(q)
    )
  }, [students, searchQuery])

  const counts = useMemo(() => {
    let present = 0
    let absent = 0
    let late = 0
    let unmarked = 0
    let unsavedChanges = 0

    for (const s of students) {
      const draft = draftMap[s.id]
      const saved = savedMap[s.id]
      const status = draft?.status ?? ''
      const notes = (draft?.notes ?? '').trim()
      const savedStatus = saved?.status ?? ''
      const savedNotes = (saved?.notes ?? '').trim()

      if (status === 'present') present += 1
      else if (status === 'absent') absent += 1
      else if (status === 'late') late += 1
      else unmarked += 1

      if (status !== '' && (status !== savedStatus || notes !== savedNotes)) {
        unsavedChanges += 1
      }
    }

    return {
      total: students.length,
      present,
      absent,
      late,
      unmarked,
      marked: present + absent + late,
      savedCount: Object.values(savedMap).filter((e) => e.status !== '').length,
      unsavedChanges,
    }
  }, [students, draftMap, savedMap])

  const loadAttendance = useCallback(
    async (batchId: string, date: string, showSyncToast = false) => {
      setErrorBanner(null)
      setSuccessBanner(null)

      if (!academyId) {
        setErrorBanner(
          'Cannot load attendance because no academy is linked to your profile.'
        )
        return
      }

      if (!batchId || !date) {
        setSavedMap({})
        setDraftMap({})
        return
      }

      const requestId = ++activeRequestRef.current
      setIsLoadingRecords(true)
      try {
        const supabase = createClient()
        const { data, error } = await supabase
          .from('attendance')
          .select('id, batch_id, student_id, attendance_date, status, notes, updated_at')
          .eq('academy_id', academyId)
          .eq('batch_id', batchId)
          .eq('attendance_date', date)

        if (requestId !== activeRequestRef.current) return

        if (error) {
          if (isMissingAttendanceTableError(error.code, error.message)) {
            setErrorBanner(
              'The "attendance" table does not exist in Supabase yet. Run supabase/migrations/20261223160000_add_attendance_table.sql in your Supabase SQL Editor first.'
            )
          } else {
            setErrorBanner(`Failed to load attendance records: ${error.message}`)
          }
          setSavedMap({})
          setDraftMap({})
          return
        }

        const nextMap = buildMapFromRecords(data || [])
        setSavedMap(nextMap)
        setDraftMap(nextMap)

        if (showSyncToast) {
          setSuccessBanner(
            `Synced ${(data || []).length} attendance record(s) for ${formatDisplayDate(date)}.`
          )
        }
      } catch (err: unknown) {
        if (requestId !== activeRequestRef.current) return
        const message = err instanceof Error ? err.message : String(err)
        setErrorBanner(`Unexpected error loading attendance: ${message}`)
      } finally {
        if (requestId === activeRequestRef.current) {
          setIsLoadingRecords(false)
        }
      }
    },
    [academyId]
  )

  const handleBatchChange = (nextBatchId: string) => {
    setSelectedBatchId(nextBatchId)
    void loadAttendance(nextBatchId, attendanceDate)
  }

  const handleDateChange = (nextDate: string) => {
    setAttendanceDate(nextDate)
    void loadAttendance(selectedBatchId, nextDate)
  }

  const handleSetStatus = (studentId: string, status: AttendanceStatus) => {
    setSuccessBanner(null)
    setDraftMap((prev) => ({
      ...prev,
      [studentId]: {
        status,
        notes: prev[studentId]?.notes ?? '',
      },
    }))
  }

  const handleSetNotes = (studentId: string, notes: string) => {
    setSuccessBanner(null)
    setDraftMap((prev) => ({
      ...prev,
      [studentId]: {
        status: prev[studentId]?.status ?? '',
        notes,
      },
    }))
  }

  const handleMarkAllVisible = (status: AttendanceStatus) => {
    setSuccessBanner(null)
    setDraftMap((prev) => {
      const next = { ...prev }
      for (const s of filteredStudents) {
        next[s.id] = {
          status,
          notes: next[s.id]?.notes ?? '',
        }
      }
      return next
    })
  }

  const handleResetToSaved = () => {
    setSuccessBanner(null)
    setErrorBanner(null)
    setDraftMap({ ...savedMap })
  }

  const handleSaveAttendance = async () => {
    setErrorBanner(null)
    setSuccessBanner(null)

    if (!academyId) {
      setErrorBanner('Missing academy context. Cannot save attendance without tenant isolation.')
      return
    }

    if (!selectedBatchId) {
      setErrorBanner('Please select a batch before saving attendance.')
      return
    }

    if (!attendanceDate) {
      setErrorBanner('Please choose an attendance date before saving.')
      return
    }

    const rowsToSave = students
      .map((student) => {
        const entry = draftMap[student.id]
        if (!entry || !entry.status || !isValidAttendanceStatus(entry.status)) {
          return null
        }
        return {
          academy_id: academyId,
          batch_id: selectedBatchId,
          student_id: student.id,
          attendance_date: attendanceDate,
          status: entry.status,
          notes: entry.notes.trim() || null,
        }
      })
      .filter((row): row is NonNullable<typeof row> => row !== null)

    if (rowsToSave.length === 0) {
      setErrorBanner(
        'Please mark at least one student as Present, Absent, or Late before saving.'
      )
      return
    }

    setIsSaving(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('attendance')
        .upsert(rowsToSave, {
          onConflict: 'academy_id,batch_id,student_id,attendance_date',
        })
        .select('id, batch_id, student_id, attendance_date, status, notes, updated_at')

      if (error) {
        if (isMissingAttendanceTableError(error.code, error.message)) {
          setErrorBanner(
            'The "attendance" table does not exist in Supabase yet. Run supabase/migrations/20261223160000_add_attendance_table.sql in your Supabase SQL Editor first.'
          )
        } else {
          setErrorBanner(`Failed to save attendance: ${error.message}`)
        }
        return
      }

      if (!data || data.length === 0) {
        setErrorBanner(
          'No attendance records were saved. Confirm your account has permission for this academy.'
        )
        return
      }

      const returnedMap = buildMapFromRecords(data)
      setSavedMap((prev) => ({ ...prev, ...returnedMap }))
      setDraftMap((prev) => ({ ...prev, ...returnedMap }))
      setSuccessBanner(
        `Saved attendance for ${data.length} student${data.length === 1 ? '' : 's'}${
          selectedBatch ? ` in ${selectedBatch.name}` : ''
        } on ${formatDisplayDate(attendanceDate)}.`
      )
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setErrorBanner(`Unexpected error saving attendance: ${message}`)
    } finally {
      setIsSaving(false)
    }
  }

  const canInteract = Boolean(academyId && selectedBatchId && attendanceDate)

  return (
    <div className="min-h-screen bg-[#080d1a] text-slate-100 font-sans antialiased selection:bg-indigo-600 selection:text-white">
      <Sidebar
        activeTab="attendance"
        onSelectTab={(tabId) => {
          if (tabId !== 'attendance') {
            router.push('/')
          }
        }}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        userProfile={userProfile}
      />

      <div className="md:pl-64 flex flex-col min-h-screen">
        {/* Sticky Top Header */}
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
              <span className="font-semibold text-white">Attendance</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden lg:inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full">
              <Lock className="h-3 w-3" />
              {academyName} &bull; RLS Active
            </span>

            <button
              onClick={() => void loadAttendance(selectedBatchId, attendanceDate, true)}
              disabled={isLoadingRecords || isSaving || !canInteract}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold text-slate-300 border border-slate-800 transition-colors"
              title="Refresh from Supabase"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoadingRecords ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              onClick={handleSaveAttendance}
              disabled={isSaving || isLoadingRecords || !canInteract || students.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold shadow-md shadow-indigo-600/30 transition-all hover:scale-[1.02]"
            >
              {isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>{isSaving ? 'Saving...' : 'Save Attendance'}</span>
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {/* Heading */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                  Attendance
                </h1>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-0.5 rounded-full">
                  {counts.savedCount}/{counts.total} Saved
                </span>
                {counts.unsavedChanges > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-0.5 rounded-full">
                    {counts.unsavedChanges} Unsaved Change{counts.unsavedChanges === 1 ? '' : 's'}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                Mark daily student attendance per batch for {academyName}. Duplicate entries for the
                same batch, student, and date are automatically prevented and updated in place.
              </p>
            </div>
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

          {/* Summary Stats Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Total Students</span>
                <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <Users className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">{counts.total}</p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Present</span>
                <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <UserCheck className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-emerald-400">{counts.present}</p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Absent</span>
                <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20">
                  <UserX className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-rose-400">{counts.absent}</p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Late</span>
                <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  <Clock className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-amber-400">{counts.late}</p>
            </div>
          </div>

          {/* Attendance Sheet Card */}
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 sm:p-6 shadow-xl backdrop-blur space-y-5">
            {/* Batch & Date Controls */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pb-5 border-b border-slate-800/80">
              <div className="md:col-span-5">
                <label
                  htmlFor="attendance-batch"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Batch
                </label>
                {batches.length === 0 ? (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200 flex items-center justify-between gap-2">
                    <span>No batches found yet.</span>
                    <Link
                      href="/batches"
                      className="font-semibold text-amber-300 hover:text-white underline underline-offset-2 shrink-0"
                    >
                      Create Batch &rarr;
                    </Link>
                  </div>
                ) : (
                  <select
                    id="attendance-batch"
                    value={selectedBatchId}
                    onChange={(e) => handleBatchChange(e.target.value)}
                    disabled={isLoadingRecords || isSaving}
                    className="w-full h-10 px-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                  >
                    {batches.map((batch) => (
                      <option key={batch.id} value={batch.id}>
                        {batch.name} ({batch.code})
                        {batch.courseName ? ` — ${batch.courseName}` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="attendance-date"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Attendance Date
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
                  <input
                    id="attendance-date"
                    type="date"
                    value={attendanceDate}
                    onChange={(e) => handleDateChange(e.target.value)}
                    disabled={isLoadingRecords || isSaving || !academyId}
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50 [color-scheme:dark]"
                  />
                </div>
              </div>

              <div className="md:col-span-4">
                <label
                  htmlFor="attendance-search"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Search Students
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                  <input
                    id="attendance-search"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter by name, email, or admission no..."
                    className="w-full h-10 pl-9 pr-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>
            </div>

            {/* Bulk Quick Actions */}
            {students.length > 0 && batches.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-[11px] text-slate-400">
                  {selectedBatch ? (
                    <>
                      Showing{' '}
                      <span className="font-semibold text-slate-200">
                        {filteredStudents.length}
                      </span>{' '}
                      student{filteredStudents.length === 1 ? '' : 's'} for{' '}
                      <span className="font-semibold text-indigo-300">
                        {selectedBatch.name}
                      </span>{' '}
                      on <span className="text-slate-200">{formatDisplayDate(attendanceDate)}</span>
                      {selectedBatch.timing ? ` • ${selectedBatch.timing}` : ''}
                    </>
                  ) : (
                    'Select a batch to begin marking attendance.'
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleMarkAllVisible('present')}
                    disabled={isLoadingRecords || isSaving || filteredStudents.length === 0}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/25 text-[11px] font-semibold transition-colors disabled:opacity-50"
                  >
                    <UserCheck className="h-3 w-3" />
                    Mark All Present
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMarkAllVisible('absent')}
                    disabled={isLoadingRecords || isSaving || filteredStudents.length === 0}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/25 text-[11px] font-semibold transition-colors disabled:opacity-50"
                  >
                    <UserX className="h-3 w-3" />
                    Mark All Absent
                  </button>
                  {counts.unsavedChanges > 0 && (
                    <button
                      type="button"
                      onClick={handleResetToSaved}
                      disabled={isLoadingRecords || isSaving}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-[11px] font-semibold transition-colors disabled:opacity-50"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Table */}
            <div className="overflow-x-auto">
              {isLoadingRecords ? (
                <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
                  <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
                  <span>Loading attendance records from Supabase...</span>
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800/80 text-slate-400 font-medium">
                      <th className="pb-3 pr-3 font-semibold">Student</th>
                      <th className="pb-3 pr-3 font-semibold hidden sm:table-cell">Admission No.</th>
                      <th className="pb-3 pr-3 font-semibold">Attendance Status</th>
                      <th className="pb-3 pr-3 font-semibold hidden lg:table-cell">Notes</th>
                      <th className="pb-3 text-right font-semibold hidden md:table-cell">State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {filteredStudents.map((student) => {
                      const entry = draftMap[student.id] ?? { status: '', notes: '' }
                      const saved = savedMap[student.id]
                      const isSavedMatch =
                        Boolean(saved?.status) &&
                        saved?.status === entry.status &&
                        (saved?.notes ?? '').trim() === entry.notes.trim()
                      const isModified =
                        entry.status !== '' &&
                        (entry.status !== (saved?.status ?? '') ||
                          entry.notes.trim() !== (saved?.notes ?? '').trim())

                      return (
                        <tr
                          key={student.id}
                          className="group hover:bg-slate-800/35 transition-colors"
                        >
                          <td className="py-3.5 pr-3">
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr from-indigo-700 to-indigo-500 font-bold text-white text-[11px] shadow-sm">
                                {getInitials(student.full_name)}
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-white truncate">
                                  {student.full_name}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {student.email || 'No email provided'}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 pr-3 hidden sm:table-cell">
                            {student.admission_number ? (
                              <span className="font-mono text-[11px] text-indigo-300 bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/20">
                                {student.admission_number}
                              </span>
                            ) : (
                              <span className="text-slate-500">—</span>
                            )}
                          </td>

                          <td className="py-3.5 pr-3">
                            <div
                              className="inline-flex items-center gap-1 rounded-xl bg-slate-950/70 border border-slate-800 p-1"
                              role="group"
                              aria-label={`Attendance status for ${student.full_name}`}
                            >
                              <button
                                type="button"
                                onClick={() => handleSetStatus(student.id, 'present')}
                                disabled={!canInteract || isSaving}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all disabled:opacity-50 ${
                                  entry.status === 'present'
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm'
                                    : 'text-slate-400 hover:text-emerald-300 hover:bg-slate-800/80 border border-transparent'
                                }`}
                              >
                                Present
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSetStatus(student.id, 'absent')}
                                disabled={!canInteract || isSaving}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all disabled:opacity-50 ${
                                  entry.status === 'absent'
                                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 shadow-sm'
                                    : 'text-slate-400 hover:text-rose-300 hover:bg-slate-800/80 border border-transparent'
                                }`}
                              >
                                Absent
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSetStatus(student.id, 'late')}
                                disabled={!canInteract || isSaving}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all disabled:opacity-50 ${
                                  entry.status === 'late'
                                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                                    : 'text-slate-400 hover:text-amber-300 hover:bg-slate-800/80 border border-transparent'
                                }`}
                              >
                                Late
                              </button>
                            </div>
                          </td>

                          <td className="py-3.5 pr-3 hidden lg:table-cell">
                            <input
                              type="text"
                              value={entry.notes}
                              onChange={(e) => handleSetNotes(student.id, e.target.value)}
                              disabled={!canInteract || isSaving}
                              placeholder="Optional note..."
                              className="w-full max-w-[200px] h-8 px-2.5 rounded-lg bg-slate-950/60 border border-slate-800 text-[11px] text-slate-200 placeholder-slate-600 focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                            />
                          </td>

                          <td className="py-3.5 text-right hidden md:table-cell">
                            {isSavedMatch ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                                <Check className="h-3.5 w-3.5" />
                                Saved
                              </span>
                            ) : isModified ? (
                              <span className="text-[11px] font-medium text-amber-300">
                                Unsaved
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-500">Unmarked</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}

                    {filteredStudents.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-12 text-center">
                          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-800/80 text-slate-500 mb-3">
                            <CheckSquare className="h-5 w-5" />
                          </div>
                          <p className="text-xs font-semibold text-slate-300">
                            {students.length === 0
                              ? 'No students found in your academy database.'
                              : 'No students match your current search.'}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-1">
                            {students.length === 0 ? (
                              <>
                                Add students on the{' '}
                                <Link
                                  href="/students"
                                  className="text-indigo-400 hover:text-indigo-300 underline underline-offset-2"
                                >
                                  Students page
                                </Link>{' '}
                                to start taking attendance.
                              </>
                            ) : (
                              'Try clearing the search query.'
                            )}
                          </p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>

            {/* Bottom Save Footer Bar */}
            {students.length > 0 && batches.length > 0 && (
              <div className="pt-4 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-[11px] text-slate-400">
                  Marked <span className="font-semibold text-slate-200">{counts.marked}</span> of{' '}
                  <span className="font-semibold text-slate-200">{counts.total}</span> students
                  {counts.unmarked > 0 ? ` (${counts.unmarked} unmarked will not be overwritten)` : ''}
                </p>

                <button
                  onClick={handleSaveAttendance}
                  disabled={isSaving || isLoadingRecords || !canInteract || counts.marked === 0}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold shadow-md shadow-indigo-600/30 transition-all hover:scale-[1.02]"
                >
                  {isSaving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>{isSaving ? 'Saving Attendance...' : 'Save Attendance'}</span>
                </button>
              </div>
            )}
          </div>
        </main>

        {/* Footer */}
        <footer className="mt-auto border-t border-slate-800/80 bg-[#0b1329]/80 px-6 py-5 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-300">ClassPilot SaaS</span>
            <span>&bull;</span>
            <span>Attendance Management</span>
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

