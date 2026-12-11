// file: src/components/StepsForGpt.tsx
/** Steps 1 and 2 of the wizard: download the three numbered files, then give them and the message to the GPT. */
import type { ToolHost } from '@krhomebase/tool-sdk/frame'
import { useState, type ReactNode } from 'react'
import { clientFile, EXAMPLE_FILE, gptMessage, INSTRUCTIONS_FILE } from '../lib/gpt.ts'
import { loadClient, type ClientRecord } from '../lib/homebase.ts'
import { copyText, download, referenceSheet } from '../lib/report.ts'
import FileView, { type ShownFile } from './FileView.tsx'
import { Button, Dialog, Notice } from './parts.tsx'
import { StepCard } from './Progress.tsx'

const LAYOUT_STYLES = {
  row: 'gap-[6px] flex flex-wrap items-center',
  files: 'gap-[6px] flex flex-col',
  file: 'p-[8px] gap-[8px] flex flex-wrap items-center',
  number: 'size-[34px] shrink-0 flex items-center justify-center',
  words: 'min-w-[220px] flex-1',
  list: 'm-0 p-0 gap-[6px] flex flex-col',
  listItem: 'gap-[8px] flex items-start',
  bullet: 'size-[22px] shrink-0 flex items-center justify-center',
  grow: 'min-w-0 flex-1 gap-[6px] flex flex-col',
  message: 'p-[8px] m-0',
  aboutList: 'm-0 pl-[18px]',
} as const

const STYLES = {
  file: 'rounded-[4px] border border-(--kr-theme-line) text-[12px]',
  fileDone: 'rounded-[4px] border border-(--kr-theme-success) text-[12px]',
  number: 'rounded-[4px] bg-[#1f6fb2] text-[15px] font-bold text-white',
  numberDone: 'rounded-[4px] bg-[#2a7a3b] text-[15px] font-bold text-white',
  name: 'text-[13px] font-semibold',
  muted: 'text-(color:--kr-theme-text-muted)',
  good: 'font-semibold text-(color:--kr-theme-success)',
  bad: 'text-(color:--kr-theme-danger)',
  field: 'h-[26px] w-[80px] px-[6px] rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-(color:--kr-theme-text)',
  list: 'list-none text-[13px]',
  bullet: 'rounded-full bg-[#6d4bb3] text-[12px] font-bold text-white',
  message: 'rounded-[4px] border-2 border-[#6d4bb3] bg-(--kr-theme-muted-surface) font-sans text-[12px] whitespace-pre-wrap',
} as const

/** What the wizard remembers of steps 1 and 2 (it lives in `Wizard.tsx`, so going back keeps it). */
export interface GptPrep {
  clientNumber: string
  record: ClientRecord | null
  /** The numbers of the files already downloaded. */
  downloaded: ReadonlySet<number>
  copied: boolean
}

export const NEW_PREP: GptPrep = { clientNumber: '', record: null, downloaded: new Set(), copied: false }

const EXAMPLE_NOTES: ShownFile = {
  title: 'Example: billing notes',
  fileName: 'example-notes.md',
  address: '/instructions/example-notes.md',
  about: 'Made up. This is the kind of thing you already have: your own notes of who did what, when, and for how long. Any layout works.',
  canDownload: false,
}
const EXAMPLE_REPORT: ShownFile = {
  title: 'Example: the compliance report the GPT gives you',
  fileName: 'example-compliance.md',
  address: '/instructions/example-compliance.md',
  about: 'Made up. Read "Left out" first: it asks you questions. Then read "Judgment calls": it shows what the GPT had to decide.',
  canDownload: false,
}

interface FileRow {
  number: 1 | 2 | 3
  fileName: string
  words: ReactNode
  shown: ShownFile | null
}

/** Step 1: the three files. */
export function StepDownload({ host, sandbox, prep, onPrep, next }: { host: ToolHost; sandbox: boolean; prep: GptPrep; onPrep: (change: (prep: GptPrep) => GptPrep) => void; next: ReactNode }) {
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [shown, setShown] = useState<ShownFile | null>(null)

  const files: FileRow[] = [
    {
      number: 1,
      fileName: INSTRUCTIONS_FILE,
      words: 'The rules the GPT must follow. The same for every client.',
      shown: { title: INSTRUCTIONS_FILE, fileName: INSTRUCTIONS_FILE, address: '/instructions/billing-instructions.md', about: 'The GPT reads this. You do not have to. It says how to turn notes into billing entries, and what to leave out.' },
    },
    {
      number: 2,
      fileName: EXAMPLE_FILE,
      words: 'Shows the GPT what the finished file looks like. Made up; the same for every client.',
      shown: { title: EXAMPLE_FILE, fileName: EXAMPLE_FILE, address: '/instructions/example-entries.json', about: 'Made up. Each { ... } block under "entries" is one billing entry. The GPT makes a file like this from your notes.' },
    },
    {
      number: 3,
      fileName: clientFile(prep.record),
      words: "One client's matter numbers, staff codes, usual rates and the firm's rate table. Make a new one for each client.",
      shown: prep.record && {
        title: clientFile(prep.record),
        fileName: clientFile(prep.record),
        text: referenceSheet(prep.record),
        about: sandbox ? "Made just now from the sandbox's made-up client." : 'Made just now from KR Homebase. It holds client information: use it only with a GPT the firm has approved.',
      },
    },
  ]
  const ready = files.filter((file) => file.shown)

  async function findClient(): Promise<void> {
    setBusy(true)
    setProblem('')
    const result = await loadClient(host, prep.clientNumber.trim())
    setBusy(false)
    if (!result.ok) return setProblem(result.message)
    // A different client needs its own third file.
    onPrep((now) => ({ ...now, record: result.record, downloaded: new Set([...now.downloaded].filter((number) => number !== 3)) }))
  }

  async function save(file: FileRow): Promise<void> {
    if (!file.shown) return
    const reply = file.shown.address ? await fetch(file.shown.address).catch(() => null) : null
    if (file.shown.address && !reply?.ok) return setProblem(`${file.fileName} could not be read. Try again.`)
    const text = file.shown.text ?? (await reply!.text())
    download(file.fileName, text, file.fileName.endsWith('.json') ? 'application/json' : 'text/markdown')
    onPrep((now) => ({ ...now, downloaded: new Set(now.downloaded).add(file.number) }))
  }

  async function saveAll(): Promise<void> {
    setBusy(true)
    for (const file of ready) {
      await save(file)
      // Browsers drop downloads that start at the same moment.
      await new Promise((done) => setTimeout(done, 500))
    }
    setBusy(false)
  }

  return (
    <StepCard step={1} title="Download these 3 files" lead="First type the client's number and press Find client. Then download all three files. You give them to the GPT in Step 2." next={next}>
      <div className={LAYOUT_STYLES.row}>
        <label htmlFor="client-number" className={STYLES.name}>Client number</label>
        <input
          id="client-number"
          className={STYLES.field}
          value={prep.clientNumber}
          maxLength={12}
          onChange={(event) => onPrep((now) => ({ ...now, clientNumber: event.target.value, record: null, downloaded: new Set([...now.downloaded].filter((number) => number !== 3)) }))}
          onKeyDown={(event) => { if (event.key === 'Enter' && prep.clientNumber.trim() && !busy) void findClient() }}
          data-kr-element="bulk-billing-client-number"
        />
        <Button tone={prep.record ? 'plain' : 'primary'} marker="bulk-billing-find-client" disabled={busy || !prep.clientNumber.trim()} onClick={() => void findClient()}>Find client</Button>
        {prep.record && <span className={STYLES.good}>✓ {prep.record.client.clientNumber} {prep.record.client.displayName}</span>}
        {sandbox && !prep.record && <span className={STYLES.muted}>The sandbox's made-up client is 901.</span>}
      </div>
      {problem && <Notice tone="error" marker="bulk-billing-download-problem">{problem}</Notice>}

      <div className={LAYOUT_STYLES.files}>
        {files.map((file) => {
          const done = prep.downloaded.has(file.number)
          return (
            <div key={file.number} className={`${LAYOUT_STYLES.file} ${done ? STYLES.fileDone : STYLES.file}`} data-kr-element={`bulk-billing-file-0${file.number}`}>
              <span className={`${LAYOUT_STYLES.number} ${done ? STYLES.numberDone : STYLES.number}`}>0{file.number}</span>
              <div className={LAYOUT_STYLES.words}>
                <div className={STYLES.name}>{file.fileName}</div>
                <div className={STYLES.muted}>{file.words}</div>
                {!file.shown && <div className={STYLES.bad}>Find the client first.</div>}
                {done && <div className={STYLES.good}>✓ Downloaded</div>}
              </div>
              <div className={LAYOUT_STYLES.row}>
                <Button marker={`bulk-billing-see-0${file.number}`} disabled={!file.shown} onClick={() => setShown(file.shown)}>See inside</Button>
                <Button tone={done ? 'plain' : 'primary'} marker={`bulk-billing-download-0${file.number}`} disabled={!file.shown || busy} onClick={() => void save(file)}>{done ? 'Download again' : 'Download'}</Button>
              </div>
            </div>
          )
        })}
      </div>
      <div className={LAYOUT_STYLES.row}>
        <Button tone={ready.length === 3 && prep.downloaded.size < 3 ? 'bright' : 'plain'} marker="bulk-billing-download-all" disabled={ready.length < 3 || busy} onClick={() => void saveAll()}>Download all 3</Button>
        <span className={STYLES.muted}>If your browser asks about several downloads, press Allow.</span>
      </div>
      {shown && <FileView key={shown.fileName} file={shown} onClose={() => setShown(null)} />}
    </StepCard>
  )
}

/** One numbered thing to do in step 2. */
function Todo({ number, children }: { number: number; children: ReactNode }) {
  return (
    <li className={LAYOUT_STYLES.listItem}>
      <span className={`${LAYOUT_STYLES.bullet} ${STYLES.bullet}`}>{number}</span>
      <div className={LAYOUT_STYLES.grow}>{children}</div>
    </li>
  )
}

/** Step 2: the message, and what to do in the GPT. */
export function StepAskGpt({ sandbox, prep, onPrep, back, next }: { sandbox: boolean; prep: GptPrep; onPrep: (change: (prep: GptPrep) => GptPrep) => void; back: ReactNode; next: ReactNode }) {
  const [shown, setShown] = useState<ShownFile | null>(null)
  const [aboutNote, setAboutNote] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const message = gptMessage(prep.record)

  async function copy(): Promise<void> {
    const copied = await copyText(message)
    setCopyFailed(!copied)
    if (copied) onPrep((now) => ({ ...now, copied: true }))
  }

  return (
    <StepCard step={2} title="Paste this message in your GPT" lead="Use any GPT the firm has approved. Do these five things, then come back here." back={back} next={next}>
      <ol className={`${LAYOUT_STYLES.list} ${STYLES.list}`}>
        <Todo number={1}><div>Open your GPT and start a <strong>new chat</strong>.</div></Todo>
        <Todo number={2}>
          <div><strong>Attach the 3 files</strong> from Step 1: 01, 02 and 03.</div>
          <div className={LAYOUT_STYLES.row}>
            <span className={STYLES.muted}>Optional: also attach the firm's billing-note.md, for its wording rules.</span>
            <Button marker="bulk-billing-about-note" onClick={() => setAboutNote(true)}>What is that?</Button>
          </div>
        </Todo>
        <Todo number={3}>
          <div className={LAYOUT_STYLES.row}>
            <span><strong>Copy this message</strong> and paste it in the chat.</span>
            <Button tone={prep.copied ? 'plain' : 'bright'} marker="bulk-billing-copy-message" onClick={() => void copy()}>{prep.copied ? '✓ Copied. Copy again' : 'Copy this message'}</Button>
          </div>
          {copyFailed && <Notice tone="warning">The browser did not allow copying. Select the words below and press Ctrl+C.</Notice>}
          <pre className={`${LAYOUT_STYLES.message} ${STYLES.message}`} tabIndex={0} data-kr-element="bulk-billing-message">{message}</pre>
        </Todo>
        <Todo number={4}>
          <div className={LAYOUT_STYLES.row}>
            <span><strong>Add your billing notes</strong> under the message, or attach them. Then send it.</span>
            <Button marker="bulk-billing-see-notes" onClick={() => setShown(EXAMPLE_NOTES)}>See example notes</Button>
          </div>
        </Todo>
        <Todo number={5}>
          <div className={LAYOUT_STYLES.row}>
            <span><strong>Read the report</strong> the GPT shows you and answer its questions. When it is right, <strong>download the JSON file</strong>.</span>
            <Button marker="bulk-billing-see-report" onClick={() => setShown(EXAMPLE_REPORT)}>See an example report</Button>
          </div>
        </Todo>
      </ol>
      {!sandbox && <Notice tone="warning">Your notes and file 03 hold client information. Use only a GPT the firm has approved.</Notice>}
      {sandbox && <Notice tone="info">Practicing? You can skip the GPT: Step 3 has ready practice files.</Notice>}

      {shown && <FileView key={shown.fileName} file={shown} onClose={() => setShown(null)} />}
      {aboutNote && (
        <Dialog title="billing-note.md (optional)" marker="bulk-billing-about-note-dialog" onClose={() => setAboutNote(false)} actions={<Button tone="primary" onClick={() => setAboutNote(false)}>Close</Button>}>
          <div><strong>What it is.</strong> The firm's own rules for wording an entry, counting hours and choosing a category. File 01 works without it.</div>
          <div>
            <strong>Where to get it.</strong> In KR Homebase:
            <ol className={LAYOUT_STYLES.aboutList}>
              <li>Open Firm Settings, then Billing Rates.</li>
              <li>Find the AI billing note card.</li>
              <li>Press Download .md.</li>
            </ol>
          </div>
        </Dialog>
      )}
    </StepCard>
  )
}
