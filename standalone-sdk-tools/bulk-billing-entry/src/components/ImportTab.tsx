// file: src/components/ImportTab.tsx
/**
 * Import: choose a JSON file, check it, look it over, save the entries, and see what became of each.
 *
 * Stages: (1) the file is read in this page and checked (`format.ts`); (2) the client's record is read and every entry
 * is matched to it (`homebase.ts`); (3) the same file used before is found by its fingerprint, and its batch can be
 * continued; (4) after the warning, the chosen entries are saved one at a time (`run.ts`); (5) failed ones can be tried
 * again, saved ones deleted, and a report kept. The file itself never leaves this page.
 */
import type { ToolHost } from '@krhomebase/tool-sdk/frame'
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { MAX_FILE_BYTES, parseFile, sha256Hex, todayText, type Finding } from '../lib/format.ts'
import { deleteEntry, listBatches, loadClient, matchToClient, readBatch, refusalWords, timeAndFeesAddress, type Batch, type ClientRecord, type ReadyEntry } from '../lib/homebase.ts'
import { checkReport, download, entriesText, resultsReport, STATE_WORDS } from '../lib/report.ts'
import { saveEntries, type BatchFacts, type RowResult } from '../lib/run.ts'
import { Button, Card, Dialog, Notice, TabLink } from './parts.tsx'

const LAYOUT_STYLES = {
  stack: 'gap-[6px] flex flex-col',
  row: 'gap-[6px] flex flex-wrap items-center',
  list: 'm-0 pl-[18px]',
  cell: 'px-[4px] py-[1px]',
  check: 'gap-[4px] flex items-start',
} as const

const STYLES = {
  tableBox: 'overflow-x-auto rounded-[3px] border border-(--kr-theme-line)',
  table: 'w-full border-collapse text-[12px] leading-tight',
  head: 'bg-(--kr-theme-table-heading-dark) text-white text-left font-semibold',
  bodyRow: 'border-t border-(--kr-theme-line) even:bg-(--kr-theme-table-row-background-2)',
  number: 'text-right tabular-nums',
  good: 'font-semibold text-(color:--kr-theme-success)',
  bad: 'font-semibold text-(color:--kr-theme-danger)',
  warn: 'text-(color:--kr-theme-orange)',
  muted: 'text-(color:--kr-theme-text-muted)',
  findings: 'max-h-[180px] overflow-y-auto rounded-[3px] border border-(--kr-theme-line) text-[12px]',
} as const

interface Loaded {
  fileName: string
  sha256: string
  record: ClientRecord
  ready: (ReadyEntry | null)[]
  findings: Finding[]
  earlier: Batch[]
}

const money = (value: number) => value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default function ImportTab({ host, environment, onDirty, onSaved }: { host: ToolHost; environment: string; onDirty: (dirty: boolean) => void; onSaved: () => void }) {
  const [busy, setBusy] = useState('')
  const [problem, setProblem] = useState('')
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set())
  const [results, setResults] = useState<ReadonlyMap<number, RowResult>>(new Map())
  const [batch, setBatch] = useState<BatchFacts | null>(null)
  const [asking, setAsking] = useState<'save' | 'delete' | 'close' | null>(null)
  const [understood, setUnderstood] = useState(false)
  const [running, setRunning] = useState(false)
  const [note, setNote] = useState('')
  const stop = useRef(false)
  const reading = useRef(0)

  const entries = useMemo(() => (loaded?.ready ?? []).filter((entry): entry is ReadyEntry => entry !== null), [loaded])
  const stateOf = (row: number) => results.get(row)?.state ?? 'waiting'
  const isSaved = (row: number) => stateOf(row) === 'saved' || stateOf(row) === 'already_saved'
  const toSend = entries.filter((entry) => chosen.has(entry.row) && (stateOf(entry.row) === 'waiting' || stateOf(entry.row) === 'failed'))
  const failed = entries.filter((entry) => stateOf(entry.row) === 'failed')
  const saved = entries.filter((entry) => isSaved(entry.row))
  const errors = loaded?.findings.filter((item) => item.level === 'error') ?? []
  const warnings = loaded?.findings.filter((item) => item.level === 'warning') ?? []
  const total = toSend.reduce((sum, entry) => sum + Math.round(entry.amount * 100), 0) / 100

  // KR Homebase warns before leaving while entries are loaded and not sent, or are being sent.
  const dirty = running || toSend.length > 0
  useEffect(() => onDirty(dirty), [dirty, onDirty])

  function clear(): void {
    reading.current += 1
    setLoaded(null)
    setChosen(new Set())
    setResults(new Map())
    setBatch(null)
    setProblem('')
    setNote('')
    setUnderstood(false)
  }

  /** Reads and checks a file. A file chosen later wins over one still being read. */
  async function readFile(file: File): Promise<void> {
    clear()
    const mine = reading.current
    setBusy('Checking the file...')
    const outcome = await checkFile(file)
    if (mine !== reading.current) return
    setBusy('')
    if (!outcome.ok) {
      setProblem(outcome.problem)
      return
    }
    setLoaded(outcome.loaded)
    setChosen(new Set(outcome.loaded.ready.flatMap((entry) => (entry ? [entry.row] : []))))
    setBatch(newBatch(outcome.loaded))
  }

  function newBatch(from: Loaded): BatchFacts {
    return { batchKey: crypto.randomUUID(), clientId: from.record.client.id, fileName: from.fileName.slice(0, 200), fileSha256: from.sha256, rowCount: from.ready.length }
  }

  async function checkFile(file: File): Promise<{ ok: true; loaded: Loaded } | { ok: false; problem: string }> {
    if (file.size > MAX_FILE_BYTES) return { ok: false, problem: 'The file is larger than 2 MB.' }
    const bytes = await file.arrayBuffer()
    const parsed = parseFile(new TextDecoder().decode(bytes), todayText())
    if (!parsed.ok) return { ok: false, problem: parsed.fatal }
    const client = await loadClient(host, parsed.file.clientNumber)
    if (!client.ok) return { ok: false, problem: client.message }
    const matched = matchToClient(parsed.file, client.record)
    const sha256 = await sha256Hex(bytes)
    const before = await listBatches(host, sha256)
    const findings = [...parsed.file.findings, ...matched.findings].sort((a, b) => a.row - b.row)
    // Without this answer the same file could be saved twice unnoticed, so it is needed.
    if (!before.ok) return { ok: false, problem: `KR Homebase could not say whether this file was used before: ${refusalWords(before)}` }
    return {
      ok: true,
      loaded: { fileName: file.name, sha256, record: client.record, ready: matched.ready, findings, earlier: before.data.batches.filter((item) => item.clientId === client.record.client.id) },
    }
  }

  function onFile(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) void readFile(file)
  }

  /** Goes on with an earlier batch of this file: entries already there are shown as saved and are not sent again. */
  async function continueBatch(earlier: Batch): Promise<void> {
    if (!loaded) return
    setBusy('Reading the earlier batch...')
    const reply = await readBatch(host, earlier.id)
    setBusy('')
    if (!reply.ok) {
      setProblem(refusalWords(reply))
      return
    }
    const found = new Map<number, RowResult>(reply.data.entries.map((entry) => [entry.rowNumber, { state: 'already_saved', entryId: entry.id, bcid: entry.bcid, attempts: 0 }]))
    setResults(found)
    setBatch({ batchKey: earlier.batchKey, clientId: earlier.clientId, fileName: earlier.fileName, fileSha256: earlier.fileSha256, rowCount: earlier.rowCount })
    const missing = loaded.ready.flatMap((entry) => (entry && !found.has(entry.row) ? [entry.row] : []))
    // With deleted entries nobody can tell a deleted one from one that was never saved, so the person chooses.
    setChosen(new Set(earlier.deletedCount > 0 ? [] : missing))
    setNote(
      earlier.deletedCount > 0
        ? `Continuing the earlier batch. Not in Billing: ${entriesText(missing.length)}. Some of this batch were deleted (${earlier.deletedCount}), so tick only the ones you want saved.`
        : `Continuing the earlier batch. Still to be saved: ${entriesText(missing.length)}.`,
    )
  }

  async function run(rows: readonly ReadyEntry[]): Promise<void> {
    if (!batch) return
    setAsking(null)
    setNote('')
    setRunning(true)
    stop.current = false
    const sentence = await saveEntries(host, batch, rows, (row, result) => setResults((current) => new Map(current).set(row, result)), () => stop.current)
    setRunning(false)
    setNote(sentence ?? 'Finished. Look at the result of each entry below.')
    onSaved()
  }

  async function deleteSaved(): Promise<void> {
    if (!batch) return
    setAsking(null)
    setRunning(true)
    stop.current = false
    let kept = 0
    for (const entry of saved) {
      if (stop.current) break
      const current = results.get(entry.row)
      if (!current?.entryId) continue
      const reply = await deleteEntry(host, batch.clientId, current.entryId)
      const gone = reply.ok || reply.error.code === 'VALIDATION_TIME_ENTRY_NOT_FOUND'
      if (!gone) kept += 1
      setResults((all) => new Map(all).set(entry.row, gone ? { ...current, state: 'deleted', message: undefined } : { ...current, message: reply.ok ? undefined : `Not deleted: ${refusalWords(reply)}` }))
    }
    // A deleted entry is not sent again unless the person ticks it.
    setChosen((rows) => new Set([...rows].filter((row) => !saved.some((entry) => entry.row === row))))
    setRunning(false)
    setNote(kept ? `${entriesText(kept)} could not be deleted. The reason is beside each one.` : 'Deleted.')
    onSaved()
  }

  const sandbox = environment === 'sandbox'
  const where = sandbox ? 'the sandbox (nothing is really saved)' : 'live KR Homebase'

  return (
    <div className={LAYOUT_STYLES.stack}>
      {/* Choose the file */}
      <Card
        title="1. Choose the JSON file"
        marker="BulkBillingChooseFile"
        actions={loaded && !running ? <Button marker="bulk-billing-clear" onClick={() => (toSend.length ? setAsking('close') : clear())}>Start over</Button> : null}
      >
        <div className={LAYOUT_STYLES.row}>
          <input type="file" accept=".json,application/json" aria-label="JSON file" disabled={running || Boolean(busy)} onChange={onFile} data-kr-element="bulk-billing-file" />
          <span className={STYLES.muted}>{busy || 'The file is checked here. It is not sent to KR Homebase or kept.'}</span>
        </div>
        {problem && <Notice tone="error" marker="bulk-billing-problem">{problem}</Notice>}
      </Card>

      {/* What the check found */}
      {loaded && (
        <Card
          title="2. Compatibility check"
          marker="BulkBillingCheck"
          actions={<Button marker="bulk-billing-check-report" onClick={() => download(`${loaded.fileName.replace(/\.json$/i, '')}-check.md`, checkReport(loaded.fileName, loaded.findings, loaded.ready.length, entries.length))}>Download check</Button>}
        >
          <div className={LAYOUT_STYLES.row}>
            <strong>Client {loaded.record.client.clientNumber} {loaded.record.client.displayName}</strong>
            <span>{entriesText(loaded.ready.length)}:</span>
            <span className={STYLES.good}>{entries.length} ready</span>
            <span className={errors.length ? STYLES.bad : STYLES.muted}>{loaded.ready.length - entries.length} with errors</span>
            <span className={warnings.length ? STYLES.warn : STYLES.muted}>{warnings.length} warnings</span>
            {/* The sandbox has no Billing screen to open. */}
            {!sandbox && <TabLink href={timeAndFeesAddress(host, loaded.record.client.id)} marker="bulk-billing-open-billing">Open Time & Fees in a new tab</TabLink>}
          </div>
          {errors.length > 0 && <Notice tone="error">Entries with errors will not be saved. Fix them in the JSON (the GPT can do it) and choose the file again, or go on with the ready ones.</Notice>}
          {loaded.findings.length > 0 && (
            <ul className={`${LAYOUT_STYLES.list} ${STYLES.findings}`} data-kr-element="bulk-billing-findings">
              {loaded.findings.map((item, index) => (
                <li key={index} className={item.level === 'error' ? STYLES.bad : STYLES.warn}>
                  {item.row ? `Entry ${item.row}` : 'File'}, {item.field}: {item.message}
                </li>
              ))}
            </ul>
          )}
          {!loaded.record.viewer.canWrite && !sandbox && <Notice tone="error">Your role may read billing but not add entries.</Notice>}
          {loaded.earlier.length > 0 && results.size === 0 && (
            <Notice tone="warning" marker="bulk-billing-used-before">
              <strong>This exact file was used before for this client.</strong> Saving it again as a new batch makes a second copy of every entry.
              {loaded.earlier.map((item) => (
                <div key={item.id} className={LAYOUT_STYLES.row}>
                  {new Date(item.createdAt).toLocaleString()} by {item.createdBy || 'someone'}: {item.savedCount} of {item.rowCount} saved, {item.remainingCount} still there, {item.deletedCount} deleted.
                  <Button marker="bulk-billing-continue" disabled={Boolean(busy) || running} onClick={() => void continueBatch(item)}>Continue this batch</Button>
                </div>
              ))}
            </Notice>
          )}
        </Card>
      )}

      {/* The entries and what became of each */}
      {loaded && entries.length > 0 && (
        <Card
          title="3. Review and save"
          marker="BulkBillingEntries"
          actions={
            <>
              {running && <Button tone="danger" marker="bulk-billing-stop" onClick={() => { stop.current = true }}>Stop</Button>}
              {!running && failed.length > 0 && <Button marker="bulk-billing-retry" onClick={() => void run(failed)}>Retry {failed.length} failed</Button>}
              {!running && saved.length > 0 && <Button tone="danger" marker="bulk-billing-delete-saved" onClick={() => setAsking('delete')}>Delete the {saved.length} saved</Button>}
              {results.size > 0 && !running && (
                <Button
                  marker="bulk-billing-results-report"
                  onClick={() => download(`${loaded.fileName.replace(/\.json$/i, '')}-results.md`, resultsReport({ environment, clientNumber: loaded.record.client.clientNumber, clientName: loaded.record.client.displayName, fileName: loaded.fileName, fileSha256: loaded.sha256, when: new Date() }, entries, results))}
                >
                  Download results
                </Button>
              )}
              <Button tone="bright" marker="bulk-billing-save" disabled={running || Boolean(busy) || !toSend.length || (!loaded.record.viewer.canWrite && !sandbox)} onClick={() => { setUnderstood(false); setAsking('save') }}>
                Save {entriesText(toSend.length)} ({money(total)})
              </Button>
            </>
          }
        >
          {note && <Notice tone={failed.length ? 'warning' : 'info'} marker="bulk-billing-note">{note}</Notice>}
          <div className={STYLES.tableBox}>
            <table className={STYLES.table}>
              <thead className={STYLES.head}>
                <tr>
                  {['Save', '#', 'Result', 'Date', 'Matter', 'Staff', 'Category', 'Description', 'Kind', 'Hours', 'Rate', 'Amount', 'Billing status'].map((name) => (
                    <th key={name} className={LAYOUT_STYLES.cell} scope="col">{name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => {
                  const result = results.get(entry.row)
                  const state = result?.state ?? 'waiting'
                  return (
                    <tr key={entry.row} className={STYLES.bodyRow} data-kr-element="bulk-billing-entry-row">
                      <td className={LAYOUT_STYLES.cell}>
                        <input
                          type="checkbox"
                          aria-label={`Save entry ${entry.row}`}
                          checked={chosen.has(entry.row)}
                          disabled={running || isSaved(entry.row) || state === 'deleted'}
                          onChange={() => setChosen((rows) => { const next = new Set(rows); if (!next.delete(entry.row)) next.add(entry.row); return next })}
                        />
                      </td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.number}`}>{entry.row}</td>
                      <td className={`${LAYOUT_STYLES.cell} ${state === 'failed' ? STYLES.bad : isSaved(entry.row) ? STYLES.good : STYLES.muted}`}>
                        {STATE_WORDS[state]}{result?.bcid ? ` ${result.bcid}` : ''}{result && result.attempts > 1 ? ` (${result.attempts} tries)` : ''}
                        {result?.message && <div className={STYLES.bad}>{result.message}</div>}
                      </td>
                      <td className={LAYOUT_STYLES.cell}>{entry.date}</td>
                      <td className={LAYOUT_STYLES.cell}>{entry.matterNumber}</td>
                      <td className={LAYOUT_STYLES.cell} title={entry.staffLabel}>{entry.staffCode}</td>
                      <td className={LAYOUT_STYLES.cell}>{entry.activityCategory}</td>
                      <td className={LAYOUT_STYLES.cell}>{entry.description}</td>
                      <td className={LAYOUT_STYLES.cell}>{entry.kind}</td>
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
        </Card>
      )}

      {/* The warning before saving */}
      {asking === 'save' && loaded && (
        <Dialog
          title={`Save ${entriesText(toSend.length)}?`}
          marker="bulk-billing-save-dialog"
          onClose={() => setAsking(null)}
          actions={
            <>
              <Button onClick={() => setAsking(null)}>Cancel</Button>
              <Button tone="bright" marker="bulk-billing-save-confirm" disabled={!understood} onClick={() => void run(toSend)}>Save entries</Button>
            </>
          }
        >
          <div>
            {entriesText(toSend.length)}, {money(total)} in all, for client {loaded.record.client.clientNumber} {loaded.record.client.displayName}, in {where}.
          </div>
          <Notice tone="warning">
            <strong>This cannot be undone.</strong> To take it back, the entries must be deleted: here, or one by one in Billing. An entry that is put on an invoice can no longer be deleted.
          </Notice>
          <label className={LAYOUT_STYLES.check}>
            <input type="checkbox" checked={understood} onChange={(event) => setUnderstood(event.target.checked)} data-kr-element="bulk-billing-understood" />
            <span>I have checked these entries{warnings.length ? ` and the ${warnings.length} warnings` : ''}, and I understand this cannot be undone.</span>
          </label>
        </Dialog>
      )}

      {asking === 'delete' && loaded && (
        <Dialog
          title={`Delete ${entriesText(saved.length)}?`}
          marker="bulk-billing-delete-dialog"
          onClose={() => setAsking(null)}
          actions={
            <>
              <Button onClick={() => setAsking(null)}>Cancel</Button>
              <Button tone="danger" marker="bulk-billing-delete-confirm" onClick={() => void deleteSaved()}>Delete entries</Button>
            </>
          }
        >
          <div>{entriesText(saved.length)} of this batch will be deleted from client {loaded.record.client.clientNumber}'s billing in {where}, also any that were changed in Billing since. Entries on an invoice stay. Deleted entries cannot be brought back.</div>
        </Dialog>
      )}

      {asking === 'close' && (
        <Dialog
          title="Leave without saving?"
          marker="bulk-billing-leave-dialog"
          onClose={() => setAsking(null)}
          actions={
            <>
              <Button onClick={() => setAsking(null)}>Stay</Button>
              <Button tone="danger" onClick={() => { setAsking(null); clear() }}>Leave</Button>
            </>
          }
        >
          <div>{entriesText(toSend.length)} not saved yet.</div>
        </Dialog>
      )}
    </div>
  )
}
