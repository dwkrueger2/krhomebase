'use client'
// file: apps/web/features/billing/components/InvoicePlanPartRows.client.tsx
/**
 * Billing plans (the requester, Dec 4, 2026; web patch 651): the parts of plan lines an invoice bills, drawn as rows
 * inside the invoice editor's entry list (the same grid and row look as its time and fee rows).
 *
 * Each row names the plan line ("Phase I - Exhibit A: Estate plan") with the line's fee and what is left after this
 * invoice. While the invoice is a draft the amount may be changed (never more than what is left of the line before
 * this invoice) and the part removed (the wastebasket gives the amount back to the plan). A locked invoice, or a billing
 * reader, sees the rows only. The parent owns the parts and saves them with the invoice.
 *
 * Plan invoices (web patch 654; the requester, Dec 4, 2026): `InvoicePlanAmountRows` draws an amount toward a plan as
 * a whole ("Billing plan: Estate planning engagement · toward the plan as a whole"), in the same row look. Its amount
 * may change while the invoice is a draft (never more than the plan had left before this invoice) and the wastebasket
 * takes it off. The parent owns the amounts and saves them as `planAmounts`.
 */

import type { BillingInvoicePlanAmount, BillingInvoicePlanPart } from '@krhomebase/contracts'
import U6CurrencyInput from '@/components/ui/U6CurrencyInput.client'
import { formatAccountingAmount } from '../formatAccountingAmount'

const STYLES = {
  row: 'border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-table-row-background,#eaf4e7)] text-[9pt]',
  cell: 'p-[1px] leading-tight',
  label: 'font-semibold text-[var(--kr-theme-text,#243142)]',
  meta: 'text-[8.5pt] text-[var(--kr-theme-text-muted,#526172)]',
  chip: 'px-1 rounded-[2px] border border-[var(--kr-theme-brand-primary,#21394f)] text-[8pt] font-semibold text-[var(--kr-theme-brand-primary,#21394f)]',
  trashButton: 'p-[1px] text-[12pt] text-red-700 disabled:opacity-40',
  amount: 'px-1 py-[2px] w-full rounded-[3px] border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) text-right text-[9pt] tabular-nums',
  amountOver: 'px-1 py-[2px] w-full rounded-[3px] border border-red-600 bg-red-50 text-right text-[9pt] tabular-nums text-red-800',
} as const

const LAYOUT_STYLES = {
  // Same columns as the editor's entry rows: action, date, description, time, amount.
  grid: 'grid grid-cols-[34px_94px_minmax(250px,1fr)_100px_110px] items-center',
  right: 'p-[1px] text-right',
  description: 'gap-x-[3px] flex flex-wrap items-baseline',
} as const

/** The most this invoice may bill of a line: what earlier invoices left of it. */
export function planPartMaximum(part: Pick<BillingInvoicePlanPart, 'fee' | 'billedBefore'>): number {
  return Math.max(0, Math.round((part.fee - part.billedBefore) * 100) / 100)
}

/** True when a part bills nothing or more than is left of its line (the save waits until it is fixed). */
export function planPartProblem(part: Pick<BillingInvoicePlanPart, 'fee' | 'billedBefore' | 'amount'>): boolean {
  return !(part.amount > 0) || part.amount > planPartMaximum(part) + 0.0001
}

export interface InvoicePlanPartRowsProps {
  parts: readonly BillingInvoicePlanPart[]
  /** Amounts and the wastebasket may change (a draft, and the person writes billing). */
  editable: boolean
  /** Shows the wastebasket column (writers; a reader sees an empty one, as on the entry rows). */
  showActions: boolean
  onChange: (planLineId: string, amount: number) => void
  onRemove: (planLineId: string) => void
}

/** The plan part rows of an invoice; nothing when it bills no plan. */
export default function InvoicePlanPartRows({ parts, editable, showActions, onChange, onRemove }: InvoicePlanPartRowsProps) {
  if (!parts.length) return null
  return (
    <>
      {parts.map((part) => {
        const maximum = planPartMaximum(part)
        const over = planPartProblem(part)
        const left = Math.max(0, Math.round((maximum - part.amount) * 100) / 100)
        return (
          <div className={`${LAYOUT_STYLES.grid} ${STYLES.row}`} data-kr-element="invoice-plan-part-row" data-kr-plan-line-id={part.planLineId} key={part.planLineId} title={`${part.planTitle} · ${part.label}`}>
            {showActions ? (
              <button aria-label={`Remove ${part.label} from this invoice`} className={STYLES.trashButton} disabled={!editable} title="Take this part off the invoice (the amount goes back to the plan)" type="button" onClick={() => onRemove(part.planLineId)}>
                🗑️
              </button>
            ) : (
              <span />
            )}
            <span className={STYLES.cell}>{part.date}</span>
            <span className={`${STYLES.cell} ${LAYOUT_STYLES.description}`}>
              <span className={STYLES.label}>{part.label}:</span>
              <span className="truncate">{part.description}</span>
              <span className={STYLES.meta}>
                · fee {formatAccountingAmount(part.fee)} · billed before {formatAccountingAmount(part.billedBefore)} · left after {formatAccountingAmount(left)}
              </span>
            </span>
            <span className={LAYOUT_STYLES.right}>
              <span className={STYLES.chip} title={`Part of the billing plan "${part.planTitle}"; see the Billing Plans tab.`}>
                Plan
              </span>
            </span>
            {editable ? (
              <U6CurrencyInput
                aria-label={`Amount of ${part.label} on this invoice`}
                className={over ? STYLES.amountOver : STYLES.amount}
                data-kr-element="invoice-plan-part-amount"
                title={over ? `Enter more than $0 and at most ${formatAccountingAmount(maximum)} (what is left of this line).` : `At most ${formatAccountingAmount(maximum)}`}
                value={part.amount}
                onChange={(dollars) => onChange(part.planLineId, Math.max(0, dollars))}
              />
            ) : (
              <span className={`${LAYOUT_STYLES.right} font-semibold tabular-nums`}>{formatAccountingAmount(part.amount)}</span>
            )}
          </div>
        )
      })}
    </>
  )
}


/** An amount toward a plan as a whole, with the most this invoice may bill of the plan (worked out when it opened). */
export type EditorPlanAmount = BillingInvoicePlanAmount & { maximum: number }

/** The editor's copy of an invoice's whole-plan amounts: each may grow back to what the plan had left before it. */
export function editorPlanAmounts(amounts: readonly BillingInvoicePlanAmount[] | undefined): EditorPlanAmount[] {
  return (amounts ?? []).map((item) => ({ ...item, maximum: Math.max(0, Math.round((item.remainingAfter + item.amount) * 100) / 100) }))
}

/** True when an amount bills nothing or more than the plan had left (the save waits until it is fixed). */
export function planAmountProblem(item: Pick<EditorPlanAmount, 'amount' | 'maximum'>): boolean {
  return !(item.amount > 0) || item.amount > item.maximum + 0.0001
}

export interface InvoicePlanAmountRowsProps {
  amounts: readonly EditorPlanAmount[]
  /** Invoice date, shown in the date column. */
  date: string
  editable: boolean
  showActions: boolean
  onChange: (planId: string, amount: number) => void
  onRemove: (planId: string) => void
}

/** The whole-plan rows of an invoice; nothing when it bills no plan as a whole. */
export function InvoicePlanAmountRows({ amounts, date, editable, showActions, onChange, onRemove }: InvoicePlanAmountRowsProps) {
  if (!amounts.length) return null
  return (
    <>
      {amounts.map((item) => {
        const over = planAmountProblem(item)
        const left = Math.max(0, Math.round((item.maximum - item.amount) * 100) / 100)
        return (
          <div className={`${LAYOUT_STYLES.grid} ${STYLES.row}`} data-kr-element="invoice-plan-amount-row" data-kr-plan-id={item.planId} key={item.planId} title={`${item.planTitle} · toward the plan as a whole`}>
            {showActions ? (
              <button aria-label={`Remove the amount toward ${item.planTitle} from this invoice`} className={STYLES.trashButton} disabled={!editable} title="Take this amount off the invoice (it goes back to the plan)" type="button" onClick={() => onRemove(item.planId)}>
                🗑️
              </button>
            ) : (
              <span />
            )}
            <span className={STYLES.cell}>{date}</span>
            <span className={`${STYLES.cell} ${LAYOUT_STYLES.description}`}>
              <span className={STYLES.label}>Billing plan: {item.planTitle}</span>
              <span className={STYLES.meta}>
                · toward the plan as a whole · fee {formatAccountingAmount(item.fee)} · billed before {formatAccountingAmount(item.billedBefore)} · left after {formatAccountingAmount(left)}
              </span>
            </span>
            <span className={LAYOUT_STYLES.right}>
              <span className={STYLES.chip} title={`The billing plan "${item.planTitle}"; see the Billing Plans tab.`}>
                Plan
              </span>
            </span>
            {editable ? (
              <U6CurrencyInput
                aria-label={`Amount toward ${item.planTitle} on this invoice`}
                className={over ? STYLES.amountOver : STYLES.amount}
                data-kr-element="invoice-plan-amount"
                title={over ? `Enter more than $0 and at most ${formatAccountingAmount(item.maximum)} (what the plan has left).` : `At most ${formatAccountingAmount(item.maximum)}`}
                value={item.amount}
                onChange={(dollars) => onChange(item.planId, Math.max(0, dollars))}
              />
            ) : (
              <span className={`${LAYOUT_STYLES.right} font-semibold tabular-nums`}>{formatAccountingAmount(item.amount)}</span>
            )}
          </div>
        )
      })}
    </>
  )
}
