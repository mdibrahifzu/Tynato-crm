'use client'

import { useEffect, useState } from 'react'
import { apiFetch, parseApiResponse } from '@/app/lib/api'
import { Alert, Badge, Card, buttonClass, formatApiError } from '@/app/super-admin/_components/ui'

type Provider = {
  set: boolean
  last4: string | null
  from_address: string | null
  updated_at: string | null
}

type Status = {
  team_id: string
  use_platform_keys: boolean
  providers: { gemini: Provider; resend: Provider }
}

type ProviderName = 'gemini' | 'resend'

const LABEL: Record<ProviderName, string> = {
  gemini: 'Gemini',
  resend: 'Resend',
}

export default function IntegrationKeys({ teamId }: { teamId: string }) {
  const [status, setStatus] = useState<Status | null>(null)
  const [draft, setDraft] = useState<{ gemini: string; resend: string; from: string }>({
    gemini: '',
    resend: '',
    from: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const base = `/super-admin/organizations/${encodeURIComponent(teamId)}`

  async function load() {
    try {
      const res = await apiFetch(`${base}/integrations`)
      setStatus(await parseApiResponse<Status>(res))
    } catch (err) {
      setError(formatApiError(err))
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teamId])

  async function run(action: () => Promise<unknown>, successMessage: string) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
      setNotice(successMessage)
      await load()
    } catch (err) {
      setError(formatApiError(err))
    } finally {
      setBusy(false)
    }
  }

  function saveKey(provider: ProviderName) {
    const secret = draft[provider].trim()
    if (!secret) return
    return run(
      async () => {
        await parseApiResponse(
          await apiFetch(`${base}/integrations/${provider}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              secret,
              from_address: provider === 'resend' ? draft.from.trim() || null : null,
            }),
          }),
        )
        // Clear the input immediately after a successful save.
        setDraft((d) => ({ ...d, [provider]: '' }))
      },
      `${LABEL[provider]} key saved.`,
    )
  }

  function clearKey(provider: ProviderName) {
    return run(
      async () => {
        await parseApiResponse(
          await apiFetch(`${base}/integrations/${provider}`, { method: 'DELETE' }),
        )
      },
      `${LABEL[provider]} key cleared.`,
    )
  }

  function setAiMode(usePlatform: boolean) {
    return run(
      async () => {
        await parseApiResponse(
          await apiFetch(`${base}/ai-mode`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ use_platform_keys: usePlatform }),
          }),
        )
      },
      'AI mode updated.',
    )
  }

  if (!status) {
    return (
      <Card>
        <p className="text-sm text-slate-400">{error || 'Loading tenant keys…'}</p>
      </Card>
    )
  }

  const rows: ProviderName[] = ['gemini', 'resend']

  return (
    <Card>
      <h2 className="text-sm font-semibold text-white">Tenant keys</h2>
      <p className="mt-1 text-xs text-slate-500">
        Write-only. Only the last four characters are shown. Replacing a key here does not revoke the old one at the provider.
      </p>

      {error && <Alert title="Action failed">{error}</Alert>}
      {notice && <Alert tone="success" title={notice} />}

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
        <div>
          <p className="text-sm text-white">AI mode</p>
          <p className="text-xs text-slate-500">
            {status.use_platform_keys
              ? 'Uses the platform key when the team has no key of its own.'
              : 'Blocked unless the team has its own Gemini key.'}
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => setAiMode(!status.use_platform_keys)}
          className={buttonClass.ghost}
        >
          {status.use_platform_keys ? 'Require own key' : 'Allow platform key'}
        </button>
      </div>

      {rows.map((p) => {
        const s = status.providers[p]
        return (
          <div key={p} className="mt-5 border-t border-white/10 pt-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-white">{LABEL[p]} key</p>
              <Badge tone={s.set ? 'success' : 'neutral'}>
                {s.set ? `Set (…${s.last4})` : 'Not set'}
              </Badge>
            </div>

            {p === 'resend' && (
              <input
                value={draft.from}
                onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))}
                placeholder={s.from_address ?? 'Sender, e.g. no-reply@customer.com'}
                className="mt-2 w-full rounded-lg border border-white/10 bg-[#070d1a] px-3 py-2 text-sm text-white"
              />
            )}

            <div className="mt-2 flex gap-2">
              <input
                type="password"
                autoComplete="off"
                value={draft[p]}
                onChange={(e) => setDraft((d) => ({ ...d, [p]: e.target.value }))}
                placeholder={s.set ? 'Enter a new key to replace' : 'Paste key'}
                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#070d1a] px-3 py-2 text-sm text-white"
              />
              <button
                type="button"
                disabled={busy || !draft[p].trim()}
                onClick={() => saveKey(p)}
                className={buttonClass.primary}
              >
                Save
              </button>
              {s.set && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => clearKey(p)}
                  className={buttonClass.danger}
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )
      })}
    </Card>
  )
}