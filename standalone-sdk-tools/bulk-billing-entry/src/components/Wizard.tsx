// file: src/components/Wizard.tsx
/**
 * The wizard: 1 Download, 2 Ask the GPT, 3 Upload, 4 Validate, 5 Inject, 6 Review.
 *
 * Steps 1 and 2 are in `StepsForGpt.tsx`. From step 3 on: (3) the file is read in this page and checked (`format.ts`),
 * the client's record is read and every entry is matched to it (`homebase.ts`), and the same file used before is found
 * by its fingerprint; (4) the person sees what was found and ticks the entries; (5) after the warning, the ticked entries
 * are saved one at a time (`run.ts`); (6) the person sees what became of each, and keeps or takes back (deletes) what was
 * saved. The file itself never leaves this page.
 */
import type { ToolHost } from '@krhomebase/tool-sdk/frame'
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { EXAMPLE_CLIENT_NAME, MAX_FILE_BYTES, parseFile, sha256Hex, todayText, type Finding } from '../lib/format.ts'
import { problemsForGpt } from '../lib/gpt.ts'
import { deleteEntry, listBatches, loadClient, matchToClient, readBatch, refusalWords, timeAndFeesAddress, type Batch, type ClientRecord, type ReadyEntry } from '../lib/homebase.ts'
import { checkReport, copyText, download, entriesText, resultsReport } from '../lib/report.ts'
import { saveEntries, type BatchFacts, type RowResult } from '../lib/run.ts'
import EntriesTable, { money } from './EntriesTable.tsx'
import FileView, { type ShownFile } from './FileView.tsx'
import { Button, Dialog, Notice, TabLink } from './parts.tsx'
import PracticeBilling from './PracticeBilling.tsx'
import { Progress, STEPS, StepCard, type StepId } from './Progress.tsx'
import { NEW_PREP, StepAskGpt, StepDownload, type GptPrep } from './StepsForGpt.tsx'

const LAYOUT_STYLES = {
  stack: 'gap-[6px] flex flex-col',
  row: 'gap-[6px] flex flex-wrap items-center',
  list: 'm-0 pl-[18px]',
  check: 'gap-[6px] flex items-start',
  drop: 'p-[10px] gap-[6px] min-h-[130px] flex flex-col items-center justify-center text-center',
  practice: 'py-[4px] gap-[6px] flex flex-wrap items-center',
  words: 'min-w-[220px] flex-1',
  paste: 'p-[6px]',
  verdict: 'px-[10px] py-[6px]',
  counts: 'gap-[6px] grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))]',
  count: 'px-[8px] py-[4px] flex flex-col',
  decide: 'gap-[6px] grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))]',
  decideBox: 'p-[8px] gap-[6px] flex flex-col items-start',
} as const

const STYLES = {
  good: 'font-semibold text-(color:--kr-theme-success)',
  bad: 'font-semibold text-(color:--kr-theme-danger)',
  warn: 'text-(color:--kr-theme-orange)',
  muted: 'text-(color:--kr-theme-text-muted)',
  drop: 'rounded-[4px] border-2 border-dashed border-[#b0357f] bg-(--kr-theme-muted-surface)',
  dropOver: 'rounded-[4px] border-4 border-dashed border-(--kr-theme-orange) bg-(--kr-theme-muted-surface)',
  dropWords: 'text-[16px] font-semibold',
  hidden: 'hidden',
  practiceBox: 'rounded-[4px] border border-(--kr-theme-line) px-[8px]',
  practice: 'border-t border-(--kr-theme-line) text-[12px] first:border-t-0',
  paste: 'h-[260px] w-full rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) font-mono text-[11px] text-(color:--kr-theme-text)',
  findings: 'max-h-[200px] overflow-y-auto rounded-[3px] border border-(--kr-theme-line) text-[12px]',
  verdict: 'rounded-[4px] text-[15px] font-bold text-white',
  verdictGood: 'bg-[#2a7a3b]',
  verdictSome: 'bg-[#a35a00]',
  verdictBad: 'bg-[#a3271c]',
  count: 'rounded-[4px] border border-(--kr-theme-line) text-[12px]',
  countNumber: 'text-[18px] font-bold leading-tight tabular-nums',
  subtitle: 'm-0 text-[14px] font-semibold',
  track: 'h-[16px] overflow-hidden rounded-full border border-(--kr-theme-line) bg-(--kr-theme-muted-surface)',
  fill: 'h-full rounded-full bg-[#c4461a] transition-[width] duration-300 motion-reduce:transition-none',
  keep: 'rounded-[4px] border-2 border-[#2a7a3b]',
  undo: 'rounded-[4px] border-2 border-[#a3271c]',
} as const

interface Loaded {
  fileName: string
  sha256: string
  record: ClientRecord
  ready: (ReadyEntry | null)[]
  findings: Finding[]
  earlier: Batch[]
}

/** Ready files for the sandbox, each showing something different. All made up. */
const PRACTICE_FILES = [
  { name: 'example-entries.json', label: 'A good file', about: 'Four entries with nothing wrong. Load it a second time to see the "used before" warning.' },
  { name: 'practice-mistakes.json', label: 'A file with mistakes', about: 'Eight entries. Five have errors and are left out. Two others have warnings for you to judge.' },
  { name: 'practice-one-fails.json', label: 'A file where one entry fails', about: 'Three entries. The sandbox refuses the second on purpose, so Step 6 has an error to show.' },
] as const

const findingText = (item: Finding) => `${item.row ? `Entry ${item.row}` : 'File'}, ${item.field}: ${item.message}`

interface WizardProps {
  host: ToolHost
  environment: string
  onDirty: (dirty: boolean) => void
  onSaved: () => void
  /** A file was dropped while another tab was open. */
  onFileArrived: () => void
  onGoToHistory: () => void
}

export default function Wizard({ host, environment, onDirty, onSaved, onFileArrived, onGoToHistory }: WizardProps) {
  const sandbox = environment === 'sandbox'
  const [step, setStep] = useState<StepId>(1)
  const [prep, setPrep] = useState<GptPrep>({ ...NEW_PREP, clientNumber: sandbox ? '901' : '' })
  const [busy, setBusy] = useState('')
  const [problem, setProblem] = useState<{ text: string; fileName: string; forGpt: boolean } | null>(null)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set())
  const [results, setResults] = useState<ReadonlyMap<number, RowResult>>(new Map())
  const [batch, setBatch] = useState<BatchFacts | null>(null)
  const [asking, setAsking] = useState<'delete' | 'close' | 'replace' | 'paste' | null>(null)
  const [understood, setUnderstood] = useState(false)
  const [running, setRunning] = useState<{ doing: 'inject' | 'undo'; rows: readonly number[]; done: number } | null>(null)
  const [decision, setDecision] = useState<'kept' | 'undone' | null>(null)
  const [note, setNote] = useState('')
  const [copied, setCopied] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [pending, setPending] = useState<File | null>(null)
  const [pasted, setPasted] = useState('')
  const [shown, setShown] = useState<ShownFile | null>(null)
  const [showBilling, setShowBilling] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const stop = useRef(false)
  const reading = useRef(0)

  const entries = useMemo(() => (loaded?.ready ?? []).filter((entry): entry is ReadyEntry => entry !== null), [loaded])
  const stateOf = (row: number) => results.get(row)?.state ?? 'waiting'
  const isSaved = (row: number) => stateOf(row) === 'saved' || stateOf(row) === 'already_saved'
  const toSend = entries.filter((entry) => chosen.has(entry.row) && (stateOf(entry.row) === 'waiting' || stateOf(entry.row) === 'failed'))
  const notSent = toSend.filter((entry) => stateOf(entry.row) === 'waiting')
  const failed = entries.filter((entry) => stateOf(entry.row) === 'failed')
  const saved = entries.filter((entry) => isSaved(entry.row))
  const deleted = entries.filter((entry) => stateOf(entry.row) === 'deleted')
  const errors = loaded?.findings.filter((item) => item.level === 'error') ?? []
  const warnings = loaded?.findings.filter((item) => item.level === 'warning') ?? []
  // Each entry's warnings, for the orange rows of the table (tool patch 15).
  const warningsOf = useMemo(() => {
    const byRow = new Map<number, string[]>()
    for (const item of loaded?.findings ?? []) if (item.level === 'warning' && item.row) byRow.set(item.row, [...(byRow.get(item.row) ?? []), item.message])
    return byRow
  }, [loaded])
  const leftOut = (loaded?.ready.length ?? 0) - entries.length
  const sumOf = (rows: readonly ReadyEntry[]) => rows.reduce((sum, entry) => sum + Math.round(entry.amount * 100), 0) / 100
  const mayWrite = sandbox || Boolean(loaded?.record.viewer.canWrite)

  // KR Homebase warns before leaving while entries are loaded and not sent, or are being sent.
  const dirty = running !== null || (toSend.length > 0 && decision === null)
  useEffect(() => onDirty(dirty), [dirty, onDirty])

  const open = new Set<StepId>(running ? [5] : [1, 2, 3, ...(loaded ? [4 as const] : []), ...(loaded && toSend.length && mayWrite ? [5 as const] : []), ...(results.size ? [6 as const] : [])])
  const done = new Set<StepId>([
    ...(prep.downloaded.size === 3 ? [1 as const] : []),
    ...(prep.copied ? [2 as const] : []),
    ...(loaded ? [3 as const] : []),
    ...(loaded && (step > 4 || results.size > 0) ? [4 as const] : []),
    ...(results.size > 0 && !running ? [5 as const] : []),
    ...(decision ? [6 as const] : []),
  ])

  function go(to: StepId): void {
    if (to === 5) setUnderstood(false)
    setCopied(false)
    setStep(to)
  }

  function clear(): void {
    reading.current += 1
    setLoaded(null)
    setChosen(new Set())
    setResults(new Map())
    setBatch(null)
    setProblem(null)
    setNote('')
    setUnderstood(false)
    setDecision(null)
    setCopied(false)
  }

  function startAgain(): void {
    clear()
    setPrep({ ...NEW_PREP, clientNumber: sandbox ? '901' : '' })
    setStep(1)
  }

  // --- Step 3: the file ---------------------------------------------------------------------------------------------

  /** Reads and checks a file. A file chosen later wins over one still being read. */
  async function readFile(file: File): Promise<void> {
    clear()
    setStep(3)
    const mine = reading.current
    setBusy('Checking the file...')
    const outcome = await checkFile(file)
    if (mine !== reading.current) return
    setBusy('')
    if (!outcome.ok) {
      setProblem({ text: outcome.problem, fileName: file.name, forGpt: outcome.forGpt ?? false })
      return
    }
    setLoaded(outcome.loaded)
    setChosen(new Set(outcome.loaded.ready.flatMap((entry) => (entry ? [entry.row] : []))))
    setBatch({ batchKey: crypto.randomUUID(), clientId: outcome.loaded.record.client.id, fileName: file.name.slice(0, 200), fileSha256: outcome.loaded.sha256, rowCount: outcome.loaded.ready.length })
    go(4)
  }

  async function checkFile(file: File): Promise<{ ok: true; loaded: Loaded } | { ok: false; problem: string; forGpt?: boolean }> {
    if (file.size > MAX_FILE_BYTES) return { ok: false, problem: 'The file is larger than 2 MB.' }
    const bytes = await file.arrayBuffer()
    const parsed = parseFile(new TextDecoder().decode(bytes), todayText())
    if (!parsed.ok) return { ok: false, problem: parsed.fatal, forGpt: true }
    // File 02 is made up, so it must never be saved to a real client who happens to have its number.
    if (!sandbox && parsed.file.clientName.toLowerCase() === EXAMPLE_CLIENT_NAME.toLowerCase()) return { ok: false, problem: 'This file is for the made-up client of "02 JSON Example.json". Choose the file the GPT made from your notes.' }
    const client = await loadClient(host, parsed.file.clientNumber)
    if (!client.ok) return { ok: false, problem: client.message, forGpt: true }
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
    const files = [...(event.target.files ?? [])]
    event.target.value = ''
    takeFiles(files)
  }

  /** A file chosen, dropped or pasted. Asks first when entries of another file are still waiting. */
  function takeFiles(files: readonly File[]): void {
    if (running || busy || asking || !files.length) return
    onFileArrived()
    const file = files[0]!
    const refuse = (text: string) => {
      setStep(3)
      setProblem({ text, fileName: file.name, forGpt: false })
    }
    if (files.length > 1) return refuse('Drop one file at a time.')
    if (!/\.json$/i.test(file.name)) return refuse(`${file.name} is not a JSON file. Choose the file the GPT made whose name ends in .json.`)
    if (dirty) {
      setPending(file)
      setAsking('replace')
      return
    }
    void readFile(file)
  }

  function takePaste(): void {
    // A GPT often wraps JSON in a ``` block.
    const text = pasted.trim().replace(/^```[a-z]*\s*/i, '').replace(/\s*```$/, '')
    const file = new File([text], 'pasted.json', { type: 'application/json' })
    setPasted('')
    if (dirty) {
      setPending(file)
      setAsking('replace')
      return
    }
    setAsking(null)
    void readFile(file)
  }

  async function takePractice(name: string): Promise<void> {
    const reply = await fetch(`/instructions/${name}`).catch(() => null)
    if (!reply?.ok) return setProblem({ text: 'The practice file could not be read. Try again.', fileName: name, forGpt: false })
    takeFiles([new File([await reply.text()], name, { type: 'application/json' })])
  }

  // A file may be dropped anywhere on the tool; without this the browser would open it in place of the tool.
  const latest = useRef(takeFiles)
  latest.current = takeFiles
  useEffect(() => {
    const holdsFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false
    const over = (event: DragEvent) => {
      if (!holdsFiles(event)) return
      event.preventDefault()
      setDragging(true)
    }
    const leave = (event: DragEvent) => {
      if (event.relatedTarget === null) setDragging(false)
    }
    const drop = (event: DragEvent) => {
      if (!holdsFiles(event)) return
      event.preventDefault()
      setDragging(false)
      latest.current([...(event.dataTransfer?.files ?? [])])
    }
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [])

  // --- Step 4: an earlier batch of the same file --------------------------------------------------------------------

  /** Goes on with an earlier batch of this file: entries already there are shown as saved and are not sent again. */
  async function continueBatch(earlier: Batch): Promise<void> {
    if (!loaded) return
    setBusy('Reading the earlier batch...')
    const reply = await readBatch(host, earlier.id)
    setBusy('')
    if (!reply.ok) {
      setNote(refusalWords(reply))
      return
    }
    const found = new Map<number, RowResult>(reply.data.entries.map((entry) => [entry.rowNumber, { state: 'already_saved', entryId: entry.id, bcid: entry.bcid, attempts: 0 }]))
    setResults(found)
    setDecision(null)
    setBatch({ batchKey: earlier.batchKey, clientId: earlier.clientId, fileName: earlier.fileName, fileSha256: earlier.fileSha256, rowCount: earlier.rowCount })
    const missing = loaded.ready.flatMap((entry) => (entry && !found.has(entry.row) ? [entry.row] : []))
    // With deleted entries nobody can tell a deleted one from one that was never saved, so the person chooses.
    setChosen(new Set(earlier.deletedCount > 0 ? [] : missing))
    setNote(
      earlier.deletedCount > 0
        ? `Continuing the earlier batch. Not in Billing: ${entriesText(missing.length)}. Some of this batch were deleted (${earlier.deletedCount}), so tick only the ones you want.`
        : `Continuing the earlier batch. Still to be injected: ${entriesText(missing.length)}.`,
    )
  }

  // --- Step 5 and 6: save, take back --------------------------------------------------------------------------------

  async function run(rows: readonly ReadyEntry[]): Promise<void> {
    if (!batch) return
    const numbers = rows.map((entry) => entry.row)
    setNote('')
    setDecision(null)
    // Tried again: shown as waiting until its turn.
    setResults((current) => new Map([...current].filter(([row]) => !numbers.includes(row))))
    setRunning({ doing: 'inject', rows: numbers, done: 0 })
    setStep(5)
    stop.current = false
    const sentence = await saveEntries(
      host,
      batch,
      rows,
      (row, result) => {
        setResults((current) => new Map(current).set(row, result))
        if (result.state !== 'saving') setRunning((now) => now && { ...now, done: now.done + 1 })
      },
      () => stop.current,
    )
    setRunning(null)
    setNote(sentence ?? '')
    setStep(6)
    onSaved()
  }

  async function takeBack(): Promise<void> {
    if (!batch) return
    setAsking(null)
    setNote('')
    setRunning({ doing: 'undo', rows: saved.map((entry) => entry.row), done: 0 })
    setStep(5)
    stop.current = false
    let kept = 0
    let stopped = false
    for (const entry of saved) {
      if (stop.current) {
        stopped = true
        break
      }
      const current = results.get(entry.row)
      if (current?.entryId) {
        const reply = await deleteEntry(host, batch.clientId, current.entryId)
        const gone = reply.ok || reply.error.code === 'VALIDATION_TIME_ENTRY_NOT_FOUND'
        if (!gone) kept += 1
        setResults((all) => new Map(all).set(entry.row, gone ? { ...current, state: 'deleted', message: undefined } : { ...current, message: reply.ok ? undefined : `Not deleted: ${refusalWords(reply)}` }))
      }
      setRunning((now) => now && { ...now, done: now.done + 1 })
    }
    // A deleted entry is not sent again.
    setChosen((rows) => new Set([...rows].filter((row) => !saved.some((entry) => entry.row === row))))
    setRunning(null)
    setStep(6)
    if (stopped) setNote('Stopped. Entries not deleted yet are still in Billing.')
    else if (kept) setNote(`${entriesText(kept)} could not be deleted. The reason is beside each one below.`)
    else setDecision('undone')
    onSaved()
  }

  const errorLines = [
    ...failed.map((entry) => `Entry ${entry.row} (${entry.date}, ${entry.description}): ${results.get(entry.row)?.message ?? 'failed'}`),
    ...saved.flatMap((entry) => (results.get(entry.row)?.message ? [`Entry ${entry.row}: ${results.get(entry.row)!.message}`] : [])),
    ...errors.map((item) => `Left out in Step 4. ${findingText(item)}`),
  ]

  function downloadResults(): void {
    if (!loaded) return
    download(
      `${loaded.fileName.replace(/\.json$/i, '')}-results.md`,
      resultsReport({ environment, clientNumber: loaded.record.client.clientNumber, clientName: loaded.record.client.displayName, fileName: loaded.fileName, fileSha256: loaded.sha256, when: new Date() }, entries, results, errors),
    )
  }

  const back = (to: StepId) => <Button marker="bulk-billing-back" disabled={!open.has(to)} onClick={() => go(to)}>Back: {STEPS[to - 1]!.name}</Button>
  const copyForGpt = (fileName: string, text: string, findings: readonly Finding[]) => (
    <Button marker="bulk-billing-copy-problems" onClick={() => void copyText(problemsForGpt(fileName, text, findings)).then(setCopied)}>{copied ? '✓ Copied. Paste it in your GPT' : 'Copy these problems for the GPT'}</Button>
  )
  const billingButton = loaded && (sandbox
    // The sandbox has no Billing screen to open, so a pop-up stands in for it.
    ? <Button marker="bulk-billing-practice-open-billing" onClick={() => setShowBilling(true)}>Open Practice Time & Fees</Button>
    : <TabLink href={timeAndFeesAddress(host, loaded.record.client.id)} marker="bulk-billing-open-billing">Open Time & Fees in a new tab</TabLink>)
  const counts = (items: [string, number, string][]) => (
    <div className={LAYOUT_STYLES.counts}>
      {items.map(([name, value, tone]) => (
        <div key={name} className={`${LAYOUT_STYLES.count} ${STYLES.count}`}>
          <span className={`${STYLES.countNumber} ${value ? tone : STYLES.muted}`}>{value}</span>
          <span className={STYLES.muted}>{name}</span>
        </div>
      ))}
    </div>
  )

  return (
    <div className={LAYOUT_STYLES.stack}>
      <Progress step={step} done={done} open={open} finished={decision !== null && step === 6} onGo={go} />

      {/* Step 1 */}
      {step === 1 && (
        <StepDownload
          key="1"
          host={host}
          sandbox={sandbox}
          prep={prep}
          onPrep={setPrep}
          next={
            <>
              <Button marker="bulk-billing-skip-to-upload" onClick={() => go(3)}>I already have my JSON file</Button>
              <Button tone={prep.downloaded.size === 3 ? 'bright' : 'primary'} marker="bulk-billing-next-2" onClick={() => go(2)}>Next: Ask the GPT</Button>
            </>
          }
        />
      )}

      {/* Step 2 */}
      {step === 2 && (
        <StepAskGpt
          key="2"
          sandbox={sandbox}
          prep={prep}
          onPrep={setPrep}
          back={back(1)}
          next={<Button tone={prep.copied ? 'bright' : 'primary'} marker="bulk-billing-next-3" onClick={() => go(3)}>I have the JSON file. Next: Upload</Button>}
        />
      )}

      {/* Step 3 */}
      {step === 3 && (
        <StepCard
          key="3"
          step={3}
          title="Upload the JSON file"
          lead="Give the tool the JSON file the GPT made. This only checks it. Nothing is saved yet."
          back={back(2)}
          next={loaded && <Button tone="bright" marker="bulk-billing-next-4" onClick={() => go(4)}>Next: Validate {loaded.fileName}</Button>}
        >
          <input ref={picker} className={STYLES.hidden} type="file" accept=".json,application/json" aria-label="JSON file" onChange={onFile} data-kr-element="bulk-billing-file" />
          <div className={`${LAYOUT_STYLES.drop} ${dragging ? STYLES.dropOver : STYLES.drop}`} data-kr-element="bulk-billing-drop">
            <span className={STYLES.dropWords}>{busy || (dragging ? 'Let go to check this file' : loaded ? `${loaded.fileName} is loaded. Drop another file here to replace it` : 'Drop the JSON file here')}</span>
            <div className={LAYOUT_STYLES.row}>
              <Button tone={loaded ? 'plain' : 'bright'} marker="bulk-billing-choose" disabled={Boolean(busy)} onClick={() => picker.current?.click()}>Choose a file</Button>
              <Button marker="bulk-billing-paste" disabled={Boolean(busy)} onClick={() => setAsking('paste')}>Paste the JSON instead</Button>
            </div>
            <span className={STYLES.muted}>The file's name ends in .json. The file itself is not kept.</span>
          </div>
          {problem && (
            <Notice tone="error" marker="bulk-billing-problem">
              <div>{problem.text}</div>
              {problem.forGpt && <div className={LAYOUT_STYLES.row}>{copyForGpt(problem.fileName, problem.text, [])}</div>}
            </Notice>
          )}
          {sandbox && (
            <>
              <h3 className={STYLES.subtitle}>No GPT? Practice with a ready file</h3>
              <div className={STYLES.practiceBox}>
                {PRACTICE_FILES.map((item) => (
                  <div key={item.name} className={`${LAYOUT_STYLES.practice} ${STYLES.practice}`}>
                    <div className={LAYOUT_STYLES.words}>
                      <strong>{item.label}</strong>
                      <div className={STYLES.muted}>{item.about}</div>
                    </div>
                    <div className={LAYOUT_STYLES.row}>
                      <Button marker="bulk-billing-practice-see" onClick={() => setShown({ title: item.label, fileName: item.name, address: `/instructions/${item.name}`, about: item.about })}>See inside</Button>
                      <Button tone="primary" marker="bulk-billing-practice-use" disabled={Boolean(busy)} onClick={() => void takePractice(item.name)}>Use it</Button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </StepCard>
      )}

      {/* Step 4 */}
      {step === 4 && loaded && (
        <StepCard
          key="4"
          step={4}
          title="Validate: check the entries"
          lead={<>File <strong>{loaded.fileName}</strong>, for client <strong>{loaded.record.client.clientNumber} {loaded.record.client.displayName}</strong>. Still nothing is saved.</>}
          back={back(3)}
          next={<Button tone="bright" marker="bulk-billing-next-5" disabled={!open.has(5) || Boolean(busy)} onClick={() => go(5)}>Next: Inject {entriesText(toSend.length)} ({money(sumOf(toSend))})</Button>}
        >
          <div className={`${LAYOUT_STYLES.verdict} ${STYLES.verdict} ${!entries.length ? STYLES.verdictBad : errors.length || warnings.length ? STYLES.verdictSome : STYLES.verdictGood}`} role="status" data-kr-element="bulk-billing-verdict">
            {!entries.length
              ? '✗ No entry can be injected. Fix the errors below.'
              : leftOut
                ? `! ${entries.length} of ${loaded.ready.length} entries are ready. ${leftOut} ${leftOut === 1 ? 'has' : 'have'} errors and will be left out.`
                : errors.length || warnings.length
                  ? `! All ${loaded.ready.length} entries can be injected, but read the warnings first.`
                  : `✓ All ${entriesText(entries.length)} passed. Look them over below.`}
          </div>
          {counts([['Ready', entries.length, STYLES.good], ['With errors', leftOut, STYLES.bad], ['Warnings', warnings.length, STYLES.warn]])}
          {prep.record && prep.record.client.id !== loaded.record.client.id && (
            <Notice tone="warning" marker="bulk-billing-other-client">In Step 1 you made the client package for {prep.record.client.clientNumber} {prep.record.client.displayName}, but this file is for another client. Be sure this is right.</Notice>
          )}
          {!mayWrite && <Notice tone="error">Your role may read billing but not add entries, so you cannot go on to Step 5.</Notice>}
          {loaded.findings.length > 0 && (
            <>
              <h3 className={STYLES.subtitle}>What the check found</h3>
              <ul className={`${LAYOUT_STYLES.list} ${STYLES.findings}`} data-kr-element="bulk-billing-findings">
                {loaded.findings.map((item, index) => <li key={index} className={item.level === 'error' ? STYLES.bad : STYLES.warn}>{item.level === 'error' ? 'Error. ' : 'Warning (you can still save). '}{findingText(item)}</li>)}
              </ul>
              <div className={LAYOUT_STYLES.row}>
                {copyForGpt(loaded.fileName, '', loaded.findings)}
                <Button marker="bulk-billing-check-report" onClick={() => download(`${loaded.fileName.replace(/\.json$/i, '')}-check.md`, checkReport(loaded.fileName, loaded.findings, loaded.ready.length, entries.length))}>Download this list</Button>
                <span className={STYLES.muted}>The GPT can fix the file. Then go back to Step 3 with the new one.</span>
              </div>
            </>
          )}
          {loaded.earlier.length > 0 && results.size === 0 && (
            <Notice tone="warning" marker="bulk-billing-used-before">
              <strong>This exact file was used before for this client.</strong> Injecting it again makes a second copy of every entry.
              {loaded.earlier.map((item) => (
                <div key={item.id} className={LAYOUT_STYLES.row}>
                  {new Date(item.createdAt).toLocaleString()} by {item.createdBy || 'someone'}: {item.savedCount} of {item.rowCount} saved, {item.remainingCount} still there, {item.deletedCount} deleted.
                  <Button marker="bulk-billing-continue" disabled={Boolean(busy)} onClick={() => void continueBatch(item)}>Continue this batch</Button>
                </div>
              ))}
            </Notice>
          )}
          {note && <Notice tone="info" marker="bulk-billing-note">{note}</Notice>}
          {entries.length > 0 && (
            <>
              <h3 className={STYLES.subtitle}>The entries. Untick any you do not want</h3>
              <EntriesTable entries={entries} results={results} warnings={warningsOf} showResults={results.size > 0} choose={{ chosen, onToggle: (row) => setChosen((rows) => { const next = new Set(rows); if (!next.delete(row)) next.add(row); return next }) }} />
            </>
          )}
        </StepCard>
      )}

      {/* Step 5 */}
      {step === 5 && loaded && (
        <StepCard
          key="5"
          step={5}
          title={running?.doing === 'undo' ? 'Undoing: deleting the entries' : 'Inject the entries into Billing'}
          lead={running ? 'Keep this page open until it is done.' : <>You are about to add <strong>{entriesText(toSend.length)}</strong>, <strong>{money(sumOf(toSend))}</strong> in all, to client <strong>{loaded.record.client.clientNumber} {loaded.record.client.displayName}</strong> in <strong>{sandbox ? 'the sandbox (nothing is really saved)' : 'live KR Homebase'}</strong>.</>}
          back={!running && back(4)}
          next={running ? <Button tone="danger" marker="bulk-billing-stop" onClick={() => { stop.current = true }}>Stop</Button> : <Button tone="bright" marker="bulk-billing-inject" disabled={!understood || !toSend.length || !mayWrite} onClick={() => void run(toSend)}>Inject {entriesText(toSend.length)}</Button>}
        >
          {running ? (
            <>
              <div className={STYLES.track} role="progressbar" aria-label="Entries done" aria-valuemin={0} aria-valuemax={running.rows.length} aria-valuenow={running.done} data-kr-element="bulk-billing-run-progress">
                <div className={STYLES.fill} style={{ width: `${(running.done / Math.max(1, running.rows.length)) * 100}%` }} />
              </div>
              <div aria-live="polite"><strong>{running.done} of {running.rows.length}</strong> done</div>
              <EntriesTable entries={entries.filter((entry) => running.rows.includes(entry.row))} results={results} warnings={warningsOf} showResults />
            </>
          ) : (
            <>
              <Notice tone="warning" marker="bulk-billing-warning">
                <strong>Injecting billing entries cannot be undone.</strong> The entries go straight into Billing. Step 6 can take them back only by deleting them, and an entry that is put on an invoice can no longer be deleted.
              </Notice>
              {warnings.length > 0 && <Notice tone="warning">Step 4 had {warnings.length} {warnings.length === 1 ? 'warning' : 'warnings'}. Go back if you have not read {warnings.length === 1 ? 'it' : 'them'}.</Notice>}
              <label className={LAYOUT_STYLES.check}>
                <input type="checkbox" checked={understood} onChange={(event) => setUnderstood(event.target.checked)} data-kr-element="bulk-billing-understood" />
                <span>I have checked these entries{warnings.length ? ` and the ${warnings.length === 1 ? 'warning' : `${warnings.length} warnings`}` : ''}, and I understand this cannot be undone.</span>
              </label>
            </>
          )}
        </StepCard>
      )}

      {/* Step 6 */}
      {step === 6 && loaded && (
        <StepCard
          key="6"
          step={6}
          title={decision === 'kept' ? 'Finished: the entries are kept' : decision === 'undone' ? 'Finished: the entries were deleted' : 'Review: keep or undo'}
          lead={<>File <strong>{loaded.fileName}</strong>, client <strong>{loaded.record.client.clientNumber} {loaded.record.client.displayName}</strong>.</>}
          back={back(4)}
          next={<Button tone={decision ? 'bright' : 'plain'} marker="bulk-billing-start-again" onClick={() => (dirty ? setAsking('close') : startAgain())}>Start a new batch</Button>}
        >
          <div className={`${LAYOUT_STYLES.verdict} ${STYLES.verdict} ${decision === 'undone' ? STYLES.verdictSome : failed.length ? (saved.length ? STYLES.verdictSome : STYLES.verdictBad) : STYLES.verdictGood}`} role="status" data-kr-element="bulk-billing-outcome">
            {decision === 'undone'
              ? `Undone. ${entriesText(deleted.length)} deleted from Billing.`
              : failed.length
                ? `! ${entriesText(saved.length)} in Billing (${money(sumOf(saved))}). ${failed.length} failed.`
                : `✓ ${entriesText(saved.length)} in Billing (${money(sumOf(saved))}).`}
          </div>
          {counts([['In Billing', saved.length, STYLES.good], ['Failed', failed.length, STYLES.bad], ['Not sent', entries.filter((entry) => stateOf(entry.row) === 'waiting').length, STYLES.warn], ['Left out in Step 4', leftOut, STYLES.bad], ['Deleted', deleted.length, STYLES.warn]])}
          {note && <Notice tone="warning" marker="bulk-billing-note">{note}</Notice>}

          {/* Errors */}
          <h3 className={STYLES.subtitle}>Error report</h3>
          {errorLines.length === 0 ? (
            <span className={STYLES.good}>✓ No errors</span>
          ) : (
            <ul className={`${LAYOUT_STYLES.list} ${STYLES.findings}`} data-kr-element="bulk-billing-errors">{errorLines.map((line, index) => <li key={index} className={STYLES.bad}>{line}</li>)}</ul>
          )}
          <div className={LAYOUT_STYLES.row}>
            {failed.length > 0 && decision === null && <Button tone="primary" marker="bulk-billing-retry" onClick={() => void run(failed)}>Retry {failed.length} failed</Button>}
            {notSent.length > 0 && decision === null && <Button tone="primary" marker="bulk-billing-inject-rest" onClick={() => go(5)}>Inject the {entriesText(toSend.length)} left</Button>}
            {errors.length > 0 && copyForGpt(loaded.fileName, '', errors)}
            <Button marker="bulk-billing-results-report" onClick={downloadResults}>Download the report</Button>
            {billingButton}
            <Button marker="bulk-billing-open-history" onClick={onGoToHistory}>Open History</Button>
          </div>

          {/* Keep or undo */}
          {decision === null && saved.length > 0 && (
            <div className={LAYOUT_STYLES.decide}>
              <div className={`${LAYOUT_STYLES.decideBox} ${STYLES.keep}`}>
                <strong>Keep the changes</strong>
                <span>{entriesText(saved.length)} stay in Billing. You can still delete them later in History, until they are on an invoice.</span>
                <Button tone="bright" marker="bulk-billing-keep" onClick={() => setDecision('kept')}>Keep {entriesText(saved.length)}</Button>
              </div>
              <div className={`${LAYOUT_STYLES.decideBox} ${STYLES.undo}`}>
                <strong>Undo</strong>
                <span>Deletes {entriesText(saved.length)} from Billing. Deleted entries cannot be brought back, but you can inject the file again.</span>
                <Button tone="danger" marker="bulk-billing-undo" onClick={() => setAsking('delete')}>Undo: delete {entriesText(saved.length)}</Button>
              </div>
            </div>
          )}
          {decision === 'kept' && <Notice tone="success" marker="bulk-billing-finished">Done. The entries are in Billing. Press Start a new batch for the next client.</Notice>}

          <h3 className={STYLES.subtitle}>What became of each entry</h3>
          <EntriesTable entries={entries} results={results} warnings={warningsOf} showResults />
        </StepCard>
      )}

      {/* Dialogs */}
      {asking === 'delete' && loaded && (
        <Dialog
          title={`Undo: delete ${entriesText(saved.length)}?`}
          marker="bulk-billing-delete-dialog"
          onClose={() => setAsking(null)}
          actions={
            <>
              <Button onClick={() => setAsking(null)}>Cancel</Button>
              <Button tone="danger" marker="bulk-billing-delete-confirm" onClick={() => void takeBack()}>Delete entries</Button>
            </>
          }
        >
          <div>{entriesText(saved.length)} of this batch will be deleted from client {loaded.record.client.clientNumber}'s billing in {sandbox ? 'the sandbox (nothing is really saved)' : 'live KR Homebase'}, also any that were changed in Billing since. Entries on an invoice stay. Deleted entries cannot be brought back.</div>
        </Dialog>
      )}

      {/* Another file while entries are waiting */}
      {asking === 'replace' && pending && (
        <Dialog
          title="Leave without saving?"
          marker="bulk-billing-replace-dialog"
          onClose={() => { setAsking(null); setPending(null) }}
          actions={
            <>
              <Button onClick={() => { setAsking(null); setPending(null) }}>Stay</Button>
              <Button tone="danger" onClick={() => { setAsking(null); setPending(null); void readFile(pending) }}>Leave and open {pending.name}</Button>
            </>
          }
        >
          <div>{entriesText(toSend.length)} of {loaded?.fileName} not saved yet.</div>
        </Dialog>
      )}

      {/* JSON copied from the GPT's answer */}
      {asking === 'paste' && (
        <Dialog
          title="Paste the JSON"
          marker="bulk-billing-paste-dialog"
          wide
          onClose={() => setAsking(null)}
          actions={
            <>
              <Button onClick={() => { setAsking(null); setPasted('') }}>Cancel</Button>
              <Button tone="bright" marker="bulk-billing-paste-check" disabled={!pasted.trim()} onClick={takePaste}>Check it</Button>
            </>
          }
        >
          <div>For a GPT that shows the JSON in its answer and gives no file. Copy all of it, from the first {'{'} to the last {'}'}.</div>
          <textarea className={`${LAYOUT_STYLES.paste} ${STYLES.paste}`} aria-label="JSON" spellCheck={false} value={pasted} onChange={(event) => setPasted(event.target.value)} data-kr-element="bulk-billing-paste-box" />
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
              <Button tone="danger" onClick={() => { setAsking(null); startAgain() }}>Leave</Button>
            </>
          }
        >
          <div>{entriesText(toSend.length)} not saved yet.</div>
        </Dialog>
      )}

      {shown && <FileView key={shown.fileName} file={shown} onClose={() => setShown(null)} />}
      {showBilling && loaded && <PracticeBilling host={host} clientId={loaded.record.client.id} onClose={() => setShowBilling(false)} />}
    </div>
  )
}
