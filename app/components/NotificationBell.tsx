'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import {
  useNotifications,
  type NotificationItem,
} from '@/app/lib/notifications'

type Props = {
  placement?: 'up' | 'down'
}

function timeLabel(value: string) {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return ''
  }

  const minutes = Math.floor(
    (Date.now() - date.getTime()) / 60000,
  )

  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`

  const hours = Math.floor(minutes / 60)

  if (hours < 24) return `${hours}h ago`

  const days = Math.floor(hours / 24)

  if (days < 7) return `${days}d ago`

  return date.toLocaleDateString()
}

function iconFor(type: string) {
  if (type.includes('LEAD')) return '👤'
  if (type.includes('AUDIO')) return '🎙️'
  if (type.includes('INVOICE')) return '🧾'
  if (type.includes('TEAM')) return '👥'

  return '🔔'
}

function targetFor(item: NotificationItem): string | null {
  const type = item.type.toUpperCase()
  const explicit = item.metadata?.target_url

  // A target set by the backend always wins.
  if (typeof explicit === 'string' && explicit.startsWith('/')) {
    return explicit
  }

  if (type === 'LEAD_META') return '/leads'
  if (type === 'LEAD_ASSIGNED' || type === 'LEAD_FOLLOW_UP' || type === 'FOLLOW_UP_REMINDER') {
    return '/custom-lead'
  }
  if (type.includes('INVOICE')) return '/invoices'
  if (type.includes('TEAM')) return '/users'

  switch ((item.entity_type ?? '').toLowerCase()) {
    case 'audio':
    case 'audio_evaluation':
      return item.entity_id ? `/audio/evaluation/${item.entity_id}` : '/audio'
    case 'invoice':
      return '/invoices'
    case 'custom_lead':
      return '/custom-lead'
    default:
      return null
  }
}

export default function NotificationBell({
  placement = 'up',
}: Props) {
  const {
    unreadCount: count,
    items,
    itemsLoading: loading,
    latest,
    latestSeq,
    loadItems,
    markRead,
  } = useNotifications()

  const [open, setOpen] = useState(false)
  const [toastItem, setToastItem] = useState<NotificationItem | null>(null)

  const wrapperRef = useRef<HTMLDivElement | null>(null)

  // Show a toast only for events that arrive after this bell mounts.
  const seenSeq = useRef(latestSeq)

  useEffect(() => {
    if (latestSeq === seenSeq.current) return

    seenSeq.current = latestSeq

    if (latest) {
      setToastItem(latest)
    }
  }, [latest, latestSeq])

  useEffect(() => {
    if (!toastItem) return

    const timer = window.setTimeout(() => {
      setToastItem(null)
    }, 8_000)

    return () => window.clearTimeout(timer)
  }, [toastItem])

  useEffect(() => {
    const onOutside = (event: MouseEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node)
      ) {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', onOutside)

    return () => {
      document.removeEventListener('mousedown', onOutside)
    }
  }, [])

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return
    }

    void navigator.serviceWorker
      .register('/service-worker.js', { scope: '/' })
      .then((registration) => registration.update())
      .catch((error) => {
        console.error('Service worker registration failed:', error)
      })
  }, [])

  // Opening the panel loads the list only if it is missing or stale.
  const toggle = () => {
    const next = !open

    setOpen(next)

    if (next) {
      void loadItems()
    }
  }

  const position =
    placement === 'up'
      ? 'bottom-[calc(100%+8px)]'
      : 'top-[calc(100%+8px)]'

  return (
    <>
      {toastItem && (
        <button
          type="button"
          onClick={() => {
            const href = targetFor(toastItem)
            void markRead(toastItem)
            setToastItem(null)
            if (href) {
              window.location.href = href
            }
          }}
          className="fixed right-4 top-4 z-[200] w-[min(380px,calc(100vw-32px))] rounded-2xl border p-4 text-left shadow-2xl"
          style={{
            background: 'var(--bg-card)',
            borderColor: 'var(--border-soft)',
            color: 'var(--text-primary)',
          }}
          aria-label="New notification"
        >
          <div className="flex items-start gap-3">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
              style={{ background: 'var(--bg-surface)' }}
            >
              {iconFor(toastItem.type)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">
                {toastItem.title}
              </span>
              <span
                className="mt-1 block text-xs leading-5"
                style={{ color: 'var(--text-muted)' }}
              >
                {toastItem.message}
              </span>
              <span
  className="mt-2 block text-[11px] font-semibold"
  style={{ color: 'var(--accent)' }}
>
  {targetFor(toastItem) === '/leads' ? 'Open Meta leads →' : 'Open →'}
</span>
            </span>
          </div>
        </button>
      )}

      <div ref={wrapperRef} className="relative w-full">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-label="Notifications"
          title="Notifications"
          className="relative flex w-full items-center gap-3 text-left rounded-xl p-3 transition hover:bg-white/[0.05] max-lg:justify-center"
          style={{
            color: 'var(--text-primary)',
          }}
        >
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
            style={{
              background: 'var(--bg-surface)',
            }}
          >
            🔔
          </span>

          <span className="hidden min-w-0 flex-1 truncate font-medium lg:block">
            Notifications
          </span>

          {count > 0 && (
            <span
              className="absolute -right-1 -top-1 flex min-w-6 items-center justify-center rounded-full px-2 py-0.5 text-xs font-bold text-white lg:static lg:ml-auto"
              style={{
                background: 'var(--accent)',
              }}
            >
              {count > 99 ? '99+' : count}
            </span>
          )}
        </button>

        {open && (
          <div
            role="dialog"
            aria-label="Notification preview"
            className={[
              'absolute left-0 z-[100] max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border shadow-2xl',
              position,
            ].join(' ')}
            style={{
              width: 'min(390px, calc(100vw - 24px))',
              background: 'var(--bg-card)',
              borderColor: 'var(--border-soft)',
            }}
          >
            <div
              className="flex items-center justify-between gap-3 border-b px-4 py-3"
              style={{
                borderColor: 'var(--border-soft)',
              }}
            >
              <div>
                <div
                  className="text-sm font-semibold"
                  style={{
                    color: 'var(--text-primary)',
                  }}
                >
                  Notifications
                </div>

                <div
                  className="mt-0.5 text-xs"
                  style={{
                    color: 'var(--text-muted)',
                  }}
                >
                  {count} unread
                </div>
              </div>

              <Link
                href="/notifications"
                onClick={() => setOpen(false)}
                className="text-xs font-semibold"
                style={{
                  color: 'var(--accent)',
                }}
              >
                View all
              </Link>
            </div>

            <div className="max-h-[390px] overflow-y-auto">
              {loading ? (
                <div
                  className="px-4 py-8 text-center text-sm"
                  style={{
                    color: 'var(--text-muted)',
                  }}
                >
                  Loading...
                </div>
              ) : items.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <div className="text-2xl">🔕</div>

                  <div
                    className="mt-2 text-sm font-semibold"
                    style={{
                      color: 'var(--text-primary)',
                    }}
                  >
                    No notifications
                  </div>

                  <div
                    className="mt-1 text-xs"
                    style={{
                      color: 'var(--text-muted)',
                    }}
                  >
                    You're all caught up.
                  </div>
                </div>
              ) : (
                items.map((item) => {
                  const href = targetFor(item)

                  const body = (
                    <div
                      className="flex min-w-0 gap-3 px-4 py-3"
                      style={{
                        background: item.is_read
                          ? 'transparent'
                          : 'var(--accent-soft)',
                      }}
                    >
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                        style={{
                          background: 'var(--bg-surface)',
                        }}
                      >
                        {iconFor(item.type)}
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="flex min-w-0 items-start gap-2">
                          <span
                            className="min-w-0 flex-1 break-words text-sm font-semibold"
                            style={{
                              color: 'var(--text-primary)',
                            }}
                          >
                            {item.title}
                          </span>

                          {!item.is_read && (
                            <span
                              title="Unread"
                              className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                              style={{
                                background: 'var(--accent)',
                              }}
                            />
                          )}
                        </span>

                        <span
                          className="mt-1 block break-words text-xs leading-5"
                          style={{
                            color: 'var(--text-muted)',
                          }}
                        >
                          {item.message}
                        </span>

                        <span
                          className="mt-1.5 block text-[11px]"
                          style={{
                            color: 'var(--text-soft)',
                          }}
                        >
                          {timeLabel(item.created_at)}
                        </span>
                      </span>
                    </div>
                  )

                  if (href) {
                    return (
                      <Link
                        key={item.id}
                        href={href}
                        onClick={() => void markRead(item)}
                        className="block border-b transition hover:bg-black/5"
                        style={{
                          borderColor: 'var(--border-soft)',
                        }}
                      >
                        {body}
                      </Link>
                    )
                  }

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void markRead(item)}
                      className="block w-full border-b text-left transition hover:bg-black/5"
                      style={{
                        borderColor: 'var(--border-soft)',
                      }}
                    >
                      {body}
                    </button>
                  )
                })
              )}
            </div>

            {items.length > 0 && (
              <div
                className="border-t px-4 py-3"
                style={{
                  borderColor: 'var(--border-soft)',
                }}
              >
                <Link
                  href="/notifications"
                  onClick={() => setOpen(false)}
                  className="block text-center text-xs font-semibold"
                  style={{
                    color: 'var(--accent)',
                  }}
                >
                  View all notifications
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  )
}