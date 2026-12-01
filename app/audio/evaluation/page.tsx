'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetch } from '@/app/lib/api'

type AudioItem = {
  id: string
  custom_lead_id?: string | null
  original_filename: string
  file_size: number
  status:
    | 'uploaded'
    | 'processing'
    | 'completed'
    | 'failed'
  created_at: string
  updated_at: string
  lead_name?: string | null
  lead_phone?: string | null
  summary?: string | null
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(value: string) {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return 'Unknown date'
  }

  return date.toLocaleString()
}

export default function AudioEvaluationPage() {
  const router = useRouter()
  const [customLeadId, setCustomLeadId] = useState('')
  const [items, setItems] = useState<AudioItem[]>([])
  const [loading, setLoading] = useState(true)
  const [evaluatingId, setEvaluatingId] =
    useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    setCustomLeadId(params.get('custom_lead_id') ?? '')
  }, [])

  const loadAudio = useCallback(async () => {
    try {
      setError('')
      setLoading(true)

      const params = new URLSearchParams({
        limit: '50',
        offset: '0',
      })

      if (customLeadId) {
        params.set('custom_lead_id', customLeadId)
      }

      const response = await apiFetch(
        `/audio?${params.toString()}`
      )

      const body = await response
        .json()
        .catch(() => null)

      if (!response.ok) {
        throw new Error(
          body?.detail ||
            `Failed to load recordings: ${response.status}`
        )
      }

      setItems(Array.isArray(body) ? body : [])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load recordings.'
      )
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [customLeadId])

  useEffect(() => {
    loadAudio()
  }, [loadAudio])

  const evaluateAudio = async (audioId: string) => {
    if (evaluatingId) return

    setEvaluatingId(audioId)
    setError('')

    try {
      const response = await apiFetch(
        `/audio/${audioId}/evaluate`,
        {
          method: 'POST',
        }
      )

      const body = await response
        .json()
        .catch(() => null)

      if (!response.ok) {
        throw new Error(
          body?.detail ||
            `Evaluation failed: ${response.status}`
        )
      }

      router.push(
        `/audio/evaluation/${audioId}`
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to start evaluation.'
      )
    } finally {
      setEvaluatingId(null)
    }
  }

  const completedCalls = items.filter(
    (item) => item.status === 'completed'
  )

  return (
    <div className="crm-page flex min-h-screen">

      <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-7 lg:px-9 lg:py-9">
        <div className="mx-auto w-full max-w-6xl">
          <header className="mb-7 sm:mb-8">
            <button
              type="button"
              onClick={() => router.push('/audio')}
              className="mb-5 inline-flex min-h-9 items-center gap-2 rounded-lg px-2.5 text-sm font-medium transition-colors hover:bg-[var(--bg-surface)]"
              style={{ color: 'var(--text-muted)' }}
            >
              <span aria-hidden="true">←</span>
              Back to Call Recordings
            </button>

            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <div
                  className="mb-3 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold tracking-wide"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                  }}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: 'var(--accent)' }}
                  />
                  AI SALES ANALYSIS
                </div>

                <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl" style={{ color: 'var(--text-primary)' }}>
                  {customLeadId
                    ? 'Lead Call Evaluation'
                    : 'Call Evaluation'}
                </h1>

                <p className="mt-2 max-w-2xl text-sm leading-6 sm:text-[15px]" style={{ color: 'var(--text-muted)' }}>
                  {customLeadId
                    ? 'Select a completed call for this lead to run the AI performance evaluation.'
                    : 'Select a completed sales call to run the AI performance evaluation.'}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-3 rounded-xl px-4 py-3" style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-soft)' }}>
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-sm font-semibold"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  aria-hidden="true"
                >
                  {completedCalls.length}
                </div>
                <div>
                  <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Completed calls</p>
                  <p className="mt-0.5 text-xs" style={{ color: 'var(--text-soft)' }}>Ready for evaluation</p>
                </div>
              </div>
            </div>
          </header>

          {customLeadId && (
            <section
              className="crm-card mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
              style={{ backgroundColor: 'var(--accent-soft)' }}
            >
              <div className="flex min-w-0 items-start gap-3">
                <span
                  className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-semibold"
                  style={{ backgroundColor: 'var(--bg-card)', color: 'var(--accent)' }}
                  aria-hidden="true"
                >
                  L
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Lead-specific evaluations
                  </p>
                  <p className="mt-1 text-sm leading-5" style={{ color: 'var(--text-muted)' }}>
                    Only recordings linked to the selected Custom Lead are shown.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => router.replace('/audio/evaluation')}
                className="inline-flex min-h-10 w-full items-center justify-center rounded-lg border px-3.5 text-sm font-medium transition-colors hover:bg-[var(--bg-card)] sm:w-auto"
                style={{ borderColor: 'var(--border-soft)', color: 'var(--text-primary)', backgroundColor: 'var(--bg-card)' }}
              >
                Show all calls
              </button>
            </section>
          )}

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-xl border px-4 py-3 text-sm leading-6"
              style={{
                borderColor: 'var(--danger, #dc2626)',
                backgroundColor: 'var(--danger-soft, rgba(220, 38, 38, 0.08))',
                color: 'var(--danger, #dc2626)',
              }}
            >
              {error}
            </div>
          )}

          {loading ? (
            <section className="crm-card p-5 sm:p-7" aria-live="polite" aria-busy="true">
              <div className="mb-5 h-4 w-36 animate-pulse rounded" style={{ backgroundColor: 'var(--bg-surface)' }} />
              <div className="space-y-3">
                <div className="h-20 animate-pulse rounded-xl" style={{ backgroundColor: 'var(--bg-surface)' }} />
                <div className="h-20 animate-pulse rounded-xl" style={{ backgroundColor: 'var(--bg-surface)' }} />
              </div>
              <p className="mt-4 text-sm" style={{ color: 'var(--text-muted)' }}>Loading completed recordings…</p>
            </section>
          ) : completedCalls.length === 0 ? (
            <section className="crm-card px-5 py-12 text-center sm:px-8">
              <div
                className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl text-xl"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                aria-hidden="true"
              >
                ♪
              </div>
              <h2 className="mt-5 text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                {customLeadId
                  ? 'No completed recordings for this lead'
                  : 'No completed recordings'}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6" style={{ color: 'var(--text-muted)' }}>
                Upload a call recording and wait until processing is complete before evaluating it.
              </p>
              <button
                type="button"
                onClick={() => router.push('/audio')}
                className="mt-6 inline-flex min-h-11 items-center justify-center rounded-lg px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                Go to Call Recordings
              </button>
            </section>
          ) : (
            <section aria-label="Completed call recordings">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Available recordings
                </h2>
                <span className="text-xs" style={{ color: 'var(--text-soft)' }}>
                  {completedCalls.length} {completedCalls.length === 1 ? 'recording' : 'recordings'}
                </span>
              </div>

              <div className="space-y-3">
                {completedCalls.map((item) => (
                  <article
                    key={item.id}
                    className="crm-card p-4 transition-shadow sm:p-5"
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                      <div className="flex min-w-0 items-start gap-3.5">
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-base"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                          aria-hidden="true"
                        >
                          ♪
                        </div>

                        <div className="min-w-0 flex-1">
                          <h3 className="break-words text-sm font-semibold leading-6 sm:text-[15px]" style={{ color: 'var(--text-primary)' }}>
                            {item.original_filename}
                          </h3>

                          {item.custom_lead_id && (
                            <p className="mt-1.5 break-words text-xs font-medium" style={{ color: 'var(--accent)' }}>
                              Lead: {item.lead_name || 'Unnamed Lead'}
                              {item.lead_phone
                                ? ` · ${item.lead_phone}`
                                : ''}
                            </p>
                          )}

                          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs" style={{ color: 'var(--text-soft)' }}>
                            <span>{formatBytes(item.file_size)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatDate(item.created_at)}</span>
                            <span
                              className="ml-1 inline-flex items-center rounded-full px-2 py-0.5 font-medium"
                              style={{ backgroundColor: 'var(--success-soft, rgba(22, 163, 74, 0.10))', color: 'var(--success, #15803d)' }}
                            >
                              Completed
                            </span>
                          </div>

                          {item.summary && (
                            <p className="mt-3 line-clamp-2 text-sm leading-6" style={{ color: 'var(--text-muted)' }}>
                              {item.summary}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex w-full shrink-0 sm:w-auto sm:pl-2">
                        <button
                          type="button"
                          disabled={evaluatingId === item.id}
                          onClick={() => evaluateAudio(item.id)}
                          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-55 sm:w-auto"
                          style={{ backgroundColor: 'var(--accent)' }}
                        >
                          {evaluatingId === item.id ? (
                            <>
                              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
                              Starting evaluation…
                            </>
                          ) : (
                            'AI Evaluation'
                          )}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  )
}
