'use client'
// file: apps/web/features/billing/components/InvoiceWorkPicker.client.tsx
// Choose work (docs/26_Flat_Fee_Work_Plan.md, stage A7; the requester, Dec 22, 2026: "we need to move the work on or
// off the invoice", choice (a); web patch 716). The work under a flat fee never goes on an invoice and is never
// billed; this pop-up chooses which pieces of it one invoice prints under its fees (Total hours and Work detail). Each
// fee the invoice bills is a heading with its work under it, oldest first; a ticked piece is shown, an unticked one is
// left out of this invoice's print and email. The work itself does not change. Nothing is saved here: Done hands the
// list back to the invoice editor, whose Save Changes saves it with the invoice (`includedWorkOmitted`).
//
// Drawn into the page body (a portal), because the invoice editor's drag transform would hold and clip a fixed child,
// as Add Open Time & Fees is.

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { normalIncludedWorkOmitted } from '@krhomebase/contracts'
import { feeOptionLabel, isCoveredExpense, shownWorkHours, type InvoiceFeeWork } from '../flatFeeWork'
import { formatAccountingAmount } from '../formatAccountingAmount'

const STYLES = {
  backdrop: 'bg-slate-950/40',
  dialog: 'w-full max-w-3xl overflow-hidden rounded-[4px] border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) shadow-2xl',
  title: 'text-[12pt] font-bold text-[var(--kr-theme-text,#243142)]',
  intro: 'text-[9pt] text-[var(--kr-theme-text-muted,#526172)]',
  closeButton: 'px-1 text-[16pt] leading-none',
  feeHeading: 'px-1 py-[2px] border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#eef3f7)] text-[9.5pt] font-semibold text-[var(--kr-theme-text,#243142)]',
  feeShown: 'font-normal tabular-nums text-[var(--kr-theme-text-muted,#526172)]',
  row: 'cursor-pointer border-b border-[var(--kr-theme-line,#d7dee5)] text-[10pt] hover:bg-[var(--kr-theme-table-row-hover,#f0f6fb)]',
  rowOmitted: 'text-[var(--kr-theme-text-muted,#526172)] line-through',
  cell: 'p-[1px] leading-tight',
  button: 'px-2 py-1 rounded-[3px] border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) text-[10pt] font-semibold disabled:cursor-not-allowed disabled:opacity-50',
  doneButton: 'px-2 py-1 rounded-[3px] border border-(--kr-theme-brand-primary) bg-(--kr-theme-brand-primary) text-[10pt] font-semibold text-white',
  totals: 'text-[9.5pt] tabular-nums text-[var(--kr-theme-text,#243142)]',
} as const

const LAYOUT_STYLES = {
  // Over the working area, above the invoice editor (Add Open Time & Fees' layer).
  backdrop: 'p-3 fixed right-0 bottom-0 left-[var(--kr-shell-work-left,0px)] top-[var(--kr-shell-work-top,0px)] z-[60] flex items-center justify-center',
  dialog: 'flex max-h-full flex-col',
  header: 'px-3 py-[6px] gap-2 flex shrink-0 items-start justify-between border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#eef3f7)]',
  body: 'p-2 gap-[6px] flex min-h-0 flex-1 flex-col',
  viewport: 'min-h-0 flex-1 overflow-auto rounded-[3px] border border-[var(--kr-theme-line,#d7dee5)]',
  grid: 'grid grid-cols-[28px_84px_52px_minmax(220px,1fr)_92px] items-center',
  feeHeading: 'col-span-5 gap-x-[6px] flex items-center justify-between',
  cellRight: 'p-[1px] text-right tabular-nums',
  actions: 'px-3 py-[6px] gap-2 flex shrink-0 items-center justify-between border-t border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#f7f9fb)]',
  actionGroup: 'gap-2 flex items-center',
} as const

export interface InvoiceWorkPickerProps {
  /** The fees on the invoice that have work under them, each with its work. */
  groups: readonly InvoiceFeeWork[]
  /** The ids the invoice leaves out now. */
  omitted: readonly string[]
  /** True when the invoice may not change (locked, void, or the person only reads billing): the ticks are shown only. */
  readOnly: boolean
  /** Hands back the ids left out (each once, sorted). */
  onDone: (omitted: string[]) => void
  onCancel: () => void
}

/** What one piece of work shows in its last column: its hours, or a covered expense's cost. */
function measureOf(entry: InvoiceFeeWork['work'][number]): string {
  const rVal = isCoveredExpense(entry) ? `${formatAccountingAmount(Math.round(entry.hours * entry.rate * 100) / 100)} cost` : `${entry.hours.toFixed(2)} h`
  return rVal
}

export default function InvoiceWorkPicker({ groups, omitted, readOnly, onDone, onCancel }: InvoiceWorkPickerProps) {
  const [left, setLeft] = useState<string[]>(() => normalIncludedWorkOmitted(omitted))
  const allIds = groups.flatMap((group) => group.work.map((entry) => entry.id))
  const shownCount = allIds.filter((id) => !left.includes(id)).length
  const toggle = (id: string) => {
    if (readOnly) return
    setLeft((current) => (current.includes(id) ? current.filter((item) => item !== id) : normalIncludedWorkOmitted([...current, id])))
  }

  const dialog = (
    <div
      className={`${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`}
      data-kr-id="InvoiceWorkPicker"
      role="presentation"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          onCancel()
        }
      }}
    >
      <div aria-labelledby="invoice-work-picker-title" aria-modal="true" className={`${LAYOUT_STYLES.dialog} ${STYLES.dialog}`} role="dialog">
        {/* Header: what the pop-up does, and Close. */}
        <div className={LAYOUT_STYLES.header}>
          <div>
            <h2 className={STYLES.title} id="invoice-work-picker-title">
              Choose work shown on this invoice
            </h2>
            <p className={STYLES.intro}>
              Ticked work prints under its fee (Total hours and Work detail). Unticked work is left off this invoice only; it is not changed and is never billed.
            </p>
          </div>
          <button aria-label="Close" className={STYLES.closeButton} type="button" onClick={onCancel}>
            ×
          </button>
        </div>

        {/* Body: each fee, then its work with a tick per piece. */}
        <div className={LAYOUT_STYLES.body}>
          <div className={LAYOUT_STYLES.viewport}>
            <div className={LAYOUT_STYLES.grid}>
              {groups.map((group) => (
                <div className="contents" key={group.fee.id}>
                  <div className={`${LAYOUT_STYLES.feeHeading} ${STYLES.feeHeading}`} data-kr-element="invoice-work-picker-fee">
                    <span className="truncate">{feeOptionLabel(group.fee)}</span>
                    <span className={STYLES.feeShown}>{shownWorkHours(group.work, left)} h shown</span>
                  </div>
                  {group.work.map((entry) => {
                    const shown = !left.includes(entry.id)
                    return (
                      <label className="contents" data-kr-element="invoice-work-picker-row" key={entry.id}>
                        <span className={`${STYLES.cell} ${STYLES.row}`}>
                          <input aria-label={`Show ${entry.description}`} checked={shown} disabled={readOnly} type="checkbox" onChange={() => toggle(entry.id)} />
                        </span>
                        <span className={`${STYLES.cell} ${STYLES.row} ${shown ? '' : STYLES.rowOmitted}`}>{entry.date}</span>
                        <span className={`${STYLES.cell} ${STYLES.row} ${shown ? '' : STYLES.rowOmitted}`}>{entry.staffCode ?? ''}</span>
                        <span className={`${STYLES.cell} ${STYLES.row} truncate ${shown ? '' : STYLES.rowOmitted}`} title={entry.description}>
                          {entry.description}
                        </span>
                        <span className={`${LAYOUT_STYLES.cellRight} ${STYLES.row} ${shown ? '' : STYLES.rowOmitted}`}>{measureOf(entry)}</span>
                      </label>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Actions: Show all, Hide all, the count, Cancel and Done. */}
        <div className={LAYOUT_STYLES.actions}>
          <div className={LAYOUT_STYLES.actionGroup}>
            <button className={STYLES.button} data-kr-element="invoice-work-picker-show-all" disabled={readOnly || !left.length} type="button" onClick={() => setLeft([])}>
              Show all
            </button>
            <button className={STYLES.button} data-kr-element="invoice-work-picker-hide-all" disabled={readOnly || shownCount === 0} type="button" onClick={() => setLeft(normalIncludedWorkOmitted(allIds))}>
              Leave all out
            </button>
            <span className={STYLES.totals}>
              {shownCount} of {allIds.length} shown
            </span>
          </div>
          <div className={LAYOUT_STYLES.actionGroup}>
            <button className={STYLES.button} type="button" onClick={onCancel}>
              {readOnly ? 'Close' : 'Cancel'}
            </button>
            {readOnly ? null : (
              <button className={STYLES.doneButton} data-kr-element="invoice-work-picker-done" type="button" onClick={() => onDone(left)}>
                Done
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
  return typeof document === 'undefined' ? dialog : createPortal(dialog, document.body)
}
