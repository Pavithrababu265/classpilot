'use client'

import React, { useState } from 'react'
import {
  AlertTriangle,
  Send,
  Check,
  PhoneCall,
  Clock,
  Sparkles,
  ExternalLink,
} from 'lucide-react'
import type { FeeReminder } from '@/types/dashboard'

interface PendingFeeRemindersProps {
  reminders: FeeReminder[]
}

export function PendingFeeReminders({ reminders: initialReminders }: PendingFeeRemindersProps) {
  const [reminders, setReminders] = useState<FeeReminder[]>(initialReminders)
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  const handleSendReminder = (id: string, name: string) => {
    setReminders((prev) =>
      prev.map((r) => (r.id === id ? { ...r, reminderSent: true } : r))
    )
    setToastMessage(`Automated payment reminder sent to parent of ${name}`)
    setTimeout(() => setToastMessage(null), 3500)
  }

  const handleRemindAll = () => {
    setReminders((prev) => prev.map((r) => ({ ...r, reminderSent: true })))
    setToastMessage(`Payment reminder notifications dispatched to all ${reminders.length} overdue accounts`)
    setTimeout(() => setToastMessage(null), 3500)
  }

  const totalOverdue = reminders.reduce((acc, curr) => {
    const numeric = parseInt(curr.dueAmount.replace(/[^0-9]/g, ''), 10)
    return acc + (isNaN(numeric) ? 0 : numeric)
  }, 0)

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 sm:p-6 shadow-xl backdrop-blur flex flex-col justify-between">
      <div>
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white tracking-tight">
                  Fee Due Reminders
                </h3>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20">
                  {reminders.length} Overdue
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Pending installments requiring automated SMS & WhatsApp notification
              </p>
            </div>
          </div>

          <button
            onClick={handleRemindAll}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors self-start sm:self-auto"
          >
            <Send className="h-3 w-3 text-indigo-400" />
            Remind All
          </button>
        </div>

        {/* Feedback Toast Banner */}
        {toastMessage && (
          <div className="mt-3 p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-fadeIn">
            <Check className="h-4 w-4 text-emerald-400" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Reminders List */}
        <div className="mt-4 space-y-3">
          {reminders.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-800/70 bg-slate-950/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-slate-700 transition-colors"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-white text-xs">
                    {item.studentName}
                  </span>
                  <span className="text-[10px] text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded">
                    {item.batchCode}
                  </span>
                  <span className="text-[10px] font-semibold text-rose-400 bg-rose-500/10 border border-rose-500/20 px-1.5 py-0.5 rounded">
                    {item.overdueDays}d overdue
                  </span>
                </div>

                <div className="flex items-center gap-3 text-[11px] text-slate-400 flex-wrap">
                  <span>{item.courseName}</span>
                  <span>&bull;</span>
                  <span className="flex items-center gap-1 text-slate-300">
                    <PhoneCall className="h-3 w-3 text-slate-500" />
                    {item.parentContact}
                  </span>
                </div>
              </div>

              {/* Amount & Action Button */}
              <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800/60">
                <div className="text-left sm:text-right">
                  <p className="text-[10px] text-slate-400 font-medium">Overdue Balance</p>
                  <p className="text-sm font-bold font-mono text-rose-300">
                    {item.dueAmount}
                  </p>
                </div>

                <button
                  onClick={() => handleSendReminder(item.id, item.studentName)}
                  disabled={item.reminderSent}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    item.reminderSent
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 cursor-default'
                      : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm shadow-indigo-600/30 active:scale-95'
                  }`}
                >
                  {item.reminderSent ? (
                    <>
                      <Check className="h-3 w-3" />
                      <span>Sent</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-3 w-3" />
                      <span>Send Reminder</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}

          {reminders.length === 0 && (
            <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl p-4">
              <p className="font-semibold text-slate-300">No overdue fee records</p>
              <p className="text-[11px] text-slate-500 mt-1">
                Fee tracking and payment transactions table will be added in the next database migration.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Footer Summary */}
      <div className="mt-4 pt-3 border-t border-slate-800/70 flex items-center justify-between text-xs text-slate-400">
        <span>
          Total pending for flagged accounts:{' '}
          <strong className="text-white font-mono">₹{totalOverdue.toLocaleString('en-IN')}</strong>
        </span>
        <button
          onClick={() => alert('Opening Full Fee Management Module (Simulated for Demo)')}
          className="text-indigo-400 hover:text-indigo-300 font-semibold"
        >
          View All Fees &rarr;
        </button>
      </div>
    </div>
  )
}
