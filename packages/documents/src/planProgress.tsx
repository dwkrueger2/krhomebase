// file: packages/documents/src/planProgress.tsx
/**
 * Billing plan progress on a printed invoice (the requester's plan, approved Dec 4, 2026; repository patch 116).
 *
 * An invoice that bills part of a billing plan (a deposit on flat-fee work, or the rest of a phase once it is done)
 * prints, under its totals, one small table per plan: every line of the plan with its fee, what earlier invoices billed,
 * what this invoice bills and what is left after it, and the plan's totals. The client sees at a glance how much of the
 * engagement has been billed and how much is still to come. The invoice's own totals (amount, received, balance due)
 * are unchanged: this table explains them, it adds nothing to them.
 *
 * Pure (no hooks, no browser APIs), like every template here, so the API renders the same markup for the PDF.
 * `InvoicePlanProgressBlocks` returns a fragment: its label and table land as direct children of `PrintDocument`, so
 * each is its own pagination unit and the table may span pages with its header repeated.
 */

import { PrintTable } from './printDocument.tsx'
import { formatMoney } from './reportParts.tsx'
import type { InvoicePlanProgress, InvoicePlanProgressRow } from './types.ts'

const STYLES = {
  sectionLabel: 'text-[7.1pt] font-semibold uppercase tracking-[0.24em] whitespace-nowrap text-[var(--kr-print-camel)]',
  sectionRule: 'border-t-[0.8pt] border-[var(--kr-print-secondary-line)]',
  planTitle: 'text-[7.9pt] font-semibold text-[var(--kr-print-navy)]',
  tableHead: 'bg-[var(--kr-print-cream)]',
  th: 'px-[6pt] py-[5pt] text-left align-middle text-[6.4pt] font-semibold uppercase tracking-[0.14em] text-[var(--kr-print-navy)] border-b-[0.8pt] border-[var(--kr-print-camel)]',
  thRight:
    'px-[6pt] py-[5pt] text-right align-middle text-[6.4pt] font-semibold uppercase tracking-[0.14em] text-[var(--kr-print-navy)] border-b-[0.8pt] border-[var(--kr-print-camel)]',
  td: 'px-[6pt] py-[4.5pt] align-top text-[7.5pt] leading-[1.4] text-[var(--kr-print-text)] border-b-[0.8pt] border-[var(--kr-print-cream-line)]',
  tdLabel: 'font-semibold text-[var(--kr-print-navy)]',
  tdRight:
    'px-[6pt] py-[4.5pt] align-top text-right text-[7.5pt] leading-[1.4] tabular-nums text-[var(--kr-print-text)] border-b-[0.8pt] border-[var(--kr-print-cream-line)]',
  tdThis:
    'px-[6pt] py-[4.5pt] align-top text-right text-[7.5pt] leading-[1.4] font-semibold tabular-nums text-[var(--kr-print-navy)] border-b-[0.8pt] border-[var(--kr-print-cream-line)]',
  totalCell: 'px-[6pt] pt-[6pt] pb-[2pt] text-right text-[7.5pt] font-semibold tabular-nums text-[var(--kr-print-navy)]',
  totalLabel: 'px-[6pt] pt-[6pt] pb-[2pt] text-left text-[7.5pt] font-semibold text-[var(--kr-print-navy)]',
  note: 'text-[6.4pt] leading-[1.5] text-[var(--kr-print-secondary-text)]',
} as const

const LAYOUT_STYLES = {
  label: 'mt-[14pt] gap-[10pt] flex items-center',
  rule: 'flex-1',
  table: 'mt-[6pt]',
  note: 'mt-[4pt]',
} as const

/** One plan line: the work, its fee, billed before, this invoice, left after. */
function PlanProgressRow({ row }: { row: InvoicePlanProgressRow }) {
  return (
    <tr data-kr-element="invoice-plan-progress-row">
      <td className={STYLES.td}>
        <span className={STYLES.tdLabel}>{row.label}</span>
        {row.description ? `: ${row.description}` : ''}
      </td>
      <td className={STYLES.tdRight}>{formatMoney(row.fee)}</td>
      <td className={STYLES.tdRight}>{formatMoney(row.billedBefore)}</td>
      <td className={row.thisInvoice > 0 ? STYLES.tdThis : STYLES.tdRight}>{row.thisInvoice > 0 ? formatMoney(row.thisInvoice) : '—'}</td>
      <td className={STYLES.tdRight}>{formatMoney(row.remaining)}</td>
    </tr>
  )
}

/** One plan: its label row, then its table with the plan's totals. */
function PlanProgressBlock({ plan }: { plan: InvoicePlanProgress }) {
  const thisInvoice = plan.rows.reduce((sum, row) => sum + row.thisInvoice, 0)
  const billedBefore = plan.rows.reduce((sum, row) => sum + row.billedBefore, 0)
  return (
    <>
      <div className={LAYOUT_STYLES.label} data-kr-element="invoice-plan-progress-label">
        <span className={STYLES.sectionLabel}>Billing plan</span>
        <span className={STYLES.planTitle}>{plan.title}</span>
        <span className={`${LAYOUT_STYLES.rule} ${STYLES.sectionRule}`} />
      </div>
      <PrintTable className={LAYOUT_STYLES.table} data-kr-element="invoice-plan-progress-table">
        <colgroup>
          <col />
          <col style={{ width: '62pt' }} />
          <col style={{ width: '62pt' }} />
          <col style={{ width: '62pt' }} />
          <col style={{ width: '62pt' }} />
        </colgroup>
        <thead className={STYLES.tableHead}>
          <tr>
            <th className={STYLES.th} scope="col">
              Work
            </th>
            <th className={STYLES.thRight} scope="col">
              Fee
            </th>
            <th className={STYLES.thRight} scope="col">
              Billed before
            </th>
            <th className={STYLES.thRight} scope="col">
              This invoice
            </th>
            <th className={STYLES.thRight} scope="col">
              Not yet billed
            </th>
          </tr>
        </thead>
        <tbody>
          {plan.rows.map((row) => (
            <PlanProgressRow key={row.id} row={row} />
          ))}
          <tr data-kr-element="invoice-plan-progress-total">
            <td className={STYLES.totalLabel}>Plan total</td>
            <td className={STYLES.totalCell}>{formatMoney(plan.fee)}</td>
            <td className={STYLES.totalCell}>{formatMoney(billedBefore)}</td>
            <td className={STYLES.totalCell}>{formatMoney(thisInvoice)}</td>
            <td className={STYLES.totalCell}>{formatMoney(plan.notYetBilled)}</td>
          </tr>
        </tbody>
      </PrintTable>
      <p className={`${LAYOUT_STYLES.note} ${STYLES.note}`} data-kr-element="invoice-plan-progress-note">
        Billed to date {formatMoney(plan.billedToDate)} of {formatMoney(plan.fee)}. The amount not yet billed will be invoiced as
        the work is completed; it is not part of the balance due.
      </p>
    </>
  )
}

/**
 * The progress of each billing plan the invoice bills part of, or nothing when it bills none.
 *
 * @param plans The invoice's `planProgress`.
 */
export function InvoicePlanProgressBlocks({ plans }: { plans: readonly InvoicePlanProgress[] | undefined }) {
  if (!plans?.length) return null
  return (
    <>
      {plans.map((plan) => (
        <PlanProgressBlock key={plan.planId} plan={plan} />
      ))}
    </>
  )
}
