'use client'
// file: apps/web/features/billing/components/MoveUnderFeeDialog.client.tsx
// Move under a fee (docs/26_Flat_Fee_Work_Plan.md, stage A3; the requester, Dec 21, 2026; web patch 714). Until the
// bulk billing entry tool sends Flat Fee Work (stage A4), flat-fee work is recorded as Time at rate 0, Not Billable,
// with the fee named at the start of the words: "[Flat fee: Estate plan] Drafted the trust." This dialog turns those
// entries into Flat Fee Work under one fee: the person chooses the fee, ticks the entries, and Move sends them to the
// API (`POST .../time-entries/move-under-fee`), which saves each at 0.00, fills a rate of 0 with the staff member's
// standard rate as the work's value, and takes the "[Flat fee: ...]" words off. One entry that may not move refuses the
// whole move, and the API's sentence is shown here.
//
// The fee offered first is the one named by the most entries (`suggestedFee`); the entries that name the chosen fee
// start ticked (`entryNamesFee`), so the dialog opens with its work ready and Move shown. A fee's row in Time & Fees
// opens it with that fee (`initialFeeId`). Leaving with entries ticked asks "Leave without saving?" (the Unsaved
// Changes Standard).

import { useMemo, useState } from 'react'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { BILLING_STATUS_CLASSES } from '../billingStatusClasses'
import { entryNamesFee, feeOptionLabel, moveCandidates, suggestedFee } from '../flatFeeWork'
import { formatAccountingAmount } from '../formatAccountingAmount'
import type { BillingTimeEntry } from '../types'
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
  tableRow: 'cursor-pointer border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-table-row-background,#eaf4e7)] text-[10pt] hover:bg-[var(--kr-theme-table-row-hover,#f0f6fb)]',
  cell: 'p-[1px] leading-tight',
  status: 'px-1 py-[1px] rounded-full border text-[8.5pt] leading-none whitespace-nowrap',
  // The entry's "[Flat fee: ...]" words name the chosen fee.
  namedChip: 'mr-[4px] px-1 rounded-[2px] border border-dashed border-[var(--kr-theme-brand-primary,#21394f)] text-[8pt] font-semibold leading-none text-[var(--kr-theme-brand-primary,#21394f)]',
  empty: 'text-[10pt] text-[var(--kr-theme-text-muted,#526172)]',
  totals: 'text-[9.5pt] tabular-nums text-[var(--kr-theme-text,#243142)]',
  problem: 'text-[9.5pt] text-[var(--kr-theme-danger,#b42318)]',
  button: 'px-2 py-1 rounded-[3px] border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) text-[10pt] font-semibold',
  // Unsaved Changes Standard: Move in Signal Orange while entries are ticked; its place is kept.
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
  // The Fee row: label, list and the Select all / Clear buttons on one line.
  feeRow: 'gap-x-[6px] flex shrink-0 items-center',
  feeSelect: 'min-w-0 flex-1',
  tableViewport: 'min-h-0 flex-1 overflow-auto rounded-[3px] border border-[var(--kr-theme-line,#d7dee5)]',
  table: 'grid min-w-[760px] grid-cols-[30px_88px_110px_minmax(240px,1fr)_60px_76px_104px] items-center',
  cellRight: 'p-[1px] text-right tabular-nums',
  stickyHeader: 'sticky top-0 z-[1]',
  actions: 'px-3 py-[6px] gap-2 flex shrink-0 items-center justify-between border-t border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#f7f9fb)]',
  actionGroup: 'gap-2 flex items-center',
} as const

export interface MoveUnderFeeDialogProps {
  /** The client's time and fee entries (the billing record's). */
  entries: readonly BillingTimeEntry[]
  /** The fee to open with (a fee row's + Work); left out, the fee most entries name. */
  initialFeeId?: string
  /** Moves the entries; throws with the API's sentence when it refuses. */
  onMove: (feeId: string, entryIds: string[]) => Promise<void>
  onClose: () => void
}

/**
 * The Move under a fee dialog: a Fee list (the client's flat fees, any matter), the entries of that fee's matter that
 * may move (`moveCandidates`) with a tick box each, the hours ticked, and Move. The parent owns the save (`onMove`) and
 * closes the dialog after it; this component holds the choice of fee, the ticks, the busy state and the refusal.
 */
export default function MoveUnderFeeDialog({ entries, initialFeeId, onMove, onClose }: MoveUnderFeeDialogProps) {
  const fees = useMemo(() => entries.filter((entry) => entry.kind === 'Flat Fee Service' && !entry.isEmpty), [entries])
  const [feeId, setFeeId] = useState(() => (initialFeeId && fees.some((fee) => fee.id === initialFeeId) ? initialFeeId : suggestedFee(entries, fees)?.id ?? ''))
  const fee = fees.find((item) => item.id === feeId)
  const candidates = useMemo(() => (fee ? moveCandidates(entries, fee) : []), [entries, fee])
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set(fee ? candidates.filter((entry) => entryNamesFee(entry, fee)).map((entry) => entry.id) : []))
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [leaving, setLeaving] = useState(false)
  const dirty = ticked.size > 0
  useReportUnsavedChanges('billing-move-under-fee', dirty && !busy)
  const tickedEntries = candidates.filter((entry) => ticked.has(entry.id))
  const hours = tickedEntries.reduce((sum, entry) => sum + entry.hours, 0)

  /** Another fee: the ticks start again from the entries that name it. */
  function chooseFee(id: string): void {
    setFeeId(id)
    setProblem('')
    const next = fees.find((item) => item.id === id)
    setTicked(new Set(next ? moveCandidates(entries, next).filter((entry) => entryNamesFee(entry, next)).map((entry) => entry.id) : []))
  }
  function toggle(id: string): void {
    setProblem('')
    setTicked((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  async function move(): Promise<void> {
    if (!fee || !tickedEntries.length) return
    setBusy(true)
    setProblem('')
    try {
      await onMove(fee.id, tickedEntries.map((entry) => entry.id))
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'The entries could not be moved.')
      setBusy(false)
    }
  }
  function close(): void {
    if (busy) return
    if (dirty) setLeaving(true)
    else onClose()
  }

  return (
    <div className={`${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`} data-kr-element="move-under-fee-backdrop" onKeyDown={(event) => { if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); close() } }}>
      <section aria-labelledby="move-under-fee-title" aria-modal="true" className={`${LAYOUT_STYLES.dialog} ${STYLES.dialog}`} data-kr-id="MoveUnderFeeDialog" role="dialog">
        {/* Header: what the dialog does, and the X that closes it as Cancel does. */}
        <header className={LAYOUT_STYLES.header}>
          <div>
            <h2 className={STYLES.title} id="move-under-fee-title">Move under a fee</h2>
            <p className={STYLES.intro}>Ticked entries become Flat Fee Work under the fee: 0.00, their hours kept, a rate of 0 filled with the staff member&apos;s standard rate, and the [Flat fee: ...] words taken off.</p>
          </div>
          <button aria-label="Close" className={STYLES.closeButton} data-kr-action="move-under-fee-close" disabled={busy} type="button" onClick={close}>×</button>
        </header>
        <div className={LAYOUT_STYLES.body}>
          {/* Fee row: the flat fee the work goes under; its matter decides the entries listed. */}
          <div className={LAYOUT_STYLES.feeRow} data-kr-element="move-under-fee-fee-row">
            <label className={STYLES.label} htmlFor="move-under-fee-fee">Fee</label>
            <select className={`${LAYOUT_STYLES.feeSelect} ${STYLES.field}`} data-kr-element="move-under-fee-fee" disabled={busy || !fees.length} id="move-under-fee-fee" value={feeId} onChange={(event) => chooseFee(event.target.value)}>
              {fees.length ? null : <option value="">This client has no flat fee</option>}
              {fees.map((item) => <option key={item.id} value={item.id}>{`${item.matterNumber} · ${feeOptionLabel(item)}`}</option>)}
            </select>
            <button className={STYLES.button} disabled={busy || !candidates.length} type="button" onClick={() => setTicked(new Set(candidates.map((entry) => entry.id)))}>Select all</button>
            <button className={STYLES.button} disabled={busy || !ticked.size} type="button" onClick={() => setTicked(new Set())}>Clear</button>
          </div>
          {/* Entry list: the matter's entries that may move, each with its tick box; only this list scrolls. */}
          <div className={LAYOUT_STYLES.tableViewport} data-kr-element="move-under-fee-entries">
            {candidates.length ? (
              <div className={LAYOUT_STYLES.table}>
                <div className="contents" role="row">
                  {['', 'Date', 'Staff', 'Description', 'Hours', 'Rate', 'Status'].map((heading, index) => <div className={`${LAYOUT_STYLES.stickyHeader} ${STYLES.cell} ${STYLES.tableHeader} ${index >= 4 && index <= 5 ? 'text-center' : ''}`} key={heading || 'tick'}>{heading}</div>)}
                </div>
                {candidates.map((entry) => (
                  <label className="contents" data-kr-element="move-under-fee-entry" key={entry.id}>
                    <span className={`${STYLES.cell} ${STYLES.tableRow}`}><input checked={ticked.has(entry.id)} disabled={busy} type="checkbox" onChange={() => toggle(entry.id)} /></span>
                    <span className={`${STYLES.cell} ${STYLES.tableRow}`}>{entry.date}</span>
                    <span className={`${STYLES.cell} ${STYLES.tableRow} truncate`} title={entry.staff}>{entry.staff}</span>
                    <span className={`${STYLES.cell} ${STYLES.tableRow} truncate`} title={entry.description}>{fee && entryNamesFee(entry, fee) ? <span className={STYLES.namedChip} title="Its [Flat fee: ...] words name this fee">Named</span> : null}{/* Web patch 719: moving it under the fee makes it Flat Fee Work */}<NoChargeChip entry={entry} />{entry.description}</span>
                    <span className={`${LAYOUT_STYLES.cellRight} ${STYLES.tableRow}`}>{entry.hours.toFixed(1)}</span>
                    <span className={`${LAYOUT_STYLES.cellRight} ${STYLES.tableRow}`} title={entry.rate ? undefined : "0: the staff member's standard rate is filled in"}>{entry.rate ? formatAccountingAmount(entry.rate) : '—'}</span>
                    <span className={`${STYLES.cell} ${STYLES.tableRow}`}>{entry.includedIn ? <span className={STYLES.status} title="Flat Fee Work under another fee: it changes fee">Other fee</span> : <span className={`${STYLES.status} ${BILLING_STATUS_CLASSES[entry.billingStatus]}`}>{entry.billingStatus}</span>}</span>
                  </label>
                ))}
              </div>
            ) : (
              <p className={`${LAYOUT_STYLES.body} ${STYLES.empty}`} data-kr-element="move-under-fee-none">{fee ? `No entry of matter ${fee.matterNumber} can move under this fee: an entry needs its hours, and must be on no invoice and no billing plan.` : 'Choose a flat fee.'}</p>
            )}
          </div>
        </div>
        {/* Footer: what is ticked, the refusal or the busy line, and Cancel and Move. */}
        <footer className={LAYOUT_STYLES.actions} data-kr-element="move-under-fee-footer">
          <span className={problem ? STYLES.problem : STYLES.totals} data-kr-element="move-under-fee-status" role={problem ? 'alert' : undefined}>
            {busy ? <RainbowBusySpinner busy hideWhenIdle={false} label="Moving the entries" size={16} /> : problem || `${tickedEntries.length} ${tickedEntries.length === 1 ? 'entry' : 'entries'} ticked · ${hours.toFixed(1)} h`}
          </span>
          <div className={LAYOUT_STYLES.actionGroup}>
            <button className={STYLES.button} data-kr-action="move-under-fee-cancel" disabled={busy} type="button" onClick={close}>Cancel</button>
            <button aria-hidden={!dirty} className={`${STYLES.saveChanges}${dirty ? '' : ' invisible'}`} data-kr-action="move-under-fee-move" disabled={busy || !dirty || !fee} type="button" onClick={() => void move()}>
              {`Move ${tickedEntries.length} under the fee`}
            </button>
          </div>
        </footer>
      </section>
      <U6ConfirmationDialog
        cancelLabel="Stay"
        confirmLabel="Leave"
        description="Entries are ticked to move under the fee, and nothing is moved yet. Leave throws the choice away."
        krId="MoveUnderFeeLeave"
        open={leaving}
        title="Leave without saving?"
        onCancel={() => setLeaving(false)}
        onConfirm={() => { setLeaving(false); onClose() }}
      />
    </div>
  )
}
