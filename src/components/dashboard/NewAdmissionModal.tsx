'use client'

import React, { useState } from 'react'
import { X, UserPlus, Check, Sparkles } from 'lucide-react'
import type { RecentAdmission, FeeStatus } from '@/types/dashboard'
import { createClient } from '@/utils/supabase/client'

interface NewAdmissionModalProps {
  isOpen: boolean
  onClose: () => void
  onAddAdmission: (newStudent: RecentAdmission) => void
  academyId?: string | null
}

export function NewAdmissionModal({
  isOpen,
  onClose,
  onAddAdmission,
  academyId,
}: NewAdmissionModalProps) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [course, setCourse] = useState('Grade 12 Advanced Physics')
  const [batchCode, setBatchCode] = useState('PHY-12-A')
  const [fee, setFee] = useState('28000')
  const [status, setStatus] = useState<FeeStatus>('paid')
  const [isSuccess, setIsSuccess] = useState(false)

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return

    const initials = name
      .split(' ')
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase()

    // 1. If tenant academy is linked, insert real record into Supabase students table
    if (academyId) {
      try {
        const supabase = createClient()
        await supabase.from('students').insert({
          academy_id: academyId,
          full_name: name.trim(),
          email: email.trim() || null,
          admission_number: batchCode || `ADM-${Math.floor(1000 + Math.random() * 9000)}`,
          status: 'active',
        })
      } catch (err) {
        console.error('Supabase student insertion error:', err)
      }
    }

    const newStudent: RecentAdmission = {
      id: `adm-${Date.now()}`,
      studentName: name.trim(),
      studentEmail: email.trim() || `${name.toLowerCase().replace(/\s+/g, '.')}@gmail.com`,
      avatarInitials: initials || 'ST',
      courseName: course,
      batchCode: batchCode,
      admissionDate: 'Just now',
      feeStatus: status,
      totalFee: `₹${parseInt(fee || '0', 10).toLocaleString('en-IN')}`,
      isLive: true,
    }

    onAddAdmission(newStudent)
    setIsSuccess(true)
    setTimeout(() => {
      setIsSuccess(false)
      setName('')
      setEmail('')
      onClose()
    }, 1200)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-lg rounded-3xl border border-slate-800 bg-[#0d1527] p-6 sm:p-8 shadow-2xl">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-3 mb-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30">
            <UserPlus className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white">Enroll New Student</h3>
            <p className="text-xs text-slate-400">ClassPilot Academy Admission Form</p>
          </div>
        </div>

        {isSuccess ? (
          <div className="py-12 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 mb-3">
              <Check className="h-7 w-7" />
            </div>
            <h4 className="text-base font-bold text-white">Admission Successful!</h4>
            <p className="text-xs text-slate-400 mt-1">
              Student enrolled and added to live recent admissions list.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Priyanshu Sharma"
                className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. priyanshu.sharma@gmail.com"
                className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Course
                </label>
                <select
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="Grade 12 Advanced Physics">Grade 12 Physics</option>
                  <option value="Grade 10 Mathematics Olympiad">Grade 10 Math Olympiad</option>
                  <option value="NEET Foundation Biology">NEET Biology</option>
                  <option value="Grade 11 Organic Chemistry">Grade 11 Chemistry</option>
                  <option value="Computer Science & Python">CS & Python</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Batch Code
                </label>
                <input
                  type="text"
                  value={batchCode}
                  onChange={(e) => setBatchCode(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Course Fee (₹)
                </label>
                <input
                  type="number"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Payment Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as FeeStatus)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="paid">Paid</option>
                  <option value="partial">Partial</option>
                  <option value="pending">Pending</option>
                </select>
              </div>
            </div>

            <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white shadow-md shadow-indigo-600/30 transition-all hover:scale-[1.02]"
              >
                Complete Admission
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
