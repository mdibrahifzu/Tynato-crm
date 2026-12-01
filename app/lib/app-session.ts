'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { supabase } from './supabase'
import { getAppSession, type AppSession } from './api'

type SessionState = {
  session: AppSession | null
  loading: boolean
  failed: boolean
}

const EMPTY: SessionState = { session: null, loading: false, failed: false }

let state: SessionState = EMPTY
let inflight: Promise<void> | null = null
let generation = 0
let authHooked = false
const listeners = new Set<() => void>()

function setState(next: SessionState) {
  state = next
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot() {
  return state
}

/** Loads /session once. Concurrent callers share the same request. */
export function loadAppSession(): Promise<void> {
  if (state.session) return Promise.resolve()
  if (inflight) return inflight

  const gen = generation
  setState({ ...state, loading: true, failed: false })

  inflight = getAppSession()
    .then((session) => {
      if (gen === generation) setState({ session, loading: false, failed: false })
    })
    .catch((error) => {
      console.error('Session load failed:', error)
      if (gen === generation) setState({ session: null, loading: false, failed: true })
    })
    .finally(() => {
      inflight = null
    })

  return inflight
}

/** Clears the previous user's permissions. Call before a new sign-in and on sign-out. */
export function clearAppSession() {
  generation += 1
  inflight = null
  setState(EMPTY)
}

function ensureAuthHook() {
  if (authHooked || typeof window === 'undefined') return
  authHooked = true

  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') clearAppSession()
  })
}

export function useAppSession() {
  useEffect(() => {
    ensureAuthHook()
    void loadAppSession()
  }, [])

  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  return {
    session: snapshot.session,
    // True until /session has answered once. Guards must wait for this.
    pending: !snapshot.session && !snapshot.failed,
    failed: snapshot.failed,
    isSalesScheduler: snapshot.session?.is_sales_scheduler === true,
    isSuperAdmin: snapshot.session?.is_super_admin === true,
  }
}