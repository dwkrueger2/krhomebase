'use client'
// file: apps/web/features/timekeeping/components/TimeCardReportSummary.client.tsx
/**
 * The Report Summary printed after the time-card grid (Print report only; the old app had none). Left, two facts to a
 * line: whose card, the period, the card's status, approvals and when it was printed. Right: every hour column for the
 * period and the total. Under both, across the whole width: the lock and the problems, which can be long.
 *
 * It was one fact to a line, nine lines, until FB-0029 (web patch 618): the last one printed alone on page 2.
 *
 * The total adds every hour column (RH, OH, PTO, HOL, Sick, Unpaid, Other), the same hours as the grid's Total column
 * summed over the 14 days: a day's regular hours include any hours that later count as overtime.
 */

import type { TimeCardData } from '@krhomebase/contracts'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import { cardStateLabel, displayDateOnly, formatHours, formatTimeCardStamp, timeCardLockMessage } from '../timeCardRows'

const STYLES = {
  /* STYLES FOR TimeCardReportSummary */
  term: 'text-(color:--kr-theme-text-muted) text-[10px] font-[800] uppercase leading-[15px] tracking-[.04em]',
  detail: 'text-(color:--kr-theme-text) text-[12px] leading-[15px]',
  problem: 'text-(color:--kr-theme-danger)',
  hoursTable: 'border-collapse text-[12px] text-(color:--kr-theme-text)',
  hoursHead: 'bg-(--kr-theme-table-heading-dark) text-(color:--kr-theme-text-inverse) text-[10px] font-[800] uppercase tracking-[.04em] text-right',
  hoursCell: 'border border-(--kr-theme-line) text-right',
  totalCell: 'font-[800]',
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
  /* Short facts on the left, hours on the right, long facts under both (print page only, so no breakpoints) */
  body: 'gap-x-[10px] gap-y-[3px] grid grid-cols-[minmax(0,1fr)_auto] items-start',
  /* Two facts to a line */
  facts: 'm-0 gap-x-[8px] gap-y-[3px] grid grid-cols-[auto_minmax(0,1fr)_auto_auto]',
  /* One fact to a line, the whole width */
  longFacts: 'm-0 gap-x-[8px] gap-y-[3px] col-span-2 grid grid-cols-[auto_minmax(0,1fr)]',
  /* Each term and detail pair joins the facts grid directly */
  factRow: 'contents',
  detail: 'm-0',
  hoursHead: 'px-[6px] py-[4px]',
  hoursCell: 'px-[6px] py-[3px]',
} as const

/** One printed fact: its label and value, Brick Red when it names a problem. */
interface ReportFact {
  term: string
  detail: string
  isProblem?: boolean
}

/** A label and its value; the pair joins the facts grid it is drawn in. */
function FactRow({ fact }: { fact: ReportFact }) {
  return (
    <div className={LAYOUT_STYLES.factRow}>
      <dt className={STYLES.term}>{fact.term}</dt>
      <dd className={`${LAYOUT_STYLES.detail} ${STYLES.detail} ${fact.isProblem ? STYLES.problem : ''}`}>{fact.detail}</dd>
    </div>
  )
}

export interface TimeCardReportSummaryProps {
  card: TimeCardData
  /** The period's problems in one sentence (empty when none). */
  problemSummary: string
  /** When the report was printed (an ISO instant). */
  printedAt: string
}

/**
 * Renders the printed report summary.
 *
 * @returns A card with the status facts and the period's hour totals.
 */
export default function TimeCardReportSummary({ card, problemSummary, printedAt }: TimeCardReportSummaryProps) {
  const timezone = card.policy.timezone
  const { totals } = card
  const hours = [
    { label: 'RH', value: totals.regularHours },
    { label: 'OH', value: totals.overtimeHours },
    { label: 'PTO', value: totals.ptoHours },
    { label: 'HOL', value: totals.holidayHours },
    { label: 'Sick', value: totals.sickHours },
    { label: 'Unpaid', value: totals.unpaidHours },
    { label: 'Other', value: totals.otherHours },
  ]
  const totalHours = hours.reduce((sum, item) => sum + item.value, 0)
  // Read across, two to a line: who and which period on the left; approvals and the printed time on the right.
  const facts: ReportFact[] = [
    { term: 'Employee', detail: card.employee.name },
    { term: 'Employee approved', detail: formatTimeCardStamp(card.card?.employeeApprovedAt ?? null, timezone) || 'Not yet' },
    { term: 'Pay period', detail: `${displayDateOnly(card.period.start)} – ${displayDateOnly(card.period.end)} (Period ${card.period.number})` },
    { term: 'Manager approved', detail: formatTimeCardStamp(card.card?.managerApprovedAt ?? null, timezone) || 'Not yet' },
    { term: 'Time card', detail: cardStateLabel(card.card?.status) },
    { term: 'Printed', detail: formatTimeCardStamp(printedAt, timezone) },
    ...(card.period.payDate ? [{ term: 'Pay date', detail: displayDateOnly(card.period.payDate) }] : []),
  ]
  const longFacts: ReportFact[] = [
    { term: 'Changes', detail: timeCardLockMessage(card) ?? 'Open for changes.' },
    { term: 'Time entry problems', detail: problemSummary || 'None', isProblem: Boolean(problemSummary) },
  ]

  return (
    <KRModuleCard component="AttendanceReportSummary" krId="attendance-report-summary" title="Report Summary">
      {/* Summary body: facts and the hours table */}
      <div className={LAYOUT_STYLES.body}>
        {/* Status facts */}
        <dl className={LAYOUT_STYLES.facts}>
          {facts.map((fact) => <FactRow fact={fact} key={fact.term} />)}
        </dl>

        {/* Hour totals for the period */}
        <table className={STYLES.hoursTable}>
          <thead>
            <tr>
              {hours.map((item) => <th className={`${LAYOUT_STYLES.hoursHead} ${STYLES.hoursHead}`} key={item.label} scope="col">{item.label}</th>)}
              <th className={`${LAYOUT_STYLES.hoursHead} ${STYLES.hoursHead}`} scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              {hours.map((item) => <td className={`${LAYOUT_STYLES.hoursCell} ${STYLES.hoursCell}`} key={item.label}>{formatHours(item.value)}</td>)}
              <td className={`${LAYOUT_STYLES.hoursCell} ${STYLES.hoursCell} ${STYLES.totalCell}`}>{formatHours(totalHours)}</td>
            </tr>
          </tbody>
        </table>

        {/* The lock and the problems: long sentences, so they take the whole width */}
        <dl className={LAYOUT_STYLES.longFacts}>
          {longFacts.map((fact) => <FactRow fact={fact} key={fact.term} />)}
        </dl>
      </div>
    </KRModuleCard>
  )
}
