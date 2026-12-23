'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Award,
  Plus,
  Trash2,
  RefreshCw,
  ArrowLeft,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Save,
  Search,
  Calendar,
  BookOpen,
  CalendarDays,
  Check,
  Lock,
  AlertTriangle,
  Users,
  TrendingUp,
} from 'lucide-react'
import { Sidebar } from '@/components/dashboard/Sidebar'
import { createClient } from '@/utils/supabase/client'
import type { UserProfile } from '@/types/dashboard'

export interface ExamCourseOption {
  id: string
  name: string
  code: string | null
}

export interface ExamBatchOption {
  id: string
  name: string
  code: string
  course_id: string
}

export interface ExamStudentOption {
  id: string
  full_name: string
  email: string | null
  admission_number: string | null
}

export interface ExamRecord {
  id: string
  title: string
  course_id: string | null
  batch_id: string | null
  exam_date: string
  max_marks: number
  passing_marks: number
  created_at: string
  courses: { name: string; code: string | null } | null
  batches: { name: string; code: string } | null
}

export interface ExamResultRecord {
  id: string
  exam_id: string
  student_id: string
  marks_obtained: number
  remarks: string | null
  updated_at: string
}

interface DraftResult {
  marks: string
  remarks: string
}

interface ExamsClientProps {
  initialExams: ExamRecord[]
  initialResults: ExamResultRecord[]
  courses: ExamCourseOption[]
  batches: ExamBatchOption[]
  students: ExamStudentOption[]
  initialDate: string
  academyId: string | null
  academyName: string
  userProfile?: UserProfile
  initialError?: string | null
}

function isMissingExamTableError(code?: string, message?: string): boolean {
  if (code === '42P01' || code === 'PGRST205') return true
  const msg = (message || '').toLowerCase()
  return (
    (msg.includes('exams') || msg.includes('exam_results')) &&
    (msg.includes('does not exist') || msg.includes('schema cache'))
  )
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

function buildResultMap(rows: ExamResultRecord[]): Record<string, DraftResult> {
  const map: Record<string, DraftResult> = {}
  for (const r of rows) {
    map[r.student_id] = {
      marks: String(r.marks_obtained),
      remarks: r.remarks ?? '',
    }
  }
  return map
}

function mapExamRow(row: {
  id: string
  title: string
  course_id: string | null
  batch_id: string | null
  exam_date: string
  max_marks: number
  passing_marks: number
  created_at: string
  courses: unknown
  batches: unknown
}): ExamRecord {
  return {
    id: row.id,
    title: row.title,
    course_id: row.course_id,
    batch_id: row.batch_id,
    exam_date: row.exam_date,
    max_marks: Number(row.max_marks),
    passing_marks: Number(row.passing_marks),
    created_at: row.created_at,
    courses: (row.courses as { name: string; code: string | null } | null) ?? null,
    batches: (row.batches as { name: string; code: string } | null) ?? null,
  }
}

export function ExamsClient({
  initialExams,
  initialResults,
  courses,
  batches,
  students,
  initialDate,
  academyId,
  academyName,
  userProfile,
  initialError = null,
}: ExamsClientProps) {
  const router = useRouter()
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  const [exams, setExams] = useState<ExamRecord[]>(initialExams)
  const [selectedExamId, setSelectedExamId] = useState<string>(initialExams[0]?.id ?? '')

  const [savedMap, setSavedMap] = useState<Record<string, DraftResult>>(() =>
    buildResultMap(initialResults)
  )
  const [draftMap, setDraftMap] = useState<Record<string, DraftResult>>(() =>
    buildResultMap(initialResults)
  )

  const [studentSearch, setStudentSearch] = useState('')
  const [isLoadingResults, setIsLoadingResults] = useState(false)
  const [isSavingResults, setIsSavingResults] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)

  const [errorBanner, setErrorBanner] = useState<string | null>(initialError)
  const [successBanner, setSuccessBanner] = useState<string | null>(null)

  // Add Exam modal state
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [courseId, setCourseId] = useState('')
  const [batchId, setBatchId] = useState('')
  const [examDate, setExamDate] = useState(initialDate)
  const [maxMarks, setMaxMarks] = useState('100')
  const [passingMarks, setPassingMarks] = useState('35')
  const [isSavingExam, setIsSavingExam] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)

  // Delete Exam confirmation modal state
  const [deletingExam, setDeletingExam] = useState<ExamRecord | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const activeRequestRef = useRef(0)
  const isAdmin = userProfile?.role === 'owner' || userProfile?.role === 'admin'

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (deletingExam && !isDeleting) {
        setDeletingExam(null)
        setDeleteError(null)
      } else if (isAddOpen && !isSavingExam) {
        setIsAddOpen(false)
        setAddError(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [deletingExam, isDeleting, isAddOpen, isSavingExam])

  const selectedExam = useMemo(
    () => exams.find((e) => e.id === selectedExamId) ?? null,
    [exams, selectedExamId]
  )

  const availableBatches = useMemo(() => {
    if (!courseId) return batches
    return batches.filter((b) => b.course_id === courseId)
  }, [batches, courseId])

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase()
    if (!q) return students
    return students.filter(
      (s) =>
        s.full_name.toLowerCase().includes(q) ||
        (s.email ?? '').toLowerCase().includes(q) ||
        (s.admission_number ?? '').toLowerCase().includes(q)
    )
  }, [students, studentSearch])

  const resultStats = useMemo(() => {
    if (!selectedExam) {
      return { graded: 0, passed: 0, failed: 0, avgPercent: null as number | null, unsaved: 0 }
    }
    let graded = 0
    let passed = 0
    let failed = 0
    let percentSum = 0
    let unsaved = 0

    for (const s of students) {
      const draft = draftMap[s.id]
      const saved = savedMap[s.id]
      const rawMarks = (draft?.marks ?? '').trim()
      const rawRemarks = (draft?.remarks ?? '').trim()
      const savedMarks = (saved?.marks ?? '').trim()
      const savedRemarks = (saved?.remarks ?? '').trim()

      if (rawMarks !== '') {
        const num = Number(rawMarks)
        if (!Number.isNaN(num) && num >= 0 && num <= selectedExam.max_marks) {
          graded += 1
          percentSum += (num / selectedExam.max_marks) * 100
          if (num >= selectedExam.passing_marks) passed += 1
          else failed += 1
        }
        if (rawMarks !== savedMarks || rawRemarks !== savedRemarks) {
          unsaved += 1
        }
      }
    }

    return {
      graded,
      passed,
      failed,
      avgPercent: graded > 0 ? Math.round((percentSum / graded) * 10) / 10 : null,
      unsaved,
    }
  }, [selectedExam, students, draftMap, savedMap])

  const loadExamResults = useCallback(
    async (examId: string, showToast = false) => {
      setErrorBanner(null)
      setSuccessBanner(null)

      if (!academyId || !examId) {
        setSavedMap({})
        setDraftMap({})
        return
      }

      const requestId = ++activeRequestRef.current
      setIsLoadingResults(true)
      try {
        const supabase = createClient()
        const { data, error } = await supabase
          .from('exam_results')
          .select('id, exam_id, student_id, marks_obtained, remarks, updated_at')
          .eq('academy_id', academyId)
          .eq('exam_id', examId)

        if (requestId !== activeRequestRef.current) return

        if (error) {
          if (isMissingExamTableError(error.code, error.message)) {
            setErrorBanner(
              'The "exam_results" table does not exist in Supabase yet. Run supabase/migrations/20261223173000_add_exams_table.sql in Supabase SQL Editor.'
            )
          } else {
            setErrorBanner(`Failed to load exam results: ${error.message}`)
          }
          setSavedMap({})
          setDraftMap({})
          return
        }

        const mapped = (data || []).map((r) => ({
          id: r.id,
          exam_id: r.exam_id,
          student_id: r.student_id,
          marks_obtained: Number(r.marks_obtained),
          remarks: r.remarks,
          updated_at: r.updated_at,
        }))

        const map = buildResultMap(mapped)
        setSavedMap(map)
        setDraftMap(map)

        if (showToast) {
          setSuccessBanner(`Synced ${mapped.length} result record(s) from database.`)
        }
      } catch (err: unknown) {
        if (requestId !== activeRequestRef.current) return
        const message = err instanceof Error ? err.message : String(err)
        setErrorBanner(`Unexpected error loading exam results: ${message}`)
      } finally {
        if (requestId === activeRequestRef.current) {
          setIsLoadingResults(false)
        }
      }
    },
    [academyId]
  )

  const handleSelectExam = (examId: string) => {
    setSelectedExamId(examId)
    void loadExamResults(examId)
  }

  const handleRefreshAll = async () => {
    setErrorBanner(null)
    setSuccessBanner(null)

    if (!academyId) {
      setErrorBanner('Cannot refresh exams because no academy is linked to your profile.')
      return
    }

    setIsRefreshing(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('exams')
        .select(
          'id, title, course_id, batch_id, exam_date, max_marks, passing_marks, created_at, courses(name, code), batches(name, code)'
        )
        .eq('academy_id', academyId)
        .order('exam_date', { ascending: false })
        .order('created_at', { ascending: false })

      if (error) {
        if (isMissingExamTableError(error.code, error.message)) {
          setErrorBanner(
            'The "exams" table does not exist in Supabase yet. Run supabase/migrations/20261223173000_add_exams_table.sql first.'
          )
        } else {
          setErrorBanner(`Failed to refresh exams: ${error.message}`)
        }
        return
      }

      const nextExams = (data || []).map(mapExamRow)
      setExams(nextExams)

      const nextSelected = nextExams.some((e) => e.id === selectedExamId)
        ? selectedExamId
        : nextExams[0]?.id ?? ''
      setSelectedExamId(nextSelected)

      if (nextSelected) {
        await loadExamResults(nextSelected, false)
      } else {
        setSavedMap({})
        setDraftMap({})
      }

      setSuccessBanner(`Synced ${nextExams.length} exam(s) from database.`)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setErrorBanner(`Database error while refreshing: ${message}`)
    } finally {
      setIsRefreshing(false)
    }
  }

  const openAddModal = () => {
    setTitle('')
    setCourseId('')
    setBatchId('')
    setExamDate(initialDate)
    setMaxMarks('100')
    setPassingMarks('35')
    setAddError(null)
    setIsAddOpen(true)
  }

  const closeAddModal = () => {
    if (isSavingExam) return
    setIsAddOpen(false)
    setAddError(null)
  }

  const handleAddExam = async (e: React.FormEvent) => {
    e.preventDefault()
    setAddError(null)
    setSuccessBanner(null)

    if (!academyId) {
      setAddError('Missing academy context. Cannot create exam without tenant isolation.')
      return
    }

    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      setAddError('Exam title is required.')
      return
    }

    if (!examDate.trim()) {
      setAddError('Exam date is required.')
      return
    }

    const parsedMax = Number(maxMarks)
    const parsedPass = Number(passingMarks)
    if (Number.isNaN(parsedMax) || parsedMax <= 0) {
      setAddError('Max marks must be greater than 0.')
      return
    }
    if (Number.isNaN(parsedPass) || parsedPass < 0 || parsedPass > parsedMax) {
      setAddError('Passing marks must be between 0 and max marks.')
      return
    }

    setIsSavingExam(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('exams')
        .insert({
          academy_id: academyId,
          title: trimmedTitle,
          course_id: courseId || null,
          batch_id: batchId || null,
          exam_date: examDate.trim(),
          max_marks: Math.round(parsedMax * 100) / 100,
          passing_marks: Math.round(parsedPass * 100) / 100,
        })
        .select(
          'id, title, course_id, batch_id, exam_date, max_marks, passing_marks, created_at, courses(name, code), batches(name, code)'
        )
        .single()

      if (error) {
        if (isMissingExamTableError(error.code, error.message)) {
          setAddError(
            'The "exams" table does not exist in Supabase yet. Run supabase/migrations/20261223173000_add_exams_table.sql first.'
          )
        } else if (error.code === '23503') {
          setAddError('Selected course or batch does not belong to your academy.')
        } else {
          setAddError(`Failed to create exam: ${error.message}`)
        }
        return
      }

      if (!data) {
        setAddError('Exam was not returned by the database after insert.')
        return
      }

      const mapped = mapExamRow(data)
      setExams((prev) => [mapped, ...prev])
      setSelectedExamId(mapped.id)
      setSavedMap({})
      setDraftMap({})
      setSuccessBanner(`Created exam "${mapped.title}" successfully.`)
      setIsAddOpen(false)
      setAddError(null)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setAddError(`Unexpected error creating exam: ${message}`)
    } finally {
      setIsSavingExam(false)
    }
  }

  const openDeleteModal = (exam: ExamRecord) => {
    setDeletingExam(exam)
    setDeleteError(null)
  }

  const closeDeleteModal = () => {
    if (isDeleting) return
    setDeletingExam(null)
    setDeleteError(null)
  }

  const handleDeleteExam = async () => {
    if (!deletingExam) return

    setDeleteError(null)
    setSuccessBanner(null)

    if (!academyId) {
      setDeleteError('Missing academy context. Cannot delete exam without tenant isolation.')
      return
    }

    setIsDeleting(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('exams')
        .delete()
        .eq('id', deletingExam.id)
        .eq('academy_id', academyId)
        .select('id, title')
        .maybeSingle()

      if (error) {
        setDeleteError(`Failed to delete exam: ${error.message}`)
        return
      }

      if (!data) {
        setDeleteError(
          'Exam was not deleted. Only academy owners and admins have permission to delete exams.'
        )
        return
      }

      const remaining = exams.filter((e) => e.id !== data.id)
      setExams(remaining)

      if (selectedExamId === data.id) {
        const nextId = remaining[0]?.id ?? ''
        setSelectedExamId(nextId)
        if (nextId) {
          void loadExamResults(nextId)
        } else {
          setSavedMap({})
          setDraftMap({})
        }
      }

      setSuccessBanner(`Deleted exam "${data.title}".`)
      setDeletingExam(null)
      setDeleteError(null)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setDeleteError(`Unexpected error deleting exam: ${message}`)
    } finally {
      setIsDeleting(false)
    }
  }

  const handleSetMarks = (studentId: string, marks: string) => {
    setSuccessBanner(null)
    setDraftMap((prev) => ({
      ...prev,
      [studentId]: {
        marks,
        remarks: prev[studentId]?.remarks ?? '',
      },
    }))
  }

  const handleSetRemarks = (studentId: string, remarks: string) => {
    setSuccessBanner(null)
    setDraftMap((prev) => ({
      ...prev,
      [studentId]: {
        marks: prev[studentId]?.marks ?? '',
        remarks,
      },
    }))
  }

  const handleSaveResults = async () => {
    setErrorBanner(null)
    setSuccessBanner(null)

    if (!academyId) {
      setErrorBanner('Missing academy context. Cannot save results without tenant isolation.')
      return
    }

    if (!selectedExam) {
      setErrorBanner('Please select an exam before saving results.')
      return
    }

    const rowsToSave: {
      academy_id: string
      exam_id: string
      student_id: string
      marks_obtained: number
      remarks: string | null
    }[] = []

    for (const student of students) {
      const entry = draftMap[student.id]
      const rawMarks = (entry?.marks ?? '').trim()
      if (rawMarks === '') continue

      const parsed = Number(rawMarks)
      if (Number.isNaN(parsed) || parsed < 0 || parsed > selectedExam.max_marks) {
        setErrorBanner(
          `Invalid marks for ${student.full_name}. Enter a value between 0 and ${selectedExam.max_marks}.`
        )
        return
      }

      rowsToSave.push({
        academy_id: academyId,
        exam_id: selectedExam.id,
        student_id: student.id,
        marks_obtained: Math.round(parsed * 100) / 100,
        remarks: (entry?.remarks ?? '').trim() || null,
      })
    }

    if (rowsToSave.length === 0) {
      setErrorBanner('Enter marks for at least one student before saving results.')
      return
    }

    setIsSavingResults(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('exam_results')
        .upsert(rowsToSave, {
          onConflict: 'academy_id,exam_id,student_id',
        })
        .select('id, exam_id, student_id, marks_obtained, remarks, updated_at')

      if (error) {
        if (isMissingExamTableError(error.code, error.message)) {
          setErrorBanner(
            'The "exam_results" table does not exist in Supabase yet. Run supabase/migrations/20261223173000_add_exams_table.sql first.'
          )
        } else {
          setErrorBanner(`Failed to save exam results: ${error.message}`)
        }
        return
      }

      if (!data || data.length === 0) {
        setErrorBanner(
          'No exam results were saved. Confirm your account has permission for this academy.'
        )
        return
      }

      const returnedMap = buildResultMap(
        data.map((r) => ({
          id: r.id,
          exam_id: r.exam_id,
          student_id: r.student_id,
          marks_obtained: Number(r.marks_obtained),
          remarks: r.remarks,
          updated_at: r.updated_at,
        }))
      )

      setSavedMap((prev) => ({ ...prev, ...returnedMap }))
      setDraftMap((prev) => ({ ...prev, ...returnedMap }))
      setSuccessBanner(
        `Saved results for ${data.length} student${data.length === 1 ? '' : 's'} in "${selectedExam.title}".`
      )
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setErrorBanner(`Unexpected error saving exam results: ${message}`)
    } finally {
      setIsSavingResults(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#080d1a] text-slate-100 font-sans antialiased selection:bg-indigo-600 selection:text-white">
      <Sidebar
        activeTab="exams"
        onSelectTab={(tabId) => {
          if (tabId !== 'exams') {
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
              <span className="font-semibold text-white">Exams &amp; Results</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden lg:inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full">
              <Lock className="h-3 w-3" />
              {academyName} &bull; RLS Active
            </span>

            <button
              onClick={handleRefreshAll}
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
              <span>Add Exam</span>
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full mx-auto">
          {/* Heading */}
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Exams &amp; Results
              </h1>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-0.5 rounded-full">
                {exams.length} {exams.length === 1 ? 'Exam' : 'Exams'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Schedule assessments, enter student marks, and view automatic pass/fail percentages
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

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Exams List Sidebar */}
            <section className="lg:col-span-4 rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 shadow-xl backdrop-blur space-y-4 h-fit">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-indigo-400" />
                  <h2 className="text-sm font-bold text-white">Scheduled Exams</h2>
                </div>
                <span className="text-[11px] font-mono text-slate-400">{exams.length}</span>
              </div>

              {exams.length === 0 ? (
                <div className="py-10 text-center border border-dashed border-slate-800 rounded-xl p-4">
                  <Award className="h-6 w-6 text-slate-600 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-slate-300">No exams created yet</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Click &quot;Add Exam&quot; to schedule your first assessment.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                  {exams.map((exam) => {
                    const isSelected = exam.id === selectedExamId
                    return (
                      <div
                        key={exam.id}
                        className={`rounded-xl border p-3.5 transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-600/15 border-indigo-500/50 shadow-md shadow-indigo-950/50'
                            : 'bg-slate-950/40 border-slate-800/80 hover:border-slate-700 hover:bg-slate-800/40'
                        }`}
                        onClick={() => handleSelectExam(exam.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            handleSelectExam(exam.id)
                          }
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">{exam.title}</p>
                            <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400 flex-wrap">
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3 w-3 text-slate-500" />
                                {formatDate(exam.exam_date)}
                              </span>
                              <span className="font-mono text-indigo-300">
                                Max {exam.max_marks} &bull; Pass {exam.passing_marks}
                              </span>
                            </div>
                          </div>

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                openDeleteModal(exam)
                              }}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
                              title={`Delete ${exam.title}`}
                              aria-label={`Delete ${exam.title}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>

                        {(exam.courses || exam.batches) && (
                          <div className="mt-2 flex items-center gap-1.5 flex-wrap text-[10px]">
                            {exam.courses && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                                <BookOpen className="h-2.5 w-2.5 text-indigo-400" />
                                {exam.courses.name}
                              </span>
                            )}
                            {exam.batches && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 font-mono">
                                <CalendarDays className="h-2.5 w-2.5" />
                                {exam.batches.code}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </section>

            {/* Student Results Panel */}
            <section className="lg:col-span-8 rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 sm:p-6 shadow-xl backdrop-blur space-y-5">
              {!selectedExam ? (
                <div className="py-20 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-800/80 text-slate-500 mb-3">
                    <Award className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-semibold text-slate-300">
                    Select or create an exam to record student results
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Percentages and Pass/Fail badges are calculated automatically from max and
                    passing marks.
                  </p>
                </div>
              ) : (
                <>
                  {/* Selected Exam Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-lg font-bold text-white">{selectedExam.title}</h2>
                        {resultStats.unsaved > 0 && (
                          <span className="text-[11px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-full">
                            {resultStats.unsaved} Unsaved
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {formatDate(selectedExam.exam_date)} &bull; Max Marks:{' '}
                        <span className="font-mono text-slate-200">{selectedExam.max_marks}</span>{' '}
                        &bull; Passing Marks:{' '}
                        <span className="font-mono text-slate-200">
                          {selectedExam.passing_marks}
                        </span>
                      </p>
                    </div>

                    <button
                      onClick={handleSaveResults}
                      disabled={isSavingResults || isLoadingResults || students.length === 0}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold shadow-md shadow-indigo-600/30 transition-all shrink-0"
                    >
                      {isSavingResults ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      {isSavingResults ? 'Saving...' : 'Save Results'}
                    </button>
                  </div>

                  {/* Selected Exam Mini Stats */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-xl border border-slate-800/80 bg-slate-950/40 p-3">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Graded</span>
                        <Users className="h-3.5 w-3.5 text-indigo-400" />
                      </div>
                      <p className="mt-1 text-lg font-extrabold text-white font-mono">
                        {resultStats.graded}/{students.length}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-800/80 bg-slate-950/40 p-3">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Passed</span>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      </div>
                      <p className="mt-1 text-lg font-extrabold text-emerald-400 font-mono">
                        {resultStats.passed}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-800/80 bg-slate-950/40 p-3">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Failed</span>
                        <AlertCircle className="h-3.5 w-3.5 text-rose-400" />
                      </div>
                      <p className="mt-1 text-lg font-extrabold text-rose-400 font-mono">
                        {resultStats.failed}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-800/80 bg-slate-950/40 p-3">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Avg. Score</span>
                        <TrendingUp className="h-3.5 w-3.5 text-amber-400" />
                      </div>
                      <p className="mt-1 text-lg font-extrabold text-white font-mono">
                        {resultStats.avgPercent !== null ? `${resultStats.avgPercent}%` : '—'}
                      </p>
                    </div>
                  </div>

                  {/* Student Search */}
                  <div className="relative max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                    <input
                      type="text"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Filter students by name or admission number..."
                      className="w-full h-10 pl-9 pr-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>

                  {/* Results Table */}
                  <div className="overflow-x-auto">
                    {isLoadingResults ? (
                      <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
                        <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
                        <span>Loading exam results from Supabase...</span>
                      </div>
                    ) : (
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-800/80 text-slate-400 font-medium">
                            <th className="pb-3 pr-3 font-semibold">Student</th>
                            <th className="pb-3 pr-3 font-semibold">Marks</th>
                            <th className="pb-3 pr-3 font-semibold">%</th>
                            <th className="pb-3 pr-3 font-semibold">Result</th>
                            <th className="pb-3 pr-3 font-semibold hidden md:table-cell">Remarks</th>
                            <th className="pb-3 text-right font-semibold hidden sm:table-cell">State</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/60">
                          {filteredStudents.map((student) => {
                            const entry = draftMap[student.id] ?? { marks: '', remarks: '' }
                            const saved = savedMap[student.id]
                            const rawMarks = entry.marks.trim()
                            const numericMarks = rawMarks !== '' ? Number(rawMarks) : null
                            const isValidMarks =
                              numericMarks !== null &&
                              !Number.isNaN(numericMarks) &&
                              numericMarks >= 0 &&
                              numericMarks <= selectedExam.max_marks

                            const percentage = isValidMarks
                              ? Math.round((numericMarks / selectedExam.max_marks) * 1000) / 10
                              : null
                            const isPass = isValidMarks
                              ? numericMarks >= selectedExam.passing_marks
                              : null

                            const isSavedMatch =
                              Boolean(saved?.marks) &&
                              saved?.marks.trim() === rawMarks &&
                              (saved?.remarks ?? '').trim() === entry.remarks.trim()
                            const isModified =
                              rawMarks !== '' &&
                              (rawMarks !== (saved?.marks ?? '').trim() ||
                                entry.remarks.trim() !== (saved?.remarks ?? '').trim())

                            return (
                              <tr
                                key={student.id}
                                className="hover:bg-slate-800/35 transition-colors"
                              >
                                <td className="py-3 pr-3">
                                  <div className="flex items-center gap-2.5">
                                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr from-indigo-700 to-indigo-500 font-bold text-white text-[10px]">
                                      {getInitials(student.full_name)}
                                    </div>
                                    <div className="min-w-0">
                                      <p className="font-semibold text-white truncate">
                                        {student.full_name}
                                      </p>
                                      <p className="text-[10px] font-mono text-slate-500 truncate">
                                        {student.admission_number || student.email || '—'}
                                      </p>
                                    </div>
                                  </div>
                                </td>

                                <td className="py-3 pr-3">
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="number"
                                      min={0}
                                      max={selectedExam.max_marks}
                                      step="0.01"
                                      value={entry.marks}
                                      onChange={(e) => handleSetMarks(student.id, e.target.value)}
                                      disabled={isSavingResults}
                                      placeholder="—"
                                      aria-label={`Marks for ${student.full_name}`}
                                      className={`w-20 h-8 px-2 rounded-lg bg-slate-950/60 border text-xs font-mono text-white focus:outline-none disabled:opacity-50 ${
                                        rawMarks !== '' && !isValidMarks
                                          ? 'border-rose-500 focus:border-rose-400'
                                          : 'border-slate-800 focus:border-indigo-500'
                                      }`}
                                    />
                                    <span className="text-[10px] text-slate-500 font-mono">
                                      /{selectedExam.max_marks}
                                    </span>
                                  </div>
                                </td>

                                <td className="py-3 pr-3 font-mono font-semibold text-slate-200">
                                  {percentage !== null ? `${percentage}%` : '—'}
                                </td>

                                <td className="py-3 pr-3">
                                  {isPass === true ? (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                      Pass
                                    </span>
                                  ) : isPass === false ? (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20">
                                      Fail
                                    </span>
                                  ) : rawMarks !== '' && !isValidMarks ? (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                                      Invalid
                                    </span>
                                  ) : (
                                    <span className="text-[11px] text-slate-500">—</span>
                                  )}
                                </td>

                                <td className="py-3 pr-3 hidden md:table-cell">
                                  <input
                                    type="text"
                                    value={entry.remarks}
                                    onChange={(e) => handleSetRemarks(student.id, e.target.value)}
                                    disabled={isSavingResults}
                                    placeholder="Optional remark..."
                                    className="w-full max-w-[160px] h-8 px-2.5 rounded-lg bg-slate-950/60 border border-slate-800 text-[11px] text-slate-200 placeholder-slate-600 focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                                  />
                                </td>

                                <td className="py-3 text-right hidden sm:table-cell">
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
                                    <span className="text-[11px] text-slate-600">Pending</span>
                                  )}
                                </td>
                              </tr>
                            )
                          })}

                          {filteredStudents.length === 0 && (
                            <tr>
                              <td colSpan={6} className="py-12 text-center text-xs text-slate-400">
                                {students.length === 0 ? (
                                  <>
                                    No students found. Add students on the{' '}
                                    <Link
                                      href="/students"
                                      className="text-indigo-400 hover:underline"
                                    >
                                      Students page
                                    </Link>{' '}
                                    first.
                                  </>
                                ) : (
                                  'No students match your search query.'
                                )}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    )}
                  </div>
                </>
              )}
            </section>
          </div>
        </main>

        {/* Footer */}
        <footer className="mt-auto border-t border-slate-800/80 bg-[#0b1329]/80 px-6 py-5 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-300">ClassPilot SaaS</span>
            <span>&bull;</span>
            <span>Exams &amp; Results</span>
          </div>
          <div className="flex items-center gap-3 text-slate-400">
            <span className="text-emerald-400 font-medium">Tenant Isolated (RLS)</span>
            <span>&bull;</span>
            <span>Supabase Live DB</span>
          </div>
        </footer>
      </div>

      {/* Add Exam Modal */}
      {isAddOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-exam-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAddModal()
          }}
        >
          <div className="relative w-full max-w-lg rounded-3xl border border-slate-800 bg-[#0d1527] p-6 sm:p-8 shadow-2xl">
            <button
              onClick={closeAddModal}
              disabled={isSavingExam}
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
                <h2 id="add-exam-title" className="text-lg font-bold text-white">
                  Add Exam
                </h2>
                <p className="text-xs text-slate-400">
                  Schedule a new exam or assessment in {academyName}
                </p>
              </div>
            </div>

            <form onSubmit={handleAddExam} className="space-y-4">
              {addError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                  <p>{addError}</p>
                </div>
              )}

              <div>
                <label
                  htmlFor="exam-title"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Exam Title *
                </label>
                <input
                  id="exam-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  disabled={isSavingExam}
                  placeholder="e.g. Physics Unit Test 1"
                  className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="exam-course"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Course (optional)
                  </label>
                  <select
                    id="exam-course"
                    value={courseId}
                    onChange={(e) => {
                      setCourseId(e.target.value)
                      setBatchId('')
                    }}
                    disabled={isSavingExam}
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                  >
                    <option value="">All / General</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.code ? ` (${c.code})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="exam-batch"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Batch (optional)
                  </label>
                  <select
                    id="exam-batch"
                    value={batchId}
                    onChange={(e) => setBatchId(e.target.value)}
                    disabled={isSavingExam}
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                  >
                    <option value="">All Batches</option>
                    {availableBatches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="exam-date"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Exam Date *
                  </label>
                  <input
                    id="exam-date"
                    type="date"
                    required
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    disabled={isSavingExam}
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50 [color-scheme:dark]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="exam-max-marks"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Max Marks *
                  </label>
                  <input
                    id="exam-max-marks"
                    type="number"
                    min={1}
                    step="0.01"
                    required
                    value={maxMarks}
                    onChange={(e) => setMaxMarks(e.target.value)}
                    disabled={isSavingExam}
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white font-mono focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                  />
                </div>

                <div>
                  <label
                    htmlFor="exam-passing-marks"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Passing Marks *
                  </label>
                  <input
                    id="exam-passing-marks"
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={passingMarks}
                    onChange={(e) => setPassingMarks(e.target.value)}
                    disabled={isSavingExam}
                    className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white font-mono focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={closeAddModal}
                  disabled={isSavingExam}
                  className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 hover:bg-slate-800 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingExam}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white shadow-md shadow-indigo-600/30 transition-all"
                >
                  {isSavingExam && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {isSavingExam ? 'Creating...' : 'Create Exam'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Exam Confirmation Modal */}
      {deletingExam && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-exam-title"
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
                <h2 id="delete-exam-title" className="text-base font-bold text-white">
                  Delete Exam
                </h2>
                <p className="text-xs text-slate-400">This action cannot be undone</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Are you sure you want to permanently delete{' '}
              <span className="font-semibold text-white">&quot;{deletingExam.title}&quot;</span>?
              All student results recorded for this exam will also be deleted.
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
                onClick={handleDeleteExam}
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

