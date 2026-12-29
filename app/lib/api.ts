import { supabase } from './supabase'

/* =========================================================
   ACCESS TOKEN CACHE
   Updated by Supabase auth events so requests do not wait
   on getSession() for every call.
   ========================================================= */

let cachedAccessToken: string | null = null
let authListenerReady = false

function ensureAuthListener() {
  // Browser only: the server has no window and no user session.
  if (authListenerReady || typeof window === 'undefined') return

  authListenerReady = true

  supabase.auth.onAuthStateChange((_event, session) => {
    cachedAccessToken = session?.access_token ?? null
  })
}

/* =========================================================
   NETWORK ERRORS
   A request that gets no HTTP response (API down, wrong URL,
   or blocked by CORS) is reported with the address it tried.
   ========================================================= */

export class ApiNetworkError extends Error {
  readonly url: string

  constructor(url: string) {
    let origin = url
    try {
      origin = new URL(url).origin
    } catch {
      // Keep the raw value if the URL cannot be parsed.
    }
    super(
      `Cannot reach the API at ${origin}. ` +
        'Check that the backend is running and that NEXT_PUBLIC_API_URL points to it.',
    )
    this.name = 'ApiNetworkError'
    this.url = url
  }
}

/* =========================================================
   IN-FLIGHT GET DE-DUPLICATION
   Identical GET requests that start while one is still
   running share that single network call. Only in-flight
   requests are shared, so no stale data is ever returned.
   ========================================================= */

const inflightGets = new Map<string, Promise<Response>>()

function resolveBaseUrl(): string {
  /*
   * NEXT_PUBLIC_* values are inlined at build time.
   * Localhost fallback is allowed in development ONLY, so a
   * missing production variable fails loudly instead of sending
   * requests to the visitor's own machine.
   */
  const baseUrl = (
    process.env.NEXT_PUBLIC_API_URL ||
    (process.env.NODE_ENV === 'development'
      ? 'http://127.0.0.1:8000'
      : '')
  )
    .trim()
    .replace(/\/+$/, '')

  if (!baseUrl) {
    throw new Error('NEXT_PUBLIC_API_URL is not configured')
  }

  if (
    process.env.NODE_ENV === 'development' &&
    !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(baseUrl)
  ) {
    console.warn(
      `[api] Development build is calling ${baseUrl}, not a local backend. ` +
        'Check NEXT_PUBLIC_API_URL in .env.local.',
    )
  }

  return baseUrl
}

async function getAccessToken(): Promise<string> {
  let token = cachedAccessToken

  if (!token) {
    const { data, error } = await supabase.auth.getSession()

    if (error) {
      console.error('Failed to get session:', error)

      const message = error.message.toLowerCase()
      const isInvalidRefreshToken =
        message.includes('invalid refresh token') ||
        message.includes('refresh token not found') ||
        message.includes('refresh token')

      if (isInvalidRefreshToken) {
        await supabase.auth.signOut({ scope: 'local' })

        if (typeof window !== 'undefined') {
          window.location.replace('/login')
        }
      }

      throw error
    }

    token = data.session?.access_token ?? null
    cachedAccessToken = token
  }

  if (!token) {
    if (typeof window !== 'undefined') {
      window.location.replace('/login')
    }

    throw new Error('Not authenticated')
  }

  return token
}

/* =========================================================
   SEND REQUEST
   A 401 is ambiguous: it can mean the CRM session died, or an
   upstream service (Meta) rejected its own token. Only a dead
   Supabase session logs the user out.
   ========================================================= */
export function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  )
}
async function sendRequest(
  url: string,
  options: RequestInit,
  token: string,
): Promise<Response> {
  const method = (options.method ?? 'GET').toUpperCase()

  let res: Response
  try {
    res = await fetch(url, {
      ...options,
      headers: {
        ...options.headers,
        Authorization: `Bearer ${token}`,
      },
    })
  
    } catch (cause) {
    // A deliberate cancel (unmount, filter change) is not a network fault.
    // Rethrow it before anything is logged or wrapped.
    if (isAbortError(cause)) throw cause

    if (typeof window !== 'undefined') {
      console.error(
        `[api] ${method} ${url} got no response. Page origin: ${window.location.origin}`,
        cause,
      )
    }
    throw new ApiNetworkError(url)
  }

  if (res.status !== 401) {
    return res
  }

  // Ask Supabase whether the CRM session is still valid.
  const { data, error } = await supabase.auth.refreshSession()

  if (!error && data.session?.access_token) {
    // CRM session is healthy. Return the 401 so the page shows the backend's message.
    cachedAccessToken = data.session.access_token
    return res
  }

  // The CRM session is really gone.
  await supabase.auth.signOut({ scope: 'local' })

  if (typeof window !== 'undefined') {
    window.location.replace('/login')
  }

  throw new Error('Session expired')
}

/* =========================================================
   API FETCH
   ========================================================= */

export async function apiFetch(
  path: string,
  options: RequestInit = {},
) {
  ensureAuthListener()

  const token = await getAccessToken()
  const url = `${resolveBaseUrl()}${path}`
  const method = (options.method ?? 'GET').toUpperCase()

  // Writes and cancellable requests are never shared.
  if (method !== 'GET' || options.signal) {
    return sendRequest(url, options, token)
  }

  // Key includes the token, so two different users never share a response.
  const key = `${token}|${url}`
  const pending = inflightGets.get(key)

  if (pending) {
    // A Response body can be read only once, so each caller gets a copy.
    return (await pending).clone()
  }

  const request = sendRequest(url, options, token)
  inflightGets.set(key, request)

  try {
    const res = await request
    return res.clone()
  } finally {
    inflightGets.delete(key)
  }
}

/* =========================================================
   COMMON RESPONSE PARSER
   ========================================================= */

export function detailMessage(body: unknown, status: number): string {
  const detail = (body as { detail?: unknown } | null)?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const parts = detail
      .map((item) =>
        item && typeof item === 'object' && 'msg' in item
          ? String((item as { msg: unknown }).msg)
          : '',
      )
      .filter(Boolean)
    if (parts.length) return parts.join('; ')
  }
  if (detail && typeof detail === 'object' && 'message' in detail) {
    return String((detail as { message: unknown }).message)
  }
  return `Request failed (${status}).`
}

export async function parseApiResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(detailMessage(body, res.status))
  }
  return res.json() as Promise<T>
}

/* =========================================================
   SUPER ADMIN TYPES
   ========================================================= */

export interface SuperAdminDashboard {
  organizations: {
    total: number
    active: number
    suspended: number
  }
  users: number
  super_admins: number
}

export interface Organization {
  id: string
  name: string
  owner_id: string
  owner_name: string | null
  owner_email: string | null
  plan: string | null
  status: 'active' | 'suspended'
  member_limit: number | null
  search_limit: number | null
  searches_used: number | null
  created_at: string
}

/* =========================================================
   MODULE ACCESS
   ========================================================= */

export interface ModuleAccess {
  module_key: string
  module_name: string

  /** Global/default module availability. */
  global_enabled: boolean

  /**
   * Organization-specific override.
   *
   * null  = inherit global
   * true  = explicitly enabled
   * false = explicitly disabled
   */
  organization_override: boolean | null

  /** Final calculated access. */
  effective_enabled: boolean

  /** Present when the user belongs to an organization. */
  team_id?: string | null
}

export async function getMyModuleAccess(): Promise<ModuleAccess[]> {
  const res = await apiFetch('/modules/access')

  return parseApiResponse<ModuleAccess[]>(res)
}

/* =========================================================
   MODULE SETTINGS
   ========================================================= */

export interface ModuleSetting {
  id?: string

  module_key: string
  module_name: string

  /** Used by the global module settings API. */
  is_enabled?: boolean

  /** Global availability. */
  global_enabled?: boolean

  /**
   * Organization override.
   *
   * null  = inherit global
   * true  = enable
   * false = disable
   */
  access_override?: boolean | null

  /** Final access for the organization. */
  effective_enabled?: boolean

  created_at?: string
  updated_at?: string
}

export interface OrganizationModuleSetting {
  module_key: string
  module_name: string
  global_enabled: boolean
  organization_override: boolean | null
  effective_enabled: boolean
}

/* =========================================================
   ORGANIZATION MODULE RESPONSE
   ========================================================= */

export interface OrganizationModulesResponse {
  team_id: string
  team_name: string
  team_status: 'active' | 'suspended'
  modules: OrganizationModuleSetting[]
}
export interface OrganizationModuleUpdate {
  success: boolean
  team_id: string
  module_key: string
  module_name: string
  global_enabled: boolean
  access_override: boolean | null
  effective_enabled: boolean
}

/* =========================================================
   PLATFORM USERS
   ========================================================= */

export interface PlatformUser {
  id: string
  email: string | null
  full_name: string | null
  role: string
  platform_role: 'user' | 'super_admin'
  is_active: boolean
  subscription_tier: string
  created_at: string
}

/* =========================================================
   AUDIT LOGS
   ========================================================= */

export interface AuditLog {
  id: string
  actor_user_id: string
  actor_email: string | null
  action: string
  target_type: string
  target_id: string | null
  before_data: Record<string, unknown> | null
  after_data: Record<string, unknown> | null
  metadata: Record<string, unknown> | null
  created_at: string
}

/* =========================================================
   SUPER ADMIN ACCESS
   ========================================================= */


/* =========================================================
   SUPER ADMIN DASHBOARD
   ========================================================= */

export async function getSuperAdminDashboard() {
  const res = await apiFetch('/super-admin/dashboard')

  return parseApiResponse<SuperAdminDashboard>(res)
}

/* =========================================================
   ORGANIZATIONS
   ========================================================= */

export async function getOrganizations(search = '') {
  const query = search.trim()
    ? `?search=${encodeURIComponent(search.trim())}`
    : ''

  const res = await apiFetch(`/super-admin/organizations${query}`)

  return parseApiResponse<Organization[]>(res)
}

export async function getOrganization(teamId: string): Promise<Organization> {
  const res = await apiFetch(
    `/super-admin/organizations/${encodeURIComponent(teamId)}`,
  )

  return parseApiResponse<Organization>(res)
}

export async function updateOrganizationStatus(
  teamId: string,
  status: 'active' | 'suspended',
) {
  const res = await apiFetch(
    `/super-admin/organizations/${encodeURIComponent(teamId)}/status`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status}),
    },
  )

  return parseApiResponse<Organization>(res)
}

/* =========================================================
   GLOBAL MODULES
   ========================================================= */

  
export async function getGlobalModules() {
  const res = await apiFetch('/super-admin/modules')

  return parseApiResponse<ModuleSetting[]>(res)
}

export async function updateGlobalModule(
  moduleKey: string,
  isEnabled: boolean,
) {
  const res = await apiFetch(
    `/super-admin/modules/${encodeURIComponent(moduleKey)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_enabled: isEnabled}),
    },
  )

  return parseApiResponse<ModuleSetting>(res)
}

/* =========================================================
   ORGANIZATION MODULES
   ========================================================= */

/**
 * Get all module permissions for one organization.
 */
export async function getOrganizationModules(
  teamId: string,
): Promise<OrganizationModulesResponse> {
  const res = await apiFetch(
    `/super-admin/organizations/${encodeURIComponent(teamId)}/modules`,
  )

  return parseApiResponse<OrganizationModulesResponse>(res)
}

/**
 * Update organization-specific module access.
 *
 * null  = inherit global
 * true  = explicitly enable
 * false = explicitly disable
 */
export async function updateOrganizationModule(
  teamId: string,
  moduleKey: string,
  accessOverride: boolean | null,
) {
  const res = await apiFetch(
    `/super-admin/organizations/${encodeURIComponent(teamId)}/modules/${encodeURIComponent(moduleKey)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ access_override: accessOverride,}),
    },
  )
  return parseApiResponse<OrganizationModuleUpdate>(res) // keep your existing return type name
}

/* =========================================================
   PLATFORM USERS
   ========================================================= */

export async function getPlatformUsers(search = '') {
  const query = search.trim()
    ? `?search=${encodeURIComponent(search.trim())}`
    : ''

  const res = await apiFetch(`/super-admin/users${query}`)

  return parseApiResponse<PlatformUser[]>(res)
}

/* =========================================================
   AUDIT LOGS
   ========================================================= */

export async function getAuditLogs(limit = 100, offset = 0) {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  })

  const res = await apiFetch(`/super-admin/audit-logs?${params.toString()}`)

  return parseApiResponse<AuditLog[]>(res)
}

/* =========================================================
   SALES CALL SCHEDULING
   ========================================================= */

export interface SalesCallSlot {
  start_at: string
  end_at: string
  display_time: string
}

export interface SalesCallAvailability {
  date: string
  timezone: string
  slots: SalesCallSlot[]
}

export interface SalesCallBooking {
  id: string
  start_at: string
  end_at: string
  status: 'booked' | 'cancelled' | 'completed'
  created_at?: string
}

export interface SalesCallSettings {
  user_id: string
  full_name: string | null
  email: string | null
  default_slot_duration_minutes: number
  timezone: string
}

export interface SalesAvailabilityInterval {
  id?: string
  day_of_week: number
  start_time: string
  end_time: string
  slot_duration_minutes: number | null
  is_active?: boolean
}

export interface SalesCallInternalBooking extends SalesCallBooking {
  sales_user_id: string
  sales_user_name: string | null
  sales_user_email: string | null
  customer_team_id: string
  customer_team_name: string
  booked_by_user_id: string
  updated_at?: string
}

export async function getSalesCallAvailability(
  date: string,
): Promise<SalesCallAvailability> {
  const res = await apiFetch(
    `/sales-call/availability?date=${encodeURIComponent(date)}`,
  )

  return parseApiResponse<SalesCallAvailability>(res)
}

export async function bookSalesCall(startAt: string): Promise<SalesCallBooking> {
  const res = await apiFetch('/sales-call/book', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ start_at: startAt }),
  })

  return parseApiResponse<SalesCallBooking>(res)
}

export async function getMySalesCallBookings(
  date: string,
): Promise<{ date: string; bookings: SalesCallBooking[] }> {
  const res = await apiFetch(
    `/sales-call/my-bookings?date=${encodeURIComponent(date)}`,
  )

  return parseApiResponse<{ date: string; bookings: SalesCallBooking[] }>(res)
}


export async function rescheduleSalesCall(
  bookingId: string,
  startLocal: string,
): Promise<SalesCallBooking> {
  const res = await apiFetch(
    `/sales-scheduling/bookings/${encodeURIComponent(bookingId)}/reschedule`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ start_local: startLocal }),
    },
  )

  return parseApiResponse<SalesCallBooking>(res)
}

/* =========================================================
   APP SESSION
   One call after login: identity, platform role, scheduler
   flag, and team.
   ========================================================= */

export interface AppSession {
  user_id: string
  email: string | null
  full_name: string | null
  role: string
  platform_role: 'user' | 'super_admin'
  is_super_admin: boolean
  is_sales_scheduler: boolean
  team: {
    team_id: string
    team_name: string
    team_role: string
    team_status: 'active' | 'suspended'
  } | null
}

export async function getAppSession(): Promise<AppSession> {
  const res = await apiFetch('/session')

  return parseApiResponse<AppSession>(res)
}

/* =========================================================
   LEAD CACHES
   Lead and assignee data is cleared on logout by lead-actions.
   ========================================================= */

   export async function getAppBootstrap() {
  const res = await apiFetch('/app/bootstrap')
  return parseApiResponse<{
    session: AppSession
    modules: Record<string, boolean>
    pending_membership: boolean
  }>(res)
}