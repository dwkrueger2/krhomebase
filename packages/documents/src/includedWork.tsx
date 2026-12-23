// file: packages/documents/src/includedWork.tsx
/**
 * Flat Fee Work on the printed invoice (docs/26_Flat_Fee_Work_Plan.md, stage A2; the requester, Dec 21, 2026): the
 * rows printed under a flat-fee line, or under a billing plan's phase, when the client is shown the work included in
 * the fee (`InvoiceReportLine.includedWork`, `InvoicePlanPhase.includedWork`, built by `invoiceData.ts`).
 *
 *  - Total hours: one row, "Work included in this fee: 12.4 hours."
 *  - Work detail: one row for each piece of work (date, staff, description and its hours; never a rate or an amount),
 *    then the same row with "Included in the flat fee; no additional charge."
 *  - An expense the fee covers (docs/26 stage A5) prints its cost in place of hours ("Recording fee — $45.00 cost"),
 *    and the summary adds "Costs included: $45.00."
 *
 * Two shapes, one look: `columns` fills the itemized table's Date, Staff and Description columns (both invoice
 * options); `span` puts each row in one cell across a plan table. Pure (no hooks, no browser APIs), so the API renders
 * the same rows for the PDF. Each row is a `<tr>` of the table it sits in, so pagination keeps it whole.
 */

import { formatMoney } from './format.ts'
import type { InvoiceIncludedWork, InvoiceIncludedWorkRow } from './types.ts'

const STYLES = {
  workCell: 'px-[6pt] py-[1.5pt] align-top text-[7.1pt] leading-[1.35] text-[var(--kr-print-secondary-text)]',
  workText: 'text-[7.1pt] leading-[1.35] text-[var(--kr-print-secondary-text)]',
  summaryCell:
    'px-[6pt] pt-[1.5pt] pb-[4pt] align-top text-[7.1pt] leading-[1.35] italic text-[var(--kr-print-navy)] border-b-[0.8pt] border-[var(--kr-print-cream-line)]',
} as const

const LAYOUT_STYLES = {
  indent: 'pl-[14pt]',
} as const

/** "1.50 hrs", as the Time lines print their hours. */
function hoursText(hours: number): string {
  return `${hours.toFixed(2)} hrs`
}

/** "2.50 hrs" for work; "$45.00 cost" for an included expense (stage A5). */
function measureText(row: InvoiceIncludedWorkRow): string {
  return row.cost !== undefined ? `${formatMoney(row.cost)} cost` : hoursText(row.hours)
}

/** The summary row's words: the hours, and in the detail view the note. */
function summaryText(work: InvoiceIncludedWork): string {
  return work.view === 'detail' ? `${work.summary} ${work.note}` : work.summary
}

export interface IncludedWorkRowsProps {
  work: InvoiceIncludedWork | undefined
  /** `columns`: the itemized table (Date, Staff, Description, Rate, Amount). `span`: one cell across `span` columns. */
  layout: 'columns' | 'span'
  /** The number of columns of the table. */
  span: number
}

/** The included work under one flat fee, or nothing when the client is not shown it. */
export function IncludedWorkRows({ work, layout, span }: IncludedWorkRowsProps) {
  if (!work) return null
  return (
    <>
      {work.rows.map((row) =>
        layout === 'columns' ? (
          <tr data-kr-element="invoice-included-work-row" key={row.id}>
            <td className={STYLES.workCell}>{row.date}</td>
            <td className={STYLES.workCell}>{row.staff ?? ''}</td>
            <td className={`${LAYOUT_STYLES.indent} ${STYLES.workCell}`} colSpan={span - 2}>
              {row.description} — {measureText(row)}
            </td>
          </tr>
        ) : (
          <tr data-kr-element="invoice-included-work-row" key={row.id}>
            <td className={`${LAYOUT_STYLES.indent} ${STYLES.workCell}`} colSpan={span}>
              <span className={STYLES.workText}>
                {row.date}
                {row.staff ? ` · ${row.staff}` : ''} · {row.description} — {measureText(row)}
              </span>
            </td>
          </tr>
        ),
      )}
      <tr data-kr-element="invoice-included-work-summary" data-kr-included-view={work.view}>
        {layout === 'columns' ? <td className={STYLES.summaryCell} colSpan={2} /> : null}
        <td className={`${LAYOUT_STYLES.indent} ${STYLES.summaryCell}`} colSpan={layout === 'columns' ? span - 2 : span}>
          {summaryText(work)}
        </td>
      </tr>
    </>
  )
}

