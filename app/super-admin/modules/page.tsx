'use client'

import '@/app/super-admin/super-admin-dark.css'

import { useEffect, useState } from 'react'
import { getGlobalModules, updateGlobalModule, type ModuleSetting } from '@/app/lib/api'
import {
  Alert,
  Badge,
  PageHeader,
  Skeleton,
  buttonClass,
  formatApiError,
} from '@/app/super-admin/_components/ui'

export default function ModulesPage() {
  const [modules, setModules] = useState<ModuleSetting[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [savingKey, setSavingKey] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    getGlobalModules()
      .then((data) => {
        if (!cancelled) setModules(data)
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

  async function toggle(module: ModuleSetting) {
    if (savingKey) return
    setError('')
    setNotice('')
    setSavingKey(module.module_key)
    try {
      const updated = await updateGlobalModule(module.module_key, !module.is_enabled)
      setModules((current) =>
        current.map((item) => (item.module_key === updated.module_key ? updated : item)),
      )
      setNotice(
        `${updated.module_name} is now ${updated.is_enabled ? 'enabled' : 'disabled'} for the platform.`,
      )
    } catch (err) {
      setError(formatApiError(err))
    } finally {
      setSavingKey(null)
    }
  }

  const activeCount = modules.filter((m) => m.is_enabled).length

  return (
    <section className="sa-dark min-h-screen p-5 sm:p-8">
      <PageHeader
        eyebrow="Platform"
        title="Global modules"
        description="Platform-wide switches. A module is available to a team only if it is on here and not overridden for that team."
        actions={
          <Badge tone="neutral">
            {activeCount} of {modules.length} active
          </Badge>
        }
      />

      {notice && <Alert tone="success" title={notice} />}
      {error && <Alert title="Unable to update modules">{error}</Alert>}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : modules.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center text-sm text-slate-400">
          No modules are configured.
        </div>
      ) : (
        <div className="space-y-3">
          {modules.map((module) => {
            const saving = savingKey === module.module_key
            return (
              <div
                key={module.module_key}
                className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="font-medium text-white">{module.module_name}</h2>
                    <Badge tone={module.is_enabled ? 'success' : 'neutral'}>
                      {module.is_enabled ? 'Enabled' : 'Disabled'}
                    </Badge>
                  </div>
                  <p className="mt-1 font-mono text-xs text-slate-500">{module.module_key}</p>
                </div>

                <button
                  type="button"
                  disabled={savingKey !== null}
                  onClick={() => toggle(module)}
                  className={module.is_enabled ? buttonClass.danger : buttonClass.success}
                >
                  {saving
                    ? 'Saving…'
                    : module.is_enabled
                      ? 'Disable globally'
                      : 'Enable globally'}
                </button>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}