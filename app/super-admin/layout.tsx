'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { getAppSession } from '@/app/lib/api'
import SuperAdminSidebar from '@/app/components/SuperAdminSidebar'

export default function SuperAdminLayout({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [state, setState] = useState<'checking' | 'allowed' | 'denied'>('checking')

  useEffect(() => {
    let cancelled = false

    getAppSession()
      .then((session) => {
        if (cancelled) return
        if (session.is_super_admin) {
          setState('allowed')
        } else {
          setState('denied')
          router.replace('/dashboard')
        }
      })
      .catch(() => {
        if (cancelled) return
        setState('denied')
        router.replace('/login')
      })

    return () => {
      cancelled = true
    }
  }, [router])

  if (state !== 'allowed') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#070d1a] text-sm text-slate-400">
        Checking access…
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-0 flex overflow-hidden bg-[#070d1a] text-slate-200">
      <SuperAdminSidebar />
      <main className="min-w-0 flex-1 overflow-y-auto bg-[#070d1a]">{children}</main>
    </div>
  )
}