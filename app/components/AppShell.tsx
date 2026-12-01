'use client'

import { usePathname } from 'next/navigation'
import Sidebar from './Sidebar'

// Routes that render full-screen, without the CRM sidebar.
// Prefix matches cover their sub-routes.
const NO_SHELL_PREFIXES = [
  '/login',
  '/register',
  '/data-deletion-status',
  '/sales-scheduling',
  '/super-admin',
]

// The landing page is an exact match only. A prefix of '/' would match every route.
const NO_SHELL_EXACT = ['/']

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  const isPublic =
    NO_SHELL_EXACT.includes(pathname) ||
    NO_SHELL_PREFIXES.some((prefix) => pathname.startsWith(prefix))

  if (isPublic) return <>{children}</>

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}