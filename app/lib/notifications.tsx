'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { supabase } from './supabase'
import { apiFetch, parseApiResponse } from './api'
import { NOTIFICATION_PREVIEW_SIZE } from './list-config'

export type NotificationItem = {
  id: string
  team_id: string | null
  type: string
  title: string
  message: string
  entity_type: string | null
  entity_id: string | null
  is_read: boolean
  read_at: string | null
  metadata: Record<string, unknown> | null
  created_at: string
}

type NotificationState = {
  unreadCount: number
  countError: boolean
  items: NotificationItem[]
  itemsLoading: boolean
}

const INITIAL_STATE: NotificationState = {
  unreadCount: 0,
  countError: false,
  items: [],
  itemsLoading: false,
}

const CHANNEL_PREFIX = 'notifications:'
const SIGNAL_DEBOUNCE_MS = 500

/* =========================================================
   STORE
   The server is the only source of the unread count. The client
   never adds or subtracts; it applies server responses only.
   ========================================================= */

let state: NotificationState = INITIAL_STATE
const listeners = new Set<() => void>()

let retainCount = 0
let generation = 0
let currentUserId: string | null = null

let channel: ReturnType<typeof supabase.channel> | null = null
let lifecycle: Promise<void> = Promise.resolve()

let listLoaded = false
let listDirty = true
let listInflight: Promise<void> | null = null
let countSeq = 0
let countTimer: ReturnType<typeof setTimeout> | null = null
let authHooked = false
const pendingReads = new Set<string>()

function setState(patch: Partial<NotificationState>) {
  state = { ...state, ...patch }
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

/* =========================================================
   COUNT: one request per database signal, never on a timer
   ========================================================= */

/** The only unread-count request. Only the newest response is applied. */
function refreshUnread(): Promise<void> {
  const gen = generation
  const seq = ++countSeq

  return (async () => {
    try {
      const res = await apiFetch('/notifications/unread-count')
      const body = await parseApiResponse<{ count: number }>(res)
      if (gen === generation && seq === countSeq) {
        setState({ unreadCount: Math.max(0, Number(body.count) || 0), countError: false })
      }
    } catch (error) {
      console.error('Notification count failed:', error)
      if (gen === generation && seq === countSeq) setState({ countError: true })
    }
  })()
}

/** Coalesces a burst of database signals into one count request. */
function scheduleRefresh(gen: number) {
  if (countTimer) clearTimeout(countTimer)
  countTimer = setTimeout(() => {
    countTimer = null
    if (gen === generation) void refreshUnread()
  }, SIGNAL_DEBOUNCE_MS)
}

/* =========================================================
   LIST: loaded lazily when the bell opens
   ========================================================= */

function loadItems(): Promise<void> {
  if (listLoaded && !listDirty) return Promise.resolve()
  if (listInflight) return listInflight

  const gen = generation
  if (state.items.length === 0) setState({ itemsLoading: true })

  listInflight = (async () => {
    try {
      const res = await apiFetch(`/notifications?limit=${NOTIFICATION_PREVIEW_SIZE}`)
      const data = await parseApiResponse<NotificationItem[]>(res)
      if (gen === generation) {
        listLoaded = true
        listDirty = false
        setState({ items: Array.isArray(data) ? data : [] })
      }
    } catch (error) {
      console.error('Notification preview failed:', error)
    } finally {
      if (gen === generation) {
        listInflight = null
        setState({ itemsLoading: false })
      }
    }
  })()

  return listInflight
}

/* =========================================================
   ACTIONS: the PATCH response carries the new count
   ========================================================= */

async function markRead(item: NotificationItem) {
  if (item.is_read || pendingReads.has(item.id)) return
  pendingReads.add(item.id)

  const gen = generation
  const now = new Date().toISOString()

  setState({
    items: state.items.map((n) =>
      n.id === item.id ? { ...n, is_read: true, read_at: now } : n,
    ),
  })

  try {
    const res = await apiFetch(`/notifications/${encodeURIComponent(item.id)}/read`, {
      method: 'PATCH',
    })
    const body = await parseApiResponse<{ count: number }>(res)
    if (gen === generation) {
      setState({ unreadCount: Math.max(0, Number(body.count) || 0), countError: false })
    }
  } catch (error) {
    console.error('Mark notification read failed:', error)
    if (gen === generation) {
      setState({
        items: state.items.map((n) =>
          n.id === item.id ? { ...n, is_read: item.is_read, read_at: item.read_at } : n,
        ),
      })
      void refreshUnread()
    }
  } finally {
    pendingReads.delete(item.id)
  }
}

async function markAllRead() {
  const gen = generation
  const now = new Date().toISOString()

  try {
    const res = await apiFetch('/notifications/read-all', { method: 'PATCH' })
    const body = await parseApiResponse<{ count: number }>(res)
    if (gen === generation) {
      setState({
        items: state.items.map((n) => (n.is_read ? n : { ...n, is_read: true, read_at: now })),
        unreadCount: Math.max(0, Number(body.count) || 0),
        countError: false,
      })
    }
  } catch (error) {
    console.error('Mark all notifications read failed:', error)
    if (gen === generation) void refreshUnread()
  }
}

/* =========================================================
   REALTIME: a row in notification_signals means "recount once"
   ========================================================= */

function freshTopic(userId: string): string {
  const suffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`
  return `${CHANNEL_PREFIX}${userId}:${suffix}`
}

async function removeNotificationChannels(): Promise<void> {
  channel = null
  const stale = supabase.getChannels().filter((c) => c.topic.includes(CHANNEL_PREFIX))
  await Promise.all(stale.map((c) => supabase.removeChannel(c)))
}

async function openChannel(gen: number): Promise<void> {
  const { data, error } = await supabase.auth.getSession()
  const userId = data.session?.user.id

  if (error || !userId || gen !== generation || retainCount === 0) return
  if (channel && currentUserId === userId) return
  await removeNotificationChannels()
  if (gen !== generation) return

  currentUserId = userId
  void refreshUnread()

  const next = supabase.channel(freshTopic(userId))

  // One listener covers INSERT and UPDATE for this user's signal row.
  next.on(
    'postgres_changes',
    { event: '*', schema: 'public', table: 'notification_signals', filter: `user_id=eq.${userId}` },
    () => scheduleRefresh(gen),
  )

  next.subscribe((status, err) => {
    if (gen !== generation) return
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      console.warn('[notifications] realtime', status, err)
      setState({ countError: true })
    }
  })

  channel = next
}

function enqueue(task: () => Promise<void>): void {
  lifecycle = lifecycle.then(task).catch((error) => {
    console.error('[notifications] lifecycle error:', error)
  })
}

function start() {
  const gen = generation
  enqueue(async () => {
    if (channel) return
    await openChannel(gen)
  })
}

function stop() {
  generation += 1
  if (countTimer) {
    clearTimeout(countTimer)
    countTimer = null
  }
  enqueue(removeNotificationChannels)

  currentUserId = null
  listLoaded = false
  listDirty = true
  listInflight = null
  pendingReads.clear()

  state = INITIAL_STATE
  listeners.forEach((listener) => listener())
}

/* =========================================================
   AUTH AND HOOK
   ========================================================= */

function ensureAuthHook() {
  if (authHooked || typeof window === 'undefined') return
  authHooked = true

  supabase.auth.onAuthStateChange((event, session) => {
    const nextUserId = session?.user.id ?? null

    if (event === 'SIGNED_OUT') {
      stop()
      return
    }

    if (event === 'SIGNED_IN' && currentUserId !== null && nextUserId !== currentUserId) {
      stop()
      if (retainCount > 0 && nextUserId) start()
    }
  })
}

function retain() {
  retainCount += 1
  ensureAuthHook()
  start()
}

function release() {
  // Do not stop on unmount: the sidebar remounts on each page change.
  retainCount = Math.max(0, retainCount - 1)
}

export function useNotifications() {
  useEffect(() => {
    retain()
    return release
  }, [])

  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  return {
    unreadCount: snapshot.unreadCount,
    countError: snapshot.countError,
    items: snapshot.items,
    itemsLoading: snapshot.itemsLoading,
    loadItems,
    markRead,
    markAllRead,
  }
}