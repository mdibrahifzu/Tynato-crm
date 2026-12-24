
'use client'

import { useEffect, useState } from 'react'
import { apiFetch, parseApiResponse } from '@/app/lib/api'

type TeamMember = {
  member_id: string
  full_name: string | null
  member_email: string
  status: string
}

type SavedRecipients = {
  items: { member_id: string }[]
}

export default function EvaluationEmailSettings() {
  const [members, setMembers] = useState<TeamMember[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true

    async function load() {
      setLoading(true)
      setError('')

      try {
        const [teamRes, savedRes] = await Promise.all([
          apiFetch('/team/members'),
          apiFetch('/team/evaluation-email-recipients'),
        ])

        const team = await parseApiResponse<TeamMember[]>(teamRes)

        const saved = await parseApiResponse<SavedRecipients>(
          savedRes,
        )

        if (!active) return

        setMembers(
          team.filter((member) => member.status === 'active'),
        )

        setSelected(
          new Set(saved.items.map((item) => item.member_id)),
        )
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load evaluation email settings.',
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()

    return () => {
      active = false
    }
  }, [])

  function toggle(memberId: string) {
    setSelected((current) => {
      const next = new Set(current)

      if (next.has(memberId)) {
        next.delete(memberId)
      } else {
        next.add(memberId)
      }

      return next
    })

    setError('')
    setSuccess('')
  }

  function selectAll() {
    setSelected(
      new Set(members.map((member) => member.member_id)),
    )

    setError('')
    setSuccess('')
  }

  function clearAll() {
    setSelected(new Set())
    setError('')
    setSuccess('')
  }

  async function save() {
    if (saving || loading) return

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      await parseApiResponse(
        await apiFetch('/team/evaluation-email-recipients', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            member_ids: [...selected],
          }),
        }),
      )

      setSuccess(
        'Recipient preferences saved. New evaluations will be emailed to the selected members.',
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save email recipients.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="crm-card rounded-2xl p-5 sm:p-6 lg:p-7">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-[var(--accent)]">
            Notifications
          </p>

          <h2 className="mt-2 text-xl font-semibold text-[var(--text-primary)]">
            Evaluation email recipients
          </h2>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
            Select team members who should receive an email when
            a call evaluation is completed.
          </p>
        </div>

        <div className="flex w-fit shrink-0 items-center gap-2 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-surface-muted)] px-3 py-2">
          <span className="text-sm font-semibold text-[var(--accent)]">
            {selected.size}
          </span>

          <span className="text-xs text-[var(--text-muted)]">
            Selected
          </span>
        </div>
      </div>

      {/* Explanation */}
      <div className="mt-5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-surface)] text-[var(--accent)]">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="m3 7 9 6 9-6" />
            </svg>
          </div>

          <div>
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Automatic evaluation summaries
            </p>

            <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
              Emails are sent after successful evaluations.
              Changes to recipients apply to future evaluations only.
            </p>
          </div>
        </div>
      </div>

      {/* Selection controls */}
      {!loading && members.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            Team members
            <span className="ml-2 text-xs font-normal text-[var(--text-soft)]">
              {members.length} available
            </span>
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={selectAll}
              disabled={saving || selected.size === members.length}
              className="crm-button-secondary rounded-lg px-3 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-50"
            >
              Select all
            </button>

            <button
              type="button"
              onClick={clearAll}
              disabled={saving || selected.size === 0}
              className="crm-button-secondary rounded-lg px-3 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-50"
            >
              Clear all
            </button>
          </div>
        </div>
      )}

      {/* Member list */}
      <div className="mt-4">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="flex items-center gap-3 rounded-xl border border-[var(--border-soft)] p-4"
              >
                <div className="h-5 w-5 animate-pulse rounded bg-[var(--bg-surface-muted)]" />

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-3 w-36 animate-pulse rounded bg-[var(--bg-surface-muted)]" />
                  <div className="h-3 w-48 max-w-full animate-pulse rounded bg-[var(--bg-surface-muted)]" />
                </div>
              </div>
            ))}
          </div>
        ) : error && members.length === 0 ? (
          <div
            role="alert"
            className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-4"
          >
            <p className="text-sm font-medium text-[var(--danger)]">
              Unable to load team members
            </p>

            <p className="mt-1 break-words text-xs leading-5 text-[var(--text-muted)]">
              {error}
            </p>
          </div>
        ) : members.length === 0 ? (
          <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-surface-muted)] px-4 py-8 text-center">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              No active team members found
            </p>

            <p className="mt-2 text-xs text-[var(--text-muted)]">
              Add active members to your team before configuring email recipients.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {members.map((member) => {
              const checked = selected.has(member.member_id)

              return (
                <label
                  key={member.member_id}
                  className={`flex min-w-0 cursor-pointer items-center gap-3 rounded-xl border p-4 transition-colors ${
                    checked
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-soft)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)]'
                  } ${saving ? 'cursor-not-allowed opacity-70' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={saving}
                    onChange={() => toggle(member.member_id)}
                    className="h-4 w-4 shrink-0 cursor-pointer accent-[var(--accent)] disabled:cursor-not-allowed"
                  />

                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-soft)] bg-[var(--bg-surface-muted)] text-sm font-semibold text-[var(--text-primary)]">
                    {(member.full_name || member.member_email || '?')
                      .trim()
                      .charAt(0)
                      .toUpperCase()}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                      {member.full_name || 'Unnamed member'}
                    </p>

                    <p className="mt-1 break-all text-xs leading-5 text-[var(--text-muted)]">
                      {member.member_email}
                    </p>
                  </div>

                  {checked && (
                    <span className="shrink-0 rounded-full bg-[var(--success-soft)] px-2 py-1 text-[10px] font-semibold text-[var(--success)]">
                      Selected
                    </span>
                  )}
                </label>
              )
            })}
          </div>
        )}
      </div>

      {/* Feedback */}
      {error && members.length > 0 && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-[var(--success)]/30 bg-[var(--success-soft)] px-4 py-3 text-sm text-[var(--success)]"
        >
          {success}
        </div>
      )}

      {/* Footer */}
      <div className="mt-6 flex flex-col gap-4 border-t border-[var(--border-soft)] pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-5 text-[var(--text-soft)]">
          {selected.size === 0
            ? 'No recipients selected. Team evaluation emails will not be sent.'
            : `${selected.size} member${selected.size === 1 ? '' : 's'} will receive evaluation summaries.`}
        </p>

        <button
          type="button"
          onClick={() => void save()}
          disabled={saving || loading || members.length === 0}
          className="crm-button-primary inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40 focus:ring-offset-2 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-sm sm:w-auto"
        >
          {saving ? 'Saving recipients…' : 'Save recipients'}
        </button>
      </div>
    </section>
  )
}
