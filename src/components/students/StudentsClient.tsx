'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Users,
  Search,
  Plus,
  Pencil,
  RefreshCw,
  ArrowLeft,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  UserCheck,
  UserMinus,
  GraduationCap,
  ShieldAlert,
  Lock,
} from 'lucide-react'
import { Sidebar } from '@/components/dashboard/Sidebar'
import { createClient } from '@/utils/supabase/client'
import type { UserProfile } from '@/types/dashboard'

export const STUDENT_STATUSES = ['active', 'inactive', 'alumni', 'suspended'] as const
export type StudentStatus = (typeof STUDENT_STATUSES)[number]

export interface StudentRecord {
  id: string
  full_name: string
  email: string | null
  admission_number: string | null
  status: string
  enrolled_at: string
}

interface StudentsClientProps {
  initialStudents: StudentRecord[]
  academyId: string | null
  academyName: string
  userProfile?: UserProfile
  initialError?: string | null
}

function isValidStatus(value: string): value is StudentStatus {
  return (STUDENT_STATUSES as readonly string[]).includes(value)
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

function formatEnrolledDate(dateStr: string): string {
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function getStatusBadge(status: string) {
  switch (status) {
    case 'active':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          Active
        </span>
      )
    case 'inactive':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          Inactive
        </span>
      )
    case 'alumni':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
          <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
          Alumni
        </span>
      )
    case 'suspended':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20">
          <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
          Suspended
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

export function StudentsClient({
  initialStudents,
  academyId,
  academyName,
  userProfile,
  initialError = null,
}: StudentsClientProps) {
  const router = useRouter()
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  const [students, setStudents] = useState<StudentRecord[]>(initialStudents)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | StudentStatus>('all')
  const [isRefreshing, setIsRefreshing] = useState(false)

  // Page-level feedback banners
  const [errorBanner, setErrorBanner] = useState<string | null>(initialError)
  const [successBanner, setSuccessBanner] = useState<string | null>(null)

  // Edit Student modal state
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null)
  const [editFullName, setEditFullName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editAdmissionNumber, setEditAdmissionNumber] = useState('')
  const [editStatus, setEditStatus] = useState<StudentStatus>('active')
  const [isSavingEdit, setIsSavingEdit] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  // Add Student modal state
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [addFullName, setAddFullName] = useState('')
  const [addEmail, setAddEmail] = useState('')
  const [addAdmissionNumber, setAddAdmissionNumber] = useState('')
  const [addStatus, setAddStatus] = useState<StudentStatus>('active')
  const [isSavingAdd, setIsSavingAdd] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingStudent && !isSavingEdit) {
          setEditingStudent(null)
          setEditError(null)
        }
        if (isAddOpen && !isSavingAdd) {
          setIsAddOpen(false)
          setAddError(null)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [editingStudent, isSavingEdit, isAddOpen, isSavingAdd])

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return students.filter((student) => {
      const matchesStatus = statusFilter === 'all' || student.status === statusFilter
      if (!matchesStatus) return false
      if (!q) return true
      return (
        student.full_name.toLowerCase().includes(q) ||
        (student.email ?? '').toLowerCase().includes(q) ||
        (student.admission_number ?? '').toLowerCase().includes(q)
      )
    })
  }, [students, searchQuery, statusFilter])

  const stats = useMemo(() => {
    return students.reduce(
      (acc, s) => {
        acc.total += 1
        if (s.status === 'active') acc.active += 1
        else if (s.status === 'inactive') acc.inactive += 1
        else if (s.status === 'alumni') acc.alumni += 1
        else if (s.status === 'suspended') acc.suspended += 1
        return acc
      },
      { total: 0, active: 0, inactive: 0, alumni: 0, suspended: 0 }
    )
  }, [students])

  const handleRefresh = async () => {
    setErrorBanner(null)
    setSuccessBanner(null)

    if (!academyId) {
      setErrorBanner(
        'Cannot refresh students because no academy is linked to your profile.'
      )
      return
    }

    setIsRefreshing(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('students')
        .select('id, full_name, email, admission_number, status, enrolled_at')
        .eq('academy_id', academyId)
        .order('created_at', { ascending: false })

      if (error) {
        setErrorBanner(`Failed to refresh students: ${error.message}`)
        return
      }

      setStudents(data || [])
      setSuccessBanner(`Synced ${(data || []).length} student record(s) from database.`)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setErrorBanner(`Database error while refreshing: ${message}`)
    } finally {
      setIsRefreshing(false)
    }
  }

  const openEditModal = (student: StudentRecord) => {
    setEditingStudent(student)
    setEditFullName(student.full_name)
    setEditEmail(student.email ?? '')
    setEditAdmissionNumber(student.admission_number ?? '')
    setEditStatus(isValidStatus(student.status) ? student.status : 'active')
    setEditError(null)
  }

  const closeEditModal = () => {
    if (isSavingEdit) return
    setEditingStudent(null)
    setEditError(null)
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingStudent) return

    setEditError(null)
    setSuccessBanner(null)

    if (!academyId) {
      setEditError('Missing academy context. Cannot update student without tenant isolation.')
      return
    }

    const trimmedName = editFullName.trim()
    const trimmedEmail = editEmail.trim() || null
    const trimmedAdmissionNumber = editAdmissionNumber.trim() || null

    if (!trimmedName) {
      setEditError('Full name is required.')
      return
    }

    if (!isValidStatus(editStatus)) {
      setEditError('Please select a valid student status.')
      return
    }

    setIsSavingEdit(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('students')
        .update({
          full_name: trimmedName,
          email: trimmedEmail,
          admission_number: trimmedAdmissionNumber,
          status: editStatus,
        })
        .eq('id', editingStudent.id)
        .eq('academy_id', academyId)
        .select('id, full_name, email, admission_number, status, enrolled_at')
        .maybeSingle()

      if (error) {
        if (error.code === '23505') {
          setEditError(
            `Admission number "${trimmedAdmissionNumber}" is already assigned to another student in your academy.`
          )
        } else {
          setEditError(`Failed to update student: ${error.message}`)
        }
        return
      }

      if (!data) {
        setEditError(
          'No student record was updated. Confirm the student belongs to your academy and that your account has permission to edit.'
        )
        return
      }

      setStudents((prev) => prev.map((s) => (s.id === data.id ? data : s)))
      setSuccessBanner(`Updated "${data.full_name}" successfully.`)
      setEditingStudent(null)
      setEditError(null)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setEditError(`Unexpected error updating student: ${message}`)
    } finally {
      setIsSavingEdit(false)
    }
  }

  const openAddModal = () => {
    setAddFullName('')
    setAddEmail('')
    setAddAdmissionNumber('')
    setAddStatus('active')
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
      setAddError('Missing academy context. Cannot add student without tenant isolation.')
      return
    }

    const trimmedName = addFullName.trim()
    const trimmedEmail = addEmail.trim() || null
    const trimmedAdmissionNumber = addAdmissionNumber.trim() || null

    if (!trimmedName) {
      setAddError('Full name is required.')
      return
    }

    setIsSavingAdd(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('students')
        .insert({
          academy_id: academyId,
          full_name: trimmedName,
          email: trimmedEmail,
          admission_number: trimmedAdmissionNumber,
          status: addStatus,
        })
        .select('id, full_name, email, admission_number, status, enrolled_at')
        .single()

      if (error) {
        if (error.code === '23505') {
          setAddError(
            `Admission number "${trimmedAdmissionNumber}" is already assigned to another student in your academy.`
          )
        } else {
          setAddError(`Failed to add student: ${error.message}`)
        }
        return
      }

      if (!data) {
        setAddError('Student was not returned by the database after insert.')
        return
      }

      setStudents((prev) => [data, ...prev])
      setSuccessBanner(`Added "${data.full_name}" to ${academyName}.`)
      setIsAddOpen(false)
      setAddError(null)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setAddError(`Unexpected error adding student: ${message}`)
    } finally {
      setIsSavingAdd(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#080d1a] text-slate-100 font-sans antialiased selection:bg-indigo-600 selection:text-white">
      <Sidebar
        activeTab="students"
        onSelectTab={(tabId) => {
          if (tabId !== 'students') {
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
              <span className="font-semibold text-white">Students Directory</span>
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
              <span>Add Student</span>
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {/* Heading */}
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Students
              </h1>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-0.5 rounded-full">
                {stats.total} {stats.total === 1 ? 'Record' : 'Records'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Live student directory for {academyName}. All reads and updates are scoped to your academy tenant.
            </p>
          </div>

          {/* Real Error Feedback Banner */}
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

          {/* Real Success Feedback Banner */}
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
              <p className="mt-2 text-2xl font-extrabold text-white">{stats.total}</p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Active</span>
                <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <UserCheck className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">{stats.active}</p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Inactive / Alumni</span>
                <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  <GraduationCap className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">
                {stats.inactive + stats.alumni}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Suspended</span>
                <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20">
                  <ShieldAlert className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">{stats.suspended}</p>
            </div>
          </div>

          {/* Search & Status Filters + Table Card */}
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 sm:p-6 shadow-xl backdrop-blur">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-slate-800/80">
              {/* Search */}
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by name, email, or admission number..."
                  className="w-full h-10 pl-9 pr-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-2">
                <label htmlFor="status-filter" className="text-xs text-slate-400 shrink-0">
                  Status:
                </label>
                <select
                  id="status-filter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | StudentStatus)}
                  className="h-10 px-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="alumni">Alumni</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
            </div>

            {/* Students Table */}
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800/80 text-slate-400 font-medium">
                    <th className="pb-3 pr-3 font-semibold">Student</th>
                    <th className="pb-3 pr-3 font-semibold">Admission No.</th>
                    <th className="pb-3 pr-3 font-semibold">Status</th>
                    <th className="pb-3 pr-3 font-semibold hidden md:table-cell">Enrolled Date</th>
                    <th className="pb-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredStudents.map((student) => (
                    <tr
                      key={student.id}
                      className="group hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 pr-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr from-indigo-700 to-indigo-500 font-bold text-white text-[11px] shadow-sm">
                            {getInitials(student.full_name)}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-white truncate group-hover:text-indigo-300 transition-colors">
                              {student.full_name}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {student.email || 'No email provided'}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 pr-3">
                        {student.admission_number ? (
                          <span className="font-mono text-[11px] text-indigo-300 bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/20">
                            {student.admission_number}
                          </span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>

                      <td className="py-3.5 pr-3">{getStatusBadge(student.status)}</td>

                      <td className="py-3.5 pr-3 text-slate-400 hidden md:table-cell">
                        {formatEnrolledDate(student.enrolled_at)}
                      </td>

                      <td className="py-3.5 text-right">
                        <button
                          onClick={() => openEditModal(student)}
                          disabled={!academyId}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-indigo-600/20 text-slate-300 hover:text-indigo-300 border border-slate-700/80 hover:border-indigo-500/40 text-[11px] font-semibold transition-colors disabled:opacity-50"
                          title={`Edit ${student.full_name}`}
                        >
                          <Pencil className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                      </td>
                    </tr>
                  ))}

                  {filteredStudents.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-12 text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-800/80 text-slate-500 mb-3">
                          <UserMinus className="h-5 w-5" />
                        </div>
                        <p className="text-xs font-semibold text-slate-300">
                          {students.length === 0
                            ? 'No students found in your academy database.'
                            : 'No students match your current search or filter.'}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-1">
                          {students.length === 0
                            ? academyId
                              ? 'Click "Add Student" to register your first live student record.'
                              : 'Link an academy to your profile to start managing students.'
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
            <span>Students Directory</span>
          </div>
          <div className="flex items-center gap-3 text-slate-400">
            <span className="text-emerald-400 font-medium">Tenant Isolated (RLS)</span>
            <span>&bull;</span>
            <span>Supabase Live DB</span>
          </div>
        </footer>
      </div>

      {/* Edit Student Modal */}
      {editingStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-student-title"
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
                <h2 id="edit-student-title" className="text-lg font-bold text-white">
                  Edit Student
                </h2>
                <p className="text-xs text-slate-400">
                  Update student details in your academy database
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

              <div>
                <label
                  htmlFor="edit-full-name"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Full Name *
                </label>
                <input
                  id="edit-full-name"
                  type="text"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  disabled={isSavingEdit}
                  placeholder="e.g. Priyanshu Sharma"
                  className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-email"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Email Address
                </label>
                <input
                  id="edit-email"
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  disabled={isSavingEdit}
                  placeholder="e.g. student@example.com"
                  className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="edit-admission-number"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Admission Number
                  </label>
                  <input
                    id="edit-admission-number"
                    type="text"
                    value={editAdmissionNumber}
                    onChange={(e) => setEditAdmissionNumber(e.target.value)}
                    disabled={isSavingEdit}
                    placeholder="e.g. ADM-1001"
                    className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-status"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Status *
                  </label>
                  <select
                    id="edit-status"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as StudentStatus)}
                    disabled={isSavingEdit}
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="alumni">Alumni</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
              </div>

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

      {/* Add Student Modal */}
      {isAddOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-student-title"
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
                <h2 id="add-student-title" className="text-lg font-bold text-white">
                  Add Student
                </h2>
                <p className="text-xs text-slate-400">
                  Register a new student in {academyName}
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

              <div>
                <label
                  htmlFor="add-full-name"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Full Name *
                </label>
                <input
                  id="add-full-name"
                  type="text"
                  required
                  value={addFullName}
                  onChange={(e) => setAddFullName(e.target.value)}
                  disabled={isSavingAdd}
                  placeholder="e.g. Ananya Iyer"
                  className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
                />
              </div>

              <div>
                <label
                  htmlFor="add-email"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Email Address
                </label>
                <input
                  id="add-email"
                  type="email"
                  value={addEmail}
                  onChange={(e) => setAddEmail(e.target.value)}
                  disabled={isSavingAdd}
                  placeholder="e.g. ananya@example.com"
                  className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="add-admission-number"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Admission Number
                  </label>
                  <input
                    id="add-admission-number"
                    type="text"
                    value={addAdmissionNumber}
                    onChange={(e) => setAddAdmissionNumber(e.target.value)}
                    disabled={isSavingAdd}
                    placeholder="e.g. ADM-1002"
                    className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
                  />
                </div>

                <div>
                  <label
                    htmlFor="add-status"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Status *
                  </label>
                  <select
                    id="add-status"
                    value={addStatus}
                    onChange={(e) => setAddStatus(e.target.value as StudentStatus)}
                    disabled={isSavingAdd}
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="alumni">Alumni</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
              </div>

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
                  {isSavingAdd ? 'Adding...' : 'Add Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

