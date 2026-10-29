import { getDashboardData } from '@/services/dashboardService'
import { DashboardClient } from '@/components/dashboard/DashboardClient'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'ClassPilot | Academy Management Dashboard',
  description:
    'Comprehensive management platform for tuition and coaching academies. Monitor admissions, batches, attendance, and fee collections.',
}

export default async function HomePage() {
  const initialData = await getDashboardData()

  return <DashboardClient initialData={initialData} />
}
