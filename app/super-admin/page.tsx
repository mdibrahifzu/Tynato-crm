'use client'

import '@/app/super-admin/super-admin-dark.css'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { getSuperAdminDashboard, type SuperAdminDashboard } from '@/app/lib/api'
import {
  Alert,
  Badge,
  Card,
  PageHeader,
  Skeleton,
  StatCard,
  formatApiError,
} from '@/app/super-admin/_components/ui'

const quickLinks = [
  { label: 'Organizations', href: '/super-admin/organizations' },
  { label: 'Modules', href: '/super-admin/modules' },
  { label: 'Audit logs', href: '/super-admin/audit-logs' },
]

export default function SuperAdminDashboardPage() {
  const [stats, setStats] = useState<SuperAdminDashboard | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getSuperAdminDashboard()
      .then((data) => {
        if (!cancelled) setStats(data)
      })
      .catch((err) => {
        if (!cancelled) setError(formatApiError(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <section className="sa-dark min-h-screen p-5 sm:p-8">
      <PageHeader
        eyebrow="Platform"
        title="Dashboard"
        description="Organizations, users and access across the Tynato platform."
      />

      {error && <Alert title="Unable to load the dashboard">{error}</Alert>}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      ) : stats ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Organizations" value={stats.organizations.total} />
            <StatCard label="Active" value={stats.organizations.active} />
            <StatCard
              label="Suspended"
              value={stats.organizations.suspended}
              hint={stats.organizations.suspended > 0 ? 'Review in Organizations' : 'None'}
            />
            <StatCard label="Users" value={stats.users} />
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <Card>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-sm font-semibold text-white">Super administrators</h2>
                  <p className="mt-1 text-sm text-slate-400">
                    Accounts with platform-level access. Keep this count as low as possible.
                  </p>
                </div>
                <Badge tone="info">{stats.super_admins}</Badge>
              </div>
            </Card>

            <Card>
              <h2 className="text-sm font-semibold text-white">Quick actions</h2>
              <p className="mt-1 text-sm text-slate-400">Go straight to the areas that need attention.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {quickLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="rounded-lg border border-blue-500/20 bg-blue-500/10 px-3 py-2 text-xs font-medium text-blue-300 transition hover:bg-blue-500/20"
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            </Card>
          </div>
        </>
      ) : null}
    </section>
  )
}