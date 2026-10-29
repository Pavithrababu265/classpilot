'use client'

import React, { useState } from 'react'
import {
  Clock,
  MapPin,
  UserCheck,
  CheckCircle,
  PlayCircle,
  Calendar,
  Filter,
} from 'lucide-react'
import type { BatchScheduleItem } from '@/types/dashboard'

interface BatchScheduleProps {
  batches: BatchScheduleItem[]
}

export function BatchSchedule({ batches }: BatchScheduleProps) {
  const [filterPeriod, setFilterPeriod] = useState<'all' | 'morning' | 'afternoon' | 'evening'>('all')

  const filtered =
    filterPeriod === 'all'
      ? batches
      : batches.filter((b) => b.period === filterPeriod)

  const morningCount = batches.filter((b) => b.period === 'morning').length
  const afternoonCount = batches.filter((b) => b.period === 'afternoon').length
  const eveningCount = batches.filter((b) => b.period === 'evening').length

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 sm:p-6 shadow-xl backdrop-blur flex flex-col justify-between">
      {/* Top Header */}
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-white tracking-tight">
                Today&apos;s Batch Schedule
              </h3>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                {batches.length} Classes
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Live class timetable across lecture halls, smart labs and online rooms
            </p>
          </div>

          {/* Period Filter Tabs */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs self-start sm:self-auto">
            <button
              onClick={() => setFilterPeriod('all')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                filterPeriod === 'all'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All ({batches.length})
            </button>
            <button
              onClick={() => setFilterPeriod('morning')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                filterPeriod === 'morning'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Morning ({morningCount})
            </button>
            <button
              onClick={() => setFilterPeriod('afternoon')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                filterPeriod === 'afternoon'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Afternoon ({afternoonCount})
            </button>
            <button
              onClick={() => setFilterPeriod('evening')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                filterPeriod === 'evening'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Evening ({eveningCount})
            </button>
          </div>
        </div>

        {/* Schedule Cards List */}
        <div className="mt-4 space-y-3">
          {filtered.map((item) => {
            const capacityPercent = Math.round(
              (item.enrolledStudents / item.totalCapacity) * 100
            )

            return (
              <div
                key={item.id}
                className="group rounded-xl border border-slate-800/80 bg-slate-950/40 p-4 transition-all hover:border-slate-700 hover:bg-slate-900/60"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 rounded">
                        {item.batchCode}
                      </span>
                      <h4 className="text-sm font-semibold text-white group-hover:text-indigo-200 transition-colors">
                        {item.courseName}
                      </h4>
                    </div>

                    <div className="mt-2 flex items-center gap-4 text-xs text-slate-400 flex-wrap">
                      <span className="flex items-center gap-1.5 text-slate-300 font-medium">
                        <Clock className="h-3.5 w-3.5 text-indigo-400" />
                        {item.timing}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-slate-500" />
                        {item.room}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <UserCheck className="h-3.5 w-3.5 text-slate-500" />
                        Trainer: <strong className="text-slate-300">{item.trainerName}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Status & Enrollment Pill */}
                  <div className="flex sm:flex-col items-end justify-between sm:justify-center gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800/60">
                    {item.status === 'in-progress' ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-950/40 px-2.5 py-1 text-[11px] font-semibold text-emerald-400 backdrop-blur">
                        <span className="relative flex h-2 w-2">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"></span>
                          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500"></span>
                        </span>
                        In Session
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/60 px-2.5 py-1 text-[11px] font-medium text-slate-300">
                        Upcoming
                      </span>
                    )}

                    <div className="text-right">
                      <span className="text-[11px] text-slate-400 font-mono">
                        {item.enrolledStudents}/{item.totalCapacity} ({capacityPercent}%)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Micro Capacity Bar */}
                <div className="mt-3 h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                  <div
                    style={{ width: `${capacityPercent}%` }}
                    className={`h-full rounded-full transition-all duration-500 ${
                      capacityPercent >= 90
                        ? 'bg-amber-400'
                        : 'bg-indigo-500'
                    }`}
                  />
                </div>
              </div>
            )
          })}

          {filtered.length === 0 && (
            <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
              No classes scheduled for this period.
            </div>
          )}
        </div>
      </div>

      {/* Footer Info */}
      <div className="mt-4 pt-3 border-t border-slate-800/60 flex items-center justify-between text-xs text-slate-400">
        <span>Attendance synced in real-time</span>
        <button
          onClick={() => alert('Quick Attendance Module (Simulated for Demo)')}
          className="text-xs text-indigo-400 hover:text-indigo-300 font-medium transition-colors"
        >
          Take Batch Attendance &rarr;
        </button>
      </div>
    </div>
  )
}
