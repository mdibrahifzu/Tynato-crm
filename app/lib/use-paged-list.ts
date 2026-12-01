'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { apiFetch, isAbortError, parseApiResponse } from '@/app/lib/api'
import { LIST_PAGE_SIZE } from '@/app/lib/list-config'

type Filters = Record<string, string>
type Paging = { key: string; cursor: string | null }

/**
 * Cursor-paged list.
 *
 * - Only keys in `defaults` are read from the URL and sent to the server.
 * - `initialLoading` is true until the first page for the current filters has
 *   finished. Pages use it to show a skeleton instead of an empty area.
 * - `loading` covers every request, including "load more".
 * - A cursor is tied to the filter key it was issued for.
 * - A cancelled request exits silently; a stale response is never applied.
 */
export function usePagedList<T>(path: string, options: { limit?: number; defaults: Filters }) {
  const limit = options.limit ?? LIST_PAGE_SIZE
  const defaultsKey = JSON.stringify(options.defaults)

  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const urlKey = searchParams.toString()

  const filters = useMemo<Filters>(() => {
    const base: Filters = JSON.parse(defaultsKey)
    const params = new URLSearchParams(urlKey)
    const out: Filters = {}
    for (const key of Object.keys(base)) out[key] = params.get(key) ?? base[key]
    return out
  }, [urlKey, defaultsKey])

  const filterKey = useMemo(() => JSON.stringify(filters), [filters])

  const [items, setItems] = useState<T[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [paging, setPaging] = useState<Paging>({ key: '', cursor: null })
  // The filter key whose first page has finished (successfully or not).
  const [readyFor, setReadyFor] = useState<string | null>(null)

  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const controllerRef = useRef<AbortController | null>(null)
  const busyRef = useRef(false)
  const activeKeyRef = useRef(filterKey)

  useEffect(() => {
    activeKeyRef.current = filterKey
  }, [filterKey])

  // A cursor only counts for the filter it was issued for.
  const nextCursor = paging.key === filterKey ? paging.cursor : null

  const load = useCallback(
    async (cursor: string | null) => {
      const requestKey = filterKey

      // A pagination request waits for the running one; a filter change wins.
      if (cursor && busyRef.current) return

      controllerRef.current?.abort(new DOMException('Superseded by a newer request', 'AbortError'))
      const controller = new AbortController()
      controllerRef.current = controller
      busyRef.current = true
      setLoading(true)
      setError('')

      const isStale = () => controller.signal.aborted || activeKeyRef.current !== requestKey

      try {
        const params = new URLSearchParams()
        for (const [key, value] of Object.entries(filters)) {
          if (value) params.set(key, value)
        }
        params.set('limit', String(limit))
        if (cursor) params.set('cursor', cursor)

        const res = await apiFetch(`${path}?${params.toString()}`, { signal: controller.signal })
        const body: unknown = await parseApiResponse<unknown>(res)
        if (isStale()) return

        if (!Array.isArray(body)) {
          console.error(`[paged-list] ${path} returned a non-list body:`, body)
          setError('The server returned an unexpected response. Please try again.')
          return
        }

        const page = body as T[]
        setItems((prev) => (cursor ? [...prev, ...page] : page))
        setPaging({ key: requestKey, cursor: res.headers.get('X-Next-Cursor') || null })
      } catch (err) {
        if (isAbortError(err) || isStale()) return
        setError(err instanceof Error ? err.message : 'Failed to load.')
      } finally {
        if (controllerRef.current === controller) {
          busyRef.current = false
          setLoading(false)
          if (!cursor) setReadyFor(requestKey)
        }
      }
    },
    [path, filterKey, filters, limit],
  )

  const reload = useCallback(() => {
    setItems([])
    setPaging({ key: filterKey, cursor: null })
    setReadyFor(null)
    void load(null)
  }, [filterKey, load])

  // First mount, and every filter change: reset and load the first page.
  useEffect(() => {
    reload()
  }, [reload])

  // Unmount cancels the in-flight request with a named reason.
  useEffect(() => {
    return () => {
      controllerRef.current?.abort(new DOMException('Page unmounted', 'AbortError'))
    }
  }, [])

  // Load the next page when the sentinel scrolls into view.
  useEffect(() => {
    const node = sentinelRef.current
    if (!node || !nextCursor) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !busyRef.current) void load(nextCursor)
      },
      { rootMargin: '200px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [nextCursor, load])

  const setFilter = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(urlKey)
      if (value) params.set(key, value)
      else params.delete(key)
      router.replace(`${pathname}?${params.toString()}`, { scroll: false })
    },
    [urlKey, pathname, router],
  )

  const initialLoading = readyFor !== filterKey

  return {
    items,
    setItems,
    loading,
    initialLoading,
    error,
    nextCursor,
    filters,
    setFilter,
    reload,
    sentinelRef,
    isEmpty: readyFor === filterKey && !loading && !error && items.length === 0,
  }
}