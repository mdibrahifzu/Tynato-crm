'use client'

import '@/app/super-admin/super-admin-dark.css'

import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import {
  getOrganizations,
  updateOrganizationStatus,
  type Organization,
} from '@/app/lib/api'
import {
  Alert,
  Badge,
  PageHeader,
  Skeleton,
  buttonClass,
  formatApiError,
} from '@/app/super-admin/_components/ui'

export default function OrganizationsPage() {
  const [organizations, setOrganizations] = useState<Organization[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [savingId, setSavingId] = useState<string | null>(null)

  async function load(term = '') {
    setLoading(true)
    setError('')
    try {
      setOrganizations(await getOrganizations(term.trim()))
    } catch (err) {
      setError(formatApiError(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  function handleSearch(event: FormEvent) {
    event.preventDefault()
    setNotice('')
    void load(search)
  }

  async function toggleStatus(org: Organization) {
    if (savingId) return
    const next = org.status === 'active' ? 'suspended' : 'active'
    setError('')
    setNotice('')
    setSavingId(org.id)
    try {
      const updated = await updateOrganizationStatus(org.id, next)
      setOrganizations((current) =>
        current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
      )
      setNotice(`${org.name || 'Organization'} is now ${next}.`)
    } catch (err) {
      setError(formatApiError(err))
    } finally {
      setSavingId(null)
    }
  }

  return (
    <section className="sa-dark min-h-screen p-5 sm:p-8">
      <PageHeader
        eyebrow="Platform"
        title="Organizations"
        description="Customer organizations, their owners and current status. Suspending an organization blocks every member at their next request."
      />

      {notice && <Alert tone="success" title={notice} />}
      {error && <Alert title="Unable to update organizations">{error}</Alert>}

      <form onSubmit={handleSearch} className="mb-6 flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by name, owner name or email"
          maxLength={100}
          className="w-full max-w-md rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white outline-none [color-scheme:dark] placeholder:text-slate-500 focus:border-blue-400/60 focus:ring-2 focus:ring-blue-500/30"
        />
        <button type="submit" disabled={loading} className={buttonClass.primary}>
          {loading ? 'Searching…' : 'Search'}
        </button>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-white/10">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="border-b border-white/10 bg-white/[0.03] text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Organization</th>
              <th className="px-4 py-3 font-medium">Owner</th>
              <th className="px-4 py-3 font-medium">Plan</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-10">
                  <Skeleton className="h-8" />
                </td>
              </tr>
            ) : organizations.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                  {error ? 'Organizations could not be loaded.' : 'No organizations match this search.'}
                </td>
              </tr>
            ) : (
              organizations.map((org) => {
                const saving = savingId === org.id
                return (
                  <tr key={org.id} className="border-b border-white/5 last:border-b-0 hover:bg-white/[0.02]">
                    <td className="px-4 py-4">
                      <div className="font-medium text-white">{org.name || 'Unnamed organization'}</div>
                      <div className="mt-1 font-mono text-[11px] text-slate-500">{org.id}</div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="text-slate-200">{org.owner_name || '—'}</div>
                      <div className="mt-1 text-xs text-slate-500">{org.owner_email || '—'}</div>
                    </td>
                    <td className="px-4 py-4 capitalize text-slate-300">{org.plan || '—'}</td>
                    <td className="px-4 py-4">
                      <Badge tone={org.status === 'active' ? 'success' : 'warning'}>
                        {org.status === 'active' ? 'Active' : 'Suspended'}
                      </Badge>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex justify-end gap-2">
                        <Link
                          href={`/super-admin/organizations/${org.id}`}
                          className="rounded-lg border border-blue-500/20 bg-blue-500/10 px-3 py-2 text-xs font-medium text-blue-300 hover:bg-blue-500/20"
                        >
                          Manage
                        </Link>
                        <button
                          type="button"
                          disabled={savingId !== null}
                          onClick={() => toggleStatus(org)}
                          className={org.status === 'active' ? buttonClass.danger : buttonClass.success}
                        >
                          {saving ? 'Saving…' : org.status === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {!loading && organizations.length > 0 && (
        <p className="mt-4 text-xs text-slate-500">
          Showing {organizations.length} organization{organizations.length === 1 ? '' : 's'}.
        </p>
      )}
    </section>
  )
}