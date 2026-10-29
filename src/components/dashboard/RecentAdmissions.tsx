'use client'

import React from 'react'
import {
  UserPlus,
  ArrowUpRight,
  ChevronRight,
  CheckCircle,
  Clock,
  AlertCircle,
} from 'lucide-react'
import type { RecentAdmission } from '@/types/dashboard'

interface RecentAdmissionsProps {
  admissions: RecentAdmission[]
  onViewAllClick: () => void
}

export function RecentAdmissions({ admissions, onViewAllClick }: RecentAdmissionsProps) {
  const getStatusBadge = (status: RecentAdmission['feeStatus']) => {
    switch (status) {
      case 'paid':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <CheckCircle className="h-3 w-3" /> Paid
          </span>
        )
      case 'partial':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Clock className="h-3 w-3" /> Partial
          </span>
        )
      case 'pending':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <AlertCircle className="h-3 w-3" /> Pending
          </span>
        )
    }
  }

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 sm:p-6 shadow-xl backdrop-blur">
      {/* Header */}
      <div className="flex items-center justify-between pb-5 border-b border-slate-800/80">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
            <UserPlus className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white tracking-tight">
              Recent Admissions
            </h3>
            <p className="text-xs text-slate-400">
              Latest student enrollments across active batches
            </p>
          </div>
        </div>

        <button
          onClick={onViewAllClick}
          className="flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 font-semibold transition-colors"
        >
          View All Students
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Table Container */}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800/80 text-slate-400 font-medium">
              <th className="pb-3 font-semibold">Student</th>
              <th className="pb-3 font-semibold">Enrolled Course</th>
              <th className="pb-3 font-semibold hidden md:table-cell">Admission Time</th>
              <th className="pb-3 font-semibold">Course Fee</th>
              <th className="pb-3 font-semibold">Fee Status</th>
              <th className="pb-3 text-right font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {admissions.map((adm) => (
              <tr
                key={adm.id}
                className="group hover:bg-slate-800/40 transition-colors"
              >
                {/* Student Info */}
                <td className="py-3.5 pr-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-tr from-indigo-700 to-indigo-500 font-bold text-white text-[11px] shadow-sm">
                      {adm.avatarInitials}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <p className="font-semibold text-white group-hover:text-indigo-300 transition-colors">
                          {adm.studentName}
                        </p>
                        {adm.isLive && (
                          <span className="text-[9px] px-1 py-0.2 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            Live
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">{adm.studentEmail}</p>
                    </div>
                  </div>
                </td>

                {/* Course & Batch */}
                <td className="py-3.5 pr-3">
                  <p className="font-medium text-slate-200">{adm.courseName}</p>
                  <span className="font-mono text-[10px] text-indigo-400 bg-indigo-500/10 px-1.5 py-0.5 rounded border border-indigo-500/20">
                    {adm.batchCode}
                  </span>
                </td>

                {/* Admission Date */}
                <td className="py-3.5 pr-3 text-slate-400 hidden md:table-cell">
                  {adm.admissionDate}
                </td>

                {/* Total Fee */}
                <td className="py-3.5 pr-3 font-mono font-semibold text-slate-200">
                  {adm.totalFee}
                </td>

                {/* Fee Status */}
                <td className="py-3.5 pr-3">
                  {getStatusBadge(adm.feeStatus)}
                </td>

                {/* Actions */}
                <td className="py-3.5 text-right">
                  <button
                    onClick={() => alert(`View details for ${adm.studentName} (Simulated)`)}
                    className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                    title="Student Profile"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}

            {admissions.length === 0 && (
              <tr>
                <td colSpan={6} className="py-12 text-center">
                  <p className="text-xs font-medium text-slate-300">
                    No student admissions found in the live &apos;students&apos; table.
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Click &quot;Enroll Student&quot; above to register an admission into the database.
                  </p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
