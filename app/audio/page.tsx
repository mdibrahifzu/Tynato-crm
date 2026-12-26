'use client'

import { ChangeEvent, DragEvent, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { LeadPicker, leadLabel, type LeadOption } from '@/app/components/leads/LeadPicker'
import { apiFetch } from '@/app/lib/api'
import { usePagedList } from '@/app/lib/use-paged-list'
import { supabase } from '@/app/lib/supabase'
import styles from './page.module.css'

type AudioStatus = 'uploaded' | 'processing' | 'completed' | 'failed'

type AudioJobStatus = {
  audio_id: string
  transcription: {
    status: AudioStatus
    processing_attempts: number
    error_message: string | null
    updated_at: string
  }
  evaluation: {
    status: 'pending' | 'processing' | 'completed' | 'failed'
    processing_attempts: number
    error_message: string | null
    updated_at: string
  } | null
}

type AudioJobStatusEvent = {
  audio_id: string
  stage: 'transcription' | 'evaluation'
  status: AudioStatus | 'pending'
  updated_at: string
}

type AudioItem = {
  id: string
  owner_id?: string
  team_id?: string | null
  custom_lead_id?: string | null
  original_filename: string
  mime_type: string
  file_size: number
  status: AudioStatus
  processing_attempts: number
  error_message?: string | null
  created_at: string
  updated_at: string
  lead_name?: string | null
  lead_phone?: string | null
  lead_email?: string | null
  transcript?: string | null
  summary?: string | null
  key_points?: string[] | null
  action_items?: string[] | null
  decisions?: string[] | null
  follow_up?: string[] | null
}

const MAX_FILE_SIZE = 25 * 1024 * 1024

const ACCEPTED_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
  'audio/x-aac',
  'audio/aacp',
  'audio/ogg',
  'audio/flac',
  'audio/x-flac',
  'audio/webm',
  'application/octet-stream',
])

const ACCEPTED_EXTENSIONS = /\.(mp3|wav|m4a|aac|ogg|flac|webm)$/i

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Unknown date' : date.toLocaleString()
}

function statusLabel(status: AudioStatus) {
  switch (status) {
    case 'uploaded':
      return 'Queued'
    case 'processing':
      return 'Processing'
    case 'completed':
      return 'Completed'
    case 'failed':
      return 'Failed'
    default:
      return status
  }
}

function statusClass(status: AudioStatus) {
  switch (status) {
    case 'completed':
      return `${styles.status} ${styles.statusSuccess}`
    case 'processing':
      return `${styles.status} ${styles.statusProcessing}`
    case 'failed':
      return `${styles.status} ${styles.statusError}`
    default:
      return `${styles.status} ${styles.statusPending}`
  }
}

function validateFile(nextFile: File): string {
  if (!nextFile.size) return 'The selected file is empty.'
  if (nextFile.size > MAX_FILE_SIZE) return 'Audio file must be 25 MB or smaller.'

  const validMime = !nextFile.type || ACCEPTED_TYPES.has(nextFile.type)
  const validExtension = ACCEPTED_EXTENSIONS.test(nextFile.name)

  if (!validMime || !validExtension) {
    return 'Unsupported format. Use MP3, WAV, M4A, AAC, OGG, FLAC, or WEBM.'
  }
  return ''
}

function ResultList({ id, title, values }: { id: string; title: string; values?: string[] | null }) {
  if (!values || values.length === 0) return null

  return (
    <section className="min-w-0 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] p-3 sm:p-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>{title}</h3>
        <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>{values.length}</span>
      </div>
      <ul className="space-y-2 text-sm leading-5" style={{ color: 'var(--text-muted)' }}>
        {values.map((value, index) => (
          <li key={`${id}-${index}`} className="flex min-w-0 gap-2">
            <span className="mt-0.5 shrink-0 text-[var(--accent)]" aria-hidden="true">•</span>
            <span className="min-w-0 break-words">{value}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function AudioPageContent() {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const resultPanelRef = useRef<HTMLElement | null>(null)
  const evaluationInFlightRef = useRef(new Set<string>())
  const evaluationChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null)
  const evaluationChannelAudioIdRef = useRef<string | null>(null)

  // The list is cursor-paged and filtered on the server through the URL.
  const {
    items,
    setItems,
    loading,
    error: listError,
    nextCursor,
    filters,
    setFilter,
    reload,
    loadMore,
    isEmpty,
  } = usePagedList<AudioItem>('/audio', {
    defaults: { custom_lead_id: '' },
    limit: 5,
    autoLoad: false,
  })

  const leadFilter = filters.custom_lead_id

  const [associatedLead, setAssociatedLead] = useState<LeadOption | null>(null)
  const [selected, setSelected] = useState<AudioItem | null>(null)
  const [scrollToResult, setScrollToResult] = useState(false)

  const [file, setFile] = useState<File | null>(null)
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [evaluatingId, setEvaluatingId] = useState<string | null>(null)
  const [processingAudioId, setProcessingAudioId] = useState<string | null>(null)

  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const error = actionError || listError

  // The upload association and the list filter always move together.
  const chooseLead = (lead: LeadOption | null) => {
    setAssociatedLead(lead)
    setSelected(null)
    setFilter('custom_lead_id', lead?.id ?? '')
  }

  const fetchAudioById = useCallback(async (audioId: string) => {
    const response = await apiFetch(`/audio/${audioId}`)
    const body = await response.json().catch(() => null)

    if (!response.ok) {
      throw new Error(body?.detail || `Failed to load audio: ${response.status}`)
    }
    return body as AudioItem
  }, [])

  const fetchAudioStatus = useCallback(async (audioId: string) => {
    const response = await apiFetch(`/audio/${audioId}/status`)
    const body = await response.json().catch(() => null)

    if (!response.ok) {
      throw new Error(body?.detail || `Failed to load audio status: ${response.status}`)
    }
    return body as AudioJobStatus
  }, [])

  // Scroll to the result panel once a recording is opened.
  useEffect(() => {
    if (!selected || !scrollToResult) return

    const frame = window.requestAnimationFrame(() => {
      resultPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      setScrollToResult(false)
    })
    return () => window.cancelAnimationFrame(frame)
  }, [selected, scrollToResult])

  // Transcription status is event-driven. The one-time status snapshot closes
  // the race between the upload/retry response and subscription registration.
  useEffect(() => {
    if (!processingAudioId) return

    let cancelled = false
    let terminalHandled = false
    const audioId = processingAudioId

    const applyListStatus = (status: AudioStatus, updatedAt?: string) => {
      setItems((previous) =>
        previous.map((item) =>
          item.id === audioId
            ? { ...item, status, updated_at: updatedAt || item.updated_at }
            : item,
        ),
      )
      setSelected((current) =>
        current?.id === audioId
          ? { ...current, status, updated_at: updatedAt || current.updated_at }
          : current,
      )
    }

    const loadTerminalDetails = async (eventStatus: AudioStatus) => {
      if (cancelled || terminalHandled) return
      terminalHandled = true

      try {
        // Only terminal transitions fetch the full transcript/summary payload.
        const audio = await fetchAudioById(audioId)
        if (cancelled) return

        setItems((previous) =>
          previous.map((item) => (item.id === audio.id ? { ...item, ...audio } : item)),
        )
        setSelected((current) => (current?.id === audio.id ? { ...current, ...audio } : current))
        setProcessingAudioId((current) => (current === audioId ? null : current))

        if (audio.status === 'completed') {
          setMessage('Audio processing completed. You can now evaluate the call.')
          setActionError('')
        } else if (audio.status === 'failed') {
          setActionError(audio.error_message || 'Audio processing failed.')
          setMessage('')
        } else {
          // A terminal event must correspond to a committed terminal row. If
          // the detail endpoint disagrees, surface it and let the user refresh.
          setActionError(
            `Audio status changed to ${eventStatus}, but the saved recording is still ${audio.status}. Refresh to verify.`,
          )
          setMessage('')
        }
      } catch (err) {
        if (!cancelled) {
          setActionError(err instanceof Error ? err.message : 'Unable to load the completed audio result.')
          setMessage('')
          setProcessingAudioId((current) => (current === audioId ? null : current))
        }
      }
    }

    const handleStatus = (status: AudioStatus, updatedAt?: string) => {
      if (status === 'completed' || status === 'failed') {
        void loadTerminalDetails(status)
        return
      }
      applyListStatus(status, updatedAt)
    }

    const channel = supabase
      .channel(`audio-transcription-${audioId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'audio_job_status',
          filter: `audio_id=eq.${audioId}`,
        },
        (payload) => {
          if (cancelled) return
          const event = payload.new as unknown as AudioJobStatusEvent
          if (event?.stage !== 'transcription') return
          handleStatus(event.status as AudioStatus, event.updated_at)
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'audio_job_status',
          filter: `audio_id=eq.${audioId}`,
        },
        (payload) => {
          if (cancelled) return
          const event = payload.new as unknown as AudioJobStatusEvent
          if (event?.stage !== 'transcription') return
          handleStatus(event.status as AudioStatus, event.updated_at)
        },
      )
      .subscribe((status) => {
        if (cancelled) return

        if (status === 'SUBSCRIBED') {
          // One lightweight snapshot after each successful subscription closes
          // the race between the upload/retry response and listener activation.
          // Reconnects also reconcile once, without running a polling timer.
          void (async () => {
            try {
              const snapshot = await fetchAudioStatus(audioId)
              if (cancelled) return
              handleStatus(
                snapshot.transcription.status,
                snapshot.transcription.updated_at,
              )
            } catch (err) {
              if (!cancelled) {
                setActionError(
                  err instanceof Error ? err.message : 'Live audio status could not be verified.',
                )
                setMessage('Use Refresh to check this recording manually.')
                setProcessingAudioId((current) => (current === audioId ? null : current))
              }
            }
          })()
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setActionError('Live audio status connection was interrupted. Use Refresh to verify the recording.')
          setMessage('')
          setProcessingAudioId((current) => (current === audioId ? null : current))
        }
      })

    return () => {
      cancelled = true
      void supabase.removeChannel(channel)
    }
  }, [processingAudioId, fetchAudioById, fetchAudioStatus, setItems])

  useEffect(() => {
    return () => {
      if (evaluationChannelRef.current) {
        void supabase.removeChannel(evaluationChannelRef.current)
        evaluationChannelRef.current = null
        evaluationChannelAudioIdRef.current = null
      }
    }
  }, [])

  const applyFile = (nextFile: File | null) => {
    setActionError('')
    setMessage('')

    if (!nextFile) {
      setFile(null)
      return
    }

    const problem = validateFile(nextFile)
    if (problem) {
      setFile(null)
      setActionError(problem)
      return
    }
    setFile(nextFile)
  }

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    applyFile(event.target.files?.[0] ?? null)
  }

  const handleDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault()
    setDragging(false)
    applyFile(event.dataTransfer.files?.[0] ?? null)
  }

  const uploadAudio = async () => {
    if (!file || uploading) return

    // The lead the recording is attached to. Falls back to the list filter,
    // so an upload always lands in the list it was made from.
    const leadId = associatedLead?.id ?? leadFilter

    setUploading(true)
    setActionError('')
    setMessage('Uploading audio…')

    try {
      const formData = new FormData()
      formData.append('file', file)
      if (leadId) formData.append('custom_lead_id', leadId)

      const response = await apiFetch('/audio/upload', {
        method: 'POST',
        body: formData,
      })
      const body = await response.json().catch(() => null)

      if (!response.ok) {
        throw new Error(body?.detail || `Upload failed: ${response.status}`)
      }

      const audioId = body?.audio_id as string | undefined
      if (!audioId) {
        throw new Error('Upload succeeded but no audio ID was returned.')
      }

      setFile(null)
      if (inputRef.current) inputRef.current.value = ''
      setSelected(null)
      setProcessingAudioId(audioId)
      setMessage('Upload complete. Processing has started.')
      reload()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Upload failed.')
      setMessage('')
    } finally {
      setUploading(false)
    }
  }

  const openAudio = async (audioId: string) => {
    setActionError('')
    setMessage('Loading recording…')

    try {
      const audio = await fetchAudioById(audioId)
      setSelected(audio)
      if (audio.status === 'uploaded' || audio.status === 'processing') {
        setProcessingAudioId(audio.id)
      }
      setScrollToResult(true)
      setMessage('')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to load audio.')
      setMessage('')
    }
  }

  const retryAudio = async (audioId: string) => {
    setActionError('')
    setMessage('Retrying processing…')

    try {
      const response = await apiFetch(`/audio/${audioId}/retry`, { method: 'POST' })
      const body = await response.json().catch(() => null)

      if (!response.ok) {
        throw new Error(body?.detail || `Retry failed: ${response.status}`)
      }

      setItems((previous) =>
        previous.map((item) =>
          item.id === audioId
            ? { ...item, status: 'uploaded', error_message: null }
            : item,
        ),
      )
      setSelected((current) =>
        current?.id === audioId
          ? { ...current, status: 'uploaded', error_message: null }
          : current,
      )
      setProcessingAudioId(audioId)
      setMessage('Audio queued for processing.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Retry failed.')
      setMessage('')
    }
  }

  const evaluateAudio = async (audioId: string) => {
    // Keep one active evaluation subscription in this page instance. The
    // backend still enforces idempotency across tabs/users and duplicate POSTs.
    if (evaluationInFlightRef.current.size > 0) return
    evaluationInFlightRef.current.add(audioId)

    setEvaluatingId(audioId)
    setActionError('')
    setMessage('Connecting to evaluation status…')

    let submitted = false
    let terminalHandled = false
    let channel: ReturnType<typeof supabase.channel> | null = null

    const removeEvaluationChannel = () => {
      if (channel) {
        void supabase.removeChannel(channel)
      }
      if (evaluationChannelRef.current === channel) {
        evaluationChannelRef.current = null
        evaluationChannelAudioIdRef.current = null
      }
    }

    const handleTerminal = async (status: 'completed' | 'failed') => {
      if (terminalHandled) return
      terminalHandled = true
      evaluationInFlightRef.current.delete(audioId)
      setEvaluatingId((current) => (current === audioId ? null : current))
      setMessage('')
      removeEvaluationChannel()

      if (status === 'completed') {
        // The destination page performs one authenticated result fetch.
        router.push(`/audio/evaluation/${audioId}`)
        return
      }

      try {
        const resultResponse = await apiFetch(`/audio/${audioId}/evaluation`)
        const result = await resultResponse.json().catch(() => null)
        if (!resultResponse.ok) {
          throw new Error(result?.detail || 'AI evaluation failed.')
        }
        setActionError(result?.error_message || 'AI evaluation failed.')
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'AI evaluation failed.')
      }
    }

    const failStart = (err: unknown) => {
      if (terminalHandled) return
      terminalHandled = true
      evaluationInFlightRef.current.delete(audioId)
      setActionError(err instanceof Error ? err.message : 'Unable to start AI evaluation.')
      setMessage('')
      setEvaluatingId((current) => (current === audioId ? null : current))
      removeEvaluationChannel()
    }

    channel = supabase
      .channel(`audio-evaluation-${audioId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'audio_job_status',
          filter: `audio_id=eq.${audioId}`,
        },
        (payload) => {
          const event = payload.new as unknown as AudioJobStatusEvent
          if (event?.stage !== 'evaluation') return
          if (event.status === 'completed' || event.status === 'failed') {
            void handleTerminal(event.status)
          }
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'audio_job_status',
          filter: `audio_id=eq.${audioId}`,
        },
        (payload) => {
          const event = payload.new as unknown as AudioJobStatusEvent
          if (event?.stage !== 'evaluation') return
          if (event.status === 'completed' || event.status === 'failed') {
            void handleTerminal(event.status)
          }
        },
      )
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED' && !submitted && !terminalHandled) {
          submitted = true
          try {
            // Subscribe before POST so an extremely fast worker cannot finish
            // before the browser begins listening.
            const response = await apiFetch(`/audio/${audioId}/evaluate`, { method: 'POST' })
            const body = await response.json().catch(() => null)

            if (!response.ok) {
              throw new Error(body?.detail || `Evaluation failed: ${response.status}`)
            }

            if (terminalHandled) return
            if (body?.status === 'completed') {
              await handleTerminal('completed')
              return
            }

            // The POST may have found an evaluation that was already pending
            // or processing. In that case no new DB transition/event occurs,
            // so reconcile once instead of waiting for an event that may never
            // be emitted for this submission.
            try {
              const statusResponse = await apiFetch(`/audio/${audioId}/status`)
              const statusBody = await statusResponse.json().catch(() => null)
              if (!statusResponse.ok) {
                throw new Error(
                  statusBody?.detail || `Unable to verify evaluation status: ${statusResponse.status}`,
                )
              }
              if (terminalHandled) return

              const currentStatus = statusBody?.evaluation?.status
              if (currentStatus === 'completed' || currentStatus === 'failed') {
                await handleTerminal(currentStatus)
                return
              }
            } catch (statusError) {
              // The POST has already succeeded. Keep the Realtime listener alive;
              // a status-read failure must not make the user submit a duplicate job.
              setActionError(
                statusError instanceof Error
                  ? `Evaluation was submitted, but its status could not be verified: ${statusError.message}`
                  : 'Evaluation was submitted; waiting for its live status update.',
              )
            }

            if (!terminalHandled) {
              setMessage('AI evaluation is in progress. This page will update when it finishes.')
            }
          } catch (err) {
            failStart(err)
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          failStart(
            new Error(
              submitted
                ? 'Live status disconnected. The evaluation may still be processing; reopen this recording and submit again only after checking its status.'
                : 'Could not establish a secure live status connection. The evaluation was not submitted; try again.',
            ),
          )
        }
      })

    evaluationChannelRef.current = channel
    evaluationChannelAudioIdRef.current = audioId
  }

  const deleteAudio = async (audioId: string) => {
    if (!window.confirm('Delete this audio recording and its evaluation?')) return

    setActionError('')
    setMessage('Deleting recording…')

    try {
      const response = await apiFetch(`/audio/${audioId}`, { method: 'DELETE' })
      const body = await response.json().catch(() => null)

      if (!response.ok) {
        throw new Error(body?.detail || `Delete failed: ${response.status}`)
      }

      setProcessingAudioId((current) => (current === audioId ? null : current))
      evaluationInFlightRef.current.delete(audioId)
      setEvaluatingId((current) => (current === audioId ? null : current))
      if (evaluationChannelAudioIdRef.current === audioId && evaluationChannelRef.current) {
        void supabase.removeChannel(evaluationChannelRef.current)
        evaluationChannelRef.current = null
        evaluationChannelAudioIdRef.current = null
      }
      setItems((previous) => previous.filter((item) => item.id !== audioId))
      setSelected((current) => (current?.id === audioId ? null : current))
      setMessage('Audio deleted.')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Delete failed.')
      setMessage('')
    }
  }

  return (
    <div className="flex min-h-screen min-w-0">

      <main className={`${styles.page} min-w-0 flex-1 px-3 py-4 sm:px-5 sm:py-6 lg:px-7 lg:py-7`}>
        <div className="mx-auto w-full max-w-6xl space-y-5">
          <header className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-end sm:justify-between" style={{ borderColor: 'var(--border-soft)' }}>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">CRM / Audio</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Call recordings</h1>
              <p className="mt-1 max-w-xl text-sm leading-5" style={{ color: 'var(--text-muted)' }}>
                Upload, process and evaluate your sales conversations.
              </p>
            </div>
            <div className="flex items-center gap-2 self-start rounded-lg border px-3 py-2 text-xs sm:self-auto" style={{ borderColor: 'var(--border-soft)', color: 'var(--text-muted)' }}>
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Audio workspace
            </div>
          </header>

          {(message || error) && (
            <div className="space-y-2" aria-live="polite">
              {message && (
                <div className="flex items-start gap-2 rounded-lg border border-blue-400/20 bg-blue-500/[0.08] px-3 py-2.5 text-sm text-blue-800">
                  <span className="mt-0.5">ⓘ</span><span className="min-w-0">{message}</span>
                </div>
              )}
              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-400/20 bg-rose-500/[0.08] px-3 py-2.5 text-sm text-rose-700">
                  <span className="mt-0.5">!</span><span className="min-w-0">{error}</span>
                </div>
              )}
            </div>
          )}

          <section
            className="overflow-hidden rounded-2xl border p-4 sm:p-5"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-soft)' }}
          >
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-lg text-[var(--accent)]">↑</div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold">Add a recording</h2>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>MP3, WAV, M4A, AAC, OGG, FLAC or WEBM · Up to 25 MB</p>
              </div>
            </div>

            <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(220px,0.8fr)_minmax(0,1.2fr)] lg:items-start">
              <div className="min-w-0">
                <label className="mb-1.5 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>Link to a lead <span className="font-normal">(optional)</span></label>
                <LeadPicker selected={associatedLead} onSelect={chooseLead} disabled={uploading} />
                <p className="mt-1.5 text-[11px] leading-4" style={{ color: 'var(--text-muted)' }}>
                  Search by name or phone. Meta and manual leads are supported.
                </p>
              </div>

              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                onDragOver={(event) => {
                  event.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
                className={`flex min-h-[132px] w-full flex-col items-center justify-center rounded-xl border border-dashed px-4 py-5 text-center transition focus:outline-none focus:ring-2 focus:ring-blue-400/60 ${
                  dragging
                    ? 'border-blue-400 bg-blue-500/10'
                    : 'border-[var(--border-soft)] bg-[var(--bg-card)] hover:border-blue-400/50 hover:bg-blue-500/[0.04]'
                }`}
              >
                <span className="mb-2 flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/10 text-xl text-[var(--accent)]">＋</span>
                <span className="text-sm font-semibold">{dragging ? 'Drop to add recording' : 'Choose an audio file'}</span>
                <span className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>Drag and drop here, or browse your device</span>
              </button>
            </div>

            <input
              ref={inputRef}
              type="file"
              accept=".mp3,.wav,.m4a,.aac,.ogg,.flac,.webm,audio/*"
              onChange={chooseFile}
              className="sr-only"
            />

            {file && (
              <div className="mt-4 flex min-w-0 flex-col gap-3 rounded-xl border border-blue-400/20 bg-blue-500/[0.05] p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-[var(--accent)]">♫</span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{file.name}</p>
                    <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>{formatBytes(file.size)} · Ready to upload</p>
                  </div>
                </div>
                <div className="flex w-full gap-2 sm:w-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setFile(null)
                      if (inputRef.current) inputRef.current.value = ''
                    }}
                    className="flex-1 rounded-lg border border-[var(--border-soft)] px-3 py-2 text-xs font-medium transition hover:bg-[var(--accent-soft)] sm:flex-none"
                  >
                    Remove
                  </button>
                  <button
                    type="button"
                    onClick={uploadAudio}
                    disabled={uploading}
                    className="flex-1 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
                  >
                    {uploading ? 'Uploading…' : 'Upload recording'}
                  </button>
                </div>
              </div>
            )}
          </section>

          <section
            className="min-w-0 rounded-2xl border p-4 sm:p-5"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-soft)' }}
          >
            {leadFilter && (
              <div className="mb-4 flex flex-col gap-2 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-surface)] px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">Filtered by lead</p>
                  <p className="mt-0.5 truncate text-sm font-medium">{associatedLead ? leadLabel(associatedLead) : 'Selected lead'}</p>
                </div>
                <button
                  type="button"
                  onClick={() => chooseLead(null)}
                  className="w-fit rounded-md border border-[var(--border-soft)] px-2.5 py-1.5 text-xs font-medium transition hover:bg-[var(--accent-soft)]"
                >
                  Clear filter
                </button>
              </div>
            )}

            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-semibold">{leadFilter ? 'Lead recordings' : 'All recordings'}</h2>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                  {items.length} {items.length === 1 ? 'recording' : 'recordings'} · Upload → Process → Evaluate
                </p>
              </div>
              <button
                type="button"
                onClick={reload}
                disabled={loading}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-soft)] px-3 py-2 text-xs font-medium transition hover:bg-[var(--accent-soft)] disabled:opacity-50"
              >
                <span aria-hidden="true">↻</span> Refresh
              </button>
            </div>

            {loading && items.length === 0 ? (
              <div className="rounded-xl border border-[var(--border-soft)] px-4 py-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                Loading recordings…
              </div>
            ) : isEmpty ? (
              <div className="rounded-xl border border-dashed border-[var(--border-soft)] bg-[var(--bg-surface)] px-4 py-9 text-center">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bg-surface)] text-xl" style={{ color: 'var(--text-muted)' }}>♫</div>
                <p className="mt-3 text-sm font-semibold">{leadFilter ? 'No recordings for this lead' : 'No recordings yet'}</p>
                <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>Your uploaded calls will appear here.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {items.map((item) => (
                  <article
                    key={item.id}
                    className={`min-w-0 rounded-xl border p-3 transition sm:p-4 ${
                      selected?.id === item.id ? 'border-blue-400/40 bg-blue-500/[0.045]' : 'border-[var(--border-soft)] bg-[var(--bg-surface)] hover:border-[var(--accent)]'
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-surface)] text-lg text-[var(--accent)] sm:flex">♫</div>
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <h3 className="break-all text-sm font-semibold leading-5">{item.original_filename}</h3>
                            <p className="mt-1 text-[11px] leading-4" style={{ color: 'var(--text-muted)' }}>
                              {formatBytes(item.file_size)} <span className="px-1">·</span> {formatDate(item.created_at)}
                            </p>
                            {item.custom_lead_id && (
                              <p className="mt-1 truncate text-xs text-[var(--accent)]">
                                {item.lead_name || 'Unnamed Lead'}{item.lead_phone ? ` · ${item.lead_phone}` : ''}
                              </p>
                            )}
                          </div>
                          <span className={`inline-flex w-fit shrink-0 items-center rounded-full border px-2.5 py-1 text-[10px] font-semibold ${statusClass(item.status)}`}>
                            <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-current" />
                            {statusLabel(item.status)}
                          </span>
                        </div>

                        {item.error_message && (
                          <div className="mt-2 rounded-lg border border-rose-400/15 bg-rose-500/[0.07] px-3 py-2 text-xs leading-5 text-rose-700">
                            {item.error_message}
                          </div>
                        )}

                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border-soft)] pt-3">
                          <button
                            type="button"
                            onClick={() => openAudio(item.id)}
                            className="rounded-lg border border-[var(--border-soft)] px-3 py-2 text-xs font-medium transition hover:bg-[var(--accent-soft)]"
                          >
                            {item.status === 'completed' ? 'View result' : 'View status'}
                          </button>

                          {item.status === 'completed' && (
                            <button
                              type="button"
                              disabled={evaluatingId !== null}
                              onClick={() => evaluateAudio(item.id)}
                              className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {evaluatingId === item.id ? 'Starting…' : 'AI evaluation'}
                            </button>
                          )}

                          {item.status === 'failed' && (
                            <button
                              type="button"
                              onClick={() => retryAudio(item.id)}
                              className="rounded-lg border border-amber-400/25 bg-amber-500/[0.08] px-3 py-2 text-xs font-semibold text-amber-700 transition hover:bg-amber-500/[0.14]"
                            >
                              Retry processing
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => deleteAudio(item.id)}
                            className="ml-auto rounded-lg px-3 py-2 text-xs font-medium text-rose-700 transition hover:bg-rose-500/10"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}

                {loading && items.length > 0 && (
                  <div className="py-3 text-center text-xs" style={{ color: 'var(--text-muted)' }}>Loading more recordings…</div>
                )}

                {nextCursor && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      onClick={loadMore}
                      disabled={loading}
                      className="rounded-lg border border-[var(--border-soft)] px-4 py-2 text-xs font-medium transition hover:bg-[var(--accent-soft)] disabled:opacity-50"
                    >
                      {loading ? 'Loading…' : 'Load next 5'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          {selected && (
            <section
              ref={resultPanelRef}
              aria-labelledby="audio-result-heading"
              className="min-w-0 scroll-mt-4 rounded-2xl border p-4 sm:p-5"
              style={{ background: 'var(--bg-card)', borderColor: 'var(--border-soft)' }}
            >
              <div className="flex min-w-0 flex-col gap-3 border-b border-[var(--border-soft)] pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[var(--accent)]">Recording details</p>
                  <h2 id="audio-result-heading" className="mt-1 break-words text-base font-semibold">{selected.original_filename}</h2>
                  {selected.custom_lead_id && (
                    <p className="mt-1 text-xs text-[var(--accent)]">
                      {selected.lead_name || 'Unnamed Lead'}{selected.lead_phone ? ` · ${selected.lead_phone}` : ''}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 font-semibold ${statusClass(selected.status)}`}>{statusLabel(selected.status)}</span>
                    <span style={{ color: 'var(--text-muted)' }}>{formatBytes(selected.file_size)}</span>
                    <span style={{ color: 'var(--text-muted)' }}>Updated {formatDate(selected.updated_at)}</span>
                  </div>
                </div>

                <div className="flex shrink-0 gap-2">
                  {selected.status === 'completed' && (
                    <button
                      type="button"
                      onClick={() => evaluateAudio(selected.id)}
                      disabled={evaluatingId !== null}
                      className="flex-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
                    >
                      {evaluatingId === selected.id ? 'Starting…' : 'AI evaluation'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="rounded-lg border border-[var(--border-soft)] px-3 py-2 text-xs font-medium transition hover:bg-[var(--accent-soft)]"
                  >
                    Close
                  </button>
                </div>
              </div>

              {selected.summary && (
                <div className="mt-4 rounded-xl border border-blue-400/15 bg-blue-500/[0.045] p-3.5 sm:p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">Call summary</h3>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6" style={{ color: 'var(--text-primary, var(--text-muted))' }}>
                    {selected.summary}
                  </p>
                </div>
              )}

              <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
                <ResultList id={`${selected.id}-points`} title="Key points" values={selected.key_points} />
                <ResultList id={`${selected.id}-actions`} title="Action items" values={selected.action_items} />
                <ResultList id={`${selected.id}-decisions`} title="Decisions" values={selected.decisions} />
                <ResultList id={`${selected.id}-follow-up`} title="Follow-up" values={selected.follow_up} />
              </div>

              {selected.transcript && (
                <details className="mt-3 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-surface)] p-3.5">
                  <summary className="cursor-pointer select-none text-xs font-semibold">View full transcript</summary>
                  <p
                    className="mt-3 max-h-[420px] overflow-y-auto whitespace-pre-wrap break-words border-t border-[var(--border-soft)] pt-3 text-sm leading-6"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {selected.transcript}
                  </p>
                </details>
              )}

              {!selected.summary &&
                !selected.transcript &&
                !selected.key_points?.length &&
                !selected.action_items?.length &&
                !selected.decisions?.length &&
                !selected.follow_up?.length &&
                selected.status !== 'failed' && (
                  <p className="mt-4 rounded-xl border border-dashed border-[var(--border-soft)] px-4 py-5 text-sm" style={{ color: 'var(--text-muted)' }}>
                    No processing result is available yet. Open the recording again after processing finishes.
                  </p>
                )}
            </section>
          )}
        </div>
      </main>
    </div>
  )
}

export default function AudioPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <div className="text-sm text-[var(--text-muted)]">Loading audio…</div>
        </div>
      }
    >
      <AudioPageContent />
    </Suspense>
  )
}