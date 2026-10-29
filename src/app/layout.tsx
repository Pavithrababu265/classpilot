import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'ClassPilot | Tuition & Coaching Centre SaaS',
  description:
    'All-in-one management platform for tuition and coaching academies. Streamline classes, students, tutors, and fee tracking.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased selection:bg-indigo-500 selection:text-white">
        {children}
      </body>
    </html>
  )
}
