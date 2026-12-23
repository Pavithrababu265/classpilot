'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  BookOpen,
  Search,
  Plus,
  Pencil,
  Trash2,
  Power,
  RefreshCw,
  ArrowLeft,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
  IndianRupee,
  Lock,
  Layers,
  AlertTriangle,
} from 'lucide-react'
import { Sidebar } from '@/components/dashboard/Sidebar'
import { createClient } from '@/utils/supabase/client'
import type { UserProfile } from '@/types/dashboard'

export interface CourseRecord {
  id: string
  name: string
  code: string | null
  description: string | null
  duration_weeks: number | null
  base_fee: number
  is_active: boolean
  created_at: string
}

interface CoursesClientProps {
  initialCourses: CourseRecord[]
  academyId: string | null
  academyName: string
  userProfile?: UserProfile
  initialError?: string | null
}

function formatINR(amount: number): string {
  const num = Number(amount)
  if (Number.isNaN(num)) return '₹0'
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}

interface CourseFormValues {
  name: string
  code: string
  description: string
  durationWeeks: string
  baseFee: string
  isActive: boolean
}

const EMPTY_FORM: CourseFormValues = {
  name: '',
  code: '',
  description: '',
  durationWeeks: '',
  baseFee: '0',
  isActive: true,
}

export function CoursesClient({
  initialCourses,
  academyId,
  academyName,
  userProfile,
  initialError = null,
}: CoursesClientProps) {
  const router = useRouter()
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  const [courses, setCourses] = useState<CourseRecord[]>(initialCourses)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  // Page-level feedback banners
  const [errorBanner, setErrorBanner] = useState<string | null>(initialError)
  const [successBanner, setSuccessBanner] = useState<string | null>(null)

  // Add Course modal state
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [addForm, setAddForm] = useState<CourseFormValues>(EMPTY_FORM)
  const [isSavingAdd, setIsSavingAdd] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)

  // Edit Course modal state
  const [editingCourse, setEditingCourse] = useState<CourseRecord | null>(null)
  const [editForm, setEditForm] = useState<CourseFormValues>(EMPTY_FORM)
  const [isSavingEdit, setIsSavingEdit] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  // Delete Course confirmation modal state
  const [deletingCourse, setDeletingCourse] = useState<CourseRecord | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const isAdmin = userProfile?.role === 'owner' || userProfile?.role === 'admin'

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (deletingCourse && !isDeleting) {
        setDeletingCourse(null)
        setDeleteError(null)
      } else if (editingCourse && !isSavingEdit) {
        setEditingCourse(null)
        setEditError(null)
      } else if (isAddOpen && !isSavingAdd) {
        setIsAddOpen(false)
        setAddError(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [deletingCourse, isDeleting, editingCourse, isSavingEdit, isAddOpen, isSavingAdd])

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return courses.filter((course) => {
      if (statusFilter === 'active' && !course.is_active) return false
      if (statusFilter === 'inactive' && course.is_active) return false
      if (!q) return true
      return (
        course.name.toLowerCase().includes(q) ||
        (course.code ?? '').toLowerCase().includes(q) ||
        (course.description ?? '').toLowerCase().includes(q)
      )
    })
  }, [courses, searchQuery, statusFilter])

  const stats = useMemo(() => {
    return courses.reduce(
      (acc, c) => {
        acc.total += 1
        if (c.is_active) acc.active += 1
        else acc.inactive += 1
        acc.feeSum += Number(c.base_fee) || 0
        return acc
      },
      { total: 0, active: 0, inactive: 0, feeSum: 0 }
    )
  }, [courses])

  const avgFee = stats.total > 0 ? stats.feeSum / stats.total : 0

  function validateCourseForm(form: CourseFormValues): {
    error?: string
    payload?: {
      name: string
      code: string | null
      description: string | null
      duration_weeks: number | null
      base_fee: number
      is_active: boolean
    }
  } {
    const trimmedName = form.name.trim()
    if (!trimmedName) {
      return { error: 'Course name is required.' }
    }

    const trimmedCode = form.code.trim() || null
    const trimmedDescription = form.description.trim() || null

    let durationWeeks: number | null = null
    if (form.durationWeeks.trim() !== '') {
      const parsedDuration = Number(form.durationWeeks)
      if (!Number.isInteger(parsedDuration) || parsedDuration <= 0) {
        return { error: 'Duration must be a positive whole number of weeks.' }
      }
      durationWeeks = parsedDuration
    }

    const baseFeeInput = form.baseFee.trim() === '' ? '0' : form.baseFee.trim()
    const parsedFee = Number(baseFeeInput)
    if (Number.isNaN(parsedFee) || parsedFee < 0) {
      return { error: 'Base fee must be a valid non-negative number.' }
    }

    return {
      payload: {
        name: trimmedName,
        code: trimmedCode,
        description: trimmedDescription,
        duration_weeks: durationWeeks,
        base_fee: Math.round(parsedFee * 100) / 100,
        is_active: form.isActive,
      },
    }
  }

  const handleRefresh = async () => {
    setErrorBanner(null)
    setSuccessBanner(null)

    if (!academyId) {
      setErrorBanner('Cannot refresh courses because no academy is linked to your profile.')
      return
    }

    setIsRefreshing(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('courses')
        .select('id, name, code, description, duration_weeks, base_fee, is_active, created_at')
        .eq('academy_id', academyId)
        .order('created_at', { ascending: false })

      if (error) {
        setErrorBanner(`Failed to refresh courses: ${error.message}`)
        return
      }

      setCourses(data || [])
      setSuccessBanner(`Synced ${(data || []).length} course(s) from database.`)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setErrorBanner(`Database error while refreshing: ${message}`)
    } finally {
      setIsRefreshing(false)
    }
  }

  const openAddModal = () => {
    setAddForm(EMPTY_FORM)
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
      setAddError('Missing academy context. Cannot add course without tenant isolation.')
      return
    }

    const { error: validationError, payload } = validateCourseForm(addForm)
    if (validationError || !payload) {
      setAddError(validationError || 'Invalid course details.')
      return
    }

    setIsSavingAdd(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('courses')
        .insert({
          academy_id: academyId,
          ...payload,
        })
        .select('id, name, code, description, duration_weeks, base_fee, is_active, created_at')
        .single()

      if (error) {
        if (error.code === '23505') {
          setAddError(
            `Course code "${payload.code}" already exists in your academy.`
          )
        } else {
          setAddError(`Failed to create course: ${error.message}`)
        }
        return
      }

      if (!data) {
        setAddError('Course was not returned by the database after insert.')
        return
      }

      setCourses((prev) => [data, ...prev])
      setSuccessBanner(`Created course "${data.name}" successfully.`)
      setIsAddOpen(false)
      setAddError(null)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setAddError(`Unexpected error creating course: ${message}`)
    } finally {
      setIsSavingAdd(false)
    }
  }

  const openEditModal = (course: CourseRecord) => {
    setEditingCourse(course)
    setEditForm({
      name: course.name,
      code: course.code ?? '',
      description: course.description ?? '',
      durationWeeks: course.duration_weeks != null ? String(course.duration_weeks) : '',
      baseFee: String(course.base_fee ?? 0),
      isActive: course.is_active,
    })
    setEditError(null)
  }

  const closeEditModal = () => {
    if (isSavingEdit) return
    setEditingCourse(null)
    setEditError(null)
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingCourse) return

    setEditError(null)
    setSuccessBanner(null)

    if (!academyId) {
      setEditError('Missing academy context. Cannot update course without tenant isolation.')
      return
    }

    const { error: validationError, payload } = validateCourseForm(editForm)
    if (validationError || !payload) {
      setEditError(validationError || 'Invalid course details.')
      return
    }

    setIsSavingEdit(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('courses')
        .update(payload)
        .eq('id', editingCourse.id)
        .eq('academy_id', academyId)
        .select('id, name, code, description, duration_weeks, base_fee, is_active, created_at')
        .maybeSingle()

      if (error) {
        if (error.code === '23505') {
          setEditError(
            `Course code "${payload.code}" is already assigned to another course in your academy.`
          )
        } else {
          setEditError(`Failed to update course: ${error.message}`)
        }
        return
      }

      if (!data) {
        setEditError(
          'No course record was updated. Confirm the course belongs to your academy and you have permission to edit.'
        )
        return
      }

      setCourses((prev) => prev.map((c) => (c.id === data.id ? data : c)))
      setSuccessBanner(`Updated course "${data.name}" successfully.`)
      setEditingCourse(null)
      setEditError(null)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setEditError(`Unexpected error updating course: ${message}`)
    } finally {
      setIsSavingEdit(false)
    }
  }

  const handleToggleActive = async (course: CourseRecord) => {
    setErrorBanner(null)
    setSuccessBanner(null)

    if (!academyId) {
      setErrorBanner('Missing academy context. Cannot update course without tenant isolation.')
      return
    }

    const nextActive = !course.is_active
    setTogglingId(course.id)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('courses')
        .update({ is_active: nextActive })
        .eq('id', course.id)
        .eq('academy_id', academyId)
        .select('id, name, code, description, duration_weeks, base_fee, is_active, created_at')
        .maybeSingle()

      if (error) {
        setErrorBanner(`Failed to update status for "${course.name}": ${error.message}`)
        return
      }

      if (!data) {
        setErrorBanner(
          `No course record was updated for "${course.name}". Please check your academy permissions.`
        )
        return
      }

      setCourses((prev) => prev.map((c) => (c.id === data.id ? data : c)))
      setSuccessBanner(
        `"${data.name}" has been marked ${data.is_active ? 'active' : 'inactive'}.`
      )
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setErrorBanner(`Unexpected error updating course status: ${message}`)
    } finally {
      setTogglingId(null)
    }
  }

  const openDeleteModal = (course: CourseRecord) => {
    setDeletingCourse(course)
    setDeleteError(null)
  }

  const closeDeleteModal = () => {
    if (isDeleting) return
    setDeletingCourse(null)
    setDeleteError(null)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingCourse) return

    setDeleteError(null)
    setSuccessBanner(null)

    if (!academyId) {
      setDeleteError('Missing academy context. Cannot delete course without tenant isolation.')
      return
    }

    setIsDeleting(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('courses')
        .delete()
        .eq('id', deletingCourse.id)
        .eq('academy_id', academyId)
        .select('id, name')
        .maybeSingle()

      if (error) {
        setDeleteError(`Failed to delete course: ${error.message}`)
        return
      }

      if (!data) {
        setDeleteError(
          'Course was not deleted. Only academy owners and admins have permission to delete courses.'
        )
        return
      }

      setCourses((prev) => prev.filter((c) => c.id !== data.id))
      setSuccessBanner(`Deleted course "${data.name}".`)
      setDeletingCourse(null)
      setDeleteError(null)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setDeleteError(`Unexpected error deleting course: ${message}`)
    } finally {
      setIsDeleting(false)
    }
  }

  const renderFormFields = (
    form: CourseFormValues,
    setForm: React.Dispatch<React.SetStateAction<CourseFormValues>>,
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
            Course Name *
          </label>
          <input
            id={`${prefix}-name`}
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            disabled={disabled}
            placeholder="e.g. Grade 12 Advanced Physics"
            className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
          />
        </div>

        <div>
          <label
            htmlFor={`${prefix}-code`}
            className="block text-xs font-semibold text-slate-300 mb-1.5"
          >
            Course Code
          </label>
          <input
            id={`${prefix}-code`}
            type="text"
            value={form.code}
            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
            disabled={disabled}
            placeholder="e.g. PHY-12"
            className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor={`${prefix}-description`}
          className="block text-xs font-semibold text-slate-300 mb-1.5"
        >
          Description
        </label>
        <textarea
          id={`${prefix}-description`}
          rows={3}
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          disabled={disabled}
          placeholder="Brief curriculum outline, target grade, or prerequisites..."
          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 resize-none"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor={`${prefix}-duration`}
            className="block text-xs font-semibold text-slate-300 mb-1.5"
          >
            Duration (weeks)
          </label>
          <input
            id={`${prefix}-duration`}
            type="number"
            min={1}
            step={1}
            value={form.durationWeeks}
            onChange={(e) => setForm((f) => ({ ...f, durationWeeks: e.target.value }))}
            disabled={disabled}
            placeholder="e.g. 24"
            className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
          />
        </div>

        <div>
          <label
            htmlFor={`${prefix}-fee`}
            className="block text-xs font-semibold text-slate-300 mb-1.5"
          >
            Base Fee (₹) *
          </label>
          <input
            id={`${prefix}-fee`}
            type="number"
            min={0}
            step="0.01"
            required
            value={form.baseFee}
            onChange={(e) => setForm((f) => ({ ...f, baseFee: e.target.value }))}
            disabled={disabled}
            placeholder="e.g. 28000"
            className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
          />
        </div>
      </div>

      <label
        htmlFor={`${prefix}-active`}
        className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-900/70 border border-slate-800 cursor-pointer select-none"
      >
        <input
          id={`${prefix}-active`}
          type="checkbox"
          checked={form.isActive}
          onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
          disabled={disabled}
          className="h-4 w-4 rounded border-slate-700 bg-slate-950 text-indigo-600 focus:ring-indigo-500"
        />
        <div>
          <p className="text-xs font-semibold text-slate-200">Active Course</p>
          <p className="text-[11px] text-slate-500">
            Inactive courses remain saved for historical records and can be reactivated anytime.
          </p>
        </div>
      </label>
    </>
  )

  return (
    <div className="min-h-screen bg-[#080d1a] text-slate-100 font-sans antialiased selection:bg-indigo-600 selection:text-white">
      <Sidebar
        activeTab="courses"
        onSelectTab={(tabId) => {
          if (tabId !== 'courses') {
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
              <span className="font-semibold text-white">Courses Catalog</span>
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
              <span>Add Course</span>
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {/* Heading */}
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Courses
              </h1>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-0.5 rounded-full">
                {stats.total} {stats.total === 1 ? 'Course' : 'Courses'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Manage curriculum offerings, course codes, durations, and base fees for {academyName}.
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
                <span className="text-xs font-medium text-slate-400">Total Courses</span>
                <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <BookOpen className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">{stats.total}</p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Active</span>
                <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <Layers className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">{stats.active}</p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Inactive</span>
                <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  <Power className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">{stats.inactive}</p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Avg. Base Fee</span>
                <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <IndianRupee className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white font-mono">
                {formatINR(Math.round(avgFee))}
              </p>
            </div>
          </div>

          {/* Search, Filter & Courses Table */}
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 sm:p-6 shadow-xl backdrop-blur">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-slate-800/80">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by course name, code, or description..."
                  className="w-full h-10 pl-9 pr-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="course-status-filter" className="text-xs text-slate-400 shrink-0">
                  Status:
                </label>
                <select
                  id="course-status-filter"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')
                  }
                  className="h-10 px-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active Only</option>
                  <option value="inactive">Inactive Only</option>
                </select>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800/80 text-slate-400 font-medium">
                    <th className="pb-3 pr-3 font-semibold">Course</th>
                    <th className="pb-3 pr-3 font-semibold">Code</th>
                    <th className="pb-3 pr-3 font-semibold hidden md:table-cell">Duration</th>
                    <th className="pb-3 pr-3 font-semibold">Base Fee</th>
                    <th className="pb-3 pr-3 font-semibold">Status</th>
                    <th className="pb-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredCourses.map((course) => (
                    <tr
                      key={course.id}
                      className="group hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 pr-3">
                        <div className="flex items-start gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr from-indigo-700 to-indigo-500 text-white shadow-sm">
                            <BookOpen className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 max-w-xs">
                            <p className="font-semibold text-white truncate group-hover:text-indigo-300 transition-colors">
                              {course.name}
                            </p>
                            <p className="text-[11px] text-slate-500 line-clamp-1">
                              {course.description || 'No description provided'}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 pr-3">
                        {course.code ? (
                          <span className="font-mono text-[11px] text-indigo-300 bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/20">
                            {course.code}
                          </span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>

                      <td className="py-3.5 pr-3 text-slate-300 hidden md:table-cell">
                        {course.duration_weeks != null ? (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-slate-500" />
                            {course.duration_weeks}{' '}
                            {course.duration_weeks === 1 ? 'week' : 'weeks'}
                          </span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>

                      <td className="py-3.5 pr-3 font-mono font-semibold text-slate-200">
                        {formatINR(course.base_fee)}
                      </td>

                      <td className="py-3.5 pr-3">
                        {course.is_active ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                            Inactive
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openEditModal(course)}
                            disabled={!academyId}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-indigo-600/20 text-slate-300 hover:text-indigo-300 border border-slate-700/80 hover:border-indigo-500/40 text-[11px] font-semibold transition-colors disabled:opacity-50"
                            title={`Edit ${course.name}`}
                          >
                            <Pencil className="h-3 w-3" />
                            <span className="hidden sm:inline">Edit</span>
                          </button>

                          <button
                            onClick={() => handleToggleActive(course)}
                            disabled={!academyId || togglingId === course.id}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                              course.is_active
                                ? 'bg-slate-800/80 hover:bg-amber-500/15 text-slate-300 hover:text-amber-300 border-slate-700/80 hover:border-amber-500/30'
                                : 'bg-slate-800/80 hover:bg-emerald-500/15 text-slate-300 hover:text-emerald-300 border-slate-700/80 hover:border-emerald-500/30'
                            }`}
                            title={
                              course.is_active
                                ? `Deactivate ${course.name}`
                                : `Activate ${course.name}`
                            }
                          >
                            {togglingId === course.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Power className="h-3 w-3" />
                            )}
                            <span className="hidden lg:inline">
                              {course.is_active ? 'Deactivate' : 'Activate'}
                            </span>
                          </button>

                          {isAdmin && (
                            <button
                              onClick={() => openDeleteModal(course)}
                              disabled={!academyId}
                              className="inline-flex items-center justify-center p-1.5 rounded-lg bg-slate-800/80 hover:bg-rose-500/15 text-slate-400 hover:text-rose-400 border border-slate-700/80 hover:border-rose-500/30 transition-colors disabled:opacity-50"
                              title={`Delete ${course.name}`}
                              aria-label={`Delete ${course.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}

                  {filteredCourses.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-800/80 text-slate-500 mb-3">
                          <BookOpen className="h-5 w-5" />
                        </div>
                        <p className="text-xs font-semibold text-slate-300">
                          {courses.length === 0
                            ? 'No courses found in your academy database.'
                            : 'No courses match your current search or filter.'}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-1">
                          {courses.length === 0
                            ? academyId
                              ? 'Click "Add Course" to create your first live course.'
                              : 'Link an academy to your profile to start managing courses.'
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
            <span>Courses Catalog</span>
          </div>
          <div className="flex items-center gap-3 text-slate-400">
            <span className="text-emerald-400 font-medium">Tenant Isolated (RLS)</span>
            <span>&bull;</span>
            <span>Supabase Live DB</span>
          </div>
        </footer>
      </div>

      {/* Add Course Modal */}
      {isAddOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-course-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAddModal()
          }}
        >
          <div className="relative w-full max-w-lg rounded-3xl border border-slate-800 bg-[#0d1527] p-6 sm:p-8 shadow-2xl">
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
                <h2 id="add-course-title" className="text-lg font-bold text-white">
                  Add Course
                </h2>
                <p className="text-xs text-slate-400">
                  Create a new course offering in {academyName}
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

              {renderFormFields(addForm, setAddForm, 'add-course', isSavingAdd)}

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
                  disabled={isSavingAdd}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white shadow-md shadow-indigo-600/30 transition-all"
                >
                  {isSavingAdd && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {isSavingAdd ? 'Creating...' : 'Create Course'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Course Modal */}
      {editingCourse && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-course-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeEditModal()
          }}
        >
          <div className="relative w-full max-w-lg rounded-3xl border border-slate-800 bg-[#0d1527] p-6 sm:p-8 shadow-2xl">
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
                <h2 id="edit-course-title" className="text-lg font-bold text-white">
                  Edit Course
                </h2>
                <p className="text-xs text-slate-400">
                  Update course details in your academy database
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

              {renderFormFields(editForm, setEditForm, 'edit-course', isSavingEdit)}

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

      {/* Delete Course Confirmation Modal */}
      {deletingCourse && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-course-title"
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
                <h2 id="delete-course-title" className="text-base font-bold text-white">
                  Delete Course
                </h2>
                <p className="text-xs text-slate-400">This action cannot be undone</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Are you sure you want to permanently delete{' '}
              <span className="font-semibold text-white">&quot;{deletingCourse.name}&quot;</span>?
              Any batches linked to this course will also be deleted automatically. Consider using{' '}
              <span className="text-amber-300 font-medium">Deactivate</span> if you want to keep
              historical records.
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

