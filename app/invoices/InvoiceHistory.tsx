'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { apiFetch, parseApiResponse } from '@/app/lib/api'

type HistoryRow = {
  id: string
  invoice_number: string
  customer_name: string | null
  company_name: string | null
  currency: string
  total: number | null
  invoice_date: string | null
  status: string
  created_at: string
}

type HistoryPage = { items: HistoryRow[]; next_cursor: string | null }

const PAGE_SIZE = 5

function fileName(row: HistoryRow) {
  return `invoice-${row.invoice_number.replace(/[^A-Za-z0-9._-]+/g, '-')}.pdf`
}

function money(amount: number | null, currency: string) {
  if (amount == null) return '—'
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount)
  } catch {
    return `${currency} ${amount.toFixed(2)}`
  }
}

function triggerDownload(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// Fetched only when the user clicks Download or Share.
async function fetchPdf(id: string): Promise<Blob> {
  const res = await apiFetch(`/invoices/${id}/pdf`)
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    const detail = body?.detail
    throw new Error(
      typeof detail === 'string' ? detail : detail?.message || 'Could not load the invoice PDF.'
    )
  }
  return res.blob()
}

export default function InvoiceHistory() {
  const [rows, setRows] = useState<HistoryRow[]>([])
  const [loading, setLoading] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  // Refs avoid stale closures in the observer and survive Strict Mode double mounts.
  const cursorRef = useRef<string | null>(null)
  const loadingRef = useRef(false)
  const doneRef = useRef(false)
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  const loadMore = useCallback(async () => {
    if (loadingRef.current || doneRef.current) return
    loadingRef.current = true
    setLoading(true)
    setError('')
    try {
      const query = new URLSearchParams({ limit: String(PAGE_SIZE) })
      if (cursorRef.current) query.set('cursor', cursorRef.current)
      const page = await parseApiResponse<HistoryPage>(await apiFetch(`/invoices?${query.toString()}`))
      setRows((current) => [...current, ...page.items])
      cursorRef.current = page.next_cursor
      if (!page.next_cursor) {
        doneRef.current = true
        setDone(true)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load invoices.')
    } finally {
      loadingRef.current = false
      setLoading(false)
    }
  }, [])

  // First page loads when the History tab opens.
  useEffect(() => {
    void loadMore()
  }, [loadMore])

  // Next page loads only when the sentinel at the bottom becomes visible.
  useEffect(() => {
    const element = sentinelRef.current
    if (!element || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) void loadMore()
      },
      { rootMargin: '120px' }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [loadMore])

  async function download(row: HistoryRow) {
    setBusyId(row.id)
    setError('')
    try {
      triggerDownload(await fetchPdf(row.id), fileName(row))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.')
    } finally {
      setBusyId(null)
    }
  }

  async function share(row: HistoryRow) {
    setBusyId(row.id)
    setError('')
    try {
      const blob = await fetchPdf(row.id)
      const file = new File([blob], fileName(row), { type: 'application/pdf' })
      if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `Invoice ${row.invoice_number}` })
      } else {
        triggerDownload(blob, fileName(row))
      }
    } catch (err) {
      // The user closing the share sheet is not an error.
      if (err instanceof DOMException && err.name === 'AbortError') return
      setError(err instanceof Error ? err.message : 'Share failed.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-4 sm:p-6">
      {error && (
        <div role="alert" className="mb-4 rounded-xl border border-rose-400/20 bg-rose-500/[0.08] p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <ul className="divide-y divide-[var(--border-soft)]">
        {rows.map((row) => {
          const busy = busyId === row.id
          return (
            <li key={row.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-semibold text-[var(--text-primary)]">Invoice {row.invoice_number}</p>
                <p className="truncate text-xs text-[var(--text-muted)]">
                  {row.customer_name || row.company_name || 'Customer'} · {row.invoice_date || '—'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium text-[var(--text-primary)]">{money(row.total, row.currency)}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void download(row)}
                  className="rounded-lg border border-[var(--border-soft)] px-3 py-2 text-xs font-semibold disabled:opacity-50"
                >
                  {busy ? 'Preparing…' : 'Download'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void share(row)}
                  className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Share
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      {!loading && rows.length === 0 && !error && (
        <p className="py-8 text-center text-sm text-[var(--text-muted)]">No invoices yet.</p>
      )}

      <div ref={sentinelRef} className="py-4 text-center text-xs text-[var(--text-muted)]">
        {loading ? 'Loading…' : done && rows.length > 0 ? 'No more invoices.' : ''}
      </div>
    </section>
  )
}