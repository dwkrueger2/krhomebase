// file: src/components/HistoryTab.tsx
/** History: every batch this tool saved, the entries of one batch, and deleting those that are on no invoice. */
import type { ToolHost } from '@krhomebase/tool-sdk/frame'
import { useCallback, useEffect, useState } from 'react'
import { deleteEntry, listBatches, readBatch, refusalWords, statusWords, timeAndFeesAddress, type Batch, type BatchEntry } from '../lib/homebase.ts'
import { entriesText } from '../lib/report.ts'
import { Button, Card, Dialog, Notice, TabLink } from './parts.tsx'

const LAYOUT_STYLES = {
  stack: 'gap-[6px] flex flex-col',
  row: 'gap-[6px] flex flex-wrap items-center',
  cell: 'px-[4px] py-[1px]',
} as const

const STYLES = {
  tableBox: 'overflow-x-auto rounded-[3px] border border-(--kr-theme-line)',
  table: 'w-full border-collapse text-[12px] leading-tight',
  head: 'bg-(--kr-theme-table-heading-dark) text-white text-left font-semibold',
  bodyRow: 'border-t border-(--kr-theme-line) even:bg-(--kr-theme-table-row-background-2)',
  number: 'text-right tabular-nums',
  muted: 'text-(color:--kr-theme-text-muted)',
  bad: 'text-(color:--kr-theme-danger)',
} as const

const money = (value: number) => value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default function HistoryTab({ host, environment, version }: { host: ToolHost; environment: string; version: number }) {
  const [batches, setBatches] = useState<Batch[] | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [problem, setProblem] = useState('')
  const [open, setOpen] = useState<{ batch: Batch; entries: BatchEntry[] } | null>(null)
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set())
  const [failures, setFailures] = useState<ReadonlyMap<string, string>>(new Map())
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const reply = await listBatches(host)
    if (!reply.ok) {
      setProblem(refusalWords(reply))
      return
    }
    setProblem('')
    setBatches(reply.data.batches)
    setHasMore(reply.data.hasMore)
  }, [host])
  // Read again whenever the wizard saved or deleted something.
  useEffect(() => void load(), [load, version])

  async function openBatch(id: string): Promise<void> {
    const reply = await readBatch(host, id)
    if (!reply.ok) {
      setProblem(refusalWords(reply))
      return
    }
    setProblem('')
    setOpen(reply.data)
    setChosen(new Set())
    setFailures(new Map())
  }

  async function deleteChosen(): Promise<void> {
    if (!open) return
    setAsking(false)
    setBusy(true)
    const kept = new Map<string, string>()
    for (const id of chosen) {
      const reply = await deleteEntry(host, open.batch.clientId, id)
      if (!reply.ok && reply.error.code !== 'VALIDATION_TIME_ENTRY_NOT_FOUND') kept.set(id, refusalWords(reply))
    }
    await openBatch(open.batch.id)
    setFailures(kept)
    await load()
    setBusy(false)
  }

  const deletable = open?.entries.filter((entry) => !entry.onInvoice) ?? []

  return (
    <div className={LAYOUT_STYLES.stack}>
      <Card title="Batches saved with this tool" marker="BulkBillingHistory" actions={<Button marker="bulk-billing-history-refresh" onClick={() => void load()}>Refresh</Button>}>
        {environment === 'sandbox' && <Notice tone="info">Practice batches stay here until you close or reload this page. sample-entries.json is a made-up batch that is always here.</Notice>}
        {problem && <Notice tone="error">{problem}</Notice>}
        {!batches && !problem && <span className={STYLES.muted}>Reading...</span>}
        {batches?.length === 0 && <span className={STYLES.muted}>Nothing has been saved with this tool yet.</span>}
        {Boolean(batches?.length) && (
          <div className={STYLES.tableBox}>
            <table className={STYLES.table}>
              <thead className={STYLES.head}>
                <tr>{['When', 'Who', 'Client', 'File', 'Saved', 'Still there', 'Deleted', 'On an invoice', ''].map((name) => <th key={name} className={LAYOUT_STYLES.cell} scope="col">{name}</th>)}</tr>
              </thead>
              <tbody>
                {batches!.map((batch) => (
                  <tr key={batch.id} className={STYLES.bodyRow} data-kr-element="bulk-billing-batch-row">
                    <td className={LAYOUT_STYLES.cell}>{new Date(batch.createdAt).toLocaleString()}</td>
                    <td className={LAYOUT_STYLES.cell}>{batch.createdBy}</td>
                    <td className={LAYOUT_STYLES.cell}>{batch.clientNumber} {batch.clientName}</td>
                    <td className={LAYOUT_STYLES.cell} title={`Fingerprint ${batch.fileSha256}`}>{batch.fileName}</td>
                    <td className={`${LAYOUT_STYLES.cell} ${STYLES.number}`}>{batch.savedCount} of {batch.rowCount}</td>
                    <td className={`${LAYOUT_STYLES.cell} ${STYLES.number}`}>{batch.remainingCount}</td>
                    <td className={`${LAYOUT_STYLES.cell} ${STYLES.number}`}>{batch.deletedCount}</td>
                    <td className={`${LAYOUT_STYLES.cell} ${STYLES.number}`}>{batch.onInvoiceCount}</td>
                    <td className={LAYOUT_STYLES.cell}>
                      <div className={LAYOUT_STYLES.row}>
                        <Button marker="bulk-billing-open-batch" disabled={busy} onClick={() => void openBatch(batch.id)}>Show entries</Button>
                        {environment !== 'sandbox' && <TabLink href={timeAndFeesAddress(host, batch.clientId)} marker="bulk-billing-batch-billing">Open Time & Fees</TabLink>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {hasMore && <span className={STYLES.muted}>Only the newest 100 batches are shown.</span>}
      </Card>

      {open && (
        <Card
          title={`${open.batch.fileName}: client ${open.batch.clientNumber} ${open.batch.clientName}`}
          marker="BulkBillingBatch"
          actions={
            <>
              {deletable.length > 0 && <Button disabled={busy} onClick={() => setChosen(new Set(deletable.map((entry) => entry.id)))}>Select all that can be deleted</Button>}
              <Button tone="danger" marker="bulk-billing-history-delete" disabled={busy || !chosen.size} onClick={() => setAsking(true)}>{busy ? 'Deleting...' : `Delete ${chosen.size}`}</Button>
              <Button disabled={busy} onClick={() => setOpen(null)}>Close</Button>
            </>
          }
        >
          {open.entries.length === 0 && <span className={STYLES.muted}>None of its entries exist any more.</span>}
          {open.entries.length > 0 && (
            <div className={STYLES.tableBox}>
              <table className={STYLES.table}>
                <thead className={STYLES.head}>
                  <tr>{['', '#', 'Code', 'Date', 'Matter', 'Staff', 'Description', 'Hours', 'Amount', 'Billing status', 'Note'].map((name) => <th key={name} className={LAYOUT_STYLES.cell} scope="col">{name}</th>)}</tr>
                </thead>
                <tbody>
                  {open.entries.map((entry) => (
                    <tr key={entry.id} className={STYLES.bodyRow} data-kr-element="bulk-billing-batch-entry-row">
                      <td className={LAYOUT_STYLES.cell}>
                        <input
                          type="checkbox"
                          aria-label={`Delete entry ${entry.rowNumber}`}
                          checked={chosen.has(entry.id)}
                          disabled={busy || entry.onInvoice}
                          onChange={() => setChosen((ids) => { const next = new Set(ids); if (!next.delete(entry.id)) next.add(entry.id); return next })}
                        />
                      </td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.number}`}>{entry.rowNumber}</td>
                      <td className={LAYOUT_STYLES.cell}>{entry.bcid}</td>
                      <td className={LAYOUT_STYLES.cell}>{entry.date}</td>
                      <td className={LAYOUT_STYLES.cell}>{entry.matterNumber}</td>
                      <td className={LAYOUT_STYLES.cell}>{entry.staff}</td>
                      <td className={LAYOUT_STYLES.cell}>{entry.description}</td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.number}`}>{entry.hours.toFixed(2)}</td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.number}`}>{money(entry.amount)}</td>
                      <td className={LAYOUT_STYLES.cell}>{statusWords(entry)}</td>
                      <td className={LAYOUT_STYLES.cell}>
                        {entry.onInvoice ? 'On an invoice: cannot be deleted. ' : ''}{entry.changed ? 'Changed in Billing. ' : ''}
                        {failures.has(entry.id) && <span className={STYLES.bad}>{failures.get(entry.id)}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {asking && open && (
        <Dialog
          title={`Delete ${entriesText(chosen.size)}?`}
          marker="bulk-billing-history-delete-dialog"
          onClose={() => setAsking(false)}
          actions={
            <>
              <Button onClick={() => setAsking(false)}>Cancel</Button>
              <Button tone="danger" marker="bulk-billing-history-delete-confirm" onClick={() => void deleteChosen()}>Delete entries</Button>
            </>
          }
        >
          <div>They are deleted from client {open.batch.clientNumber}'s billing{environment === 'sandbox' ? ' in the sandbox (nothing is really deleted)' : ''}. Deleted entries cannot be brought back.</div>
        </Dialog>
      )}
    </div>
  )
}
