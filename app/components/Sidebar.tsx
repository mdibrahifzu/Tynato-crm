'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState } from 'react'
import { clearDashboardMetrics } from '@/app/lib/dashboard-metrics'
import { clearLeadCaches } from '@/app/lib/lead-actions'
import NotificationBell from './NotificationBell'
import PushEnable from './PushEnable'
import { supabase } from '@/app/lib/supabase'

type MenuIconName =
  | 'dashboard'
  | 'leads'
  | 'custom-lead'
  | 'audio'
  | 'invoice'
  | 'users'
  | 'integrations'
  | 'sales-call'

type MenuItem = {
  label: string
  href: string
  icon: MenuIconName
}

const MENUS: MenuItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: 'dashboard' },
  { label: 'Leads', href: '/leads', icon: 'leads' },
  { label: 'Custom Lead', href: '/custom-lead', icon: 'custom-lead' },
  { label: 'Upload Audio', href: '/audio', icon: 'audio' },
  { label: 'Invoices', href: '/invoices', icon: 'invoice' },
  { label: 'Users', href: '/users', icon: 'users' },
  { label: 'Integrations', href: '/integrations', icon: 'integrations' },
  { label: 'Sales Call', href: '/sales-call', icon: 'sales-call' },
]

function MenuIcon({ name }: { name: MenuIconName }) {
  const common = {
    width: 18,
    height: 18,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  }

  switch (name) {
    case 'dashboard':
      return (
        <svg {...common}>
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.2" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="1.2" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.2" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="1.2" />
        </svg>
      )
    case 'leads':
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3" />
          <path d="M3.5 19c.5-3 2.3-4.5 5.5-4.5s5 1.5 5.5 4.5" />
          <path d="M16 5.5a3 3 0 0 1 0 5.8M17 14.8c2 .5 3.1 1.9 3.5 4.2" />
        </svg>
      )
    case 'custom-lead':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 8v8M8 12h8" />
        </svg>
      )
    case 'audio':
      return (
        <svg {...common}>
          <path d="M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4" />
        </svg>
      )
    case 'invoice':
      return (
        <svg {...common}>
          <path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-11A.5.5 0 0 1 6 20V4.5a1 1 0 0 1 1-1Z" />
          <path d="M14 3.5v4h4M9 12h6M9 15.5h6" />
        </svg>
      )
    case 'users':
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3" />
          <path d="M3.5 19c.5-3 2.3-4.5 5.5-4.5s5 1.5 5.5 4.5M16 7a2.5 2.5 0 1 1 0 5M17 15c1.9.6 3 1.9 3.3 4" />
        </svg>
      )
    case 'integrations':
      return (
        <svg {...common}>
          <path d="M8.5 7.5h-2a3 3 0 0 0 0 6h3M15.5 7.5h2a3 3 0 0 1 0 6h-3M8 10.5h8" />
          <path d="M9 4.5h6v15H9z" />
        </svg>
      )
    case 'sales-call':
      return (
        <svg {...common}>
          <path d="M7 3.8 4.8 5c-.8.5-1.1 1.5-.8 2.4 1.8 5.2 5.4 8.8 10.6 10.6.9.3 1.9 0 2.4-.8l1.2-2.2-4-2-1.3 1.5a13 13 0 0 1-4.4-4.4L10 8.8l-3-5Z" />
        </svg>
      )
  }
}

function isMenuActive(pathname: string, href: string) {
  if (pathname === href) return true
  if (href === '/audio' && pathname.startsWith('/audio/evaluation/')) return true
  if (href === '/integrations' && pathname.startsWith('/integrations/')) return true
  return false
}

export default function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const [signingOut, setSigningOut] = useState(false)

  async function handleLogout() {
    if (signingOut) return
    setSigningOut(true)

    try {
      const { error } = await supabase.auth.signOut()
      if (error) console.error('Logout failed:', error)
    } finally {
      clearLeadCaches()
      clearDashboardMetrics()
      router.replace('/login')
    }
  }

  const settingsActive = pathname === '/settings'

  return (
    <aside
      aria-label="Main navigation"
      className="sticky top-0 z-[120] flex h-screen w-[248px] shrink-0 flex-col border-r bg-[var(--bg-sidebar)] p-3 sm:p-4 max-lg:w-[78px] max-lg:px-3"
      style={{ borderColor: 'var(--border-soft)' }}
    >
      <div className="shrink-0">
        <Link
          href="/dashboard"
          className="mb-5 flex items-center gap-3 rounded-lg px-2 py-2"
          aria-label="Tynato CRM dashboard"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-base font-bold text-white">
            T
          </span>
          <span className="min-w-0 max-lg:hidden">
            <span className="block text-base font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Tynato CRM
            </span>
            <span className="mt-0.5 block text-[10px] uppercase tracking-[0.16em]" style={{ color: 'var(--text-muted)' }}>
              Sales workspace
            </span>
          </span>
        </Link>
      </div>

      <nav className="crm-sidebar-nav min-h-0 flex-1 space-y-1 overflow-x-hidden overflow-y-auto pr-1" aria-label="Workspace">
        {MENUS.map((menu) => {
          const active = isMenuActive(pathname, menu.href)
          return (
            <Link
              key={menu.href}
              href={menu.href}
              aria-current={active ? 'page' : undefined}
              title={menu.label}
              className={`group flex min-h-11 min-w-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors max-lg:justify-center ${
                active ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-surface)]'
              }`}
              style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}
            >
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md"
                style={{
                  background: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  color: active ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                <MenuIcon name={menu.icon} />
              </span>
              <span className="min-w-0 truncate max-lg:hidden">{menu.label}</span>
            </Link>
          )
        })}
      </nav>

      <div className="mt-3 shrink-0 space-y-1 border-t pt-3" style={{ borderColor: 'var(--border-soft)' }}>
        <div className="crm-sidebar-push">
          <PushEnable />
        </div>

        <NotificationBell placement="up" />

        <Link
          href="/settings"
          aria-current={settingsActive ? 'page' : undefined}
          title="Settings"
          className={`flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors max-lg:justify-center ${
            settingsActive ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-surface)]'
          }`}
          style={{ color: settingsActive ? 'var(--accent)' : 'var(--text-muted)' }}
        >
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md"
            style={{
              background: settingsActive ? 'var(--accent-soft)' : 'var(--bg-surface)',
              color: settingsActive ? 'var(--accent)' : 'var(--text-muted)',
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="m19.4 15 .1.1 1.1.9-1.5 2.6-1.4-.5a7.8 7.8 0 0 1-1.5.9l-.3 1.5h-3l-.3-1.5a7.8 7.8 0 0 1-1.5-.9l-1.4.5-1.5-2.6 1.1-.9a7.2 7.2 0 0 1 0-1.8l-1.1-.9 1.5-2.6 1.4.5a7.8 7.8 0 0 1 1.5-.9l.3-1.5h3l.3 1.5a7.8 7.8 0 0 1 1.5.9l1.4-.5 1.5 2.6-1.1.9a7.2 7.2 0 0 1-.1 1.7Z" />
            </svg>
          </span>
          <span className="max-lg:hidden">Settings</span>
        </Link>

        <button
          type="button"
          onClick={() => void handleLogout()}
          disabled={signingOut}
          title="Logout"
          className="mt-1 flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors hover:bg-rose-50 disabled:cursor-wait disabled:opacity-60 max-lg:justify-center"
          style={{ color: '#b42318' }}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-rose-50 text-rose-700">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M10 17l5-5-5-5M15 12H3" />
              <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
            </svg>
          </span>
          <span className="max-lg:hidden">{signingOut ? 'Signing out…' : 'Logout'}</span>
        </button>
      </div>
    </aside>
  )
}
