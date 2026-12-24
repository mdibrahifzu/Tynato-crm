import { apiFetch, parseApiResponse } from './api'
import { clearAllShared, invalidateShared } from './shared-cache'
import type { FollowUp, FollowUpAssignee, FollowUpDraft, Lead } from './lead-types'

const JSON_HEADERS = { 'Content-Type': 'application/json' }
const ASSIGNEE_TTL_MS = 5 * 60_000

let assigneeCache: { at: number; data: FollowUpAssignee[] } | null = null

export type LeadChange = { status?: string; notes?: string }

/** Call on sign-out so the next user never sees the previous team's data. */
export function clearLeadCaches() {
  assigneeCache = null
  clearAllShared()
}

/** Call after any lead is created, imported, changed or deleted. */
export function invalidateLeadPickers() {
  invalidateShared('lead-picker')
}

export async function fetchAssignees(): Promise<FollowUpAssignee[]> {
  if (assigneeCache && Date.now() - assigneeCache.at < ASSIGNEE_TTL_MS) {
    return assigneeCache.data
  }
  const data = await parseApiResponse<FollowUpAssignee[]>(await apiFetch('/follow-ups/assignees'))
  assigneeCache = { at: Date.now(), data }
  return data
}

/** Only the fields that differ from the saved row. */
export function diffLead(lead: Lead, status: string, notes: string): LeadChange {
  const change: LeadChange = {}
  if (status !== lead.status) change.status = status
  if (notes !== (lead.notes ?? '')) change.notes = notes
  return change
}

/** Throws a user-facing message if the follow-up time is missing, invalid, or past. */
export function validateFollowUp(draft: FollowUpDraft): Date {
  if (!draft.date || !draft.time) throw new Error('Select a follow-up date and time.')
  const when = new Date(`${draft.date}T${draft.time}`)
  if (Number.isNaN(when.getTime())) throw new Error('Invalid follow-up date or time.')
  if (when.getTime() <= Date.now()) {
    throw new Error('Follow-up date and time must be in the future.')
  }
  return when
}

export async function scheduleFollowUp(
  leadId: string,
  when: Date,
  draft: FollowUpDraft,
): Promise<FollowUp> {
  const data = await parseApiResponse<{ follow_up: FollowUp }>(
    await apiFetch(`/custom-leads/${leadId}/follow-up`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({
        follow_up_at: when.toISOString(),
        reminder_offset_minutes: draft.reminderOffset,
        assigned_to: draft.assignedTo || null,
      }),
    }),
  )
  invalidateLeadPickers()
  return data.follow_up
}

export async function patchLead(id: string, change: LeadChange): Promise<void> {
  await parseApiResponse<unknown>(
    await apiFetch(`/custom-leads/${id}`, {
      method: 'PATCH',
      headers: JSON_HEADERS,
      body: JSON.stringify(change),
    }),
  )
  invalidateLeadPickers()
}

export async function deleteLead(id: string): Promise<void> {
  await parseApiResponse<unknown>(
    await apiFetch(`/custom-leads/${id}`, { method: 'DELETE' }),
  )
  invalidateLeadPickers()
}

export async function cancelFollowUp(id: string): Promise<void> {
  await parseApiResponse<unknown>(
    await apiFetch(`/custom-leads/${id}/follow-up`, { method: 'DELETE' }),
  )
  invalidateLeadPickers()
}

export async function completeFollowUp(id: string): Promise<void> {
  await parseApiResponse<unknown>(
    await apiFetch(`/custom-leads/${id}/follow-up/complete`, { method: 'PATCH' }),
  )
  invalidateLeadPickers()
}