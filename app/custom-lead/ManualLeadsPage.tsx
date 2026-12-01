// 'use client'

// import { useCallback, useState } from 'react'
// import { useRouter } from 'next/navigation'
// import { apiFetch } from '@/app/lib/api'
// import { usePagedList } from '@/app/lib/use-paged-list'
// import { LeadRow, type Lead } from '@/app/components/leads/LeadRow'
// import { ManualUpload } from '@/app/components/leads/ManualUpload'

// export default function ManualLeadsPage() {
//   const router = useRouter()
//   const { items, setItems, loading, error, nextCursor, filters, setFilter, sentinelRef, isEmpty } =
//     usePagedList<Lead>('/custom-leads', {
//       limit: 25,
//       defaults: { source: 'import', status: '', q: '' },
//     })
//   const [saving, setSaving] = useState<string | null>(null)

//   const patch = useCallback(
//     (id: string, change: Partial<Lead>) =>
//       setItems((prev) => prev.map((x) => (x.id === id ? { ...x, ...change } : x))),
//     [setItems],
//   )

//   const save = useCallback(
//     async (id: string, status: string, notes: string) => {
//       setSaving(id)
//       try {
//         const res = await apiFetch(`/custom-leads/${id}`, {
//           method: 'PATCH',
//           headers: { 'Content-Type': 'application/json' },
//           body: JSON.stringify({ status, notes }),
//         })
//         const data = await res.json()
//         if (!res.ok) throw new Error(data?.detail || 'Update failed.')
//         patch(id, { status, notes })
//       } finally {
//         setSaving(null)
//       }
//     },
//     [patch],
//   )

//   const remove = useCallback(
//     async (id: string) => {
//       if (!window.confirm('Delete this custom lead?')) return
//       setSaving(id)
//       try {
//         const res = await apiFetch(`/custom-leads/${id}`, { method: 'DELETE' })
//         if (!res.ok) throw new Error('Delete failed.')
//         setItems((prev) => prev.filter((x) => x.id !== id))
//       } finally {
//         setSaving(null)
//       }
//     },
//     [setItems],
//   )

//   const openAudio = useCallback((id: string) => router.push(`/audio?custom_lead_id=${id}`), [router])

//   return (
//     <div className="flex h-screen w-full min-w-0 overflow-hidden">
//       <main className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 lg:p-8">
//         <h1 className="text-3xl font-bold sm:text-4xl">Custom Leads</h1>
//         <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
//           Upload and manage custom lead data.
//         </p>

//         <ManualUpload onImported={() => setFilter('q', filters.q)} />

//         <div className="mt-6 flex flex-col gap-2 sm:flex-row">
//           <input
//             type="search"
//             defaultValue={filters.q ?? ''}
//             onChange={(e) => setFilter('q', e.target.value)}
//             placeholder="Search name, phone, email…"
//             className="w-full rounded-lg border px-3 py-2 text-sm sm:w-72"
//           />
//         </div>

//         {error && <div className="mt-3 text-sm text-rose-300">{error}</div>}

//         <div className="mt-4">
//           {isEmpty ? (
//             <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
//               No Custom Leads found.
//             </div>
//           ) : (
//             <div className="divide-y divide-white/5 overflow-hidden rounded-xl">
//               {items.map((lead) => (
//                 <LeadRow
//                   key={lead.id}
//                   lead={lead}
//                   busy={saving === lead.id}
//                   onSave={save}
//                   onDelete={remove}
//                   onAudio={openAudio}
//                 />
//               ))}
//             </div>
//           )}

//           {loading && <div className="py-4 text-center text-sm text-white/40">Loading…</div>}
//           {nextCursor && <div ref={sentinelRef} className="h-8" />}
//         </div>
//       </main>
//     </div>
//   )
// }