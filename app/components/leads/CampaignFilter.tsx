'use client'

import { useEffect, useState } from 'react'
import { apiFetch, parseApiResponse } from '@/app/lib/api'

type Campaign = { meta_campaign_id: string; name: string }

export function CampaignFilter({
  filters,
  setFilter,
}: {
  filters: Record<string, string>
  setFilter: (key: string, value: string) => void
}) {
  const [options, setOptions] = useState<Campaign[]>([])

  useEffect(() => {
    let alive = true
      apiFetch('/meta/lead-campaigns')
      .then((res) => parseApiResponse<Campaign[]>(res))
      .then((data) => {
        if (!alive) return
        // The same campaign can appear under several ad accounts.
        const unique = new Map(data.map((c) => [c.meta_campaign_id, c]))
        setOptions([...unique.values()])
      })
      .catch(() => {
        if (alive) setOptions([])
      })
    return () => {
      alive = false
    }
  }, [])

  return (
    <select
      value={filters.campaign_id ?? ''}
      onChange={(e) => setFilter('campaign_id', e.target.value)}
      className="w-full rounded-lg border px-3 py-2 text-sm sm:w-64"
      style={{
        background: 'var(--bg-surface)',
        color: 'var(--text-primary)',
        borderColor: 'var(--border-soft)',
      }}
    >
      <option value="">All campaigns</option>
      {options.map((c) => (
        <option key={c.meta_campaign_id} value={c.meta_campaign_id}>
          {c.name}
        </option>
      ))}
    </select>
  )
}