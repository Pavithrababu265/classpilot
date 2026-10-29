import React from 'react'
import {
  Users,
  BookOpen,
  CalendarCheck,
  CreditCard,
  TrendingUp,
  TrendingDown,
} from 'lucide-react'
import type { MetricSummary } from '@/types/dashboard'

const iconMap = {
  users: Users,
  'book-open': BookOpen,
  'calendar-check': CalendarCheck,
  'credit-card': CreditCard,
} as const

const colorClassesMap = {
  emerald: {
    iconBg: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    badge: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    glow: 'group-hover:shadow-emerald-500/10',
  },
  rose: {
    iconBg: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
    badge: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
    glow: 'group-hover:shadow-rose-500/10',
  },
  amber: {
    iconBg: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    badge: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    glow: 'group-hover:shadow-amber-500/10',
  },
  indigo: {
    iconBg: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20',
    badge: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20',
    glow: 'group-hover:shadow-indigo-500/10',
  },
} as const

interface MetricCardProps {
  metric: MetricSummary
}

export function MetricCard({ metric }: MetricCardProps) {
  const Icon = iconMap[metric.iconName] || Users
  const colors = colorClassesMap[metric.accentColor] || colorClassesMap.indigo

  return (
    <div
      className={`group relative rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 shadow-lg backdrop-blur transition-all duration-300 hover:border-slate-700 hover:bg-slate-900/90 hover:shadow-xl ${colors.glow}`}
    >
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <p className="text-xs font-medium text-slate-400 tracking-wide uppercase">
              {metric.title}
            </p>
            {metric.sourceTag && (
              <span
                className={`text-[9px] font-semibold px-1.5 py-0.5 rounded border ${
                  metric.isLive
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
              >
                {metric.sourceTag}
              </span>
            )}
          </div>
          <h3 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-mono">
            {metric.value}
          </h3>
        </div>

        <div
          className={`p-2.5 rounded-xl border ${colors.iconBg} transition-transform group-hover:scale-110`}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-slate-800/70 pt-3">
        <div className="flex items-center gap-1.5 text-xs">
          <span
            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-semibold text-[11px] border ${
              metric.isPositive
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
            }`}
          >
            {metric.isPositive ? (
              <TrendingUp className="h-3 w-3" />
            ) : (
              <TrendingDown className="h-3 w-3" />
            )}
            {metric.isPositive ? `+${metric.changePercent}%` : `${metric.changePercent}%`}
          </span>
          <span className="text-[11px] text-slate-400 truncate">{metric.periodLabel}</span>
        </div>

        {metric.subValue && (
          <span className="text-[11px] text-slate-500 font-medium truncate hidden sm:inline">
            {metric.subValue}
          </span>
        )}
      </div>
    </div>
  )
}
