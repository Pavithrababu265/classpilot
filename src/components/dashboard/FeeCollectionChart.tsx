'use client'

import React, { useState } from 'react'
import {
  TrendingUp,
  Download,
  Calendar,
  DollarSign,
  ArrowUpRight,
} from 'lucide-react'
import type { MonthlyCollection } from '@/types/dashboard'

interface FeeCollectionChartProps {
  data: MonthlyCollection[]
}

export function FeeCollectionChart({ data }: FeeCollectionChartProps) {
  const [selectedMonth, setSelectedMonth] = useState<string | null>('Oct')

  if (!data || data.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 sm:p-6 shadow-xl backdrop-blur">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800/80">
          <div>
            <h3 className="text-base font-bold text-white tracking-tight">Monthly Fee Collection</h3>
            <p className="text-xs text-slate-400 mt-1">Tuition fee billing and receipts</p>
          </div>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
            Schema Pending
          </span>
        </div>
        <div className="py-16 text-center">
          <p className="text-xs font-semibold text-slate-300">No fee collection records</p>
          <p className="text-[11px] text-slate-500 mt-1 max-w-sm mx-auto">
            Fee billing and payments schema will be introduced in an upcoming migration. Switch to Demo Preview to view simulated collection analytics.
          </p>
        </div>
      </div>
    )
  }

  const maxVal = Math.max(...data.map((d) => Math.max(d.collected, d.target)))

  const totalCollected = data.reduce((acc, curr) => acc + curr.collected, 0)
  const totalTarget = data.reduce((acc, curr) => acc + curr.target, 0)
  const collectionRate = totalTarget > 0 ? Math.round((totalCollected / totalTarget) * 100) : 0

  const activeMonthData =
    data.find((d) => d.month === selectedMonth) || data[data.length - 1]

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 sm:p-6 shadow-xl backdrop-blur">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800/80">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-white tracking-tight">
              Monthly Fee Collection
            </h3>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
              <TrendingUp className="h-3 w-3" /> +14.2% YoY
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Tracking actual tuition fee receipts versus projected monthly targets
          </p>
        </div>

        {/* Legend & Period */}
        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-sm bg-indigo-500"></span>
            <span className="text-slate-300">Collected</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-sm bg-slate-700"></span>
            <span className="text-slate-400">Target</span>
          </div>
          <button
            onClick={() => alert('Exporting monthly fee collection report (Simulated)...')}
            className="p-1.5 rounded-lg border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title="Export Data"
          >
            <Download className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Summary KPI Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-5">
        <div className="p-3 rounded-xl bg-slate-950/50 border border-slate-800/60">
          <p className="text-[11px] text-slate-400 font-medium">Total Received (H1)</p>
          <p className="text-base sm:text-lg font-bold text-white font-mono mt-0.5">
            ₹{(totalCollected / 100000).toFixed(1)}L
          </p>
        </div>

        <div className="p-3 rounded-xl bg-slate-950/50 border border-slate-800/60">
          <p className="text-[11px] text-slate-400 font-medium">H1 Target</p>
          <p className="text-base sm:text-lg font-bold text-slate-300 font-mono mt-0.5">
            ₹{(totalTarget / 100000).toFixed(1)}L
          </p>
        </div>

        <div className="p-3 rounded-xl bg-slate-950/50 border border-slate-800/60">
          <p className="text-[11px] text-slate-400 font-medium">Achievement Rate</p>
          <p className="text-base sm:text-lg font-bold text-emerald-400 font-mono mt-0.5">
            {collectionRate}%
          </p>
        </div>

        <div className="p-3 rounded-xl bg-slate-950/50 border border-slate-800/60">
          <p className="text-[11px] text-slate-400 font-medium">Selected ({activeMonthData.month})</p>
          <p className="text-base sm:text-lg font-bold text-indigo-400 font-mono mt-0.5">
            {activeMonthData.formattedCollected}
          </p>
        </div>
      </div>

      {/* Chart Visual Bars */}
      <div className="mt-4 pt-6 pb-2">
        <div className="h-52 w-full flex items-end justify-between gap-2 sm:gap-6 px-1 sm:px-4">
          {data.map((item) => {
            const isSelected = selectedMonth === item.month
            const collectedHeight = Math.round((item.collected / maxVal) * 100)
            const targetHeight = Math.round((item.target / maxVal) * 100)
            const isTargetMet = item.collected >= item.target

            return (
              <div
                key={item.month}
                onClick={() => setSelectedMonth(item.month)}
                className="flex-1 flex flex-col items-center h-full justify-end group cursor-pointer"
              >
                {/* Hover Tooltip Value */}
                <div
                  className={`text-[10px] font-mono transition-all duration-200 mb-1.5 ${
                    isSelected
                      ? 'text-indigo-400 font-bold opacity-100 scale-105'
                      : 'text-slate-500 opacity-80 group-hover:opacity-100 group-hover:text-slate-200'
                  }`}
                >
                  {item.formattedCollected}
                </div>

                {/* Bars Container */}
                <div className="w-full flex items-end justify-center gap-1.5 sm:gap-2 h-40 relative px-1">
                  {/* Target Bar (Background reference) */}
                  <div
                    style={{ height: `${targetHeight}%` }}
                    className="w-1/2 max-w-[20px] rounded-t-md bg-slate-800/80 border-t border-slate-700/60 transition-all duration-300 group-hover:bg-slate-700/80"
                    title={`Target: ${item.formattedTarget}`}
                  />

                  {/* Collected Bar */}
                  <div
                    style={{ height: `${collectedHeight}%` }}
                    className={`w-1/2 max-w-[20px] rounded-t-md transition-all duration-300 ${
                      isSelected
                        ? 'bg-gradient-to-t from-indigo-700 via-indigo-600 to-indigo-400 shadow-lg shadow-indigo-600/30'
                        : isTargetMet
                        ? 'bg-gradient-to-t from-indigo-700 to-indigo-500 group-hover:from-indigo-600 group-hover:to-indigo-400'
                        : 'bg-gradient-to-t from-indigo-800 to-indigo-600 group-hover:from-indigo-700 group-hover:to-indigo-500'
                    }`}
                    title={`Collected: ${item.formattedCollected}`}
                  />
                </div>

                {/* Month Label */}
                <div className="mt-3 text-center">
                  <span
                    className={`text-xs font-semibold block transition-colors ${
                      isSelected
                        ? 'text-white border-b-2 border-indigo-500 pb-0.5'
                        : 'text-slate-400 group-hover:text-slate-200'
                    }`}
                  >
                    {item.month}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Selected Month Insight Footer */}
      <div className="mt-4 pt-3 border-t border-slate-800/70 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-400 gap-2">
        <div className="flex items-center gap-2">
          <Calendar className="h-3.5 w-3.5 text-indigo-400" />
          <span>
            {activeMonthData.month} Performance: Collected{' '}
            <strong className="text-white font-mono">{activeMonthData.formattedCollected}</strong>{' '}
            against target of{' '}
            <strong className="text-slate-300 font-mono">{activeMonthData.formattedTarget}</strong>.
          </span>
        </div>
        <span
          className={`font-semibold font-mono ${
            activeMonthData.collected >= activeMonthData.target
              ? 'text-emerald-400'
              : 'text-amber-400'
          }`}
        >
          {Math.round((activeMonthData.collected / activeMonthData.target) * 100)}% of target achieved
        </span>
      </div>
    </div>
  )
}
