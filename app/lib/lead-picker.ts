import { apiFetch, parseApiResponse } from './api'
import { sharedOnce } from './shared-cache'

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

const FIRST_PAGE_TTL_MS = 30_000

type LeadOptionParams = {
  q?: string
  source?: 'meta' | 'import'
  cursor?: string | null
  limit?: number
}

function buildQuery(params: LeadOptionParams): URLSearchParams {
  const search = new URLSearchParams()
  if (params.q?.trim()) search.set('q', params.q.trim())
  if (params.source) search.set('source', params.source)
  if (params.cursor) search.set('cursor', params.cursor)
  search.set('limit', String(params.limit ?? 20))
  return search
}

async function requestPage(search: URLSearchParams, signal?: AbortSignal): Promise<LeadOptionPage> {
  const res = await apiFetch(`/lead-picker?${search.toString()}`, signal ? { signal } : undefined)
  const items = await parseApiResponse<LeadOption[]>(res)
  return {
    items: Array.isArray(items) ? items : [],
    nextCursor: res.headers.get('X-Next-Cursor') || null,
  }
}

export async function fetchLeadOptions(
  params: LeadOptionParams,
  signal?: AbortSignal,
): Promise<LeadOptionPage> {
  const search = buildQuery(params)

  // Later pages are never cached, so scrolling always reads current data.
  if (params.cursor) {
    return requestPage(search, signal)
  }

  // First page: shared by every picker on screen for a short time.
  // The cached request deliberately ignores this caller's signal.
  const page = await sharedOnce(
    `lead-picker:${search.toString()}`,
    () => requestPage(search),
    FIRST_PAGE_TTL_MS,
  )

  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
  return page
}

/** One label format used everywhere a lead is shown in a picker. */
export function leadLabel(lead: LeadOption): string {
  const name = lead.full_name?.trim() || 'Unnamed lead'
  const phone = lead.phone_number?.replace(/^p:/i, '').trim()
  return phone ? `${name} · ${phone}` : name
}