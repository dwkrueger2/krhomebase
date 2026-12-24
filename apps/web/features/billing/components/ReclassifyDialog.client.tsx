'use client'
// file: apps/web/features/billing/components/ReclassifyDialog.client.tsx
// Reclassify Selected (web patch 720; the requester, Dec 23, 2026): puts the entries selected in Time & Fees into a flat
// fee, or takes them out of one. It replaced the Move under a fee dialog (docs/26 stage A3, web patch 714), whose entry
// list with tick boxes is now the selection in Time & Fees itself.
//
//  - Include in a flat fee: a fee of the entries' own matter; they become Flat Fee Work at 0.00 (`onInclude`).
//  - Remove from flat fee: Time, No Charge or Pro Bono (`onRemove`). As Time the saved rate makes the work billable, so
//    the amount is shown and the billing status has no choice made for the person.
//
// Every selected entry stays listed; one the choice cannot change is muted with the reason, and is not sent. The API
// holds the rules and refuses a whole change; its sentence is shown here. Leaving after a changed choice asks "Leave
// without saving?" (the Unsaved Changes Standard).
//
// Web patch 722 (the requester, Dec 24, 2026): a help tour (`../trainer/reclassifyTour.tsx`) greys only this window; its
// flag sits beside the X. It does not open by itself once a choice was changed.

import { useMemo, useState } from 'react'
import { MOVE_UNDER_FEE_MAX, type RemoveFromFeeAs } from '@krhomebase/contracts'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { amountAsTime, feeOptionLabel, includeProblem, removeProblem, suggestedFee, type RemoveFromFeeChoice } from '../flatFeeWork'
import { formatAccountingAmount } from '../formatAccountingAmount'
import type { BillingTimeEntry } from '../types'
import { RECLASSIFY_TOUR_ID } from '../trainer/reclassifyTour'
import { useBillingTour } from '../useBillingTour.client'
import NoChargeChip from './NoChargeChip'

const STYLES = {
  backdrop: 'bg-slate-950/40',
  dialog: 'w-full max-w-4xl overflow-hidden rounded-[4px] border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) shadow-2xl',
  title: 'text-[12pt] font-bold text-[var(--kr-theme-text,#243142)]',
  intro: 'text-[9pt] text-[var(--kr-theme-text-muted,#526172)]',
  closeButton: 'px-1 text-[16pt] leading-none',
  label: 'text-[9pt] font-semibold text-[var(--kr-theme-text-muted,#526172)]',
  field: 'px-1.5 py-[2px] rounded-[3px] border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) text-[10pt]',
  tableHeader: 'border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#eef3f7)] text-[9pt] font-semibold',
  tableRow: 'border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-table-row-background,#eaf4e7)] text-[10pt]',
  cell: 'p-[1px] leading-tight',
  // An entry this choice does not change: muted, with the reason in its last column.
  tableRowOff: 'border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#eef3f7)] text-[10pt] text-[var(--kr-theme-text-muted,#526172)]',
  choice: 'text-[10pt] font-semibold',
  note: 'text-[9.5pt] text-[var(--kr-theme-text,#243142)]',
  totals: 'text-[9.5pt] tabular-nums text-[var(--kr-theme-text,#243142)]',
  problem: 'text-[9.5pt] text-[var(--kr-theme-danger,#b42318)]',
  button: 'px-2 py-1 rounded-[3px] border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) text-[10pt] font-semibold',
  // The one button that saves, in Signal Orange.
  saveChanges: 'px-2 py-1 rounded-[3px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[10pt] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50',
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
  // Over the working area (right of the left panel, below the title bar), as the entry dialog is.
  backdrop: 'p-3 fixed right-0 bottom-0 left-[var(--kr-shell-work-left,0px)] top-[var(--kr-shell-work-top,0px)] z-50 flex items-center justify-center',
  // Never taller than the working area: only the entry list scrolls.
  dialog: 'flex max-h-full flex-col',
  header: 'px-3 py-[6px] gap-2 flex shrink-0 items-start justify-between border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#eef3f7)]',
  body: 'p-2 gap-[6px] flex min-h-0 flex-1 flex-col',
  // One choice on a line: its radio button and words, then its lists.
  choiceRow: 'gap-x-[6px] flex min-h-[24px] shrink-0 items-center',
  choice: 'gap-x-[3px] flex w-[170px] shrink-0 items-center',
  feeSelect: 'min-w-0 flex-1',
  tableViewport: 'min-h-0 flex-1 overflow-auto rounded-[3px] border border-[var(--kr-theme-line,#d7dee5)]',
  table: 'grid min-w-[760px] grid-cols-[84px_110px_minmax(200px,1fr)_48px_76px_minmax(170px,auto)] items-center',
  cellRight: 'p-[1px] text-right tabular-nums',
  // The Change column stands off the right-aligned rates before it.
  cellChange: 'pl-[8px]',
  stickyHeader: 'sticky top-0 z-[1]',
  actions: 'px-3 py-[6px] gap-2 flex shrink-0 items-center justify-between border-t border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#f7f9fb)]',
  actionGroup: 'gap-2 flex items-center',
} as const

type Mode = 'include' | 'remove'
type Status = RemoveFromFeeChoice['billingStatus']

const REMOVE_AS: readonly RemoveFromFeeAs[] = ['Time', 'No Charge', 'Pro Bono']
const STATUSES: readonly Status[] = ['Bill Next Invoice', 'Delay Bill', 'Not Billable']

export interface ReclassifyDialogProps {
  /** The client's time and fee entries (the billing record's), for the flat fees. */
  entries: readonly BillingTimeEntry[]
  /** The entries selected in Time & Fees. */
  selected: readonly BillingTimeEntry[]
  /** Each throws with the API's sentence when it refuses. */
  onInclude: (feeId: string, entryIds: string[]) => Promise<void>
  onRemove: (change: RemoveFromFeeChoice, entryIds: string[]) => Promise<void>
  onClose: () => void
}

/** The parent owns the save and closes the dialog after it; this component holds the choices, the busy state and the refusal. */
export default function ReclassifyDialog({ entries, selected, onInclude, onRemove, onClose }: ReclassifyDialogProps) {
  // Only fees that could take a selected entry, or hold one of the matter's: another matter's fee is never a choice.
  const fees = useMemo(() => entries.filter((fee) => fee.kind === 'Flat Fee Service' && !fee.isEmpty && selected.some((entry) => !includeProblem(entry, fee))), [entries, selected])
  const removable = selected.filter((entry) => !removeProblem(entry))
  // Work already in a fee is most likely selected to come out; anything else, to go in.
  const firstMode: Mode = fees.length && !(removable.length && selected.every((entry) => entry.includedIn || removeProblem(entry) === '')) ? 'include' : 'remove'
  const [mode, setMode] = useState<Mode>(firstMode)
  const [feeId, setFeeId] = useState(() => suggestedFee(selected, fees)?.id ?? '')
  const [as, setAs] = useState<RemoveFromFeeAs>('Time')
  const [status, setStatus] = useState<Status | ''>('')
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [leaving, setLeaving] = useState(false)
  useReportUnsavedChanges('billing-reclassify', touched && !busy)

  // Web patch 722: the window's help tour.
  const [tourHost, setTourHost] = useState<HTMLElement | null>(null)
  const tour = useBillingTour(RECLASSIFY_TOUR_ID, tourHost, true, !touched && !busy)

  const fee = fees.find((item) => item.id === feeId)
  const problemOf = (entry: BillingTimeEntry): string => (mode === 'remove' ? removeProblem(entry) : fee ? includeProblem(entry, fee) : 'Choose a flat fee')
  const changing = selected.filter((entry) => !problemOf(entry))
  const tooMany = changing.length > MOVE_UNDER_FEE_MAX
  // No Charge and Pro Bono bill nothing, so they start on the next invoice as a new one does; Time has no default.
  const chosenStatus: Status | '' = status || (as === 'Time' ? '' : 'Bill Next Invoice')
  const ready = changing.length > 0 && !tooMany && (mode === 'include' ? Boolean(fee) : Boolean(chosenStatus))
  const amount = amountAsTime(changing)
  const invoicedFee = mode === 'remove' && changing.some((entry) => entries.some((item) => item.id === entry.includedIn && item.invoiceId))

  function changed(): void {
    setTouched(true)
    setProblem('')
  }
  /** What the change does, in one line. */
  function effect(): string {
    if (tooMany) return `${changing.length} entries: at most ${MOVE_UNDER_FEE_MAX} change at a time. Select fewer.`
    if (!changing.length) return 'None of the selected entries can change this way.'
    if (mode === 'include') return `The client is not billed for ${changing.length === 1 ? 'this entry' : 'these entries'}: 0.00, hours kept, a rate of 0 filled with the standard rate.`
    if (as !== 'Time') return `Stays 0.00 as ${as}, with its hours and rate kept.`
    if (chosenStatus === 'Not Billable') return `Recorded at ${formatAccountingAmount(amount)}, Not Billable.`
    return `This makes ${formatAccountingAmount(amount)} billable.${chosenStatus ? '' : ' Choose the billing status.'}`
  }
  async function save(): Promise<void> {
    if (!ready || busy) return
    setBusy(true)
    setProblem('')
    const ids = changing.map((entry) => entry.id)
    try {
      if (mode === 'include') await onInclude(feeId, ids)
      else if (chosenStatus) await onRemove({ as, billingStatus: chosenStatus }, ids)
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'The entries could not be changed.')
      setBusy(false)
    }
  }
  function close(): void {
    if (busy) return
    if (touched) setLeaving(true)
    else onClose()
  }

  return (
    <div className={`${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`} data-kr-element="reclassify-backdrop" onKeyDown={(event) => { if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); close() } }}>
      <section aria-labelledby="reclassify-title" aria-modal="true" className={`${LAYOUT_STYLES.dialog} ${STYLES.dialog}`} data-kr-id="ReclassifyDialog" ref={setTourHost} role="dialog">
        {/* Header: what the dialog does, and the X that closes it as Cancel does. */}
        <header className={LAYOUT_STYLES.header}>
          <div>
            <h2 className={STYLES.title} id="reclassify-title">Reclassify Selected</h2>
            <p className={STYLES.intro}>Include time in a flat fee, so the client is not billed for it separately, or remove it from one.</p>
          </div>
          <div className={LAYOUT_STYLES.actionGroup}>
            {tour.button}
            <button aria-label="Close" className={STYLES.closeButton} data-kr-action="reclassify-close" disabled={busy} type="button" onClick={close}>×</button>
          </div>
        </header>
        <div className={LAYOUT_STYLES.body}>
          {/* Include row: the flat fee the entries go into. */}
          <div className={LAYOUT_STYLES.choiceRow} data-kr-element="reclassify-include-row">
            <label className={`${LAYOUT_STYLES.choice} ${STYLES.choice}`}><input autoFocus={firstMode === 'include'} checked={mode === 'include'} disabled={busy || !fees.length} name="reclassify-mode" type="radio" onChange={() => { setMode('include'); changed() }} />Include in a flat fee</label>
            <select aria-label="Flat fee" className={`${LAYOUT_STYLES.feeSelect} ${STYLES.field}`} data-kr-element="reclassify-fee" disabled={busy || mode !== 'include' || !fees.length} value={feeId} onChange={(event) => { setFeeId(event.target.value); changed() }}>
              {fees.length ? null : <option value="">No flat fee on the matter can take the selected entries</option>}
              {fees.map((item) => <option key={item.id} value={item.id}>{`${item.matterNumber} · ${feeOptionLabel(item)}`}</option>)}
            </select>
          </div>
          {/* Remove row: what the entries become, and their billing status. */}
          <div className={LAYOUT_STYLES.choiceRow} data-kr-element="reclassify-remove-row">
            <label className={`${LAYOUT_STYLES.choice} ${STYLES.choice}`}><input autoFocus={firstMode === 'remove'} checked={mode === 'remove'} disabled={busy || !removable.length} name="reclassify-mode" type="radio" onChange={() => { setMode('remove'); changed() }} />Remove from flat fee</label>
            <label className={STYLES.label} htmlFor="reclassify-as">Becomes</label>
            <select className={STYLES.field} data-kr-element="reclassify-as" disabled={busy || mode !== 'remove'} id="reclassify-as" value={as} onChange={(event) => { setAs(event.target.value as RemoveFromFeeAs); setStatus(''); changed() }}>
              {REMOVE_AS.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <label className={STYLES.label} htmlFor="reclassify-status">Billing status</label>
            <select className={STYLES.field} data-kr-element="reclassify-status" disabled={busy || mode !== 'remove'} id="reclassify-status" value={chosenStatus} onChange={(event) => { setStatus(event.target.value as Status); changed() }}>
              {chosenStatus ? null : <option value="">Choose...</option>}
              {STATUSES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
          <p aria-live="polite" className={STYLES.note} data-kr-element="reclassify-effect">{effect()}{invoicedFee ? ' The fee is already on an invoice; printed again, that invoice no longer counts this work.' : ''}</p>
          {/* Entry list: everything selected, the entries this choice does not change muted with the reason. */}
          <div className={LAYOUT_STYLES.tableViewport} data-kr-element="reclassify-entries">
            <div className={LAYOUT_STYLES.table} role="table">
              <div className="contents" role="row">
                {['Date', 'Staff', 'Description', 'Hours', 'Rate', 'Change'].map((heading) => <div className={`${LAYOUT_STYLES.stickyHeader} ${STYLES.cell} ${STYLES.tableHeader} ${heading === 'Hours' || heading === 'Rate' ? 'text-right' : heading === 'Change' ? LAYOUT_STYLES.cellChange : ''}`} key={heading} role="columnheader">{heading}</div>)}
              </div>
              {selected.map((entry) => {
                const why = problemOf(entry)
                const look = why ? STYLES.tableRowOff : STYLES.tableRow
                return (
                  <div className="contents" data-kr-element={why ? 'reclassify-entry-unchanged' : 'reclassify-entry'} key={entry.id} role="row">
                    <span className={`${STYLES.cell} ${look}`} role="cell">{entry.date}</span>
                    <span className={`${STYLES.cell} ${look} truncate`} role="cell" title={entry.staff}>{entry.staff}</span>
                    <span className={`${STYLES.cell} ${look} truncate`} role="cell" title={entry.description}><NoChargeChip entry={entry} />{entry.description}</span>
                    <span className={`${LAYOUT_STYLES.cellRight} ${look}`} role="cell">{entry.kind === 'Time' ? entry.hours.toFixed(1) : '—'}</span>
                    <span className={`${LAYOUT_STYLES.cellRight} ${look}`} role="cell">{entry.rate && entry.kind !== 'Flat Fee Service' ? formatAccountingAmount(entry.rate) : '—'}</span>
                    <span className={`${STYLES.cell} ${look} ${LAYOUT_STYLES.cellChange} truncate`} role="cell" title={why || undefined}>{why ? `No change: ${why}` : mode === 'include' ? 'Flat Fee Work' : as === 'Time' ? `Time, ${formatAccountingAmount(amountAsTime([entry]))}` : as}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
        {/* Footer: how many change, the refusal or the busy line, and Cancel and the save. */}
        <footer className={LAYOUT_STYLES.actions} data-kr-element="reclassify-footer">
          <span className={problem ? STYLES.problem : STYLES.totals} data-kr-element="reclassify-status-line" role={problem ? 'alert' : undefined}>
            {busy ? <RainbowBusySpinner busy hideWhenIdle={false} label="Changing the entries" size={16} /> : problem || `${changing.length} of ${selected.length} selected will change · ${changing.reduce((sum, entry) => sum + entry.hours, 0).toFixed(1)} h`}
          </span>
          <div className={LAYOUT_STYLES.actionGroup}>
            <button className={STYLES.button} data-kr-action="reclassify-cancel" disabled={busy} type="button" onClick={close}>Cancel</button>
            <button className={STYLES.saveChanges} data-kr-action="reclassify-save" disabled={busy || !ready} type="button" onClick={() => void save()}>
              {mode === 'include' ? `Include ${changing.length} in the fee` : `Remove ${changing.length} from the fee`}
            </button>
          </div>
        </footer>
      </section>
      {/* Web patch 722: the open help tour */}
      {tour.overlay}
      <U6ConfirmationDialog
        cancelLabel="Stay"
        confirmLabel="Leave"
        description="The selected entries are not changed yet. Leave throws the choice away."
        krId="ReclassifyLeave"
        open={leaving}
        title="Leave without saving?"
        onCancel={() => setLeaving(false)}
        onConfirm={() => { setLeaving(false); onClose() }}
      />
    </div>
  )
}
