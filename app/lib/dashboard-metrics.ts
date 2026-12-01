import { apiFetch, parseApiResponse } from './api'

export interface DashboardMetrics {
  total_leads: number
  meta_leads: number
  manual_imported_leads: number
  new: number
  interested: number
  follow_up: number
  converted: number
  total_users: number
  generated_at: string
}

const TTL_MS = 30_000

let cache: { data: DashboardMetrics; at: number } | null = null
let inflight: Promise<DashboardMetrics> | null = null

/**
 * Returns cached metrics if fresh. Concurrent callers share one request,
 * including React Strict Mode's double effect run in development.
 */
export function getDashboardMetrics(
  force = false,
): Promise<DashboardMetrics> {
  if (!force && cache && Date.now() - cache.at < TTL_MS) {
    return Promise.resolve(cache.data)
  }

  if (inflight) return inflight

  inflight = (async () => {
    try {
      const res = await apiFetch('/dashboard/metrics')
      const data = await parseApiResponse<DashboardMetrics>(res)
      cache = { data, at: Date.now() }
      return data
    } finally {
      inflight = null
    }
  })()

  return inflight
}

/** Call on sign-out so the next user never sees cached numbers. */
export function clearDashboardMetrics() {
  cache = null
  inflight = null
}