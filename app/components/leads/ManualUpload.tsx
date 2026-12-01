'use client'

import { useState } from 'react'
import { apiFetch, parseApiResponse } from '@/app/lib/api'

const PREVIEW_COLUMNS = [
  'ad_name',
  'form_name',
  'full_name',
  'phone_number',
  'email',
  'project_location?',
  'created_time',
] as const

type PreviewResponse = {
  total_rows: number
  skipped_rows: number
  preview: Record<string, string>[]
}

const SHOW_ROWS = 50

export function ManualUpload({ onImported }: { onImported: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<PreviewResponse | null>(null)
  const [busy, setBusy] = useState<'idle' | 'processing' | 'importing'>('idle')
  const [message, setMessage] = useState('')

  async function processFile(selected: File) {
    setBusy('processing')
    setMessage('')
    setPreview(null)
    try {
      const body = new FormData()
      body.append('file', selected)
      const res = await apiFetch('/leads/custom/preview', { method: 'POST', body })
      setPreview(await parseApiResponse<PreviewResponse>(res))
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'File processing failed.')
    } finally {
      setBusy('idle')
    }
  }

  async function importLeads() {
    if (!file) return
    setBusy('importing')
    setMessage('')
    try {
      const body = new FormData()
      body.append('file', file)
      const res = await apiFetch('/leads/custom/import', { method: 'POST', body })
      const data = await parseApiResponse<{ saved_leads: number }>(res)
      setMessage(`Import completed: ${data.saved_leads} leads added.`)
      setFile(null)
      setPreview(null)
      onImported()
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Import failed.')
    } finally {
      setBusy('idle')
    }
  }

  return (
    <section
      className="mt-6 min-w-0 rounded-xl border p-4 sm:p-5"
      style={{ background: 'var(--bg-card)', borderColor: 'var(--border-soft)' }}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold">Upload Lead File</h2>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            CSV, XLS, or XLSX
          </p>
        </div>

        <input
          id="custom-lead-file"
          type="file"
          accept=".csv,.xlsx,.xls"
          className="hidden"
          onChange={(e) => {
            const selected = e.target.files?.[0] ?? null
            setFile(selected)
            setPreview(null)
            setMessage('')
            if (selected) void processFile(selected)
          }}
        />
        <label
          htmlFor="custom-lead-file"
          className="inline-flex w-full cursor-pointer items-center justify-center rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 sm:w-auto"
        >
          Choose Lead File
        </label>
      </div>

      {busy === 'processing' && <div className="mt-3 text-xs text-blue-400">Processing file…</div>}
      {file && busy === 'idle' && (
        <div className="mt-3 text-xs" style={{ color: 'var(--text-muted)' }}>
          Selected: {file.name}
        </div>
      )}
      {message && <div className="mt-3 text-xs">{message}</div>}

      {preview && preview.preview.length > 0 && (
        <>
          <div className="mt-4 text-xs" style={{ color: 'var(--text-muted)' }}>
            {preview.total_rows} rows · showing first {Math.min(SHOW_ROWS, preview.preview.length)}
          </div>

          <div
            className="mt-2 overflow-x-auto rounded-lg border"
            style={{ borderColor: 'var(--border-soft)' }}
          >
            <table className="w-full min-w-[720px] border-collapse text-xs">
              <thead>
                <tr>
                  {PREVIEW_COLUMNS.map((c) => (
                    <th
                      key={c}
                      className="px-3 py-2 text-left font-semibold uppercase"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.preview.slice(0, SHOW_ROWS).map((row, i) => (
                  <tr key={i} className="border-t border-white/5">
                    {PREVIEW_COLUMNS.map((c) => (
                      <td key={c} className="px-3 py-2">
                        {row[c] || 'Nil'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              disabled={busy !== 'idle' || !file}
              onClick={() => void importLeads()}
              className="w-full rounded-lg bg-green-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50 sm:w-auto"
            >
              {busy === 'importing' ? 'Importing…' : 'Import Leads'}
            </button>
          </div>
        </>
      )}
    </section>
  )
}