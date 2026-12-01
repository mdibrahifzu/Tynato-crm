'use client'

import {
  REMINDER_OPTIONS,
  type FollowUpAssignee,
  type FollowUpDraft,
} from '@/app/lib/lead-types'

const FIELD_STYLE = {
  background: 'var(--bg-card)',
  color: 'var(--text-primary)',
  borderColor: 'var(--border-soft)',
}
const MUTED = { color: 'var(--text-muted)' }

type Props = {
  value: FollowUpDraft
  onChange: (next: FollowUpDraft) => void
  assignees: FollowUpAssignee[]
  active: boolean
  reminderStatus?: string
  busy: boolean
  onCancel: () => void
  onComplete: () => void
}

export function FollowUpFields({
  value,
  onChange,
  assignees,
  active,
  reminderStatus,
  busy,
  onCancel,
  onComplete,
}: Props) {
  const set = (patch: Partial<FollowUpDraft>) => onChange({ ...value, ...patch })

  return (
    <div
      className="min-w-0 rounded-lg border p-3 xl:col-span-6"
      style={{ borderColor: 'var(--border-soft)', background: 'var(--bg-surface)' }}
    >
      <div className="mb-2 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
        {active ? 'Follow-up scheduled' : 'Schedule follow-up'}
      </div>

      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <label className="min-w-0 text-[11px] font-medium" style={MUTED}>
          Date
          <input
            type="date"
            value={value.date}
            onChange={(e) => set({ date: e.target.value })}
            className="mt-1 block w-full rounded-md border px-2 py-2 text-xs"
            style={FIELD_STYLE}
          />
        </label>

        <label className="min-w-0 text-[11px] font-medium" style={MUTED}>
          Time
          <input
            type="time"
            value={value.time}
            onChange={(e) => set({ time: e.target.value })}
            className="mt-1 block w-full rounded-md border px-2 py-2 text-xs"
            style={FIELD_STYLE}
          />
        </label>

        <label className="min-w-0 text-[11px] font-medium" style={MUTED}>
          Reminder
          <select
            value={value.reminderOffset}
            onChange={(e) => set({ reminderOffset: Number(e.target.value) })}
            className="mt-1 block w-full rounded-md border px-2 py-2 text-xs"
            style={FIELD_STYLE}
          >
            {REMINDER_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>

        <label className="min-w-0 text-[11px] font-medium" style={MUTED}>
          Assigned to
          <select
            value={value.assignedTo || assignees[0]?.id || ''}
            onChange={(e) => set({ assignedTo: e.target.value })}
            disabled={assignees.length === 0}
            className="mt-1 block w-full rounded-md border px-2 py-2 text-xs disabled:opacity-50"
            style={FIELD_STYLE}
          >
            {assignees.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name || m.email || m.id}
              </option>
            ))}
          </select>
        </label>

        <div className="flex min-w-0 items-end text-[11px]" style={MUTED}>
          {active ? (reminderStatus === 'reminded' ? 'Reminder sent' : 'Reminder scheduled') : null}
        </div>
      </div>

      {active && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-md border px-3 py-1.5 text-[11px] font-semibold disabled:opacity-40"
            style={{ ...FIELD_STYLE, background: 'var(--bg-card)' }}
          >
            Cancel Follow-up
          </button>
          <button
            type="button"
            onClick={onComplete}
            disabled={busy}
            className="rounded-md border px-3 py-1.5 text-[11px] font-semibold disabled:opacity-40"
            style={{ ...FIELD_STYLE, background: 'var(--bg-card)' }}
          >
            Mark Complete
          </button>
        </div>
      )}
    </div>
  )
}