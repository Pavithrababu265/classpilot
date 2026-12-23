'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  CalendarDays,
  Search,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  ArrowLeft,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
  MapPin,
  Users,
  Lock,
  PlayCircle,
  CalendarClock,
  CheckCheck,
  AlertTriangle,
} from 'lucide-react'
import { Sidebar } from '@/components/dashboard/Sidebar'
import { createClient } from '@/utils/supabase/client'
import type { UserProfile } from '@/types/dashboard'

export const BATCH_STATUSES = ['upcoming', 'in-progress', 'completed', 'cancelled'] as const
export type BatchStatus = (typeof BATCH_STATUSES)[number]

export interface CourseOption {
  id: string
  name: string
  code: string | null
  is_active: boolean
}

export interface BatchRecord {
  id: string
  name: string
  code: string
  course_id: string
  timing: string | null
  room: string | null
  max_capacity: number
  start_date: string | null
  end_date: string | null
  status: string
  created_at: string
  courses: {
    name: string
    code: string | null
  } | null
}

interface BatchesClientProps {
  initialBatches: BatchRecord[]
  courses: CourseOption[]
  academyId: string | null
  academyName: string
  userProfile?: UserProfile
  initialError?: string | null
}

interface BatchFormValues {
  name: string
  code: string
  courseId: string
  timing: string
  room: string
  maxCapacity: string
  startDate: string
  endDate: string
  status: BatchStatus
}

function isValidBatchStatus(value: string): value is BatchStatus {
  return (BATCH_STATUSES as readonly string[]).includes(value)
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '—'
  const parsed = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return dateStr
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function getStatusBadge(status: string) {
  switch (status) {
    case 'upcoming':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
          <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
          Upcoming
        </span>
      )
    case 'in-progress':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          In Progress
        </span>
      )
    case 'completed':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-700/50 text-slate-300 border border-slate-600/50">
          <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
          Completed
        </span>
      )
    case 'cancelled':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20">
          <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
          Cancelled
        </span>
      )
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-800 text-slate-300 border border-slate-700 capitalize">
          {status}
        </span>
      )
  }
}

export function BatchesClient({
  initialBatches,
  courses: initialCourses,
  academyId,
  academyName,
  userProfile,
  initialError = null,
}: BatchesClientProps) {
  const router = useRouter()
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  const [batches, setBatches] = useState<BatchRecord[]>(initialBatches)
  const [courses, setCourses] = useState<CourseOption[]>(initialCourses)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | BatchStatus>('all')
  const [isRefreshing, setIsRefreshing] = useState(false)

  const [errorBanner, setErrorBanner] = useState<string | null>(initialError)
  const [successBanner, setSuccessBanner] = useState<string | null>(null)

  const makeEmptyForm = (courseList: CourseOption[]): BatchFormValues => ({
    name: '',
    code: '',
    courseId: courseList.find((c) => c.is_active)?.id ?? courseList[0]?.id ?? '',
    timing: '',
    room: '',
    maxCapacity: '40',
    startDate: '',
    endDate: '',
    status: 'upcoming',
  })

  // Add Batch modal state
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [addForm, setAddForm] = useState<BatchFormValues>(() => makeEmptyForm(initialCourses))
  const [isSavingAdd, setIsSavingAdd] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)

  // Edit Batch modal state
  const [editingBatch, setEditingBatch] = useState<BatchRecord | null>(null)
  const [editForm, setEditForm] = useState<BatchFormValues>(() => makeEmptyForm(initialCourses))
  const [isSavingEdit, setIsSavingEdit] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  // Delete Batch confirmation modal state
  const [deletingBatch, setDeletingBatch] = useState<BatchRecord | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const isAdmin = userProfile?.role === 'owner' || userProfile?.role === 'admin'

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (deletingBatch && !isDeleting) {
        setDeletingBatch(null)
        setDeleteError(null)
      } else if (editingBatch && !isSavingEdit) {
        setEditingBatch(null)
        setEditError(null)
      } else if (isAddOpen && !isSavingAdd) {
        setIsAddOpen(false)
        setAddError(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [deletingBatch, isDeleting, editingBatch, isSavingEdit, isAddOpen, isSavingAdd])

  const filteredBatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return batches.filter((batch) => {
      if (statusFilter !== 'all' && batch.status !== statusFilter) return false
      if (!q) return true
      return (
        batch.name.toLowerCase().includes(q) ||
        batch.code.toLowerCase().includes(q) ||
        (batch.courses?.name ?? '').toLowerCase().includes(q) ||
        (batch.courses?.code ?? '').toLowerCase().includes(q) ||
        (batch.room ?? '').toLowerCase().includes(q) ||
        (batch.timing ?? '').toLowerCase().includes(q)
      )
    })
  }, [batches, searchQuery, statusFilter])

  const stats = useMemo(() => {
    return batches.reduce(
      (acc, b) => {
        acc.total += 1
        if (b.status === 'upcoming') acc.upcoming += 1
        else if (b.status === 'in-progress') acc.inProgress += 1
        else if (b.status === 'completed') acc.completed += 1
        acc.capacity += Number(b.max_capacity) || 0
        return acc
      },
      { total: 0, upcoming: 0, inProgress: 0, completed: 0, capacity: 0 }
    )
  }, [batches])

  function validateBatchForm(form: BatchFormValues): {
    error?: string
    payload?: {
      name: string
      code: string
      course_id: string
      timing: string | null
      room: string | null
      max_capacity: number
      start_date: string | null
      end_date: string | null
      status: BatchStatus
    }
  } {
    const trimmedName = form.name.trim()
    if (!trimmedName) return { error: 'Batch name is required.' }

    const trimmedCode = form.code.trim()
    if (!trimmedCode) return { error: 'Batch code is required.' }

    if (!form.courseId) {
      return { error: 'Please select a course for this batch.' }
    }

    const parsedCapacity = Number(form.maxCapacity)
    if (!Number.isInteger(parsedCapacity) || parsedCapacity <= 0) {
      return { error: 'Max capacity must be a positive whole number.' }
    }

    const startDate = form.startDate.trim() || null
    const endDate = form.endDate.trim() || null
    if (startDate && endDate && endDate < startDate) {
      return { error: 'End date cannot be earlier than start date.' }
    }

    if (!isValidBatchStatus(form.status)) {
      return { error: 'Please select a valid batch status.' }
    }

    return {
      payload: {
        name: trimmedName,
        code: trimmedCode,
        course_id: form.courseId,
        timing: form.timing.trim() || null,
        room: form.room.trim() || null,
        max_capacity: parsedCapacity,
        start_date: startDate,
        end_date: endDate,
        status: form.status,
      },
    }
  }

  const mapBatchRow = (row: {
    id: string
    name: string
    code: string
    course_id: string
    timing: string | null
    room: string | null
    max_capacity: number
    start_date: string | null
    end_date: string | null
    status: string
    created_at: string
    courses: unknown
  }): BatchRecord => ({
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
    courses: (row.courses as { name: string; code: string | null } | null) ?? null,
  })

  const handleRefresh = async () => {
    setErrorBanner(null)
    setSuccessBanner(null)

    if (!academyId) {
      setErrorBanner('Cannot refresh batches because no academy is linked to your profile.')
      return
    }

    setIsRefreshing(true)
    try {
      const supabase = createClient()
      const [batchesRes, coursesRes] = await Promise.all([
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

      if (batchesRes.error) {
        setErrorBanner(`Failed to refresh batches: ${batchesRes.error.message}`)
        return
      }

      if (coursesRes.error) {
        setErrorBanner(`Refreshed batches, but failed to refresh courses: ${coursesRes.error.message}`)
      } else {
        setCourses(coursesRes.data || [])
      }

      const nextBatches = (batchesRes.data || []).map(mapBatchRow)
      setBatches(nextBatches)
      if (!coursesRes.error) {
        setSuccessBanner(`Synced ${nextBatches.length} batch(es) from database.`)
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setErrorBanner(`Database error while refreshing: ${message}`)
    } finally {
      setIsRefreshing(false)
    }
  }

  const openAddModal = () => {
    setAddForm(makeEmptyForm(courses))
    setAddError(null)
    setIsAddOpen(true)
  }

  const closeAddModal = () => {
    if (isSavingAdd) return
    setIsAddOpen(false)
    setAddError(null)
  }

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setAddError(null)
    setSuccessBanner(null)

    if (!academyId) {
      setAddError('Missing academy context. Cannot add batch without tenant isolation.')
      return
    }

    const { error: validationError, payload } = validateBatchForm(addForm)
    if (validationError || !payload) {
      setAddError(validationError || 'Invalid batch details.')
      return
    }

    setIsSavingAdd(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('batches')
        .insert({
          academy_id: academyId,
          ...payload,
        })
        .select(
          'id, name, code, course_id, timing, room, max_capacity, start_date, end_date, status, created_at, courses(name, code)'
        )
        .single()

      if (error) {
        if (error.code === '23505') {
          setAddError(`Batch code "${payload.code}" already exists in your academy.`)
        } else if (error.code === '23503') {
          setAddError('Selected course does not belong to your academy.')
        } else {
          setAddError(`Failed to create batch: ${error.message}`)
        }
        return
      }

      if (!data) {
        setAddError('Batch was not returned by the database after insert.')
        return
      }

      const mapped = mapBatchRow(data)
      setBatches((prev) => [mapped, ...prev])
      setSuccessBanner(`Created batch "${mapped.name}" successfully.`)
      setIsAddOpen(false)
      setAddError(null)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setAddError(`Unexpected error creating batch: ${message}`)
    } finally {
      setIsSavingAdd(false)
    }
  }

  const openEditModal = (batch: BatchRecord) => {
    setEditingBatch(batch)
    setEditForm({
      name: batch.name,
      code: batch.code,
      courseId: batch.course_id,
      timing: batch.timing ?? '',
      room: batch.room ?? '',
      maxCapacity: String(batch.max_capacity ?? 40),
      startDate: batch.start_date ?? '',
      endDate: batch.end_date ?? '',
      status: isValidBatchStatus(batch.status) ? batch.status : 'upcoming',
    })
    setEditError(null)
  }

  const closeEditModal = () => {
    if (isSavingEdit) return
    setEditingBatch(null)
    setEditError(null)
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingBatch) return

    setEditError(null)
    setSuccessBanner(null)

    if (!academyId) {
      setEditError('Missing academy context. Cannot update batch without tenant isolation.')
      return
    }

    const { error: validationError, payload } = validateBatchForm(editForm)
    if (validationError || !payload) {
      setEditError(validationError || 'Invalid batch details.')
      return
    }

    setIsSavingEdit(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('batches')
        .update(payload)
        .eq('id', editingBatch.id)
        .eq('academy_id', academyId)
        .select(
          'id, name, code, course_id, timing, room, max_capacity, start_date, end_date, status, created_at, courses(name, code)'
        )
        .maybeSingle()

      if (error) {
        if (error.code === '23505') {
          setEditError(
            `Batch code "${payload.code}" is already assigned to another batch in your academy.`
          )
        } else if (error.code === '23503') {
          setEditError('Selected course does not belong to your academy.')
        } else {
          setEditError(`Failed to update batch: ${error.message}`)
        }
        return
      }

      if (!data) {
        setEditError(
          'No batch record was updated. Confirm the batch belongs to your academy and you have permission to edit.'
        )
        return
      }

      const mapped = mapBatchRow(data)
      setBatches((prev) => prev.map((b) => (b.id === mapped.id ? mapped : b)))
      setSuccessBanner(`Updated batch "${mapped.name}" successfully.`)
      setEditingBatch(null)
      setEditError(null)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setEditError(`Unexpected error updating batch: ${message}`)
    } finally {
      setIsSavingEdit(false)
    }
  }

  const openDeleteModal = (batch: BatchRecord) => {
    setDeletingBatch(batch)
    setDeleteError(null)
  }

  const closeDeleteModal = () => {
    if (isDeleting) return
    setDeletingBatch(null)
    setDeleteError(null)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingBatch) return

    setDeleteError(null)
    setSuccessBanner(null)

    if (!academyId) {
      setDeleteError('Missing academy context. Cannot delete batch without tenant isolation.')
      return
    }

    setIsDeleting(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('batches')
        .delete()
        .eq('id', deletingBatch.id)
        .eq('academy_id', academyId)
        .select('id, name')
        .maybeSingle()

      if (error) {
        setDeleteError(`Failed to delete batch: ${error.message}`)
        return
      }

      if (!data) {
        setDeleteError(
          'Batch was not deleted. Only academy owners and admins have permission to delete batches.'
        )
        return
      }

      setBatches((prev) => prev.filter((b) => b.id !== data.id))
      setSuccessBanner(`Deleted batch "${data.name}".`)
      setDeletingBatch(null)
      setDeleteError(null)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setDeleteError(`Unexpected error deleting batch: ${message}`)
    } finally {
      setIsDeleting(false)
    }
  }

  const renderFormFields = (
    form: BatchFormValues,
    setForm: React.Dispatch<React.SetStateAction<BatchFormValues>>,
    prefix: string,
    disabled: boolean
  ) => (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <label
            htmlFor={`${prefix}-name`}
            className="block text-xs font-semibold text-slate-300 mb-1.5"
          >
            Batch Name *
          </label>
          <input
            id={`${prefix}-name`}
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            disabled={disabled}
            placeholder="e.g. Morning Physics Cohort"
            className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
          />
        </div>

        <div>
          <label
            htmlFor={`${prefix}-code`}
            className="block text-xs font-semibold text-slate-300 mb-1.5"
          >
            Batch Code *
          </label>
          <input
            id={`${prefix}-code`}
            type="text"
            required
            value={form.code}
            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
            disabled={disabled}
            placeholder="e.g. PHY-12-A"
            className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor={`${prefix}-course`}
          className="block text-xs font-semibold text-slate-300 mb-1.5"
        >
          Course *
        </label>
        {courses.length === 0 ? (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-center justify-between gap-2">
            <span>No courses found yet. Create a course first.</span>
            <Link
              href="/courses"
              className="text-amber-300 hover:text-white font-semibold underline underline-offset-2 shrink-0"
            >
              Go to Courses &rarr;
            </Link>
          </div>
        ) : (
          <select
            id={`${prefix}-course`}
            required
            value={form.courseId}
            onChange={(e) => setForm((f) => ({ ...f, courseId: e.target.value }))}
            disabled={disabled}
            className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50"
          >
            <option value="">Select a course...</option>
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.name}
                {course.code ? ` (${course.code})` : ''}
                {!course.is_active ? ' — Inactive' : ''}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor={`${prefix}-timing`}
            className="block text-xs font-semibold text-slate-300 mb-1.5"
          >
            Timing
          </label>
          <input
            id={`${prefix}-timing`}
            type="text"
            value={form.timing}
            onChange={(e) => setForm((f) => ({ ...f, timing: e.target.value }))}
            disabled={disabled}
            placeholder="e.g. Mon-Fri, 7:00 AM - 8:30 AM"
            className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
          />
        </div>

        <div>
          <label
            htmlFor={`${prefix}-room`}
            className="block text-xs font-semibold text-slate-300 mb-1.5"
          >
            Room
          </label>
          <input
            id={`${prefix}-room`}
            type="text"
            value={form.room}
            onChange={(e) => setForm((f) => ({ ...f, room: e.target.value }))}
            disabled={disabled}
            placeholder="e.g. Room 204"
            className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor={`${prefix}-capacity`}
            className="block text-xs font-semibold text-slate-300 mb-1.5"
          >
            Max Capacity *
          </label>
          <input
            id={`${prefix}-capacity`}
            type="number"
            min={1}
            step={1}
            required
            value={form.maxCapacity}
            onChange={(e) => setForm((f) => ({ ...f, maxCapacity: e.target.value }))}
            disabled={disabled}
            className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white font-mono focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
          />
        </div>

        <div>
          <label
            htmlFor={`${prefix}-status`}
            className="block text-xs font-semibold text-slate-300 mb-1.5"
          >
            Status *
          </label>
          <select
            id={`${prefix}-status`}
            value={form.status}
            onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as BatchStatus }))}
            disabled={disabled}
            className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50"
          >
            <option value="upcoming">Upcoming</option>
            <option value="in-progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor={`${prefix}-start-date`}
            className="block text-xs font-semibold text-slate-300 mb-1.5"
          >
            Start Date
          </label>
          <input
            id={`${prefix}-start-date`}
            type="date"
            value={form.startDate}
            onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
            disabled={disabled}
            className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 [color-scheme:dark]"
          />
        </div>

        <div>
          <label
            htmlFor={`${prefix}-end-date`}
            className="block text-xs font-semibold text-slate-300 mb-1.5"
          >
            End Date
          </label>
          <input
            id={`${prefix}-end-date`}
            type="date"
            value={form.endDate}
            onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
            disabled={disabled}
            className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 [color-scheme:dark]"
          />
        </div>
      </div>
    </>
  )

  return (
    <div className="min-h-screen bg-[#080d1a] text-slate-100 font-sans antialiased selection:bg-indigo-600 selection:text-white">
      <Sidebar
        activeTab="batches"
        onSelectTab={(tabId) => {
          if (tabId !== 'batches') {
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
              <span className="font-semibold text-white">Batches Schedule</span>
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
              title="Refresh from Supabase"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              onClick={openAddModal}
              disabled={!academyId}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold shadow-md shadow-indigo-600/30 transition-all hover:scale-[1.02]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Batch</span>
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {/* Heading */}
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Batches
              </h1>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-0.5 rounded-full">
                {stats.total} {stats.total === 1 ? 'Batch' : 'Batches'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Schedule cohorts, assign rooms, track capacities, and link batches to courses for{' '}
              {academyName}.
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

          {/* Summary Stats Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Total Batches</span>
                <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <CalendarDays className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">{stats.total}</p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">In Progress</span>
                <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <PlayCircle className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">{stats.inProgress}</p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Upcoming</span>
                <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <CalendarClock className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">{stats.upcoming}</p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Total Seat Capacity</span>
                <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  <CheckCheck className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">{stats.capacity}</p>
            </div>
          </div>

          {/* Search, Filter & Batches Table */}
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 sm:p-6 shadow-xl backdrop-blur">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-slate-800/80">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by batch, code, course, room, or timing..."
                  className="w-full h-10 pl-9 pr-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="batch-status-filter" className="text-xs text-slate-400 shrink-0">
                  Status:
                </label>
                <select
                  id="batch-status-filter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | BatchStatus)}
                  className="h-10 px-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="all">All Statuses</option>
                  <option value="upcoming">Upcoming</option>
                  <option value="in-progress">In Progress</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800/80 text-slate-400 font-medium">
                    <th className="pb-3 pr-3 font-semibold">Batch &amp; Course</th>
                    <th className="pb-3 pr-3 font-semibold">Schedule</th>
                    <th className="pb-3 pr-3 font-semibold hidden md:table-cell">Dates</th>
                    <th className="pb-3 pr-3 font-semibold">Capacity</th>
                    <th className="pb-3 pr-3 font-semibold">Status</th>
                    <th className="pb-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredBatches.map((batch) => (
                    <tr
                      key={batch.id}
                      className="group hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 pr-3">
                        <div className="flex items-start gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr from-indigo-700 to-indigo-500 text-white shadow-sm">
                            <CalendarDays className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-semibold text-white group-hover:text-indigo-300 transition-colors">
                                {batch.name}
                              </p>
                              <span className="font-mono text-[10px] text-indigo-300 bg-indigo-500/10 px-1.5 py-0.5 rounded border border-indigo-500/20">
                                {batch.code}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              {batch.courses?.name || 'Unlinked Course'}
                              {batch.courses?.code ? ` (${batch.courses.code})` : ''}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 pr-3">
                        <div className="space-y-0.5">
                          <p className="inline-flex items-center gap-1.5 text-slate-200">
                            <Clock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                            <span>{batch.timing || '—'}</span>
                          </p>
                          <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span>{batch.room || 'Room TBA'}</span>
                          </p>
                        </div>
                      </td>

                      <td className="py-3.5 pr-3 text-slate-400 hidden md:table-cell">
                        <div className="space-y-0.5 text-[11px]">
                          <p>
                            <span className="text-slate-500">Start:</span>{' '}
                            <span className="text-slate-300">{formatDate(batch.start_date)}</span>
                          </p>
                          <p>
                            <span className="text-slate-500">End:</span>{' '}
                            <span className="text-slate-300">{formatDate(batch.end_date)}</span>
                          </p>
                        </div>
                      </td>

                      <td className="py-3.5 pr-3">
                        <span className="inline-flex items-center gap-1.5 font-mono text-slate-200 font-semibold">
                          <Users className="h-3.5 w-3.5 text-slate-500" />
                          {batch.max_capacity}
                        </span>
                      </td>

                      <td className="py-3.5 pr-3">{getStatusBadge(batch.status)}</td>

                      <td className="py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openEditModal(batch)}
                            disabled={!academyId}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-indigo-600/20 text-slate-300 hover:text-indigo-300 border border-slate-700/80 hover:border-indigo-500/40 text-[11px] font-semibold transition-colors disabled:opacity-50"
                            title={`Edit ${batch.name}`}
                          >
                            <Pencil className="h-3 w-3" />
                            <span className="hidden sm:inline">Edit</span>
                          </button>

                          {isAdmin && (
                            <button
                              onClick={() => openDeleteModal(batch)}
                              disabled={!academyId}
                              className="inline-flex items-center justify-center p-1.5 rounded-lg bg-slate-800/80 hover:bg-rose-500/15 text-slate-400 hover:text-rose-400 border border-slate-700/80 hover:border-rose-500/30 transition-colors disabled:opacity-50"
                              title={`Delete ${batch.name}`}
                              aria-label={`Delete ${batch.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}

                  {filteredBatches.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-800/80 text-slate-500 mb-3">
                          <CalendarDays className="h-5 w-5" />
                        </div>
                        <p className="text-xs font-semibold text-slate-300">
                          {batches.length === 0
                            ? 'No batches found in your academy database.'
                            : 'No batches match your current search or filter.'}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-1">
                          {batches.length === 0
                            ? academyId
                              ? courses.length === 0
                                ? 'Create a course on the Courses page first, then schedule your first batch.'
                                : 'Click "Add Batch" to schedule your first live cohort.'
                              : 'Link an academy to your profile to start managing batches.'
                            : 'Try clearing the search query or selecting a different status.'}
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>

        {/* Footer */}
        <footer className="mt-auto border-t border-slate-800/80 bg-[#0b1329]/80 px-6 py-5 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-300">ClassPilot SaaS</span>
            <span>&bull;</span>
            <span>Batches Schedule</span>
          </div>
          <div className="flex items-center gap-3 text-slate-400">
            <span className="text-emerald-400 font-medium">Tenant Isolated (RLS)</span>
            <span>&bull;</span>
            <span>Supabase Live DB</span>
          </div>
        </footer>
      </div>

      {/* Add Batch Modal */}
      {isAddOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-batch-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAddModal()
          }}
        >
          <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-800 bg-[#0d1527] p-6 sm:p-8 shadow-2xl">
            <button
              onClick={closeAddModal}
              disabled={isSavingAdd}
              className="absolute top-5 right-5 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors disabled:opacity-50"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-3 mb-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30">
                <Plus className="h-5 w-5" />
              </div>
              <div>
                <h2 id="add-batch-title" className="text-lg font-bold text-white">
                  Add Batch
                </h2>
                <p className="text-xs text-slate-400">
                  Schedule a new batch cohort in {academyName}
                </p>
              </div>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-4">
              {addError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                  <p>{addError}</p>
                </div>
              )}

              {renderFormFields(addForm, setAddForm, 'add-batch', isSavingAdd)}

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={closeAddModal}
                  disabled={isSavingAdd}
                  className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 hover:bg-slate-800 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingAdd || courses.length === 0}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white shadow-md shadow-indigo-600/30 transition-all"
                >
                  {isSavingAdd && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {isSavingAdd ? 'Creating...' : 'Create Batch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Batch Modal */}
      {editingBatch && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-batch-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeEditModal()
          }}
        >
          <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-800 bg-[#0d1527] p-6 sm:p-8 shadow-2xl">
            <button
              onClick={closeEditModal}
              disabled={isSavingEdit}
              className="absolute top-5 right-5 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors disabled:opacity-50"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-3 mb-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30">
                <Pencil className="h-5 w-5" />
              </div>
              <div>
                <h2 id="edit-batch-title" className="text-lg font-bold text-white">
                  Edit Batch
                </h2>
                <p className="text-xs text-slate-400">
                  Update batch schedule and details in your academy database
                </p>
              </div>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              {editError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                  <p>{editError}</p>
                </div>
              )}

              {renderFormFields(editForm, setEditForm, 'edit-batch', isSavingEdit)}

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={closeEditModal}
                  disabled={isSavingEdit}
                  className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 hover:bg-slate-800 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white shadow-md shadow-indigo-600/30 transition-all"
                >
                  {isSavingEdit && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {isSavingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Batch Confirmation Modal */}
      {deletingBatch && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-batch-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDeleteModal()
          }}
        >
          <div className="relative w-full max-w-md rounded-3xl border border-slate-800 bg-[#0d1527] p-6 shadow-2xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400 border border-rose-500/30">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h2 id="delete-batch-title" className="text-base font-bold text-white">
                  Delete Batch
                </h2>
                <p className="text-xs text-slate-400">This action cannot be undone</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Are you sure you want to permanently delete batch{' '}
              <span className="font-semibold text-white">&quot;{deletingBatch.name}&quot;</span> (
              <span className="font-mono text-indigo-300">{deletingBatch.code}</span>)? Students
              assigned to this batch will have their primary batch cleared.
            </p>

            {deleteError && (
              <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                <p>{deleteError}</p>
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-800 pt-4">
              <button
                type="button"
                onClick={closeDeleteModal}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 hover:bg-slate-800 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-xs font-semibold text-white shadow-md shadow-rose-600/25 transition-colors"
              >
                {isDeleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {isDeleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

