'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  CreditCard,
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
  IndianRupee,
  Wallet,
  AlertTriangle,
  CheckCircle,
  Clock,
  Lock,
  Receipt,
} from 'lucide-react'
import { Sidebar } from '@/components/dashboard/Sidebar'
import { createClient } from '@/utils/supabase/client'
import type { UserProfile } from '@/types/dashboard'

export const FEE_STATUSES = ['paid', 'partial', 'pending', 'overdue'] as const
export type FeeRecordStatus = (typeof FEE_STATUSES)[number]

const PAYMENT_METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Card', 'Cheque', 'Other'] as const

export interface FeeStudentOption {
  id: string
  full_name: string
  email: string | null
  admission_number: string | null
}

export interface FeeCourseOption {
  id: string
  name: string
  code: string | null
  base_fee: number
  is_active: boolean
}

export interface FeeRecord {
  id: string
  student_id: string
  course_id: string | null
  amount_due: number
  amount_paid: number
  due_date: string
  status: string
  payment_method: string | null
  notes: string | null
  paid_at: string | null
  created_at: string
  students: {
    full_name: string
    email: string | null
    admission_number: string | null
  } | null
  courses: {
    name: string
    code: string | null
  } | null
}

interface FeesClientProps {
  initialFees: FeeRecord[]
  students: FeeStudentOption[]
  courses: FeeCourseOption[]
  initialDate: string
  academyId: string | null
  academyName: string
  userProfile?: UserProfile
  initialError?: string | null
}

interface FeeFormValues {
  studentId: string
  courseId: string
  amountDue: string
  amountPaid: string
  dueDate: string
  status: FeeRecordStatus
  paymentMethod: string
  notes: string
}

function isValidFeeStatus(value: string): value is FeeRecordStatus {
  return (FEE_STATUSES as readonly string[]).includes(value)
}

function isMissingFeesTableError(code?: string, message?: string): boolean {
  if (code === '42P01' || code === 'PGRST205') return true
  const msg = (message || '').toLowerCase()
  return msg.includes('fees') && (msg.includes('does not exist') || msg.includes('schema cache'))
}

function formatINR(amount: number): string {
  const num = Number(amount)
  if (Number.isNaN(num)) return '₹0'
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '—'
  const parsed = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return dateStr
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function getStatusBadge(status: string) {
  switch (status) {
    case 'paid':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          <CheckCircle className="h-3 w-3" />
          Paid
        </span>
      )
    case 'partial':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
          <Clock className="h-3 w-3" />
          Partial
        </span>
      )
    case 'overdue':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30">
          <AlertTriangle className="h-3 w-3" />
          Overdue
        </span>
      )
    case 'pending':
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
          <Clock className="h-3 w-3" />
          Pending
        </span>
      )
  }
}

function mapFeeRow(row: {
  id: string
  student_id: string
  course_id: string | null
  amount_due: number
  amount_paid: number
  due_date: string
  status: string
  payment_method: string | null
  notes: string | null
  paid_at: string | null
  created_at: string
  students: unknown
  courses: unknown
}): FeeRecord {
  return {
    id: row.id,
    student_id: row.student_id,
    course_id: row.course_id,
    amount_due: Number(row.amount_due),
    amount_paid: Number(row.amount_paid),
    due_date: row.due_date,
    status: row.status,
    payment_method: row.payment_method,
    notes: row.notes,
    paid_at: row.paid_at,
    created_at: row.created_at,
    students:
      (row.students as {
        full_name: string
        email: string | null
        admission_number: string | null
      } | null) ?? null,
    courses: (row.courses as { name: string; code: string | null } | null) ?? null,
  }
}

export function FeesClient({
  initialFees,
  students: initialStudents,
  courses: initialCourses,
  initialDate,
  academyId,
  academyName,
  userProfile,
  initialError = null,
}: FeesClientProps) {
  const router = useRouter()
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  const [fees, setFees] = useState<FeeRecord[]>(initialFees)
  const [students, setStudents] = useState<FeeStudentOption[]>(initialStudents)
  const [courses, setCourses] = useState<FeeCourseOption[]>(initialCourses)

  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | FeeRecordStatus>('all')
  const [isRefreshing, setIsRefreshing] = useState(false)

  const [errorBanner, setErrorBanner] = useState<string | null>(initialError)
  const [successBanner, setSuccessBanner] = useState<string | null>(null)

  const makeEmptyForm = (studentList: FeeStudentOption[]): FeeFormValues => ({
    studentId: studentList[0]?.id ?? '',
    courseId: '',
    amountDue: '',
    amountPaid: '0',
    dueDate: initialDate,
    status: 'pending',
    paymentMethod: '',
    notes: '',
  })

  // Add Fee modal state
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [addForm, setAddForm] = useState<FeeFormValues>(() => makeEmptyForm(initialStudents))
  const [isSavingAdd, setIsSavingAdd] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)

  // Edit / Mark Paid modal state
  const [editingFee, setEditingFee] = useState<FeeRecord | null>(null)
  const [editModalTitle, setEditModalTitle] = useState('Edit Fee Record')
  const [editForm, setEditForm] = useState<FeeFormValues>(() => makeEmptyForm(initialStudents))
  const [isSavingEdit, setIsSavingEdit] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  // Delete confirmation modal state
  const [deletingFee, setDeletingFee] = useState<FeeRecord | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const isAdmin = userProfile?.role === 'owner' || userProfile?.role === 'admin'

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (deletingFee && !isDeleting) {
        setDeletingFee(null)
        setDeleteError(null)
      } else if (editingFee && !isSavingEdit) {
        setEditingFee(null)
        setEditError(null)
      } else if (isAddOpen && !isSavingAdd) {
        setIsAddOpen(false)
        setAddError(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [deletingFee, isDeleting, editingFee, isSavingEdit, isAddOpen, isSavingAdd])

  const filteredFees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return fees.filter((fee) => {
      if (statusFilter !== 'all' && fee.status !== statusFilter) return false
      if (!q) return true
      return (
        (fee.students?.full_name ?? '').toLowerCase().includes(q) ||
        (fee.students?.admission_number ?? '').toLowerCase().includes(q) ||
        (fee.courses?.name ?? '').toLowerCase().includes(q) ||
        (fee.courses?.code ?? '').toLowerCase().includes(q) ||
        (fee.payment_method ?? '').toLowerCase().includes(q)
      )
    })
  }, [fees, searchQuery, statusFilter])

  const summary = useMemo(() => {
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
        if (f.status === 'overdue' || (f.status !== 'paid' && f.due_date < initialDate)) {
          acc.overdueCount += 1
        }
        return acc
      },
      { totalDue: 0, totalCollected: 0, pendingBalance: 0, pendingCount: 0, overdueCount: 0 }
    )
  }, [fees, initialDate])

  function validateFeeForm(
    form: FeeFormValues,
    existingPaidAt: string | null = null
  ): {
    error?: string
    payload?: {
      student_id: string
      course_id: string | null
      amount_due: number
      amount_paid: number
      due_date: string
      status: FeeRecordStatus
      payment_method: string | null
      notes: string | null
      paid_at: string | null
    }
  } {
    if (!form.studentId) {
      return { error: 'Please select a student.' }
    }

    const amountDue = Number(form.amountDue)
    if (form.amountDue.trim() === '' || Number.isNaN(amountDue) || amountDue < 0) {
      return { error: 'Amount due must be a valid non-negative number.' }
    }

    const amountPaidInput = form.amountPaid.trim() === '' ? '0' : form.amountPaid.trim()
    const amountPaid = Number(amountPaidInput)
    if (Number.isNaN(amountPaid) || amountPaid < 0) {
      return { error: 'Amount paid must be a valid non-negative number.' }
    }

    if (amountPaid > amountDue) {
      return { error: 'Amount paid cannot exceed amount due.' }
    }

    if (!form.dueDate.trim()) {
      return { error: 'Due date is required.' }
    }

    if (!isValidFeeStatus(form.status)) {
      return { error: 'Please select a valid payment status.' }
    }

    const roundedDue = Math.round(amountDue * 100) / 100
    const roundedPaid = Math.round(amountPaid * 100) / 100

    const paidAt =
      form.status === 'paid'
        ? existingPaidAt || new Date().toISOString()
        : null

    return {
      payload: {
        student_id: form.studentId,
        course_id: form.courseId || null,
        amount_due: roundedDue,
        amount_paid: roundedPaid,
        due_date: form.dueDate.trim(),
        status: form.status,
        payment_method: form.paymentMethod.trim() || null,
        notes: form.notes.trim() || null,
        paid_at: paidAt,
      },
    }
  }

  const handleRefresh = async () => {
    setErrorBanner(null)
    setSuccessBanner(null)

    if (!academyId) {
      setErrorBanner('Cannot refresh fees because no academy is linked to your profile.')
      return
    }

    setIsRefreshing(true)
    try {
      const supabase = createClient()
      const [feesRes, studentsRes, coursesRes] = await Promise.all([
        supabase
          .from('fees')
          .select(
            'id, student_id, course_id, amount_due, amount_paid, due_date, status, payment_method, notes, paid_at, created_at, students(full_name, email, admission_number), courses(name, code)'
          )
          .eq('academy_id', academyId)
          .order('due_date', { ascending: true })
          .order('created_at', { ascending: false }),
        supabase
          .from('students')
          .select('id, full_name, email, admission_number')
          .eq('academy_id', academyId)
          .order('full_name', { ascending: true }),
        supabase
          .from('courses')
          .select('id, name, code, base_fee, is_active')
          .eq('academy_id', academyId)
          .order('name', { ascending: true }),
      ])

      if (feesRes.error) {
        if (isMissingFeesTableError(feesRes.error.code, feesRes.error.message)) {
          setErrorBanner(
            'The "fees" table does not exist in Supabase yet. Run supabase/migrations/20261223163000_add_fees_table.sql in your Supabase SQL Editor first.'
          )
        } else {
          setErrorBanner(`Failed to refresh fees: ${feesRes.error.message}`)
        }
        return
      }

      if (!studentsRes.error) setStudents(studentsRes.data || [])
      if (!coursesRes.error) setCourses(coursesRes.data || [])

      const nextFees = (feesRes.data || []).map(mapFeeRow)
      setFees(nextFees)
      setSuccessBanner(`Synced ${nextFees.length} fee record(s) from database.`)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setErrorBanner(`Database error while refreshing: ${message}`)
    } finally {
      setIsRefreshing(false)
    }
  }

  const openAddModal = () => {
    setAddForm(makeEmptyForm(students))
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
      setAddError('Missing academy context. Cannot create fee record without tenant isolation.')
      return
    }

    const { error: validationError, payload } = validateFeeForm(addForm)
    if (validationError || !payload) {
      setAddError(validationError || 'Invalid fee record details.')
      return
    }

    setIsSavingAdd(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('fees')
        .insert({
          academy_id: academyId,
          ...payload,
        })
        .select(
          'id, student_id, course_id, amount_due, amount_paid, due_date, status, payment_method, notes, paid_at, created_at, students(full_name, email, admission_number), courses(name, code)'
        )
        .single()

      if (error) {
        if (isMissingFeesTableError(error.code, error.message)) {
          setAddError(
            'The "fees" table does not exist in Supabase yet. Run supabase/migrations/20261223163000_add_fees_table.sql first.'
          )
        } else if (error.code === '23503') {
          setAddError('Selected student or course does not belong to your academy.')
        } else {
          setAddError(`Failed to create fee record: ${error.message}`)
        }
        return
      }

      if (!data) {
        setAddError('Fee record was not returned by the database after insert.')
        return
      }

      const mapped = mapFeeRow(data)
      setFees((prev) => [mapped, ...prev])
      setSuccessBanner(
        `Added fee record of ${formatINR(mapped.amount_due)} for ${
          mapped.students?.full_name || 'student'
        }.`
      )
      setIsAddOpen(false)
      setAddError(null)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setAddError(`Unexpected error creating fee record: ${message}`)
    } finally {
      setIsSavingAdd(false)
    }
  }

  const openEditModal = (fee: FeeRecord, markAsPaid = false) => {
    setEditingFee(fee)
    setEditModalTitle(markAsPaid ? 'Mark Fee as Paid' : 'Edit Fee Record')
    setEditForm({
      studentId: fee.student_id,
      courseId: fee.course_id ?? '',
      amountDue: String(fee.amount_due),
      amountPaid: markAsPaid ? String(fee.amount_due) : String(fee.amount_paid),
      dueDate: fee.due_date,
      status: markAsPaid
        ? 'paid'
        : isValidFeeStatus(fee.status)
        ? fee.status
        : 'pending',
      paymentMethod: fee.payment_method ?? (markAsPaid ? 'UPI' : ''),
      notes: fee.notes ?? '',
    })
    setEditError(null)
  }

  const closeEditModal = () => {
    if (isSavingEdit) return
    setEditingFee(null)
    setEditError(null)
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingFee) return

    setEditError(null)
    setSuccessBanner(null)

    if (!academyId) {
      setEditError('Missing academy context. Cannot update fee record without tenant isolation.')
      return
    }

    const { error: validationError, payload } = validateFeeForm(editForm, editingFee.paid_at)
    if (validationError || !payload) {
      setEditError(validationError || 'Invalid fee record details.')
      return
    }

    setIsSavingEdit(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('fees')
        .update(payload)
        .eq('id', editingFee.id)
        .eq('academy_id', academyId)
        .select(
          'id, student_id, course_id, amount_due, amount_paid, due_date, status, payment_method, notes, paid_at, created_at, students(full_name, email, admission_number), courses(name, code)'
        )
        .maybeSingle()

      if (error) {
        if (error.code === '23503') {
          setEditError('Selected student or course does not belong to your academy.')
        } else {
          setEditError(`Failed to update fee record: ${error.message}`)
        }
        return
      }

      if (!data) {
        setEditError(
          'No fee record was updated. Confirm the record belongs to your academy and you have permission to edit.'
        )
        return
      }

      const mapped = mapFeeRow(data)
      setFees((prev) => prev.map((f) => (f.id === mapped.id ? mapped : f)))
      setSuccessBanner(
        `Updated fee record for ${mapped.students?.full_name || 'student'} (${mapped.status}).`
      )
      setEditingFee(null)
      setEditError(null)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setEditError(`Unexpected error updating fee record: ${message}`)
    } finally {
      setIsSavingEdit(false)
    }
  }

  const openDeleteModal = (fee: FeeRecord) => {
    setDeletingFee(fee)
    setDeleteError(null)
  }

  const closeDeleteModal = () => {
    if (isDeleting) return
    setDeletingFee(null)
    setDeleteError(null)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingFee) return

    setDeleteError(null)
    setSuccessBanner(null)

    if (!academyId) {
      setDeleteError('Missing academy context. Cannot delete fee record without tenant isolation.')
      return
    }

    setIsDeleting(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('fees')
        .delete()
        .eq('id', deletingFee.id)
        .eq('academy_id', academyId)
        .select('id')
        .maybeSingle()

      if (error) {
        setDeleteError(`Failed to delete fee record: ${error.message}`)
        return
      }

      if (!data) {
        setDeleteError(
          'Fee record was not deleted. Only academy owners and admins have permission to delete fee records.'
        )
        return
      }

      setFees((prev) => prev.filter((f) => f.id !== data.id))
      setSuccessBanner(
        `Deleted fee record for ${deletingFee.students?.full_name || 'student'}.`
      )
      setDeletingFee(null)
      setDeleteError(null)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setDeleteError(`Unexpected error deleting fee record: ${message}`)
    } finally {
      setIsDeleting(false)
    }
  }

  const handleCourseSelectChange = (
    courseId: string,
    setForm: React.Dispatch<React.SetStateAction<FeeFormValues>>
  ) => {
    const selectedCourse = courses.find((c) => c.id === courseId)
    setForm((prev) => ({
      ...prev,
      courseId,
      amountDue:
        prev.amountDue.trim() === '' || Number(prev.amountDue) === 0
          ? selectedCourse
            ? String(selectedCourse.base_fee)
            : prev.amountDue
          : prev.amountDue,
    }))
  }

  const handleStatusSelectChange = (
    nextStatus: FeeRecordStatus,
    setForm: React.Dispatch<React.SetStateAction<FeeFormValues>>
  ) => {
    setForm((prev) => ({
      ...prev,
      status: nextStatus,
      amountPaid:
        nextStatus === 'paid' && prev.amountDue.trim() !== ''
          ? prev.amountDue
          : prev.amountPaid,
    }))
  }

  const renderFormFields = (
    form: FeeFormValues,
    setForm: React.Dispatch<React.SetStateAction<FeeFormValues>>,
    prefix: string,
    disabled: boolean
  ) => (
    <>
      <div>
        <label
          htmlFor={`${prefix}-student`}
          className="block text-xs font-semibold text-slate-300 mb-1.5"
        >
          Student *
        </label>
        {students.length === 0 ? (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-center justify-between gap-2">
            <span>No students found yet. Add a student first.</span>
            <Link
              href="/students"
              className="text-amber-300 hover:text-white font-semibold underline underline-offset-2 shrink-0"
            >
              Go to Students &rarr;
            </Link>
          </div>
        ) : (
          <select
            id={`${prefix}-student`}
            required
            value={form.studentId}
            onChange={(e) => setForm((f) => ({ ...f, studentId: e.target.value }))}
            disabled={disabled}
            className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50"
          >
            <option value="">Select a student...</option>
            {students.map((student) => (
              <option key={student.id} value={student.id}>
                {student.full_name}
                {student.admission_number ? ` (${student.admission_number})` : ''}
              </option>
            ))}
          </select>
        )}
      </div>

      <div>
        <label
          htmlFor={`${prefix}-course`}
          className="block text-xs font-semibold text-slate-300 mb-1.5"
        >
          Course (optional)
        </label>
        <select
          id={`${prefix}-course`}
          value={form.courseId}
          onChange={(e) => handleCourseSelectChange(e.target.value, setForm)}
          disabled={disabled}
          className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50"
        >
          <option value="">No specific course</option>
          {courses.map((course) => (
            <option key={course.id} value={course.id}>
              {course.name}
              {course.code ? ` (${course.code})` : ''} — {formatINR(course.base_fee)}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor={`${prefix}-amount-due`}
            className="block text-xs font-semibold text-slate-300 mb-1.5"
          >
            Amount Due (₹) *
          </label>
          <input
            id={`${prefix}-amount-due`}
            type="number"
            min={0}
            step="0.01"
            required
            value={form.amountDue}
            onChange={(e) => setForm((f) => ({ ...f, amountDue: e.target.value }))}
            disabled={disabled}
            placeholder="e.g. 25000"
            className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
          />
        </div>

        <div>
          <label
            htmlFor={`${prefix}-amount-paid`}
            className="block text-xs font-semibold text-slate-300 mb-1.5"
          >
            Amount Paid (₹)
          </label>
          <input
            id={`${prefix}-amount-paid`}
            type="number"
            min={0}
            step="0.01"
            value={form.amountPaid}
            onChange={(e) => setForm((f) => ({ ...f, amountPaid: e.target.value }))}
            disabled={disabled}
            placeholder="e.g. 10000"
            className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label
            htmlFor={`${prefix}-due-date`}
            className="block text-xs font-semibold text-slate-300 mb-1.5"
          >
            Due Date *
          </label>
          <input
            id={`${prefix}-due-date`}
            type="date"
            required
            value={form.dueDate}
            onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))}
            disabled={disabled}
            className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50 [color-scheme:dark]"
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
            onChange={(e) =>
              handleStatusSelectChange(e.target.value as FeeRecordStatus, setForm)
            }
            disabled={disabled}
            className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50"
          >
            <option value="pending">Pending</option>
            <option value="partial">Partial</option>
            <option value="paid">Paid</option>
            <option value="overdue">Overdue</option>
          </select>
        </div>

        <div>
          <label
            htmlFor={`${prefix}-method`}
            className="block text-xs font-semibold text-slate-300 mb-1.5"
          >
            Payment Method
          </label>
          <select
            id={`${prefix}-method`}
            value={form.paymentMethod}
            onChange={(e) => setForm((f) => ({ ...f, paymentMethod: e.target.value }))}
            disabled={disabled}
            className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50"
          >
            <option value="">Not specified</option>
            {PAYMENT_METHODS.map((method) => (
              <option key={method} value={method}>
                {method}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label
          htmlFor={`${prefix}-notes`}
          className="block text-xs font-semibold text-slate-300 mb-1.5"
        >
          Notes
        </label>
        <textarea
          id={`${prefix}-notes`}
          rows={2}
          value={form.notes}
          onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
          disabled={disabled}
          placeholder="Receipt reference, installment details, or remarks..."
          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 resize-none"
        />
      </div>
    </>
  )

  return (
    <div className="min-h-screen bg-[#080d1a] text-slate-100 font-sans antialiased selection:bg-indigo-600 selection:text-white">
      <Sidebar
        activeTab="fees"
        onSelectTab={(tabId) => {
          if (tabId !== 'fees') {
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
              <span className="font-semibold text-white">Fees &amp; Payments</span>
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
              <span>Add Fee</span>
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {/* Heading */}
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Fees &amp; Payments
              </h1>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-0.5 rounded-full">
                {fees.length} {fees.length === 1 ? 'Record' : 'Records'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Manage student fee dues, partial installments, payment methods, and overdue balances
              for {academyName}.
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

          {/* Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Total Due</span>
                <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <IndianRupee className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white font-mono">
                {formatINR(summary.totalDue)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Across {fees.length} ledger record{fees.length === 1 ? '' : 's'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Total Collected</span>
                <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <Wallet className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-emerald-400 font-mono">
                {formatINR(summary.totalCollected)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {summary.totalDue > 0
                  ? `${Math.round((summary.totalCollected / summary.totalDue) * 100)}% collected`
                  : 'No dues billed yet'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Pending / Overdue</span>
                <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20">
                  <AlertTriangle className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-rose-400 font-mono">
                {formatINR(summary.pendingBalance)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {summary.pendingCount} unpaid &bull; {summary.overdueCount} overdue
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Overdue Accounts</span>
                <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  <Receipt className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-white">{summary.overdueCount}</p>
              <p className="text-[11px] text-slate-500 mt-1">Flagged or past due date</p>
            </div>
          </div>

          {/* Search, Filter & Fees Table */}
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 sm:p-6 shadow-xl backdrop-blur">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-slate-800/80">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by student, admission no., course, or method..."
                  className="w-full h-10 pl-9 pr-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="fee-status-filter" className="text-xs text-slate-400 shrink-0">
                  Status:
                </label>
                <select
                  id="fee-status-filter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | FeeRecordStatus)}
                  className="h-10 px-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="all">All Statuses</option>
                  <option value="paid">Paid</option>
                  <option value="partial">Partial</option>
                  <option value="pending">Pending</option>
                  <option value="overdue">Overdue</option>
                </select>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800/80 text-slate-400 font-medium">
                    <th className="pb-3 pr-3 font-semibold">Student &amp; Course</th>
                    <th className="pb-3 pr-3 font-semibold">Due / Paid</th>
                    <th className="pb-3 pr-3 font-semibold hidden md:table-cell">Balance</th>
                    <th className="pb-3 pr-3 font-semibold hidden sm:table-cell">Due Date</th>
                    <th className="pb-3 pr-3 font-semibold">Status</th>
                    <th className="pb-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredFees.map((fee) => {
                    const balance = Math.max(0, Number(fee.amount_due) - Number(fee.amount_paid))
                    return (
                      <tr
                        key={fee.id}
                        className="group hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3.5 pr-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-white group-hover:text-indigo-300 transition-colors">
                              {fee.students?.full_name || 'Unknown Student'}
                            </p>
                            <div className="flex items-center gap-2 text-[11px] text-slate-400 flex-wrap mt-0.5">
                              <span>{fee.courses?.name || 'General Fee'}</span>
                              {fee.students?.admission_number && (
                                <span className="font-mono text-[10px] text-indigo-300 bg-indigo-500/10 px-1.5 py-0.5 rounded border border-indigo-500/20">
                                  {fee.students.admission_number}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 pr-3 font-mono">
                          <p className="font-semibold text-slate-200">
                            {formatINR(fee.amount_due)}
                          </p>
                          <p className="text-[11px] text-emerald-400">
                            Paid: {formatINR(fee.amount_paid)}
                          </p>
                        </td>

                        <td className="py-3.5 pr-3 font-mono font-semibold hidden md:table-cell">
                          <span className={balance > 0 ? 'text-rose-300' : 'text-slate-500'}>
                            {formatINR(balance)}
                          </span>
                        </td>

                        <td className="py-3.5 pr-3 hidden sm:table-cell">
                          <p className="text-slate-300">{formatDate(fee.due_date)}</p>
                          {fee.payment_method && (
                            <p className="text-[11px] text-slate-500">{fee.payment_method}</p>
                          )}
                        </td>

                        <td className="py-3.5 pr-3">{getStatusBadge(fee.status)}</td>

                        <td className="py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {fee.status !== 'paid' && (
                              <button
                                onClick={() => openEditModal(fee, true)}
                                disabled={!academyId}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[11px] font-semibold transition-colors disabled:opacity-50"
                                title="Mark as Paid"
                              >
                                <CheckCircle className="h-3 w-3" />
                                <span className="hidden lg:inline">Mark Paid</span>
                              </button>
                            )}

                            <button
                              onClick={() => openEditModal(fee, false)}
                              disabled={!academyId}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-indigo-600/20 text-slate-300 hover:text-indigo-300 border border-slate-700/80 hover:border-indigo-500/40 text-[11px] font-semibold transition-colors disabled:opacity-50"
                              title="Edit fee record"
                            >
                              <Pencil className="h-3 w-3" />
                              <span className="hidden sm:inline">Edit</span>
                            </button>

                            {isAdmin && (
                              <button
                                onClick={() => openDeleteModal(fee)}
                                disabled={!academyId}
                                className="inline-flex items-center justify-center p-1.5 rounded-lg bg-slate-800/80 hover:bg-rose-500/15 text-slate-400 hover:text-rose-400 border border-slate-700/80 hover:border-rose-500/30 transition-colors disabled:opacity-50"
                                title="Delete fee record"
                                aria-label="Delete fee record"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}

                  {filteredFees.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-800/80 text-slate-500 mb-3">
                          <CreditCard className="h-5 w-5" />
                        </div>
                        <p className="text-xs font-semibold text-slate-300">
                          {fees.length === 0
                            ? 'No fee records found in your academy database.'
                            : 'No fee records match your current search or filter.'}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-1">
                          {fees.length === 0
                            ? academyId
                              ? 'Click "Add Fee" to record your first student fee entry.'
                              : 'Link an academy to your profile to start managing fees.'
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
            <span>Fees &amp; Payments</span>
          </div>
          <div className="flex items-center gap-3 text-slate-400">
            <span className="text-emerald-400 font-medium">Tenant Isolated (RLS)</span>
            <span>&bull;</span>
            <span>Supabase Live DB</span>
          </div>
        </footer>
      </div>

      {/* Add Fee Modal */}
      {isAddOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-fee-title"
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
                <h2 id="add-fee-title" className="text-lg font-bold text-white">
                  Add Fee Record
                </h2>
                <p className="text-xs text-slate-400">
                  Create a fee obligation or payment entry in {academyName}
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

              {renderFormFields(addForm, setAddForm, 'add-fee', isSavingAdd)}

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
                  disabled={isSavingAdd || students.length === 0}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white shadow-md shadow-indigo-600/30 transition-all"
                >
                  {isSavingAdd && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {isSavingAdd ? 'Saving...' : 'Save Fee Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit / Mark as Paid Modal */}
      {editingFee && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-fee-title"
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
                <h2 id="edit-fee-title" className="text-lg font-bold text-white">
                  {editModalTitle}
                </h2>
                <p className="text-xs text-slate-400">
                  Update payment status, amount paid, or due date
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

              {renderFormFields(editForm, setEditForm, 'edit-fee', isSavingEdit)}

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

      {/* Delete Confirmation Modal */}
      {deletingFee && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-fee-title"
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
                <h2 id="delete-fee-title" className="text-base font-bold text-white">
                  Delete Fee Record
                </h2>
                <p className="text-xs text-slate-400">This action cannot be undone</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Are you sure you want to permanently delete the fee record of{' '}
              <span className="font-mono font-semibold text-white">
                {formatINR(deletingFee.amount_due)}
              </span>{' '}
              for{' '}
              <span className="font-semibold text-white">
                {deletingFee.students?.full_name || 'this student'}
              </span>
              ?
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

