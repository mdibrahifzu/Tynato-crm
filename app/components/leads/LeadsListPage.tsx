'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { fetchAssignees } from '@/app/lib/lead-actions'
import type { FollowUpAssignee, Lead } from '@/app/lib/lead-types'
import { usePagedList } from '@/app/lib/use-paged-list'
import { useLeadActions } from '@/app/lib/use-lead-actions'
import { LeadRow } from './LeadRow'
import { LeadListSkeleton } from './LeadListSkeleton'

export type PageContext = {
  filters: Record<string, string>
  setFilter: (key: string, value: string) => void
  reload: () => void
}

type Props = {
  title: string
  subtitle: string
  path: string
  defaults: Record<string, string>
  emptyText: string
  header?: (ctx: PageContext) => ReactNode
  upload?: (ctx: PageContext) => ReactNode
}

function SearchBox({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [text, setText] = useState(value)
  const [committed, setCommitted] = useState(value)

  // Follow URL changes (back button, reset) without overwriting new typing.
  useEffect(() => {
    if (value === committed) return
    setCommitted(value)
    setText(value)
  }, [value, committed])

  // One commit per pause in typing.
  useEffect(() => {
    if (text === committed) return
    const timer = window.setTimeout(() => {
      setCommitted(text)
      onCommit(text)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [text, committed, onCommit])

  return (
    <input
      type="search"
      value={text}
      onChange={(e) => setText(e.target.value)}
      placeholder="Search name, phone, email…"
      aria-label="Search leads"
      className="w-full rounded-lg border px-3 py-2 text-sm sm:w-72"
      style={{
        background: 'var(--bg-surface)',
        color: 'var(--text-primary)',
        borderColor: 'var(--border-soft)',
      }}
    />
  )
}

export function LeadsListPage({
  title,
  subtitle,
  path,
  defaults,
  emptyText,
  header,
  upload,
}: Props) {
  const router = useRouter()
  const {
    items,
    setItems,
    loading,
    initialLoading,
    error,
    nextCursor,
    filters,
    setFilter,
    reload,
    sentinelRef,
    isEmpty,
  } = usePagedList<Lead>(path, { defaults })

  const actions = useLeadActions(setItems)
  const [assignees, setAssignees] = useState<FollowUpAssignee[]>([])

  useEffect(() => {
    let alive = true
    fetchAssignees()
      .then((data) => {
        if (alive) setAssignees(data)
      })
      .catch(() => {
        if (alive) setAssignees([])
      })
    return () => {
      alive = false
    }
  }, [])

  const commitSearch = useCallback((v: string) => setFilter('q', v), [setFilter])

  const openAudio = useCallback(
    (lead: Lead) => router.push(`/audio?custom_lead_id=${encodeURIComponent(lead.id)}`),
    [router],
  )

  const ctx: PageContext = { filters, setFilter, reload }
  const filtersActive = Object.entries(filters).some(
    ([key, value]) => Boolean(value) && value !== defaults[key],
  )

  return (
    <div className="flex h-screen w-full min-w-0 overflow-hidden">

      <main className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 lg:p-8">
        <header className="mb-6">
          <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
            {subtitle}
          </p>
        </header>

        {upload?.(ctx)}

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-center">
          <SearchBox value={filters.q ?? ''} onCommit={commitSearch} />
          {header?.(ctx)}
        </div>

        {actions.message && <div className="mt-3 text-sm text-rose-300">{actions.message}</div>}
        {error && <div className="mt-3 text-sm text-rose-300">{error}</div>}

        <div className="mt-4" aria-busy={loading}>
          {initialLoading ? (
            <LeadListSkeleton />
          ) : isEmpty ? (
            <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
              {filtersActive ? 'No leads match your search or filter.' : emptyText}
            </div>
          ) : (
            <>
              <div className="mb-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                Showing {items.length}
                {nextCursor ? ' · more available as you scroll' : ''}
              </div>

              <div
                className="divide-y divide-white/5 overflow-hidden rounded-xl border"
                style={{ borderColor: 'var(--border-soft)' }}
              >
                {items.map((lead) => (
                  <LeadRow
                    key={lead.id}
                    lead={lead}
                    busy={actions.saving === lead.id}
                    assignees={assignees}
                    onSave={actions.save}
                    onDelete={actions.remove}
                    onAudio={openAudio}
                    onCancelFollowUp={actions.cancel}
                    onCompleteFollowUp={actions.complete}
                  />
                ))}
              </div>
            </>
          )}

          {loading && !initialLoading && (
            <div role="status" className="py-4 text-center text-sm text-white/40">
              Loading more…
            </div>
          )}

          {nextCursor && <div ref={sentinelRef} className="h-8" />}
        </div>
      </main>
    </div>
  )
}