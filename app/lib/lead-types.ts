export type Attribution = {
  campaign_id: string | null
  campaign_name: string | null
  adset_id: string | null
  adset_name: string | null
  ad_id: string | null
  ad_name: string | null
  form_id: string | null
  form_name: string | null
  leadgen_id: string | null
}

export type FollowUp = {
  id: string
  custom_lead_id: string
  assigned_to: string
  follow_up_at: string
  reminder_offset_minutes: number
  remind_at: string | null
  status: string
}

export type Lead = {
  id: string
  full_name: string | null
  phone_number: string | null
  email: string | null
  project_location: string | null
  ad_name: string | null
  form_name: string | null
  status: string
  notes: string | null
  source: 'meta' | 'import'
  created_time: string | null
  created_at: string
  updated_at: string
  attribution: Attribution | null
  follow_up: FollowUp | null
}

export type FollowUpAssignee = {
  id: string
  full_name: string | null
  email: string | null
}

export type FollowUpDraft = {
  date: string
  time: string
  reminderOffset: number
  assignedTo: string
}

export type LeadDraft = {
  status: string
  notes: string
  followUp: FollowUpDraft | null
  followUpChanged: boolean
}

export const STATUS_OPTIONS = [
  { value: 'new', label: 'New' },
  { value: 'converted', label: 'Converted' },
  { value: 'not_interested', label: 'Not Interested' },
  { value: 'interested', label: 'Interested' },
  { value: 'follow_up', label: 'Follow-up' },
  { value: 'junk', label: 'Junk' },
] as const

export const REMINDER_OPTIONS = [
  { value: 5, label: '5 minutes before' },
  { value: 15, label: '15 minutes before' },
  { value: 30, label: '30 minutes before' },
  { value: 60, label: '1 hour before' },
  { value: 1440, label: '1 day before' },
] as const

export function displayValue(value: unknown) {
  if (value === null || value === undefined || String(value).trim() === '') return 'Nil'
  return String(value)
}

export function cleanPhone(value: string | null) {
  return value ? value.replace(/^p:/i, '') : null
}

export function formatDate(value: string | null) {
  if (!value) return 'Nil'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

export function localPartsFromIso(value: string | null) {
  if (!value) return { date: '', time: '' }
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return { date: '', time: '' }
  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    date: `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`,
    time: `${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`,
  }
}