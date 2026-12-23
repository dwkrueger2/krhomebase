// file: src/components/EntriesTable.tsx
/** The table of entries in the wizard: with tick boxes while validating, with the result of each while reviewing. */
import { includedInWords } from '../lib/format.ts'
import type { ReadyEntry } from '../lib/homebase.ts'
import { STATE_WORDS } from '../lib/report.ts'
import type { RowResult } from '../lib/run.ts'

const LAYOUT_STYLES = {
  cell: 'px-[4px] py-[1px]',
} as const

const STYLES = {
  tableBox: 'overflow-x-auto rounded-[3px] border border-(--kr-theme-line)',
  table: 'w-full border-collapse text-[12px] leading-tight',
  head: 'bg-(--kr-theme-table-heading-dark) text-white text-left font-semibold',
  bodyRow: 'border-t border-(--kr-theme-line) even:bg-(--kr-theme-table-row-background-2)',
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
  /** Given while validating: the ticked rows, and what a tick does. */
  choose?: { chosen: ReadonlySet<number>; onToggle: (row: number) => void }
  showResults: boolean
}

export default function EntriesTable({ entries, results, choose, showResults }: EntriesTableProps) {
  const names = [...(choose ? ['Inject'] : []), '#', ...(showResults ? ['Result'] : []), 'Date', 'Matter', 'Staff', 'Category', 'Description', 'Kind', 'Hours', 'Rate', 'Amount', 'Billing status']
  return (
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
            return (
              <tr key={entry.row} className={STYLES.bodyRow} data-kr-element="bulk-billing-entry-row">
                {choose && (
                  <td className={LAYOUT_STYLES.cell}>
                    <input type="checkbox" aria-label={`Inject entry ${entry.row}`} checked={choose.chosen.has(entry.row)} disabled={isSaved || state === 'deleted'} onChange={() => choose.onToggle(entry.row)} />
                  </td>
                )}
                <td className={`${LAYOUT_STYLES.cell} ${STYLES.number}`}>{entry.row}</td>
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
  )
}
