'use client'
// file: apps/web/features/leads/components/LeadConvertDialog.client.tsx
/**
 * "Convert lead to client?": the confirmation before a lead becomes a client (new; the requester's decision of
 * Nov 13, 2026; the old screen had no conversion). It is `U6ConfirmationDialog` with one optional field in its
 * children, "Client number": blank means the next free number. The API opens the client account and its `.0` matter
 * and writes the client's first WorkStream entry there, naming the lead; the lead's own entries stay in its LeadStream (`POST /v1/leads/{leadId}/conversion`).
 *
 * The panel owns `open`, `busy` and `error` and makes the call; this file owns only the typed client number, which
 * starts blank each time the dialog opens.
 *
 * Web patch 679 (API patch 120; the requester, Dec 7, 2026: a client may become a lead): when the lead's person is
 * already a client (`contact.isClient` with its `clientId`), no account is opened. The dialog says so and asks which
 * matter of that account takes that entry and the lead's open tasks instead of the client number: the `.0` (first), another of its
 * matters, or **New matter** with a title (the panel makes the matter, then converts into it). The matters are read
 * when the dialog opens (`fetchClientMatters`).
 */

import { useEffect, useState } from 'react'
import type { Lead, Matter } from '@krhomebase/contracts'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import type { KRContactRecord } from '@/features/contacts/types'
import { fetchClientMatters } from '@/features/matters/api.client'
import { L } from '@/lib/KRUtilities'
import { leadNumber } from '../leadRows'

const STYLES = {
  label: 'text-[11px] font-extrabold text-(color:--kr-theme-text-muted)',
  select: 'px-[4px] min-h-[24px] w-full rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] leading-tight text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active)',
  titleInput: 'px-[6px] py-[2px] min-h-[24px] w-full rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] leading-tight text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active)',
  input: 'px-[6px] py-[2px] min-h-[24px] w-full max-w-[120px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] leading-tight text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active)',
  hint: 'text-[11px] text-(color:--kr-theme-text-muted)',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

const LAYOUT_STYLES = {
  field: 'mt-[8px] gap-[3px] grid grid-cols-[96px_minmax(0,1fr)] items-center',
  loading: 'mt-[8px] gap-[6px] flex items-center',
  hint: 'm-0 col-start-2',
} as const

/**
 * What the person chose: a new account (its number, blank for the next free one), or, for a client already, the
 * account and its matter (`matterId` null: the `.0`) or a new matter's title (web patch 679).
 */
export type LeadConvertChoice = { kind: 'new-account'; clientNumber: string } | { kind: 'client'; clientId: string; matterId: string | null; newMatterTitle: string | null }

export interface LeadConvertDialogProps {
  lead: Lead | null
  /** The lead's person, when the browser knows them; a client's account is used as it is (web patch 679). */
  contact?: KRContactRecord | null
  open: boolean
  busy: boolean
  error: string
  onCancel: () => void
  /** Called with the choice; a typed client number is trimmed, blank means the next free number. */
  onConfirm: (choice: LeadConvertChoice) => void
}

/** The matter choice's value for a new matter. */
const NEW_MATTER = 'new'

/** Renders the conversion confirmation: an optional client number, or for a client the matter that takes the entries. */
export default function LeadConvertDialog({ busy, contact = null, error, lead, onCancel, onConfirm, open }: LeadConvertDialogProps) {
  const [clientNumber, setClientNumber] = useState('')
  const clientId = contact?.isClient && contact.clientId ? contact.clientId : null
  const [matters, setMatters] = useState<readonly Matter[] | null>(null)
  const [mattersError, setMattersError] = useState('')
  // '' is the .0 (the default); NEW_MATTER is a new matter; anything else a matter id.
  const [matterChoice, setMatterChoice] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [titleHint, setTitleHint] = useState('')

  useEffect(() => {
    if (!open) return
    setClientNumber('')
    setMatterChoice('')
    setNewTitle(lead?.practiceArea ?? '')
    setTitleHint('')
    setMatters(null)
    setMattersError('')
    if (!clientId) return
    let cancelled = false
    fetchClientMatters(clientId)
      .then((data) => {
        if (!cancelled) setMatters(data.matters)
      })
      .catch((caught: unknown) => {
        L(`[LEAD_CONVERT:84] matters read failed clientId=${clientId} error=${caught instanceof Error ? caught.message : 'unknown'}`)
        if (!cancelled) setMattersError('The client\'s matters could not be read; the entry goes to the .0.')
      })
    return () => {
      cancelled = true
    }
  }, [clientId, lead?.practiceArea, open])

  if (!lead) return null
  if (clientId) {
    const general = matters?.find((matter) => matter.isGeneralMatter)
    const others = matters?.filter((matter) => !matter.isGeneralMatter) ?? []
    const needsTitle = matterChoice === NEW_MATTER && !newTitle.trim()
    const clientLabel = contact?.clientNumber ? `Client ${contact.clientNumber}` : 'a client'
    return (
      <U6ConfirmationDialog
        busy={busy}
        busyLabel={matterChoice === NEW_MATTER ? 'Opening the new matter...' : 'Converting the lead...'}
        confirmLabel="Mark won"
        description={`${lead.displayName} is already ${clientLabel}. No account is opened: the lead is marked Won. The matter chosen gets an entry that says so, and the lead's open tasks. Its notes stay in the LeadStream.`}
        error={error || titleHint}
        open={open}
        title={`Convert ${leadNumber(lead)} for ${clientLabel}`}
        onCancel={onCancel}
        onConfirm={() => {
          if (needsTitle) return setTitleHint("Type the new matter's title.")
          onConfirm({ kind: 'client', clientId, matterId: matterChoice && matterChoice !== NEW_MATTER ? matterChoice : null, newMatterTitle: matterChoice === NEW_MATTER ? newTitle.trim() : null })
        }}
      >
        {!matters && !mattersError ? (
          <div className={LAYOUT_STYLES.loading}><RainbowBusySpinner busy label="Reading the client's matters..." size={14} /></div>
        ) : (
          <>
            {/* Matter row: the .0 first, the client's other matters, then New matter */}
            <label className={LAYOUT_STYLES.field} data-kr-element="lead-convert-matter-row">
              <span className={STYLES.label}>Matter</span>
              <select className={STYLES.select} data-kr-element="lead-convert-matter" disabled={busy} value={matterChoice} onChange={(event) => setMatterChoice(event.target.value)}>
                <option value="">{general ? `${general.matterNumber} · ${general.title}` : `${contact?.clientNumber ?? ''}.0 · Client General Matters`}</option>
                {others.map((matter) => <option key={matter.id} value={matter.id}>{matter.matterNumber} · {matter.title}</option>)}
                <option value={NEW_MATTER}>New matter...</option>
              </select>
              {mattersError ? <span className={`${LAYOUT_STYLES.hint} ${STYLES.hint}`}>{mattersError}</span> : null}
            </label>
            {matterChoice === NEW_MATTER ? (
              <label className={LAYOUT_STYLES.field} data-kr-element="lead-convert-new-matter-row">
                <span className={STYLES.label}>Matter title</span>
                <input className={STYLES.titleInput} data-kr-element="lead-convert-new-matter-title" disabled={busy} maxLength={200} placeholder="What the work is" value={newTitle} onChange={(event) => { setNewTitle(event.target.value); setTitleHint('') }} />
                <span className={`${LAYOUT_STYLES.hint} ${STYLES.hint}`}>The next matter number is given when it is made.</span>
              </label>
            ) : null}
          </>
        )}
      </U6ConfirmationDialog>
    )
  }
  return (
    <U6ConfirmationDialog
      busy={busy}
      busyLabel="Opening the client account..."
      confirmLabel="Convert to client"
      description={`Make ${lead.displayName} (${leadNumber(lead)}) a client? The client account and its .0 matter are opened. The first WorkStream entry says which lead it was; its notes stay in the LeadStream, and its open tasks go with the client.`}
      error={error}
      open={open}
      title="Convert lead to client"
      onCancel={onCancel}
      onConfirm={() => onConfirm({ kind: 'new-account', clientNumber: clientNumber.trim() })}
    >
      {/* Client number row: optional; blank takes the next free number. */}
      <label className={LAYOUT_STYLES.field} data-kr-element="lead-convert-client-number-row">
        <span className={STYLES.label}>Client number</span>
        <input className={STYLES.input} disabled={busy} inputMode="numeric" maxLength={12} placeholder="Next free" value={clientNumber} onChange={(event) => setClientNumber(event.target.value)} />
        <span className={`${LAYOUT_STYLES.hint} ${STYLES.hint}`}>Leave blank for the next free number.</span>
      </label>
    </U6ConfirmationDialog>
  )
}
