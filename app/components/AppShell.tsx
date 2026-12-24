'use client'

import { usePathname } from 'next/navigation'
import Sidebar from './Sidebar'

const NO_SHELL_PREFIXES = [
  '/login',
  '/register',
  '/data-deletion-status',
  '/sales-scheduling',
  '/super-admin',
]

const NO_SHELL_EXACT = [
  '/',
  '/pricing',
]

export default function AppShell({
  children,
}: {
  children: React.ReactNode
}) {
  const pathname = usePathname()

  const isPublic =
    NO_SHELL_EXACT.includes(pathname) ||
    NO_SHELL_PREFIXES.some(
      (prefix) =>
        pathname === prefix ||
        pathname.startsWith(`${prefix}/`)
    )

  if (isPublic) {
    return <>{children}</>
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="min-w-0 flex-1">
        {children}
      </div>
    </div>
  )
}