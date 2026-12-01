'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { apiFetch, isAbortError, parseApiResponse } from '@/app/lib/api'
import { PICKER_PAGE_SIZE } from '@/app/lib/list-config'

export type LeadOption = {
  id: string
  full_name: string | null
  phone_number: string | null
  email: string | null
  project_location: string | null
  source: 'meta' | 'import'
  status: string
}

export function leadLabel(lead: LeadOption): string {
  const name = lead.full_name?.trim() || 'Unnamed lead'
  const phone = lead.phone_number?.replace(/^p:/i, '').trim()
  return phone ? `${name} · ${phone}` : name
}

async function fetchPage(q: string, cursor: string | null, signal: AbortSignal) {
  const search = new URLSearchParams({ limit: String(PICKER_PAGE_SIZE) })
  if (q) search.set('q', q)
  if (cursor) search.set('cursor', cursor)

  const response = await apiFetch(`/lead-picker?${search.toString()}`, { signal })
  const items = await parseApiResponse<LeadOption[]>(response)

  return {
    items: Array.isArray(items) ? items : [],
    nextCursor: response.headers.get('X-Next-Cursor') || null,
  }
}

type Props = {
  selected: LeadOption | null
  onSelect: (lead: LeadOption | null) => void
  disabled?: boolean
}

const panelClass = 'overflow-hidden rounded-xl border'
const panelStyle = {
  background: 'var(--bg-card)',
  borderColor: 'var(--border-soft)',
}

function Initials({ name }: { name: string | null }) {
  const initials = (name?.trim() || '?')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

  return (
    <span
      aria-hidden="true"
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-sm font-semibold"
      style={{
        background: 'var(--accent-soft)',
        borderColor: 'var(--accent-border, var(--border-soft))',
        color: 'var(--accent)',
      }}
    >
      {initials}
    </span>
  )
}

function LeadDetails({ lead }: { lead: LeadOption }) {
  const phone = lead.phone_number?.replace(/^p:/i, '').trim()

  return (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 break-words text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
          {lead.full_name?.trim() || 'Unnamed lead'}
        </span>
        <span
          className="rounded-md border px-2 py-0.5 text-[10px] font-semibold"
          style={{
            borderColor: 'var(--accent-border, var(--border-soft))',
            background: 'var(--accent-soft)',
            color: 'var(--accent)',
          }}
        >
          {lead.source === 'meta' ? 'Meta' : 'Imported'}
        </span>
        {lead.status?.trim() && (
          <span
            className="max-w-full truncate rounded-md border px-2 py-0.5 text-[10px] font-medium capitalize"
            style={{
              borderColor: 'var(--border-soft)',
              background: 'var(--bg-surface)',
              color: 'var(--text-muted)',
            }}
          >
            {lead.status.replace(/_/g, ' ')}
          </span>
        )}
      </div>

      <div className="mt-1.5 grid min-w-0 gap-x-4 gap-y-1 sm:grid-cols-2">
        <span className="text-xs leading-5" style={{ color: 'var(--text-muted)' }}>
          <span style={{ color: 'var(--text-soft)' }}>Phone: </span>
          {phone || 'Not provided'}
        </span>
        <span className="min-w-0 break-all text-xs leading-5" style={{ color: 'var(--text-muted)' }}>
          <span style={{ color: 'var(--text-soft)' }}>Email: </span>
          {lead.email?.trim() || 'Not provided'}
        </span>
        {lead.project_location?.trim() && (
          <span className="min-w-0 break-words text-xs leading-5 sm:col-span-2" style={{ color: 'var(--text-muted)' }}>
            <span style={{ color: 'var(--text-soft)' }}>Location: </span>
            {lead.project_location}
          </span>
        )}
      </div>
    </div>
  )
}

export function LeadPicker({ selected, onSelect, disabled = false }: Props) {
  const [query, setQuery] = useState('')
  const [term, setTerm] = useState('')
  const [items, setItems] = useState<LeadOption[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const controllerRef = useRef<AbortController | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setTerm(query.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [query])

  const run = useCallback(async (searchTerm: string, cursor: string | null) => {
    controllerRef.current?.abort()

    const controller = new AbortController()
    controllerRef.current = controller
    setLoading(true)
    setError('')

    try {
      const page = await fetchPage(searchTerm, cursor, controller.signal)
      if (controller.signal.aborted) return

      setItems((previous) => {
        if (!cursor) return page.items
        const seen = new Set(previous.map((item) => item.id))
        return [...previous, ...page.items.filter((item) => !seen.has(item.id))]
      })
      setNextCursor(page.nextCursor)
    } catch (err) {
      if (!controller.signal.aborted && !isAbortError(err)) {
        setError(err instanceof Error ? err.message : 'Could not load leads.')
      }
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    if (selected) {
      controllerRef.current?.abort()
      return
    }

    setItems([])
    setNextCursor(null)
    void run(term, null)

    return () => controllerRef.current?.abort()
  }, [term, selected, run])

  if (selected) {
    return (
      <div className={panelClass} style={panelStyle}>
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
          style={{
            borderColor: 'var(--border-soft)',
            background: 'var(--accent-soft)',
          }}
        >
          <span className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
            <span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />
            Selected customer
          </span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onSelect(null)}
            className="rounded-md border px-3 py-1.5 text-xs font-semibold transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
            style={{
              borderColor: 'var(--accent-border, var(--border-soft))',
              color: 'var(--accent)',
              background: 'var(--bg-card)',
            }}
          >
            Change lead
          </button>
        </div>
        <div className="flex min-w-0 items-start gap-3 p-4">
          <Initials name={selected.full_name} />
          <LeadDetails lead={selected} />
        </div>
      </div>
    )
  }

  return (
    <div className="min-w-0 space-y-3">
      <div className="relative">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2"
          style={{ color: 'var(--text-soft)' }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-4-4" />
          </svg>
        </span>
        <input
          type="search"
          value={query}
          disabled={disabled}
          onChange={(event) => {
            controllerRef.current?.abort()
            setItems([])
            setNextCursor(null)
            setError('')
            setLoading(true)
            setQuery(event.target.value)
          }}
          placeholder="Search leads by name or phone…"
          aria-label="Search leads"
          className="w-full rounded-lg border py-3 pl-11 pr-4 text-sm outline-none transition disabled:cursor-not-allowed disabled:opacity-60"
          style={{
            background: 'var(--bg-surface)',
            color: 'var(--text-primary)',
            borderColor: 'var(--border-soft)',
          }}
        />
      </div>

      <div className={panelClass} style={panelStyle}>
        <div className="flex items-center justify-between gap-3 border-b px-4 py-3" style={{ borderColor: 'var(--border-soft)' }}>
          <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
            Available leads
          </span>
          <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {items.length} shown{nextCursor ? ' · more available' : ''}
          </span>
        </div>

        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
            style={{ borderColor: 'var(--border-soft)', background: '#fff5f5' }}
          >
            <span className="text-xs" style={{ color: '#b42318' }}>{error}</span>
            <button
              type="button"
              disabled={disabled || loading}
              onClick={() => void run(term, null)}
              className="text-xs font-semibold underline disabled:opacity-50"
              style={{ color: '#b42318' }}
            >
              Retry
            </button>
          </div>
        )}

        <ul
          aria-label="Lead search results"
          aria-busy={loading}
          className="max-h-[360px] divide-y overflow-y-auto overscroll-contain"
          style={{ borderColor: 'var(--border-soft)' }}
        >
          {items.map((lead) => (
            <li key={lead.id}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onSelect(lead)}
                className="group flex w-full min-w-0 items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--bg-surface)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset disabled:cursor-not-allowed disabled:opacity-60"
                style={{ color: 'var(--text-primary)' }}
              >
                <Initials name={lead.full_name} />
                <LeadDetails lead={lead} />
                <span aria-hidden="true" className="shrink-0 self-center text-lg" style={{ color: 'var(--text-soft)' }}>
                  ›
                </span>
              </button>
            </li>
          ))}
        </ul>

        {loading && (
          <div role="status" className="flex items-center gap-2 px-4 py-4 text-xs" style={{ color: 'var(--text-muted)' }}>
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--border-strong,var(--border-soft))] border-t-[var(--accent)]" />
            Loading leads…
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="px-5 py-9 text-center">
            <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>No leads found</p>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              {term ? 'Try a different name or phone number.' : 'No leads are available to select.'}
            </p>
          </div>
        )}

        {nextCursor && !loading && (
          <div className="border-t p-3 text-center" style={{ borderColor: 'var(--border-soft)' }}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => void run(term, nextCursor)}
              className="rounded-md border px-5 py-2 text-xs font-semibold transition hover:bg-[var(--bg-surface)] disabled:opacity-50"
              style={{ borderColor: 'var(--border-soft)', color: 'var(--accent)' }}
            >
              Load more leads
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
