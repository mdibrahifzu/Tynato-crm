'use client'

import { apiFetch, parseApiResponse } from './api'
import { invalidateShared, sharedOnce } from './shared-cache'

export interface BusinessSettings {
  id: string | null
  owner_id: string
  team_id: string | null
  business_name: string
  business_address: string
  business_phone: string
  business_email: string
  terms_and_conditions: string
  logo_url: string | null
    workspace_type: 'personal' | 'team'
  can_edit: boolean
  team_name: string | null
  updated_at: string | null
}

const KEY = 'business-settings'

/** One request per session, shared by every page that shows business details. */
export function loadBusinessSettings(): Promise<BusinessSettings> {
  return sharedOnce(
    KEY,
    async () => parseApiResponse<BusinessSettings>(await apiFetch('/business-settings')),
    5 * 60_000,
  )
}

/** Call after saving settings or changing the logo. */
export function invalidateBusinessSettings() {
  invalidateShared(KEY)
}