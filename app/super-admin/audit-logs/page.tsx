'use client'

import '@/app/super-admin/super-admin-dark.css'

import { useEffect, useState } from 'react'
import {
  getAuditLogs,
  type AuditLog,
} from '@/app/lib/api'
import {
  Alert,
  Badge,
  PageHeader,
  Skeleton,
  formatApiError,
} from '@/app/super-admin/_components/ui'

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function loadAuditLogs() {
      try {
        setLoading(true)
        setError('')

        const data = await getAuditLogs(100, 0)

        if (!cancelled) {
          setLogs(data)
        }
      } catch (err) {
        if (!cancelled) {
          setError(formatApiError(err))
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    loadAuditLogs()

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <section className="sa-dark min-h-screen p-5 sm:p-8">
      <PageHeader
        eyebrow="Platform"
        title="Audit logs"
        description="Track privileged platform operations and administrative activity."
      />

      {error && <Alert title="Unable to load audit logs">{error}</Alert>}

      <div className="overflow-x-auto rounded-2xl border border-white/10">
        <table className="w-full min-w-[1100px] text-sm">
          <thead className="border-b border-white/10 bg-white/[0.03] text-xs uppercase tracking-wide text-slate-500">
            <tr className="text-left">
              <th className="px-4 py-3 font-medium">
                Time
              </th>

              <th className="px-4 py-3 font-medium">
                Actor
              </th>

              <th className="px-4 py-3 font-medium">
                Action
              </th>

              <th className="px-4 py-3 font-medium">
                Target
              </th>

              <th className="px-4 py-3 font-medium">
                Target ID
              </th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-10">
                  <Skeleton className="h-8" />
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-10 text-center text-slate-500"
                >
                  {error ? 'Audit logs could not be loaded.' : 'No audit logs yet.'}
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr
                  key={log.id}
                  className="border-b border-white/5 last:border-b-0 hover:bg-white/[0.02]"
                >
                  <td className="whitespace-nowrap px-4 py-4 text-slate-400">
                    {formatDateTime(log.created_at)}
                  </td>

                  <td className="px-4 py-4">
                    <div className="text-slate-300">
                      {log.actor_email ||
                        log.actor_user_id}
                    </div>
                  </td>

                  <td className="px-4 py-4">
                    <Badge tone="info">{log.action}</Badge>
                  </td>

                  <td className="px-4 py-4 text-slate-300">
                    {log.target_type}
                  </td>

                  <td className="px-4 py-4 font-mono text-xs text-slate-500">
                    {log.target_id || '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {!loading && logs.length > 0 && (
        <div className="mt-4 text-xs text-slate-500">
          Showing {logs.length} recent audit log
          {logs.length === 1 ? '' : 's'}.
        </div>
      )}
    </section>
  )
}

function formatDateTime(
  value: string | null | undefined,
) {
  if (!value) {
    return '—'
  }

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return '—'
  }

  return date.toLocaleString()
}