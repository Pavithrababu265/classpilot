import type { LucideIcon } from 'lucide-react'

export interface MetricSummary {
  id: string
  title: string
  value: string
  subValue?: string
  changePercent: number
  isPositive: boolean
  periodLabel: string
  iconName: 'users' | 'book-open' | 'calendar-check' | 'credit-card'
  accentColor: 'indigo' | 'emerald' | 'amber' | 'rose'
  isLive?: boolean
  sourceTag?: string
}

export type BatchStatus = 'in-progress' | 'upcoming' | 'completed'

export interface BatchScheduleItem {
  id: string
  courseName: string
  batchCode: string
  trainerName: string
  trainerAvatar?: string
  timing: string
  room: string
  enrolledStudents: number
  totalCapacity: number
  status: BatchStatus
  period: 'morning' | 'afternoon' | 'evening'
  isLive?: boolean
}

export type FeeStatus = 'paid' | 'partial' | 'pending'

export interface RecentAdmission {
  id: string
  studentName: string
  studentEmail: string
  avatarInitials: string
  courseName: string
  batchCode: string
  admissionDate: string
  feeStatus: FeeStatus
  totalFee: string
  isLive?: boolean
}

export interface FeeReminder {
  id: string
  studentName: string
  parentContact: string
  courseName: string
  batchCode: string
  dueAmount: string
  dueDate: string
  overdueDays: number
  reminderSent: boolean
  isLive?: boolean
}

export interface MonthlyCollection {
  month: string
  collected: number
  target: number
  formattedCollected: string
  formattedTarget: string
}

export interface SidebarNavItem {
  id: string
  label: string
  href: string
  icon: LucideIcon
  badge?: string | number
}

export interface UserProfile {
  id: string
  email: string
  fullName: string
  role: 'owner' | 'admin' | 'trainer' | 'staff' | 'guest'
  academyId: string | null
  academyName: string
  academySlug?: string
  isAuthenticated: boolean
}

export interface DashboardData {
  dataSource: {
    isConnected: boolean
    hasRealRecords: boolean
    mode: 'live' | 'fallback'
    tenantName: string
    projectEndpoint: string
    details: string
    activeCounts: {
      students: number
      courses: number
      batches: number
    }
  }
  userProfile?: UserProfile
  metrics: MetricSummary[]
  batches: BatchScheduleItem[]
  recentAdmissions: RecentAdmission[]
  monthlyCollections: MonthlyCollection[]
  feeReminders: FeeReminder[]
}
