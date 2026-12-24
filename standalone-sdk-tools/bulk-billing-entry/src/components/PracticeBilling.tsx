// file: src/components/PracticeBilling.tsx
/** The sandbox's stand-in for a client's Time & Fees: what Billing would show, with the practice entries marked. */
import type { ToolHost } from '@krhomebase/tool-sdk/frame'
import { useEffect, useState } from 'react'
import { dayKey, readClient, refusalWords, statusWords, type ClientRecord } from '../lib/homebase.ts'
import { Button, Dialog, Notice } from './parts.tsx'

const LAYOUT_STYLES = {
  cell: 'px-[4px] py-[1px]',
} as const

const STYLES = {
  tableBox: 'min-h-0 grow overflow-auto rounded-[3px] border border-(--kr-theme-line)',
  table: 'w-full border-collapse text-[12px] leading-tight',
  head: 'bg-(--kr-theme-table-heading-dark) text-white text-left font-semibold',
  bodyRow: 'border-t border-(--kr-theme-line) even:bg-(--kr-theme-table-row-background-2)',
  number: 'text-right tabular-nums',
  mine: 'font-semibold text-(color:--kr-theme-success)',
  muted: 'text-(color:--kr-theme-text-muted)',
} as const

/** An entry this tool saved has an id that starts so. */
const SAVED_BY_TOOL = 'time_t'

export default function PracticeBilling({ host, clientId, onClose }: { host: ToolHost; clientId: string; onClose: () => void }) {
  const [record, setRecord] = useState<ClientRecord | null>(null)
  const [problem, setProblem] = useState('')

  useEffect(() => {
    let live = true
    void readClient(host, clientId).then((reply) => {
      if (!live) return
      if (reply.ok) setRecord(reply.data)
      else setProblem(refusalWords(reply))
    })
    return () => {
      live = false
    }
  }, [host, clientId])

  const entries = [...(record?.timeEntries ?? [])].sort((a, b) => dayKey(a.date).localeCompare(dayKey(b.date)))

  return (
    <Dialog
      title={record ? `Practice Time & Fees: client ${record.client.clientNumber} ${record.client.displayName}` : 'Practice Time & Fees'}
      marker="bulk-billing-practice-billing"
      wide
      onClose={onClose}
      actions={<Button tone="primary" onClick={onClose}>Close</Button>}
    >
      <Notice tone="info">In real KR Homebase this opens the client's Time & Fees in a new tab. Here it shows the made-up client's entries, with the ones you saved marked.</Notice>
      {problem && <Notice tone="error">{problem}</Notice>}
      <div className={STYLES.tableBox}>
        <table className={STYLES.table}>
          <thead className={STYLES.head}>
            <tr>{['Saved by', 'Date', 'Matter', 'Staff', 'Description', 'Hours', 'Amount', 'Billing status'].map((name) => <th key={name} className={LAYOUT_STYLES.cell} scope="col">{name}</th>)}</tr>
          </thead>
          <tbody>
            {entries.map((entry) => {
              const mine = entry.id.startsWith(SAVED_BY_TOOL)
              return (
                <tr key={entry.id} className={STYLES.bodyRow} data-kr-element="bulk-billing-practice-row">
                  <td className={`${LAYOUT_STYLES.cell} ${mine ? STYLES.mine : STYLES.muted}`}>{mine ? 'You, just now' : 'Already there'}</td>
                  <td className={LAYOUT_STYLES.cell}>{dayKey(entry.date)}</td>
                  <td className={LAYOUT_STYLES.cell}>{entry.matterNumber}</td>
                  <td className={LAYOUT_STYLES.cell}>{record?.staffOptions.find((item) => item.id === entry.staffId)?.label ?? ''}</td>
                  <td className={LAYOUT_STYLES.cell}>{entry.description}</td>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.number}`}>{entry.hours.toFixed(2)}</td>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.number}`}>{entry.amount.toFixed(2)}</td>
                  <td className={LAYOUT_STYLES.cell}>{statusWords(entry)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Dialog>
  )
}
