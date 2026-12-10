'use client'
// file: apps/web/features/billing-note/components/BillingNoteSuggestBlock.client.tsx
/**
 * The AI billing note in Entry Context (web patch 609; the requester's plan, approved Dec 1, 2026): from the note being
 * written, the firm's AI model suggests a billing description (and hours and a category when the firm's GPT
 * instructions allow it), and warns when one of the client's past entries sounds the same.
 *
 *  - **Context** (kept as the preference `billingNoteContext`): Past billing (the client's latest entries, by anyone)
 *    and Past WorkStream notes (None, 1, 3 or 6 months, All). The note itself is always sent.
 *  - **Model:** the person's own (User Settings → Preferences → AI model), else the firm default; the API decides,
 *    the block shows the same choice (`chooseGptModel`).
 *  - **Suggest billing note** is sent only when pressed. The answer is editable; a past entry that sounds similar is a
 *    warning ("please review"), never a stop.
 *  - **Copy** puts the description on the clipboard. **Create Billing Entry** opens the billing area's own time entry
 *    dialog (`EditTimeAndFeeDialog`) filled with best-guess values: the client's matter (the composer's, else the
 *    General Matter), the date of the work, the description, hours, category, the person as staff at their default
 *    rate. Nothing is saved until Save Changes there (the billing area's write roles; a reader is told to copy).
 *
 * Web patch 610 (Dec 1, 2026): while Suggest waits, the seconds count beside the spinner (a thinking model may take
 * up to 90 seconds), and each press and its outcome are logged (`L`, never the note text).
 *
 * Web patch 612 (Dec 2, 2026, the requester): the response time stays beside the button after the answer (the whole wait,
 * and the model's part of it) until the next press or another client; an info button says how it works; a 3px Sea
 * Teal bar on the left marks the section (the clients below have a blue one); and the time entry dialog is drawn into the
 * page body, because Entry Context's sticky panel held it under the "Filter by activity" bar.
 *
 * Web patch 615: the client's WorkStream tab draws this same block in a pop-out (`BillingNotePopOut`).
 *
 * Web patch 697 (docs/21_WorkStream_WIP_Plan.md, stage B; B002, the requester, Dec 9, 2026: "Lets change the 'Suggest
 * Billing Entry' to not call AI ... Instead have it pop up [the billing entry dialog] and populate [the Billing
 * description] with the workstream note"): the block no longer asks the AI. **Create Billing Entry** opens the billing
 * area's dialog (`BillingEntryDialogHost`) with the note's words, the matter, the date of the work and the note's WSID,
 * so the time entry is linked to the note; Tidy, the microphone and the context choices are in the dialog now, beside
 * Billing description. A note still being written is sent first (the composer's own Send, `saveNote`), and "WS Note
 * Saved" flashes (the requester: "Save the note first ... but flash to the user"). A selected saved entry uses its
 * own WSID; it may have several billing entries (each shows on its WIP+ button).
 *
 * Kept thin for the 300px sidebar. Density Contract; Communication Colors (the dark chat surface).
 */

import { useEffect, useRef, useState } from 'react'
import type { WorkstreamSubgroup } from '@krhomebase/contracts'
import { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import type { BillingRecord } from '@krhomebase/contracts'
import { L } from '@/lib/KRUtilities'
import BillingEntryDialogHost, { type BillingEntryRequest } from './BillingEntryDialogHost.client'
import BillingNoteInfoDialog from './BillingNoteInfoDialog.client'

export interface BillingNoteSuggestBlockProps {
  clientId: string
  /** The matter chosen in the composer, or null (the client's General Matter). */
  matterId: string | null
  /** The note as it is now: plain text and the date of the work (ISO), read when the button is pressed. */
  readNote: () => { text: string; activityAt: string | null }
  /** The types chosen for the note. */
  types: readonly WorkstreamSubgroup[]
  /** A saved entry's WSID (the selected entry). Left out, the note is the composer's, sent first by `saveNote`. */
  wsid?: string | null
  /** Sends the composer's note (its own Send) and answers the saved WSID, or null when it was not saved. */
  saveNote?: () => Promise<string | null>
  /** A billing entry was saved or deleted from the note: the note's WSID (its WIP button changes). */
  onBillingChanged?: (wsid: string) => void
}

const STYLES = {
  block: 'border-b border-l-[3px] border-b-(--kr-theme-communication-line) border-l-(--kr-theme-teal)',
  eyebrow: 'text-[10px] font-black uppercase tracking-[.08em] text-(color:--kr-theme-communication-accent)',
  hint: 'min-w-0 truncate text-[10px] text-(color:--kr-theme-communication-text-subtle)',
  button:
    'h-[22px] px-[6px] cursor-pointer rounded-[3px] border border-(--kr-theme-communication-accent-strong) bg-transparent text-[11px] font-bold text-(color:--kr-theme-communication-text) disabled:cursor-not-allowed disabled:opacity-[0.5] hover:enabled:bg-(--kr-theme-communication-line)',
  iconButton:
    'size-[18px] cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-(color:--kr-theme-communication-text-muted) hover:border-(--kr-theme-communication-accent-strong) hover:text-(color:--kr-theme-communication-text)',
  icon: 'size-[11px]',
  error: 'm-0 text-[10.5px] leading-[1.3] font-bold text-(color:--kr-theme-danger)',
  status: 'm-0 text-[10px] text-(color:--kr-theme-communication-text-muted)',
  // "WS Note Saved": the Sea Teal of the section's bar, bold, for a few seconds
  flash: 'm-0 rounded-[2px] bg-[color-mix(in_srgb,var(--kr-theme-teal)_28%,transparent)] text-[11px] font-black text-(color:--kr-theme-communication-text)',
} as const

const LAYOUT_STYLES = {
  // 5px after the 3px bar: the text stays 8px from the edge
  block: 'pr-[8px] pl-[5px] py-[4px] gap-[3px] grid',
  line: 'gap-[4px] flex min-w-0 items-center',
  grow: 'min-w-0 flex-1',
  iconButton: 'flex shrink-0 items-center justify-center',
  flash: 'px-[4px] py-[1px]',
} as const

/** How long "WS Note Saved" shows. */
const FLASH_MS = 4000

/** The date of the work as YYYY-MM-DD in this computer's time (today for Now). */
export function workDateOf(activityAt: string | null, now = new Date()): string {
  const date = activityAt ? new Date(activityAt) : now
  const day = Number.isNaN(date.getTime()) ? now : date
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
}

/** YYYY-MM-DD as the time entry dialog shows dates (MM/DD/YYYY). */
export const dialogDate = (workDate: string) => `${workDate.slice(5, 7)}/${workDate.slice(8, 10)}/${workDate.slice(0, 4)}`

/** The matter a new entry goes on: the composer's, else the client's General Matter (`.0`), else the first. */
export function entryMatterNumber(record: Pick<BillingRecord, 'matters'>, matterId: string | null): string {
  return record.matters.find((matter) => matter.id === matterId)?.matterNumber ?? record.matters.find((matter) => matter.matterNumber.endsWith('.0'))?.matterNumber ?? record.matters[0]?.matterNumber ?? ''
}

/** The billing entry block of Entry Context (see the file comment). */
export default function BillingNoteSuggestBlock({ clientId, matterId, onBillingChanged, readNote, saveNote, types, wsid = null }: BillingNoteSuggestBlockProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const [flash, setFlash] = useState(false)
  const [request, setRequest] = useState<BillingEntryRequest | null>(null)
  const [infoOpen, setInfoOpen] = useState(false)
  const flashTimer = useRef<number | null>(null)

  // A new client starts clean.
  useEffect(() => {
    setError(null)
    setStatus('')
  }, [clientId])
  useEffect(() => () => {
    if (flashTimer.current) window.clearTimeout(flashTimer.current)
  }, [])

  function showFlash(): void {
    setFlash(true)
    if (flashTimer.current) window.clearTimeout(flashTimer.current)
    flashTimer.current = window.setTimeout(() => setFlash(false), FLASH_MS)
  }

  /** Saves the note first when it is the composer's, then opens the billing dialog filled with it. */
  async function create(): Promise<void> {
    setError(null)
    setStatus('')
    // Read before a send empties the composer.
    const note = readNote()
    const text = note.text.trim()
    if (!text) {
      setError('Write the note first.')
      return
    }
    const date = dialogDate(workDateOf(note.activityAt))
    let noteWsid = wsid
    if (!noteWsid) {
      if (!saveNote) {
        setError('Save the note first.')
        return
      }
      setBusy(true)
      try {
        noteWsid = await saveNote()
      } finally {
        setBusy(false)
      }
      if (!noteWsid) {
        setError('The note was not saved, so no billing entry was opened. See the line under the note.')
        return
      }
      showFlash()
    }
    L(`[BILLING_NOTE_BLOCK:150] create billing entry clientId=${clientId} wsid=${noteWsid} characters=${text.length}`)
    setRequest({ kind: 'new', clientId, wsid: noteWsid, matterId, date, description: text, types })
  }

  return (
    <section className={`${LAYOUT_STYLES.block} ${STYLES.block}`} data-kr-element="entry-context-billing-note">
      {/* Header: what this is, and how it works */}
      <div className={LAYOUT_STYLES.line}>
        <span className={STYLES.eyebrow}>Billing entry</span>
        <span className={`${LAYOUT_STYLES.grow} ${STYLES.hint}`}>{wsid ? `From WS ${wsid}` : 'From the note being written'}</span>
        <button aria-haspopup="dialog" aria-label="How a billing entry is made from a note" className={`${LAYOUT_STYLES.iconButton} ${STYLES.iconButton}`} data-kr-action="billing-note-info" onClick={() => setInfoOpen(true)} onMouseDown={(event) => event.preventDefault()} title="How a billing entry is made from a note, and where Tidy's settings are" type="button">
          <KRHomebaseIcons.InfoLetter className={STYLES.icon} />
        </button>
      </div>

      <div className={LAYOUT_STYLES.line}>
        {/* Keeps the note's caret: the press does not take focus from the editor */}
        <button
          className={STYLES.button}
          data-kr-action="billing-note-create-entry"
          disabled={busy || request !== null}
          onClick={() => void create()}
          onMouseDown={(event) => event.preventDefault()}
          title={wsid ? `Open the billing entry dialog with this note's words, linked to WS ${wsid}` : 'Save the note, then open the billing entry dialog with its words, linked to the saved note'}
          type="button"
        >
          Create Billing Entry
        </button>
        {busy ? <RainbowBusySpinner busy hideWhenIdle={false} label="Saving the note..." size={12} /> : null}
      </div>
      {flash ? <p className={`${LAYOUT_STYLES.flash} ${STYLES.flash}`} data-kr-element="billing-note-ws-saved" role="status">WS Note Saved</p> : null}
      {error ? <p className={STYLES.error} role="alert">{error}</p> : null}
      {status ? <p className={STYLES.status} role="status">{status}</p> : null}

      <BillingNoteInfoDialog onClose={() => setInfoOpen(false)} open={infoOpen} />
      {request ? (
        <BillingEntryDialogHost
          onChanged={(sentence, changedWsid) => {
            setStatus(sentence)
            onBillingChanged?.(changedWsid)
          }}
          onClose={() => setRequest(null)}
          onProblem={setError}
          request={request}
        />
      ) : null}
    </section>
  )
}
