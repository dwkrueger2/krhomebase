// file: packages/documents/src/planInvoice.tsx
/**
 * The Billing Plan invoice's own parts (repository patch 118; the requester, Dec 4, 2026: "Create separate printed and
 * emailed invoice patterns for Billing Plan invoices").
 *
 * An invoice that bills a billing plan (an amount toward the plan as a whole, the default; or parts of its phases)
 * prints these in place of the itemized details and the plan progress table:
 *  1. `PlanInvoiceIntro`: the opening sentences, in the requester's words (`PLAN_INVOICE_INTRO`).
 *  2. `PlanInvoiceBlocks`: for each plan, a label row and one table: its phases with their fees (and what this invoice
 *     bills of each, when it bills by phase), then the engagement total, billed on earlier invoices, this invoice, and
 *     what remains on the plan after it.
 *  3. `PlanInvoiceNote`: the closing note under the totals (the remaining amount is not part of the balance due).
 * The invoice's other lines (work that is not on the plan) are itemized by the invoice as "Other services"; its totals
 * are unchanged: these parts explain them and add nothing.
 *
 * Pure (no hooks, no browser APIs), like every template here, so the API renders the same markup for the PDF. The
 * blocks return fragments: each label and table lands as a direct child of `PrintDocument`, its own pagination unit.
*
 * Flat Fee Work (docs/26 stage A2): a phase that carries `includedWork` is followed by its work (`includedWork.tsx`).
 */

import { Fragment } from 'react'
import { IncludedWorkRows } from './includedWork.tsx'
import { PrintTable } from './printDocument.tsx'
import { formatMoney } from './reportParts.tsx'
import type { InvoicePlanSection, InvoicePlanSummary } from './types.ts'

const STYLES = {
  intro: 'text-[8.2pt] leading-[1.5] text-[var(--kr-print-text)]',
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
  sumLabel: 'px-[6pt] pt-[4pt] pb-[1pt] text-right text-[7.5pt] text-[var(--kr-print-text)]',
  sumValue: 'px-[6pt] pt-[4pt] pb-[1pt] text-right text-[7.5pt] tabular-nums text-[var(--kr-print-text)]',
  sumStrongLabel: 'px-[6pt] pt-[4pt] pb-[1pt] text-right text-[7.5pt] font-semibold text-[var(--kr-print-navy)]',
  sumStrongValue: 'px-[6pt] pt-[4pt] pb-[1pt] text-right text-[7.5pt] font-semibold tabular-nums text-[var(--kr-print-navy)]',
  note: 'text-[6.8pt] leading-[1.5] text-[var(--kr-print-secondary-text)]',
} as const

const LAYOUT_STYLES = {
  intro: 'mt-[12pt]',
  label: 'mt-[14pt] gap-[10pt] flex items-center',
  rule: 'flex-1',
  table: 'mt-[6pt]',
  note: 'mt-[8pt]',
} as const

/** 1. The opening sentences of a plan invoice. */
export function PlanInvoiceIntro({ section }: { section: InvoicePlanSection | undefined }) {
  if (!section) return null
  return (
    <p className={`${LAYOUT_STYLES.intro} ${STYLES.intro}`} data-kr-element="plan-invoice-intro">
      {section.intro}
    </p>
  )
}

/** One summary row under a plan's phases (label right-aligned across the phase columns). */
function SummaryRow({ label, value, span, strong, marker }: { label: string; value: number; span: number; strong?: boolean; marker: string }) {
  return (
    <tr data-kr-element={marker}>
      <td className={strong ? STYLES.sumStrongLabel : STYLES.sumLabel} colSpan={span}>
        {label}
      </td>
      <td className={strong ? STYLES.sumStrongValue : STYLES.sumValue}>{formatMoney(value)}</td>
    </tr>
  )
}

/** One plan: its label row, then its phases and figures. */
function PlanInvoiceBlock({ plan }: { plan: InvoicePlanSummary }) {
  const columns = plan.byPhase ? 3 : 2
  return (
    <>
      <div className={LAYOUT_STYLES.label} data-kr-element="plan-invoice-label">
        <span className={STYLES.sectionLabel}>Billing plan</span>
        <span className={STYLES.planTitle}>{plan.title}</span>
        <span className={`${LAYOUT_STYLES.rule} ${STYLES.sectionRule}`} />
      </div>
      <PrintTable className={LAYOUT_STYLES.table} data-kr-element="plan-invoice-table">
        <colgroup>
          <col />
          <col style={{ width: '70pt' }} />
          {plan.byPhase ? <col style={{ width: '70pt' }} /> : null}
        </colgroup>
        <thead className={STYLES.tableHead}>
          <tr>
            <th className={STYLES.th} scope="col">
              Phase
            </th>
            <th className={STYLES.thRight} scope="col">
              Fee
            </th>
            {plan.byPhase ? (
              <th className={STYLES.thRight} scope="col">
                This invoice
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {plan.phases.map((phase) => (
            <Fragment key={phase.id}>
              <tr data-kr-element="plan-invoice-phase">
                <td className={STYLES.td}>
                  <span className={STYLES.tdLabel}>{phase.label}</span>
                  {phase.description ? `: ${phase.description}` : ''}
                </td>
                <td className={STYLES.tdRight}>{formatMoney(phase.fee)}</td>
                {plan.byPhase ? (
                  <td className={phase.thisInvoice > 0 ? STYLES.tdThis : STYLES.tdRight}>{phase.thisInvoice > 0 ? formatMoney(phase.thisInvoice) : '—'}</td>
                ) : null}
              </tr>
              {/* Flat Fee Work (docs/26 stage A2): the work included in this phase's fee, when the client is shown it. */}
              <IncludedWorkRows layout="span" span={columns} work={phase.includedWork} />
            </Fragment>
          ))}
          <SummaryRow label="Engagement total" marker="plan-invoice-fee" span={columns - 1} value={plan.fee} />
          <SummaryRow label="Billed on earlier invoices" marker="plan-invoice-billed-before" span={columns - 1} value={plan.billedBefore} />
          <SummaryRow label="This invoice" marker="plan-invoice-this" span={columns - 1} strong value={plan.thisInvoice} />
          <SummaryRow label="Remaining on the plan after this invoice" marker="plan-invoice-remaining" span={columns - 1} value={plan.remainingAfter} />
        </tbody>
      </PrintTable>
    </>
  )
}

/** 2. Each plan the invoice bills. */
export function PlanInvoiceBlocks({ section }: { section: InvoicePlanSection | undefined }) {
  if (!section) return null
  return (
    <>
      {section.plans.map((plan) => (
        <PlanInvoiceBlock key={plan.planId} plan={plan} />
      ))}
    </>
  )
}

/** 3. The closing note under the totals. */
export function PlanInvoiceNote({ section }: { section: InvoicePlanSection | undefined }) {
  if (!section) return null
  return (
    <p className={`${LAYOUT_STYLES.note} ${STYLES.note}`} data-kr-element="plan-invoice-note">
      {section.note}
    </p>
  )
}
