import { apiFetch, parseApiResponse } from './api'

export type LeadOption = {
  id: string
  full_name: string | null
  phone_number: string | null
  email: string | null
  project_location: string | null
  source: 'meta' | 'import'
  status: string
}

export type LeadOptionPage = {
  items: LeadOption[]
  nextCursor: string | null
}

export async function fetchLeadOptions(
  params: { q?: string; source?: 'meta' | 'import'; cursor?: string | null; limit?: number },
  signal?: AbortSignal,
): Promise<LeadOptionPage> {
  const search = new URLSearchParams()
  if (params.q?.trim()) search.set('q', params.q.trim())
  if (params.source) search.set('source', params.source)
  if (params.cursor) search.set('cursor', params.cursor)
  search.set('limit', String(params.limit ?? 20))

  const res = await apiFetch(`/lead-picker?${search.toString()}`, { signal })
  const items = await parseApiResponse<LeadOption[]>(res)

  return {
    items: Array.isArray(items) ? items : [],
    nextCursor: res.headers.get('X-Next-Cursor') || null,
  }
}

/** One label format used everywhere a lead is shown in a picker. */
export function leadLabel(lead: LeadOption): string {
  const name = lead.full_name?.trim() || 'Unnamed lead'
  const phone = lead.phone_number?.replace(/^p:/i, '').trim()
  return phone ? `${name} · ${phone}` : name
}