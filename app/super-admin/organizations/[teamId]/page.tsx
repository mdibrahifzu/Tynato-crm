'use client'

import '@/app/super-admin/super-admin-dark.css'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { formatApiError } from '@/app/super-admin/_components/ui'
import {
  getOrganization,
  getOrganizationModules,
  updateOrganizationModule,
  updateOrganizationStatus,
  type Organization,
  type OrganizationModuleSetting,
} from '@/app/lib/api'
import IntegrationKeys from './IntegrationKeys'

/* Inline !important wins over any global stylesheet rule on <select>. */
function darkSelect(el: HTMLSelectElement | null) {
  if (!el) return
  el.style.setProperty('background', '#111d36', 'important')
  el.style.setProperty('color', '#ffffff', 'important')
  el.style.setProperty('-webkit-text-fill-color', '#ffffff', 'important')
  el.style.setProperty('border', '1px solid #3a5082', 'important')
  el.style.setProperty('color-scheme', 'dark')
}

export default function OrganizationManagePage() {
  const params = useParams()
  const teamId = String(params.teamId)

  const [organization, setOrganization] = useState<Organization | null>(null)
  const [modules, setModules] = useState<OrganizationModuleSetting[]>([])
  const [loading, setLoading] = useState(true)
  const [savingModule, setSavingModule] = useState<string | null>(null)
  const [savingStatus, setSavingStatus] = useState(false)
  const [error, setError] = useState('')

  const busy = savingStatus || savingModule !== null

  /* =========================================================
     LOAD
     ========================================================= */

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        setLoading(true)
        setError('')

        const [org, moduleData] = await Promise.all([
          getOrganization(teamId),
          getOrganizationModules(teamId),
        ])

        if (cancelled) return

        setOrganization(org)
        setModules(moduleData.modules)
      } catch (err) {
        if (!cancelled) setError(formatApiError(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [teamId])

  /* =========================================================
     ACTIONS: the change is applied when the server responds
     ========================================================= */

  async function toggleOrganizationStatus() {
    if (!organization || busy) return
    const next = organization.status === 'active' ? 'suspended' : 'active'

    setError('')
    setSavingStatus(true)
    try {
      const updated = await updateOrganizationStatus(organization.id, next)
      setOrganization((prev) => (prev ? { ...prev, ...updated } : updated))

      // The backend computes effective module access, so reload it.
      const refreshed = await getOrganizationModules(teamId)
      setModules(refreshed.modules)
    } catch (err) {
      setError(formatApiError(err))
    } finally {
      setSavingStatus(false)
    }
  }

  async function changeModuleOverride(
    module: OrganizationModuleSetting,
    override: boolean | null,
  ) {
    if (busy) return

    setError('')
    setSavingModule(module.module_key)
    try {
      const updated = await updateOrganizationModule(teamId, module.module_key, override)
      setModules((prev) =>
        prev.map((item) =>
          item.module_key !== updated.module_key
            ? item
            : {
                ...item,
                global_enabled: updated.global_enabled,
                organization_override: updated.access_override,
                effective_enabled: updated.effective_enabled,
              },
        ),
      )
    } catch (err) {
      setError(formatApiError(err))
    } finally {
      setSavingModule(null)
    }
  }

  /* =========================================================
     LOADING AND NOT FOUND
     ========================================================= */

  if (loading) {
    return (
      <section className="sa-dark min-h-screen p-5 sm:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-64 rounded bg-white/5" />
          <div className="h-28 rounded-2xl bg-white/[0.03]" />
          <div className="h-96 rounded-2xl bg-white/[0.03]" />
        </div>
      </section>
    )
  }

  if (!organization) {
    return (
      <section className="sa-dark min-h-screen p-5 sm:p-8">
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-5">
          <p className="font-medium text-red-300">Failed to load organization</p>
          <p className="mt-1 text-sm text-red-400/80">{error || 'Organization not found.'}</p>
        </div>
      </section>
    )
  }

  /* =========================================================
     PAGE
     ========================================================= */

  return (
    <section className="sa-dark min-h-screen p-5 sm:p-8">
      {/* Header */}
      <div className="mb-6">
        <Link
          href="/super-admin/organizations"
          className="text-sm text-slate-500 transition hover:text-slate-300"
        >
          ← Back to Organizations
        </Link>

        <div className="mt-4">
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            {organization.name}
          </h1>
          <p className="mt-1 font-mono text-xs text-slate-500">{organization.id}</p>
        </div>
      </div>

      {error && (
        <div className="mb-6 rounded-xl border border-red-500/20 bg-red-500/10 p-4">
          <p className="text-sm text-red-300">{error}</p>
        </div>
      )}

      {/* Organization overview */}
      <div className="mb-8 grid gap-4 lg:grid-cols-[1fr_auto]">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <Info
              label="Owner"
              value={organization.owner_name || organization.owner_email || '—'}
              secondary={organization.owner_email || undefined}
            />
            <Info label="Plan" value={organization.plan || '—'} />
            <Info
              label="Members"
              value={organization.member_limit ? `Limit ${organization.member_limit}` : '—'}
            />
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-500">Status</p>
              <span
                className={[
                  'mt-2 inline-flex rounded-full px-3 py-1 text-xs font-medium',
                  organization.status === 'active'
                    ? 'bg-emerald-500/10 text-emerald-400'
                    : 'bg-amber-500/10 text-amber-300',
                ].join(' ')}
              >
                {organization.status}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={toggleOrganizationStatus}
          className={[
            'rounded-xl border px-5 py-3 text-sm font-medium transition',
            'disabled:cursor-not-allowed disabled:opacity-50',
            organization.status === 'active'
              ? 'border-amber-500/20 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
              : 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20',
          ].join(' ')}
        >
          {savingStatus
            ? 'Saving…'
            : organization.status === 'active'
              ? 'Suspend Organization'
              : 'Activate Organization'}
        </button>
      </div>

      {/* Feature access */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03]">
        <div className="border-b border-white/10 p-6">
          <h2 className="text-lg font-semibold text-white">Feature Access</h2>
          <p className="mt-1 text-sm text-slate-400">
            Control which platform modules are available to this organization.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[950px] text-sm">
            <thead className="border-b border-white/10 bg-white/[0.02]">
              <tr className="text-left text-slate-500">
                <th className="px-6 py-4">Module</th>
                <th className="px-6 py-4 text-center">Global</th>
                <th className="px-6 py-4 text-center">Organization</th>
                <th className="px-6 py-4 text-center">Access</th>
                <th className="px-6 py-4 text-right">Override</th>
              </tr>
            </thead>

            <tbody>
              {modules.map((module) => {
                const globalEnabled = module.global_enabled
                const override = module.organization_override
                const accessEnabled = organization.status === 'active' && module.effective_enabled
                const saving = savingModule === module.module_key

                return (
                  <tr key={module.module_key} className="border-b border-white/5 last:border-0">
                    <td className="px-6 py-4">
                      <div className="font-medium text-white">{module.module_name}</div>
                      <div className="mt-1 text-xs text-slate-500">{module.module_key}</div>
                    </td>

                    <td className="px-6 py-4 text-center">
                      {globalEnabled ? (
                        <span className="inline-flex rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400">
                          ON
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-3 py-1 text-xs font-medium text-red-300">
                          🔒 OFF
                        </span>
                      )}
                    </td>

                    <td className="px-6 py-4 text-center">
                      {override === null ? (
                        <span className="inline-flex rounded-full bg-slate-500/10 px-3 py-1 text-xs font-medium text-slate-300">
                          INHERIT
                        </span>
                      ) : override ? (
                        <span className="inline-flex rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400">
                          ENABLED
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-red-500/10 px-3 py-1 text-xs font-medium text-red-300">
                          DISABLED
                        </span>
                      )}
                    </td>

                    <td className="px-6 py-4 text-center">
                      {accessEnabled ? (
                        <span className="inline-flex rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400">
                          Available
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
                          🔒 Locked
                        </span>
                      )}
                    </td>

                    <td className="px-6 py-4 text-right">
                      <select
                        ref={darkSelect}
                        value={override === null ? 'inherit' : override ? 'enabled' : 'disabled'}
                        disabled={saving || organization.status !== 'active'}
                        onChange={(event) => {
                          const value = event.target.value
                          const nextOverride = value === 'inherit' ? null : value === 'enabled'
                          void changeModuleOverride(module, nextOverride)
                        }}
                        className="rounded-lg border border-white/10 bg-[#0b1526] px-3 py-2 text-xs text-white outline-none transition focus:border-blue-500/50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <option value="inherit">Inherit Global</option>
                        <option value="enabled">Enable for Organization</option>
                        <option value="disabled">Disable for Organization</option>
                      </select>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tenant keys */}
      <div className="mt-8">
        <IntegrationKeys teamId={teamId} />
      </div>
    </section>
  )
}

/* =========================================================
   INFO
   ========================================================= */

function Info({
  label,
  value,
  secondary,
}: {
  label: string
  value: string
  secondary?: string
}) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 font-medium text-white">{value}</p>
      {secondary && secondary !== value && (
        <p className="mt-1 text-xs text-slate-500">{secondary}</p>
      )}
    </div>
  )
}