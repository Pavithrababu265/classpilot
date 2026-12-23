'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  GraduationCap,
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
  UserCheck,
  UserMinus,
  Phone,
  Mail,
  Sparkles,
  Lock,
  AlertTriangle,
} from 'lucide-react'
import { Sidebar } from '@/components/dashboard/Sidebar'
import { createClient } from '@/utils/supabase/client'
import type { UserProfile } from '@/types/dashboard'

export const TRAINER_STATUSES = ['active', 'inactive'] as const
export type TrainerStatus = (typeof TRAINER_STATUSES)[number]

export interface TrainerRecord {
  id: string
  full_name: string
  email: string | null
  phone: string | null
  specialization: string | null
  status: string
  created_at: string
}

interface TrainersClientProps {
  initialTrainers: TrainerRecord[]
  academyId: string | null
  academyName: string
  userProfile?: UserProfile
  initialError?: string | null
}

interface TrainerFormValues {
  fullName: string
  email: string
  phone: string
  specialization: string
  status: TrainerStatus
}

const EMPTY_FORM: TrainerFormValues = {
  fullName: '',
  email: '',
  phone: '',
  specialization: '',
  status: 'active',
}

function isValidTrainerStatus(value: string): value is TrainerStatus {
  return (TRAINER_STATUSES as readonly string[]).includes(value)
}

function isMissingTrainersTableError(code?: string, message?: string): boolean {
  if (code === '42P01' || code === 'PGRST205') return true
  const msg = (message || '').toLowerCase()
  return msg.includes('trainers') && (msg.includes('does not exist') || msg.includes('schema cache'))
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
      .toUpperCase() || 'TR'
  )
}

function getStatusBadge(status: string) {
  if (status === 'active') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        Active
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
      Inactive
    </span>
  )
}

export function TrainersClient({
  initialTrainers,
  academyId,
  academyName,
  userProfile,
  initialError = null,
}: TrainersClientProps) {
  const router = useRouter()
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  const [trainers, setTrainers] = useState<TrainerRecord[]>(initialTrainers)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | TrainerStatus>('all')
  const [isRefreshing, setIsRefreshing] = useState(false)

  const [errorBanner, setErrorBanner] = useState<string | null>(initialError)
  const [successBanner, setSuccessBanner] = useState<string | null>(null)

  // Add Trainer modal state
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [addForm, setAddForm] = useState<TrainerFormValues>(EMPTY_FORM)
  const [isSavingAdd, setIsSavingAdd] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)

  // Edit Trainer modal state
  const [editingTrainer, setEditingTrainer] = useState<TrainerRecord | null>(null)
  const [editForm, setEditForm] = useState<TrainerFormValues>(EMPTY_FORM)
  const [isSavingEdit, setIsSavingEdit] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  // Delete Trainer confirmation modal state
  const [deletingTrainer, setDeletingTrainer] = useState<TrainerRecord | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const isAdmin = userProfile?.role === 'owner' || userProfile?.role === 'admin'

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (deletingTrainer && !isDeleting) {
        setDeletingTrainer(null)
        setDeleteError(null)
      } else if (editingTrainer && !isSavingEdit) {
        setEditingTrainer(null)
        setEditError(null)
      } else if (isAddOpen && !isSavingAdd) {
        setIsAddOpen(false)
        setAddError(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [deletingTrainer, isDeleting, editingTrainer, isSavingEdit, isAddOpen, isSavingAdd])

  const filteredTrainers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return trainers.filter((trainer) => {
      if (statusFilter !== 'all' && trainer.status !== statusFilter) return false
      if (!q) return true
      return (
        trainer.full_name.toLowerCase().includes(q) ||
        (trainer.specialization ?? '').toLowerCase().includes(q) ||
        (trainer.email ?? '').toLowerCase().includes(q) ||
        (trainer.phone ?? '').toLowerCase().includes(q)
      )
    })
  }, [trainers, searchQuery, statusFilter])

  const stats = useMemo(() => {
    const specializations = new Set<string>()
    let active = 0
    let inactive = 0

    for (const t of trainers) {
      if (t.status === 'active') active += 1
      else inactive += 1
      if (t.specialization?.trim()) {
        specializations.add(t.specialization.trim().toLowerCase())
      }
    }

    return {
      total: trainers.length,
      active,
      inactive,
      specializations: specializations.size,
    }
  }, [trainers])

  function validateTrainerForm(form: TrainerFormValues): {
    error?: string
    payload?: {
      full_name: string
      email: string | null
      phone: string | null
      specialization: string | null
      status: TrainerStatus
    }
  } {
    const fullName = form.fullName.trim()
    if (!fullName) {
      return { error: 'Full name is required.' }
    }

    if (!isValidTrainerStatus(form.status)) {
      return { error: 'Please select a valid trainer status.' }
    }

    return {
      payload: {
        full_name: fullName,
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        specialization: form.specialization.trim() || null,
        status: form.status,
      },
    }
  }

  const handleRefresh = async () => {
    setErrorBanner(null)
    setSuccessBanner(null)

    if (!academyId) {
      setErrorBanner('Cannot refresh trainers because no academy is linked to your profile.')
      return
    }

    setIsRefreshing(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('trainers')
        .select('id, full_name, email, phone, specialization, status, created_at')
        .eq('academy_id', academyId)
        .order('created_at', { ascending: false })

      if (error) {
        if (isMissingTrainersTableError(error.code, error.message)) {
          setErrorBanner(
            'The "trainers" table does not exist in Supabase yet. Run supabase/migrations/20261223170000_add_trainers_table.sql in your Supabase SQL Editor first.'
          )
        } else {
          setErrorBanner(`Failed to refresh trainers: ${error.message}`)
        }
        return
      }

      setTrainers(data || [])
      setSuccessBanner(`Synced ${(data || []).length} trainer record(s) from database.`)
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
      setAddError('Missing academy context. Cannot add trainer without tenant isolation.')
      return
    }

    const { error: validationError, payload } = validateTrainerForm(addForm)
    if (validationError || !payload) {
      setAddError(validationError || 'Invalid trainer details.')
      return
    }

    setIsSavingAdd(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('trainers')
        .insert({
          academy_id: academyId,
          ...payload,
        })
        .select('id, full_name, email, phone, specialization, status, created_at')
        .single()

      if (error) {
        if (isMissingTrainersTableError(error.code, error.message)) {
          setAddError(
            'The "trainers" table does not exist in Supabase yet. Run supabase/migrations/20261223170000_add_trainers_table.sql first.'
          )
        } else {
          setAddError(`Failed to add trainer: ${error.message}`)
        }
        return
      }

      if (!data) {
        setAddError('Trainer record was not returned by the database after insert.')
        return
      }

      setTrainers((prev) => [data, ...prev])
      setSuccessBanner(`Added trainer "${data.full_name}" successfully.`)
      setIsAddOpen(false)
      setAddError(null)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setAddError(`Unexpected error adding trainer: ${message}`)
    } finally {
      setIsSavingAdd(false)
    }
  }

  const openEditModal = (trainer: TrainerRecord) => {
    setEditingTrainer(trainer)
    setEditForm({
      fullName: trainer.full_name,
      email: trainer.email ?? '',
      phone: trainer.phone ?? '',
      specialization: trainer.specialization ?? '',
      status: isValidTrainerStatus(trainer.status) ? trainer.status : 'active',
    })
    setEditError(null)
  }

  const closeEditModal = () => {
    if (isSavingEdit) return
    setEditingTrainer(null)
    setEditError(null)
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingTrainer) return

    setEditError(null)
    setSuccessBanner(null)

    if (!academyId) {
      setEditError('Missing academy context. Cannot update trainer without tenant isolation.')
      return
    }

    const { error: validationError, payload } = validateTrainerForm(editForm)
    if (validationError || !payload) {
      setEditError(validationError || 'Invalid trainer details.')
      return
    }

    setIsSavingEdit(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('trainers')
        .update(payload)
        .eq('id', editingTrainer.id)
        .eq('academy_id', academyId)
        .select('id, full_name, email, phone, specialization, status, created_at')
        .maybeSingle()

      if (error) {
        setEditError(`Failed to update trainer: ${error.message}`)
        return
      }

      if (!data) {
        setEditError(
          'No trainer record was updated. Confirm the trainer belongs to your academy and you have permission to edit.'
        )
        return
      }

      setTrainers((prev) => prev.map((t) => (t.id === data.id ? data : t)))
      setSuccessBanner(`Updated trainer "${data.full_name}" successfully.`)
      setEditingTrainer(null)
      setEditError(null)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setEditError(`Unexpected error updating trainer: ${message}`)
    } finally {
      setIsSavingEdit(false)
    }
  }

  const openDeleteModal = (trainer: TrainerRecord) => {
    setDeletingTrainer(trainer)
    setDeleteError(null)
  }

  const closeDeleteModal = () => {
    if (isDeleting) return
    setDeletingTrainer(null)
    setDeleteError(null)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingTrainer) return

    setDeleteError(null)
    setSuccessBanner(null)

    if (!academyId) {
      setDeleteError('Missing academy context. Cannot delete trainer without tenant isolation.')
      return
    }

    setIsDeleting(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('trainers')
        .delete()
        .eq('id', deletingTrainer.id)
        .eq('academy_id', academyId)
        .select('id, full_name')
        .maybeSingle()

      if (error) {
        setDeleteError(`Failed to delete trainer: ${error.message}`)
        return
      }

      if (!data) {
        setDeleteError(
          'Trainer was not deleted. Only academy owners and admins have permission to delete trainers.'
        )
        return
      }

      setTrainers((prev) => prev.filter((t) => t.id !== data.id))
      setSuccessBanner(`Deleted trainer "${data.full_name}".`)
      setDeletingTrainer(null)
      setDeleteError(null)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setDeleteError(`Unexpected error deleting trainer: ${message}`)
    } finally {
      setIsDeleting(false)
    }
  }

  const renderFormFields = (
    form: TrainerFormValues,
    setForm: React.Dispatch<React.SetStateAction<TrainerFormValues>>,
    prefix: string,
    disabled: boolean
  ) => (
    <>
      <div>
        <label
          htmlFor={`${prefix}-full-name`}
          className="block text-xs font-semibold text-slate-300 mb-1.5"
        >
          Full Name *
        </label>
        <input
          id={`${prefix}-full-name`}
          type="text"
          required
          value={form.fullName}
          onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
          disabled={disabled}
          placeholder="e.g. Dr. Karthik Subramanian"
          className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor={`${prefix}-email`}
            className="block text-xs font-semibold text-slate-300 mb-1.5"
          >
            Email Address
          </label>
          <input
            id={`${prefix}-email`}
            type="email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            disabled={disabled}
            placeholder="e.g. karthik@academy.com"
            className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
          />
        </div>

        <div>
          <label
            htmlFor={`${prefix}-phone`}
            className="block text-xs font-semibold text-slate-300 mb-1.5"
          >
            Phone Number
          </label>
          <input
            id={`${prefix}-phone`}
            type="tel"
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            disabled={disabled}
            placeholder="e.g. +91 98765 43210"
            className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor={`${prefix}-specialization`}
            className="block text-xs font-semibold text-slate-300 mb-1.5"
          >
            Specialization
          </label>
          <input
            id={`${prefix}-specialization`}
            type="text"
            value={form.specialization}
            onChange={(e) => setForm((f) => ({ ...f, specialization: e.target.value }))}
            disabled={disabled}
            placeholder="e.g. Physics & Mechanics"
            className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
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
            onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as TrainerStatus }))}
            disabled={disabled}
            className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50"
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>
    </>
  )

  return (
    <div className="min-h-screen bg-[#080d1a] text-slate-100 font-sans antialiased selection:bg-indigo-600 selection:text-white">
      <Sidebar
        activeTab="trainers"
        onSelectTab={(tabId) => {
          if (tabId !== 'trainers') {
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
              <span className="font-semibold text-white">Trainers Directory</span>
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
              <span>Add Trainer</span>
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {/* Heading */}
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Trainers
              </h1>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-0.5 rounded-full">
                {stats.total} {stats.total === 1 ? 'Member' : 'Members'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Manage faculty trainers, subject specializations, and contact details for{' '}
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
                <span className="text-xs font-medium text-slate-400">Total Trainers</span>
                <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <GraduationCap className="h-4 w-4" />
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
                <span className="text-xs font-medium text-slate-400">Inactive</span>
                <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  <UserMinus className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">{stats.inactive}</p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Specializations</span>
                <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <Sparkles className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">{stats.specializations}</p>
            </div>
          </div>

          {/* Search, Filter & Trainers Table */}
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 sm:p-6 shadow-xl backdrop-blur">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-slate-800/80">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by name, specialization, email, or phone..."
                  className="w-full h-10 pl-9 pr-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="trainer-status-filter" className="text-xs text-slate-400 shrink-0">
                  Status:
                </label>
                <select
                  id="trainer-status-filter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | TrainerStatus)}
                  className="h-10 px-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800/80 text-slate-400 font-medium">
                    <th className="pb-3 pr-3 font-semibold">Trainer</th>
                    <th className="pb-3 pr-3 font-semibold">Specialization</th>
                    <th className="pb-3 pr-3 font-semibold hidden md:table-cell">Contact</th>
                    <th className="pb-3 pr-3 font-semibold">Status</th>
                    <th className="pb-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredTrainers.map((trainer) => (
                    <tr
                      key={trainer.id}
                      className="group hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 pr-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr from-indigo-700 to-indigo-500 font-bold text-white text-[11px] shadow-sm">
                            {getInitials(trainer.full_name)}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-white truncate group-hover:text-indigo-300 transition-colors">
                              {trainer.full_name}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate md:hidden">
                              {trainer.email || trainer.phone || 'No contact provided'}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 pr-3">
                        {trainer.specialization ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 text-[11px] font-medium">
                            {trainer.specialization}
                          </span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>

                      <td className="py-3.5 pr-3 hidden md:table-cell">
                        <div className="space-y-0.5 text-[11px] text-slate-300">
                          <p className="flex items-center gap-1.5">
                            <Mail className="h-3 w-3 text-slate-500 shrink-0" />
                            <span className="truncate">{trainer.email || '—'}</span>
                          </p>
                          <p className="flex items-center gap-1.5 text-slate-400">
                            <Phone className="h-3 w-3 text-slate-500 shrink-0" />
                            <span>{trainer.phone || '—'}</span>
                          </p>
                        </div>
                      </td>

                      <td className="py-3.5 pr-3">{getStatusBadge(trainer.status)}</td>

                      <td className="py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openEditModal(trainer)}
                            disabled={!academyId}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-indigo-600/20 text-slate-300 hover:text-indigo-300 border border-slate-700/80 hover:border-indigo-500/40 text-[11px] font-semibold transition-colors disabled:opacity-50"
                            title={`Edit ${trainer.full_name}`}
                          >
                            <Pencil className="h-3 w-3" />
                            <span className="hidden sm:inline">Edit</span>
                          </button>

                          {isAdmin && (
                            <button
                              onClick={() => openDeleteModal(trainer)}
                              disabled={!academyId}
                              className="inline-flex items-center justify-center p-1.5 rounded-lg bg-slate-800/80 hover:bg-rose-500/15 text-slate-400 hover:text-rose-400 border border-slate-700/80 hover:border-rose-500/30 transition-colors disabled:opacity-50"
                              title={`Delete ${trainer.full_name}`}
                              aria-label={`Delete ${trainer.full_name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}

                  {filteredTrainers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-12 text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-800/80 text-slate-500 mb-3">
                          <GraduationCap className="h-5 w-5" />
                        </div>
                        <p className="text-xs font-semibold text-slate-300">
                          {trainers.length === 0
                            ? 'No trainers found in your academy database.'
                            : 'No trainers match your current search or filter.'}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-1">
                          {trainers.length === 0
                            ? academyId
                              ? 'Click "Add Trainer" to register your first faculty member.'
                              : 'Link an academy to your profile to start managing trainers.'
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
            <span>Trainers Directory</span>
          </div>
          <div className="flex items-center gap-3 text-slate-400">
            <span className="text-emerald-400 font-medium">Tenant Isolated (RLS)</span>
            <span>&bull;</span>
            <span>Supabase Live DB</span>
          </div>
        </footer>
      </div>

      {/* Add Trainer Modal */}
      {isAddOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-trainer-title"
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
                <h2 id="add-trainer-title" className="text-lg font-bold text-white">
                  Add Trainer
                </h2>
                <p className="text-xs text-slate-400">
                  Register a new faculty member in {academyName}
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

              {renderFormFields(addForm, setAddForm, 'add-trainer', isSavingAdd)}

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
                  {isSavingAdd ? 'Adding...' : 'Add Trainer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Trainer Modal */}
      {editingTrainer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-trainer-title"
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
                <h2 id="edit-trainer-title" className="text-lg font-bold text-white">
                  Edit Trainer
                </h2>
                <p className="text-xs text-slate-400">
                  Update trainer profile and specialization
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

              {renderFormFields(editForm, setEditForm, 'edit-trainer', isSavingEdit)}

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

      {/* Delete Trainer Confirmation Modal */}
      {deletingTrainer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-trainer-title"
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
                <h2 id="delete-trainer-title" className="text-base font-bold text-white">
                  Delete Trainer
                </h2>
                <p className="text-xs text-slate-400">This action cannot be undone</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Are you sure you want to permanently delete{' '}
              <span className="font-semibold text-white">
                &quot;{deletingTrainer.full_name}&quot;
              </span>{' '}
              from your faculty directory?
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

