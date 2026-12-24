// file: src/components/EntriesTable.tsx
/** The table of entries in the wizard: with tick boxes while validating, with the result of each while reviewing. An entry with a warning is a pale orange row (tool patch 15). */
import { includedInWords } from '../lib/format.ts'
import type { ReadyEntry } from '../lib/homebase.ts'
import { STATE_WORDS } from '../lib/report.ts'
import type { RowResult } from '../lib/run.ts'

const LAYOUT_STYLES = {
  cell: 'px-[4px] py-[1px]',
  key: 'mt-[3px]',
} as const

const STYLES = {
  tableBox: 'overflow-x-auto rounded-[3px] border border-(--kr-theme-line)',
  table: 'w-full border-collapse text-[12px] leading-tight',
  head: 'bg-(--kr-theme-table-heading-dark) text-white text-left font-semibold',
  bodyRow: 'border-t border-(--kr-theme-line) even:bg-(--kr-theme-table-row-background-2)',
  // Signal Orange mixed into the card surface; used in place of bodyRow, so no other background competes with it.
  warningRow: 'border-t border-(--kr-theme-line) bg-[color-mix(in_srgb,var(--kr-theme-orange)_14%,var(--kr-theme-card-surface))]',
  warningEdge: 'shadow-[inset_3px_0_0_var(--kr-theme-orange)]',
  check: 'ml-[3px] cursor-help font-semibold underline decoration-dotted',
  key: 'text-[11px] text-(color:--kr-theme-text-muted)',
  number: 'text-right tabular-nums',
  day: 'whitespace-nowrap',
  good: 'font-semibold text-(color:--kr-theme-success)',
  bad: 'font-semibold text-(color:--kr-theme-danger)',
  muted: 'text-(color:--kr-theme-text-muted)',
} as const

export const money = (value: number): string => value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

interface EntriesTableProps {
  entries: readonly ReadyEntry[]
  results: ReadonlyMap<number, RowResult>
  /** The warnings of each entry that has any, by row. */
  warnings: ReadonlyMap<number, readonly string[]>
  /** Given while validating: the ticked rows, and what a tick does. */
  choose?: { chosen: ReadonlySet<number>; onToggle: (row: number) => void }
  showResults: boolean
}

export default function EntriesTable({ entries, results, warnings, choose, showResults }: EntriesTableProps) {
  const names = [...(choose ? ['Inject'] : []), '#', ...(showResults ? ['Result'] : []), 'Date', 'Matter', 'Staff', 'Category', 'Description', 'Kind', 'Hours', 'Rate', 'Amount', 'Billing status']
  const anyWarning = entries.some((entry) => warnings.has(entry.row))
  return (
    <>
    <div className={STYLES.tableBox}>
      <table className={STYLES.table}>
        <thead className={STYLES.head}>
          <tr>{names.map((name) => <th key={name} className={LAYOUT_STYLES.cell} scope="col">{name}</th>)}</tr>
        </thead>
        <tbody>
          {entries.map((entry) => {
            const result = results.get(entry.row)
            const state = result?.state ?? 'waiting'
            const isSaved = state === 'saved' || state === 'already_saved'
            const warned = warnings.get(entry.row)
            const edge = warned ? STYLES.warningEdge : ''
            return (
              <tr key={entry.row} className={warned ? STYLES.warningRow : STYLES.bodyRow} data-kr-element="bulk-billing-entry-row">
                {choose && (
                  <td className={`${LAYOUT_STYLES.cell} ${edge}`}>
                    <input type="checkbox" aria-label={`Inject entry ${entry.row}`} checked={choose.chosen.has(entry.row)} disabled={isSaved || state === 'deleted'} onChange={() => choose.onToggle(entry.row)} />
                  </td>
                )}
                <td className={`${LAYOUT_STYLES.cell} ${STYLES.number} ${STYLES.day} ${choose ? '' : edge}`}>
                  {entry.row}
                  {warned && <span className={STYLES.check} title={warned.join('\n')} data-kr-element="bulk-billing-entry-check">Check</span>}
                </td>
                {showResults && (
                  <td className={`${LAYOUT_STYLES.cell} ${state === 'failed' ? STYLES.bad : isSaved ? STYLES.good : STYLES.muted}`}>
                    {STATE_WORDS[state]}{result?.bcid ? ` ${result.bcid}` : ''}{result && result.attempts > 1 ? ` (${result.attempts} tries)` : ''}
                    {result?.message && <div className={STYLES.bad}>{result.message}</div>}
                  </td>
                )}
                <td className={`${LAYOUT_STYLES.cell} ${STYLES.day}`}>{entry.date}</td>
                <td className={LAYOUT_STYLES.cell}>{entry.matterNumber}</td>
                <td className={LAYOUT_STYLES.cell} title={entry.staffLabel}>{entry.staffCode}</td>
                <td className={LAYOUT_STYLES.cell}>{entry.activityCategory}</td>
                <td className={LAYOUT_STYLES.cell}>{entry.description}</td>
                <td className={LAYOUT_STYLES.cell}>{entry.kind}{entry.includedIn ? ` (under ${includedInWords(entry.includedIn)})` : ''}</td>
                <td className={`${LAYOUT_STYLES.cell} ${STYLES.number}`}>{entry.hours.toFixed(2)}</td>
                <td className={`${LAYOUT_STYLES.cell} ${STYLES.number}`}>{money(entry.rate)}</td>
                <td className={`${LAYOUT_STYLES.cell} ${STYLES.number}`}>{money(entry.amount)}</td>
                <td className={LAYOUT_STYLES.cell}>{entry.billingStatus}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
    {anyWarning && <div className={`${LAYOUT_STYLES.key} ${STYLES.key}`}>Orange rows have a warning. You can still save them. Point at "Check" to read it.</div>}
    </>
  )
}
