'use client'
// file: apps/web/features/billing/components/BillFromPlanDialog.client.tsx
/**
 * "Bill from plan" (the requester's plan, approved Dec 4, 2026; web patch 651): makes a draft invoice that bills part of
 * a billing plan.
 *
 * Three ways to say how much:
 *  - **Percent of plan fee**: a percent of the plan's whole fee (half of $7,850 is $3,925), never more than is left,
 *    spread over the lines in order: the deposit fills Phase I first.
 *  - **Amount**: a dollar amount, spread the same way.
 *  - **By line**: an amount typed for each line (Point A bills $825 of Phase I and $1,000 of Phase II).
 *
 * The preview shows each line's fee, what is left, what this invoice bills and what is left after it. Create draft
 * invoice saves a draft (the parts and no other entries) dated as chosen, then opens it in the Invoices tab, where a
 * discount is its Write Off and ordinary entries can be added before it is sent. Nothing is billed until then; the
 * draft already counts against the plan (the API's rule), and voiding or changing it gives the amount back.
 *
 * Drawn at z 890 (950 until web patch 652): above the record panel, under the help tour (900) and the shared
 * confirmation dialog.
 *
 * Help tour (web patch 652; the requester, Dec 4, 2026): `bill-from-plan` (`features/billing/trainer/billFromPlanTour.tsx`)
 * greys only this window; its tour flag sits beside the title. The note under the preview says what comes after the
 * draft: lock it, then post the payment (payments go only to locked invoices).
 *
 * How the amount is divided (web patch 654; the requester, Dec 4, 2026, "3A is my preferred and default method"): for
 * Percent and Amount, **Divide** chooses The invoice as a whole (one line toward the plan, not toward any phase; sent as
 * `planAmounts`), Each phase in order, or Each phase in proportion (sent as `planParts`). It starts at the plan's own
 * way (the plan form's choice). By line is always by phase. The amount is never more than the plan has left.
 */

import { BILLING_PLAN_ALLOTMENT_LABELS, type BillingPlan, type BillingPlanAllotment } from '@krhomebase/contracts'
import { useEffect, useMemo, useState } from 'react'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import U6CurrencyInput from '@/components/ui/U6CurrencyInput.client'
import { createInvoice } from '../api.client'
import AccountingDatePicker, { formatAccountingDate, parseAccountingDate } from './AccountingDatePicker.client'
import { billFromPlanParts, billFromPlanProblem, billFromPlanWhole, planAllotmentOf, planRemaining, type BillFromPlanMode } from '../billingPlanDraft'
import { formatAccountingAmount } from '../formatAccountingAmount'
import { BILL_FROM_PLAN_TOUR_ID } from '../trainer/billFromPlanTour'
import { useBillingTour } from '../useBillingTour.client'

const STYLES = {
  backdrop: 'bg-(--kr-theme-brand-secondary)/40',
  dialog: 'rounded-[4px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) shadow-[0_18px_50px_rgba(16,42,58,0.22)]',
  title: 'text-[13pt] font-semibold text-(color:--kr-theme-text)',
  label: 'text-[9pt] font-semibold text-(color:--kr-theme-text-muted)',
  radio: 'gap-[3px] inline-flex items-center text-[9pt] text-(color:--kr-theme-text)',
  field: 'px-1 py-[2px] w-[110px] rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-right text-[9pt] tabular-nums text-(color:--kr-theme-text)',
  dateField: 'px-1 py-[2px] w-full rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[9pt] text-(color:--kr-theme-text)',
  muted: 'text-[9pt] leading-tight text-(color:--kr-theme-text-muted)',
  headerCell: 'px-1 py-[1px] border-b border-(--kr-theme-line) bg-(--kr-theme-muted-surface) text-[9pt] font-semibold text-(color:--kr-theme-text)',
  cell: 'px-1 py-[1px] border-b border-(--kr-theme-line) text-[9pt] leading-tight text-(color:--kr-theme-text)',
  totalCell: 'px-1 py-[2px] text-[9pt] font-semibold text-(color:--kr-theme-text)',
  amount: 'text-right tabular-nums whitespace-nowrap',
  strong: 'font-semibold',
  problem: 'text-[9pt] font-semibold text-(color:--kr-theme-danger)',
  error: 'px-1 py-[2px] border border-red-300 bg-red-50 text-[9pt] text-red-800',
  cancelButton: 'px-2 py-1 rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[10pt] font-semibold text-(color:--kr-theme-text) disabled:opacity-50',
  confirmButton: 'px-2 py-1 rounded-[3px] border border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) text-[10pt] font-semibold text-(color:--kr-theme-text-inverse) disabled:cursor-not-allowed disabled:opacity-50',
} as const

const LAYOUT_STYLES = {
  backdrop: 'p-[10px] fixed inset-0 z-[890] flex items-center justify-center',
  dialog: 'p-[8px] gap-[6px] w-full max-w-[640px] max-h-[calc(100vh-20px)] grid overflow-y-auto',
  titleRow: 'gap-[6px] flex items-center justify-between',
  modes: 'gap-x-[8px] gap-y-[3px] flex flex-wrap items-center',
  inputs: 'gap-x-[6px] gap-y-[3px] flex flex-wrap items-center',
  // Line, Fee, Left, This invoice, Left after.
  table: 'grid grid-cols-[minmax(0,1fr)_max-content_max-content_max-content_max-content]',
  row: 'contents',
  footer: 'gap-[6px] flex items-center justify-between',
  // The date field's box: the picker fills it (its calendar button sits inside the field).
  dateBox: 'w-[124px]',
  actions: 'gap-[6px] flex justify-end',
} as const

/** Today as `MM/DD/YYYY`. */
function today(): string {
  const date = new Date()
  return `${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}/${date.getFullYear()}`
}

/** `3/5/2026` → `03/05/2026`; another text is sent as typed (the API checks it). */
function apiDate(value: string): string {
  const match = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  return match ? `${match[1]!.padStart(2, '0')}/${match[2]!.padStart(2, '0')}/${match[3]}` : value.trim()
}

export interface BillFromPlanDialogProps {
  clientId: string
  plan: BillingPlan
  onClose: () => void
  /** After the draft is made: its id and number. */
  onCreated: (invoice: { id: string; invoiceNumber: string }) => void
}

/** The "Bill from plan" form. */
export default function BillFromPlanDialog({ clientId, plan, onClose, onCreated }: BillFromPlanDialogProps) {
  // A plan with nothing billed starts at half (the usual deposit); after that, by line.
  // A plan billed as a whole stays on Percent or Amount; By line is phases only.
  const [allotment, setAllotment] = useState<BillingPlanAllotment>(() => planAllotmentOf(plan))
  const [mode, setMode] = useState<BillFromPlanMode>(plan.totals.billed > 0 && planAllotmentOf(plan) !== 'whole' ? 'byLine' : 'percent')
  const [percent, setPercent] = useState(50)
  const [amount, setAmount] = useState(0)
  const [byLine, setByLine] = useState<Record<string, number>>({})
  const [invoiceDate, setInvoiceDate] = useState(today)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [tourHost, setTourHost] = useState<HTMLElement | null>(null)
  const tour = useBillingTour(BILL_FROM_PLAN_TOUR_ID, tourHost)

  const value = mode === 'percent' ? percent : amount
  const whole = mode !== 'byLine' && allotment === 'whole'
  const parts = useMemo(
    () => (whole ? [] : billFromPlanParts(plan, mode, value, byLine, allotment === 'proportional' ? 'proportional' : 'in_order')),
    [plan, mode, value, byLine, allotment, whole],
  )
  const amounts = useMemo(() => (mode !== 'byLine' && allotment === 'whole' ? billFromPlanWhole(plan, mode, value) : []), [plan, mode, value, allotment])
  const invoiceDateParsed = parseAccountingDate(invoiceDate)
  const problem = billFromPlanProblem(plan, mode, value, byLine, whole ? amounts : parts) ?? (invoiceDateParsed ? null : 'The invoice date is not a date. Type it as MM/DD/YYYY, or press T for today.')
  const total = [...parts, ...amounts].reduce((sum, part) => sum + part.amount, 0)
  const partOf = (lineId: string) => parts.find((part) => part.planLineId === lineId)?.amount ?? 0

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !busy) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  async function create(): Promise<void> {
    if (problem || busy) return
    setBusy(true)
    setError('')
    try {
      const date = apiDate(invoiceDateParsed ? formatAccountingDate(invoiceDateParsed) : invoiceDate)
      const created = await createInvoice(clientId, { matterId: plan.matterId, invoiceDate: date, writeOff: 0, entryIds: [], ...(whole ? { planAmounts: amounts } : { planParts: parts }) })
      onCreated(created)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The invoice could not be made.')
      setBusy(false)
    }
  }

  return (
    <div className={`${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`} data-kr-element="bill-from-plan-backdrop">
      <section aria-labelledby="bill-from-plan-title" aria-modal="true" className={`${LAYOUT_STYLES.dialog} ${STYLES.dialog}`} data-kr-id="bill-from-plan-dialog" ref={setTourHost} role="dialog">
        <div className={LAYOUT_STYLES.titleRow}>
          <h2 className={STYLES.title} id="bill-from-plan-title">
            Bill from plan: {plan.title}
          </h2>
          {tour.button}
        </div>
        <p className={STYLES.muted}>
          Matter {plan.matterNumber} · fee {formatAccountingAmount(plan.totals.fee)} · billed {formatAccountingAmount(plan.totals.billed)} · left {formatAccountingAmount(plan.totals.remaining)}
        </p>

        {/* How much: percent or amount spread over the lines in order, or typed per line. */}
        <div className={LAYOUT_STYLES.modes} data-kr-element="bill-from-plan-modes" role="radiogroup" aria-label="How much to bill">
          {(
            [
              ['percent', 'Percent of plan fee'],
              ['amount', 'Amount'],
              ['byLine', 'By line'],
            ] as const
          ).map(([id, label]) => (
            <label className={STYLES.radio} key={id}>
              <input checked={mode === id} disabled={busy} name="bill-from-plan-mode" type="radio" onChange={() => setMode(id)} />
              {label}
            </label>
          ))}
        </div>
        <div className={LAYOUT_STYLES.inputs} data-kr-element="bill-from-plan-inputs">
          {mode === 'percent' ? (
            <>
              <label className={STYLES.label} htmlFor="bill-from-plan-percent">Percent</label>
              <input className={STYLES.field} disabled={busy} id="bill-from-plan-percent" inputMode="decimal" max={100} min={0} step="any" type="number" value={Number.isFinite(percent) ? percent : ''} onChange={(event) => setPercent(Number(event.target.value))} />
            </>
          ) : null}
          {mode === 'amount' ? (
            <>
              <span className={STYLES.label}>Amount</span>
              <U6CurrencyInput aria-label="Amount to bill" className={STYLES.field} disabled={busy} value={amount} onChange={(dollars) => setAmount(Math.max(0, dollars))} />
            </>
          ) : null}
          <label className={STYLES.label} htmlFor="bill-from-plan-date">Invoice date</label>
          {/* The one Billing date field (web patch 653). */}
          <span className={LAYOUT_STYLES.dateBox}><AccountingDatePicker className={STYLES.dateField} dataKrElement="bill-from-plan-date" disabled={busy} id="bill-from-plan-date" value={invoiceDate} onChange={setInvoiceDate} /></span>
        </div>
        {/* How the amount is divided (web patch 654): the plan's own way first. */}
        {mode !== 'byLine' ? (
          <div className={LAYOUT_STYLES.modes} data-kr-element="bill-from-plan-allotment" role="radiogroup" aria-label="Divide the amount">
            <span className={STYLES.label}>Divide</span>
            {(['whole', 'in_order', 'proportional'] as const).map((id) => (
              <label className={STYLES.radio} key={id}>
                <input checked={allotment === id} disabled={busy} name="bill-from-plan-allotment" type="radio" onChange={() => setAllotment(id)} />
                {BILLING_PLAN_ALLOTMENT_LABELS[id]}
              </label>
            ))}
          </div>
        ) : null}

        {/* Preview: what this invoice bills of each line. */}
        <div className={LAYOUT_STYLES.table} data-kr-element="bill-from-plan-preview">
          <span className={STYLES.headerCell}>Line</span>
          <span className={`${STYLES.headerCell} text-center`}>Fee</span>
          <span className={`${STYLES.headerCell} text-center`}>Left</span>
          <span className={`${STYLES.headerCell} text-center`}>This invoice</span>
          <span className={`${STYLES.headerCell} text-center`}>Left after</span>
          {plan.lines.map((line) => {
            const thisInvoice = partOf(line.id)
            return (
              <div className={LAYOUT_STYLES.row} data-kr-element="bill-from-plan-line" key={line.id}>
                <span className={`${STYLES.cell} truncate`} title={line.description}>
                  <span className={STYLES.strong}>{line.label}</span> · {line.description}
                </span>
                <span className={`${STYLES.cell} ${STYLES.amount}`}>{formatAccountingAmount(line.fee)}</span>
                <span className={`${STYLES.cell} ${STYLES.amount}`}>{formatAccountingAmount(line.remaining)}</span>
                <span className={`${STYLES.cell} ${STYLES.amount}`}>
                  {mode === 'byLine' ? (
                    <U6CurrencyInput aria-label={`Bill of ${line.label}`} className={STYLES.field} disabled={busy || line.remaining <= 0} value={byLine[line.id] ?? 0} onChange={(dollars) => setByLine((current) => ({ ...current, [line.id]: Math.max(0, dollars) }))} />
                  ) : (
                    <span className={thisInvoice ? STYLES.strong : ''}>{thisInvoice ? formatAccountingAmount(thisInvoice) : '—'}</span>
                  )}
                </span>
                <span className={`${STYLES.cell} ${STYLES.amount}`}>{formatAccountingAmount(Math.max(0, line.remaining - thisInvoice))}</span>
              </div>
            )
          })}
          <span className={STYLES.totalCell}>{whole ? 'This invoice bills toward the plan as a whole' : 'This invoice bills'}</span>
          <span />
          <span className={`${STYLES.totalCell} ${STYLES.amount}`}>{formatAccountingAmount(planRemaining(plan))}</span>
          <span className={`${STYLES.totalCell} ${STYLES.amount}`} data-kr-element="bill-from-plan-total">
            {formatAccountingAmount(total)}
          </span>
          <span className={`${STYLES.totalCell} ${STYLES.amount}`} data-kr-element="bill-from-plan-left-after">
            {formatAccountingAmount(Math.max(0, planRemaining(plan) - total))}
          </span>
        </div>
        <p className={STYLES.muted}>{whole ? 'The invoice shows the amount as one line toward the plan, with each phase and what is left on the plan. ' : ''}A draft invoice is made with these parts and opens in the Invoices tab. Add a discount as its Write Off, or other entries, then lock it. A payment can be posted only to a locked invoice.</p>

        {error ? <p className={STYLES.error} role="alert">{error}</p> : null}
        <footer className={LAYOUT_STYLES.footer} data-kr-element="bill-from-plan-footer">
          <span className={STYLES.problem}>{busy ? <RainbowBusySpinner busy hideWhenIdle={false} label="Making the invoice" size={16} /> : problem}</span>
          <div className={LAYOUT_STYLES.actions}>
            <button className={STYLES.cancelButton} disabled={busy} type="button" onClick={onClose}>
              Cancel
            </button>
            <button className={STYLES.confirmButton} data-kr-action="bill-from-plan-create" disabled={busy || Boolean(problem)} type="button" onClick={() => void create()}>
              Create draft invoice
            </button>
          </div>
        </footer>
        {tour.overlay}
      </section>
    </div>
  )
}
