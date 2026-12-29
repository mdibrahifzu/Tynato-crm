'use client'

export type AalState = {
  ready: boolean
  currentLevel: 'aal1' | 'aal2' | null
  nextLevel: 'aal1' | 'aal2' | null
  canWrite: boolean
}

// MFA is disabled for now. Writes are still audited and require a reason.
// Remove this stub and restore the Supabase AAL check when MFA is re-enabled.
export function useAal(): AalState {
  return { ready: true, currentLevel: null, nextLevel: null, canWrite: true }
}

// Optional argument keeps existing call sites like mfaMessage(aal) compiling.
export function mfaMessage(_aal?: AalState): string {
  return ''
}