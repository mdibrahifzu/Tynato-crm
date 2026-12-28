'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAppSession } from '@/app/lib/app-session'
import {
  apiFetch,
  parseApiResponse,
  type SalesCallAvailability,
  type SalesCallBooking,
} from '@/app/lib/api'

type Slot = SalesCallAvailability['slots'][number]

function todayLocalDate() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

function addDays(isoDate: string, days: number) {
  const d = new Date(`${isoDate}T00:00:00`)
  d.setDate(d.getDate() + days)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

function formatDay(isoDate: string) {
  return new Date(`${isoDate}T00:00:00`).toLocaleDateString([], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

const card = {
  background: 'var(--bg-card)',
  borderColor: 'var(--border-soft)',
  color: 'var(--text-primary)',
} as const

const muted = { color: 'var(--text-muted)' } as const

export default function SalesCallPage() {
  const router = useRouter()
  const { isSalesScheduler, pending } = useAppSession()

  const [date, setDate] = useState(todayLocalDate)
  const [availability, setAvailability] = useState<SalesCallAvailability | null>(null)
  const [myBookings, setMyBookings] = useState<SalesCallBooking[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Slot | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const bookedStarts = useMemo(() => new Set(myBookings.map((b) => b.start_at)), [myBookings])

  const { morning, afternoon } = useMemo(() => {
    const m: Slot[] = []
    const a: Slot[] = []
    for (const slot of availability?.slots ?? []) {
      if (new Date(slot.start_at).getHours() < 12) m.push(slot)
      else a.push(slot)
    }
    return { morning: m, afternoon: a }
  }, [availability])

  const load = useCallback(async (targetDate: string) => {
    setLoading(true)
    setError('')
    try {
      const [avail, mine] = await Promise.all([
        apiFetch(`/sales-call/availability?date=${encodeURIComponent(targetDate)}`).then((r) =>
          parseApiResponse<SalesCallAvailability>(r),
        ),
        apiFetch(`/sales-call/my-bookings?date=${encodeURIComponent(targetDate)}`).then((r) =>
          parseApiResponse<{ date: string; bookings: SalesCallBooking[] }>(r),
        ),
      ])
      setAvailability(avail)
      setMyBookings(mine.bookings)
    } catch (err) {
      setAvailability(null)
      setMyBookings([])
      setError(err instanceof Error ? err.message : 'Could not load available times.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (pending) return
    if (isSalesScheduler) {
      router.replace('/sales-scheduling')
      return
    }
    setSelected(null)
    void load(date)
  }, [date, pending, isSalesScheduler, load, router])

  async function confirmBooking() {
    if (!selected) return
    setSubmitting(true)
    setError('')
    setSuccess('')
    try {
      const res = await apiFetch('/sales-call/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ start_at: selected.start_at }),
      })
      await parseApiResponse<SalesCallBooking>(res)
      setSuccess(`Booked for ${selected.display_time} on ${formatDay(date)}.`)
      setSelected(null)
    } catch {
      setError('That time is no longer available. Please pick another slot.')
      setSelected(null)
    } finally {
      setSubmitting(false)
      await load(date)
    }
  }

  function SlotGroup({ title, slots }: { title: string; slots: Slot[] }) {
    if (slots.length === 0) return null
    return (
      <div className="mt-6">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide" style={muted}>
          {title}
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {slots.map((slot) => {
            const booked = bookedStarts.has(slot.start_at)
            const isSelected = selected?.start_at === slot.start_at
            return (
              <button
                key={slot.start_at}
                type="button"
                disabled={booked || submitting}
                onClick={() => setSelected(slot)}
                className="rounded-xl border px-4 py-3 text-left transition disabled:cursor-not-allowed disabled:opacity-60"
                style={{
                  borderColor: isSelected ? 'var(--accent)' : 'var(--border-soft)',
                  background: isSelected ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              >
                <div className="text-sm font-semibold">{slot.display_time}</div>
                <div className="mt-1 text-xs" style={muted}>
                  {booked ? 'Your booking' : isSelected ? 'Selected' : 'Available'}
                </div>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  const hasSlots = morning.length + afternoon.length > 0

  return (
    <div className="crm-page flex min-h-screen" style={{ background: 'var(--bg-main)' }}>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-10">
        <div className="mx-auto w-full max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">Sales call</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Book a sales call
          </h1>
          <p className="mt-2 text-sm" style={muted}>
            Times are shown in {availability?.timezone || 'the scheduler timezone'}.
          </p>

          <section className="mt-6 rounded-2xl border p-5 sm:p-6" style={card}>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDate((d) => addDays(d, -1))}
                  disabled={date <= todayLocalDate() || loading}
                  className="rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-40"
                  style={{ borderColor: 'var(--border-soft)', color: 'var(--text-primary)' }}
                >
                  ← Previous day
                </button>
                <button
                  type="button"
                  onClick={() => setDate((d) => addDays(d, 1))}
                  disabled={loading}
                  className="rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-40"
                  style={{ borderColor: 'var(--border-soft)', color: 'var(--text-primary)' }}
                >
                  Next day →
                </button>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {formatDay(date)}
                </span>
                <input
                  type="date"
                  value={date}
                  min={todayLocalDate()}
                  onChange={(e) => e.target.value && setDate(e.target.value)}
                  className="rounded-lg border px-2 py-1.5 text-sm"
                  style={{
                    borderColor: 'var(--border-soft)',
                    background: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
            </div>

            {success && (
              <div
                role="status"
                className="mt-5 rounded-xl border px-4 py-3 text-sm"
                style={{ borderColor: 'var(--success)', background: 'var(--success-soft)', color: 'var(--success)' }}
              >
                {success}
              </div>
            )}
            {error && (
              <div
                role="alert"
                className="mt-5 rounded-xl border px-4 py-3 text-sm"
                style={{ borderColor: 'var(--danger)', background: 'var(--danger-soft)', color: 'var(--danger)' }}
              >
                {error}
              </div>
            )}

            {selected && (
              <div
                className="mt-5 rounded-xl border p-4"
                style={{ borderColor: 'var(--accent-border)', background: 'var(--accent-soft)' }}
              >
                <p className="text-sm" style={{ color: 'var(--text-primary)' }}>
                  Confirm your sales call at <strong>{selected.display_time}</strong> on{' '}
                  <strong>{formatDay(date)}</strong>?
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => void confirmBooking()}
                    disabled={submitting}
                    className="crm-button-primary rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
                  >
                    {submitting ? 'Booking…' : 'Confirm booking'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    disabled={submitting}
                    className="crm-button-secondary rounded-lg px-4 py-2 text-sm"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <div className="mt-2">
              {loading ? (
                <p className="py-10 text-center text-sm" style={muted}>
                  Loading available times…
                </p>
              ) : !hasSlots ? (
                <p className="py-10 text-center text-sm" style={muted}>
                  No sales-call times on this day. Use Next day → to find an available day.
                </p>
              ) : (
                <>
                  <SlotGroup title="Morning" slots={morning} />
                  <SlotGroup title="Afternoon" slots={afternoon} />
                </>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}