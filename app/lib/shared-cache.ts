'use client'

type Entry = {
  hasValue: boolean
  value?: unknown
  promise?: Promise<unknown>
  expires: number
}

const cache = new Map<string, Entry>()

/**
 * Returns a cached value, or runs the loader once. Concurrent callers share
 * one in-flight request. A failed load is not cached.
 */
export function sharedOnce<T>(key: string, loader: () => Promise<T>, ttlMs = Infinity): Promise<T> {
  const now = Date.now()
  const entry = cache.get(key)

  if (entry) {
    if (entry.hasValue && entry.expires > now) return Promise.resolve(entry.value as T)
    if (entry.promise) return entry.promise as Promise<T>
  }

  const promise = loader().then(
    (value) => {
      // Ignore results from a request that was invalidated while in flight.
      if (cache.get(key)?.promise === promise) {
        cache.set(key, { hasValue: true, value, expires: now + ttlMs })
      }
      return value
    },
    (error) => {
      if (cache.get(key)?.promise === promise) cache.delete(key)
      throw error
    },
  )

  cache.set(key, { hasValue: false, promise, expires: 0 })
  return promise
}

/** Removes every key that starts with the prefix. */
export function invalidateShared(prefix: string) {
  for (const key of [...cache.keys()]) {
    if (key.startsWith(prefix)) cache.delete(key)
  }
}

/** Clears everything. Call on sign-out. */
export function clearAllShared() {
  cache.clear()
}