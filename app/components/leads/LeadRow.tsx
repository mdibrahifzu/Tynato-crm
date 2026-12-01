'use client'

import { memo, useEffect, useState, type ReactNode } from 'react'
import {
  STATUS_OPTIONS,
  cleanPhone,
  displayValue,
  formatDate,
  localPartsFromIso,
  type FollowUpAssignee,
  type FollowUpDraft,
  type Lead,
  type LeadDraft,
} from '@/app/lib/lead-types'
import { FollowUpFields } from './FollowUpFields'

const STATUS_STYLES: Record<string, { background: string; border: string; color: string }> = {
  new: { background: '#f1f5f9', border: '#dbe2ea', color: '#344256' },
  interested: { background: '#eff6ff', border: '#bfdbfe', color: '#1d4ed8' },
  follow_up: { background: '#fff7ed', border: '#fed7aa', color: '#9a3412' },
  converted: { background: '#ecfdf3', border: '#bbf7d0', color: '#166534' },
  not_interested: { background: '#fef2f2', border: '#fecaca', color: '#991b1b' },
  junk: { background: '#f4f4f5', border: '#d4d4d8', color: '#52525b' },
}

export const LEAD_GRID =
  'xl:grid xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1.35fr)_minmax(0,0.95fr)_minmax(120px,0.9fr)_minmax(160px,1.3fr)_220px] xl:items-center xl:gap-4'

function MobileLabel({ children }: { children: ReactNode }) {
  return (
    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide xl:hidden" style={{ color: 'var(--text-muted)' }}>
      {children}
    </div>
  )
}

function draftFromLead(lead: Lead): FollowUpDraft {
  const parts = localPartsFromIso(lead.follow_up?.follow_up_at ?? null)
  return {
    date: parts.date,
    time: parts.time,
    reminderOffset: lead.follow_up?.reminder_offset_minutes ?? 15,
    assignedTo: lead.follow_up?.assigned_to ?? '',
  }
}

type Props = {
  lead: Lead
  busy: boolean
  assignees: FollowUpAssignee[]
  onSave: (lead: Lead, draft: LeadDraft) => void
  onDelete: (lead: Lead) => void
  onAudio: (lead: Lead) => void
  onCancelFollowUp: (lead: Lead) => void
  onCompleteFollowUp: (lead: Lead) => void
}

function LeadRowInner({
  lead,
  busy,
  assignees,
  onSave,
  onDelete,
  onAudio,
  onCancelFollowUp,
  onCompleteFollowUp,
}: Props) {
  const [status, setStatus] = useState(lead.status)
  const [notes, setNotes] = useState(lead.notes ?? '')
  const [followUp, setFollowUp] = useState<FollowUpDraft>(() => draftFromLead(lead))

  useEffect(() => {
    setStatus(lead.status)
    setNotes(lead.notes ?? '')
    setFollowUp(draftFromLead(lead))
  }, [lead])

  const existing = lead.follow_up
  const current = localPartsFromIso(existing?.follow_up_at ?? null)
  const followUpChanged =
    status === 'follow_up' &&
    (existing
      ? followUp.date !== current.date ||
        followUp.time !== current.time ||
        followUp.reminderOffset !== existing.reminder_offset_minutes ||
        followUp.assignedTo !== existing.assigned_to
      : Boolean(followUp.date && followUp.time))

  const dirty = status !== lead.status || notes !== (lead.notes ?? '') || followUpChanged
  const needsSchedule = status === 'follow_up' && !existing && !(followUp.date && followUp.time)
  const mutedStyle = { color: 'var(--text-muted)' }
  const attribution = lead.attribution
  const canSave = dirty && !busy && !needsSchedule

  function handleSave() {
    onSave(lead, {
      status,
      notes,
      followUp:
        status === 'follow_up'
          ? { ...followUp, assignedTo: followUp.assignedTo || assignees[0]?.id || '' }
          : null,
      followUpChanged,
    })
  }

  return (
    <article className={`grid min-w-0 gap-4 border-b px-4 py-4 last:border-b-0 hover:bg-[var(--bg-surface)] xl:py-3 ${LEAD_GRID}`} style={{ borderColor: 'var(--border-soft)', color: 'var(--text-primary)' }}>
      <div className="min-w-0">
        <div className="break-words text-sm font-semibold">{displayValue(lead.full_name)}</div>
        <div className="break-words text-xs" style={mutedStyle}>{displayValue(cleanPhone(lead.phone_number))}</div>
        {lead.email && <div className="break-all text-xs" style={mutedStyle}>{lead.email}</div>}
      </div>

      <div className="min-w-0">
        <MobileLabel>Campaign</MobileLabel>
        {attribution ? (
          <>
            <div className="break-words text-xs font-semibold">{displayValue(attribution.campaign_name || attribution.campaign_id)}</div>
            <div className="break-words text-xs" style={mutedStyle}>Ad set: {displayValue(attribution.adset_name || attribution.adset_id)}</div>
            <div className="break-words text-xs" style={mutedStyle}>Ad: {displayValue(attribution.ad_name || attribution.ad_id)}</div>
            <div className="break-words text-xs" style={mutedStyle}>Form: {displayValue(attribution.form_name || attribution.form_id)}</div>
          </>
        ) : (
          <>
            <div className="break-words text-xs font-medium">{displayValue(lead.ad_name)}</div>
            <div className="break-words text-xs" style={mutedStyle}>{displayValue(lead.form_name)}</div>
          </>
        )}
        {lead.project_location && <div className="break-words text-xs" style={mutedStyle}>Location: {lead.project_location}</div>}
      </div>

      <div className="min-w-0">
        <MobileLabel>Created</MobileLabel>
        <div className="break-words text-xs">{formatDate(lead.created_time ?? lead.created_at)}</div>
      </div>

      <div className="min-w-0">
        <MobileLabel>Status</MobileLabel>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          aria-label={`Status for ${lead.full_name || 'lead'}`}
          className="block w-full min-w-0 rounded-md border px-2 py-2 text-xs font-medium"
          style={{
            background: STATUS_STYLES[status]?.background ?? STATUS_STYLES.new.background,
            borderColor: STATUS_STYLES[status]?.border ?? STATUS_STYLES.new.border,
            color: STATUS_STYLES[status]?.color ?? STATUS_STYLES.new.color,
          }}
        >
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value} style={{ background: '#ffffff', color: '#172033' }}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="min-w-0">
        <MobileLabel>Notes</MobileLabel>
        <textarea
          rows={2}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Add notes..."
          maxLength={5000}
          aria-label={`Notes for ${lead.full_name || 'lead'}`}
          className="block min-h-9 w-full min-w-0 resize-y rounded-md border px-2.5 py-2 text-xs"
          style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)', borderColor: 'var(--border-soft)' }}
        />
      </div>

      <div className="flex min-w-0 items-center gap-1.5 xl:justify-end">
        <button
          type="button"
          onClick={() => onAudio(lead)}
          className="inline-flex h-9 min-w-[62px] flex-1 items-center justify-center whitespace-nowrap rounded-md border px-2 text-[11px] font-medium transition-colors hover:bg-[var(--bg-surface)] xl:flex-none"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-soft)', color: 'var(--text-muted)' }}
        >
          Audio
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={!canSave}
          className="inline-flex h-9 min-w-[66px] flex-1 items-center justify-center whitespace-nowrap rounded-md border px-2.5 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed xl:flex-none"
          style={canSave
            ? { background: 'var(--accent)', borderColor: 'var(--accent)', color: '#ffffff' }
            : { background: 'var(--bg-surface)', borderColor: 'var(--border-soft)', color: 'var(--text-soft)' }}
        >
          {busy ? 'Saving…' : 'Update'}
        </button>
        <button
          type="button"
          onClick={() => onDelete(lead)}
          disabled={busy}
          className="inline-flex h-9 min-w-[62px] flex-1 items-center justify-center whitespace-nowrap rounded-md border px-2 text-[11px] font-medium transition-colors hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60 xl:flex-none"
          style={{ background: '#fff7f7', borderColor: '#f1caca', color: '#a62d2d' }}
        >
          Delete
        </button>
      </div>

      {status === 'follow_up' && (
        <FollowUpFields
          value={followUp}
          onChange={setFollowUp}
          assignees={assignees}
          active={Boolean(existing)}
          reminderStatus={existing?.status}
          busy={busy}
          onCancel={() => onCancelFollowUp(lead)}
          onComplete={() => onCompleteFollowUp(lead)}
        />
      )}
    </article>
  )
}

export const LeadRow = memo(LeadRowInner)
