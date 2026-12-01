'use client'

import { useCallback, useState, type Dispatch, type SetStateAction } from 'react'
import {
  cancelFollowUp,
  completeFollowUp,
  deleteLead,
  diffLead,
  patchLead,
  scheduleFollowUp,
  validateFollowUp,
} from './lead-actions'
import type { FollowUp, Lead, LeadDraft } from './lead-types'

export function useLeadActions(setItems: Dispatch<SetStateAction<Lead[]>>) {
  const [saving, setSaving] = useState<string | null>(null)
  const [message, setMessage] = useState('')

  const patchRow = useCallback(
    (id: string, change: Partial<Lead>) => {
      setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...change } : item)))
    },
    [setItems],
  )

  const run = useCallback(async (id: string, action: () => Promise<void>) => {
    setSaving(id)
    setMessage('')
    try {
      await action()
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setSaving(null)
    }
  }, [])

  const save = useCallback(
    (lead: Lead, draft: LeadDraft) =>
      run(lead.id, async () => {
        const wantsFollowUp = draft.status === 'follow_up'
        let followUp: FollowUp | null = wantsFollowUp ? lead.follow_up : null

        // 1) Schedule first: the backend requires an active follow-up for follow_up status.
        if (wantsFollowUp && draft.followUp && draft.followUpChanged) {
          const when = validateFollowUp(draft.followUp)
          followUp = await scheduleFollowUp(lead.id, when, draft.followUp)
          // Show it now, so the screen is right even if step 2 fails.
          patchRow(lead.id, { follow_up: followUp })
        }

        // 2) Status and notes, only if they changed. Leaving follow_up cancels the reminder server-side.
        const change = diffLead(lead, draft.status, draft.notes)
        if (Object.keys(change).length > 0) {
          await patchLead(lead.id, change)
        }

        patchRow(lead.id, { status: draft.status, notes: draft.notes, follow_up: followUp })
      }),
    [run, patchRow],
  )

  const remove = useCallback(
    (lead: Lead) => {
      if (!window.confirm(`Delete ${lead.full_name || lead.phone_number || 'this lead'}?`)) {
        return Promise.resolve()
      }
      return run(lead.id, async () => {
        await deleteLead(lead.id)
        setItems((prev) => prev.filter((item) => item.id !== lead.id))
      })
    },
    [run, setItems],
  )

  const cancel = useCallback(
    (lead: Lead) => {
      if (!window.confirm('Cancel this follow-up?')) return Promise.resolve()
      return run(lead.id, async () => {
        await cancelFollowUp(lead.id)
        patchRow(lead.id, { follow_up: null })
      })
    },
    [run, patchRow],
  )

  const complete = useCallback(
    (lead: Lead) =>
      run(lead.id, async () => {
        await completeFollowUp(lead.id)
        patchRow(lead.id, { follow_up: null })
      }),
    [run, patchRow],
  )

  return { saving, message, save, remove, cancel, complete }
}