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
    weekday: 'long', day: 'numeric', month: 'short',
  })
}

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
      // Grouping uses the viewer's clock; display_time keeps the scheduler's timezone.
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
        apiFetch(`/sales-call/availability?date=${encodeURIComponent(targetDate)}`).then(
          (r) => parseApiResponse<SalesCallAvailability>(r),
        ),
        apiFetch(`/sales-call/my-bookings?date=${encodeURIComponent(targetDate)}`).then(
          (r) => parseApiResponse<{ date: string; bookings: SalesCallBooking[] }>(r),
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
      setSuccess(`Booked: ${selected.display_time} on ${formatDay(date)}. You will receive the call at this time.`)
      setSelected(null)
    } catch {
      // Most failures mean another user took the slot. Show a clear message and refresh.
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
      <div className="mt-5">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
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
                className={`rounded-xl border px-3 py-3 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  isSelected
                    ? 'border-blue-400 bg-blue-500/20 text-white'
                    : 'border-white/10 bg-white/[0.03] text-slate-200 hover:border-blue-400/40'
                }`}
              >
                <div className="font-semibold">{slot.display_time}</div>
                <div className="mt-1 text-xs text-slate-400">{booked ? 'Your booking' : 'Available'}</div>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div className="crm-page flex min-h-screen">
      <main className="min-w-0 flex-1 px-5 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto w-full max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-400">Sales Call</p>
          <h1 className="mt-2 text-3xl font-semibold text-white">Book a sales call</h1>
          <p className="mt-2 text-sm text-slate-400">
            Times shown are in {availability?.timezone || 'the scheduler timezone'}.
          </p>

          <section className="mt-6 rounded-2xl border border-white/10 bg-[var(--bg-card)] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setDate((d) => addDays(d, -1))}
                disabled={date <= todayLocalDate() || loading}
                className="rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-200 disabled:opacity-40"
              >
                ← Previous
              </button>
              <div className="text-center">
                <div className="text-base font-semibold text-white">{formatDay(date)}</div>
                <input
                  type="date"
                  value={date}
                  min={todayLocalDate()}
                  onChange={(e) => e.target.value && setDate(e.target.value)}
                  className="mt-1 rounded-lg border border-white/10 bg-black/20 px-2 py-1 text-xs text-slate-300"
                />
              </div>
              <button
                type="button"
                onClick={() => setDate((d) => addDays(d, 1))}
                disabled={loading}
                className="rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-200 disabled:opacity-40"
              >
                Next →
              </button>
            </div>

            {success && (
              <div className="mt-5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
                {success}
              </div>
            )}
            {error && (
              <div className="mt-5 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                {error}
              </div>
            )}

            {selected && (
              <div className="mt-5 rounded-xl border border-blue-500/30 bg-blue-500/10 p-4">
                <p className="text-sm text-slate-200">
                  Confirm your sales call at <span className="font-semibold text-white">{selected.display_time}</span> on{' '}
                  <span className="font-semibold text-white">{formatDay(date)}</span>?
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => void confirmBooking()}
                    disabled={submitting}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                  >
                    {submitting ? 'Booking…' : 'Confirm booking'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    disabled={submitting}
                    className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <div className="mt-2">
              {loading ? (
                <div className="py-10 text-center text-sm text-slate-400">Loading available times…</div>
              ) : morning.length + afternoon.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  No sales-call times on this day. Use Next → to find the next available day.
                </div>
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