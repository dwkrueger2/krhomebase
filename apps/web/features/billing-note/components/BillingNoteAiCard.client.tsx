'use client'
// file: apps/web/features/billing-note/components/BillingNoteAiCard.client.tsx
/**
 * Firm Settings → Billing Rates → AI billing note (web patch 609; the requester, Nov 30 and Dec 1, 2026). Under the
 * rate classes:
 *
 *  - **Settings** (lookup row `lk_kr_billing_note_ai`): On, how many of the client's past time entries are sent, and
 *    the hourly limit per person. A super admin changes them; Save Changes is Signal Orange only while they differ
 *    from what is saved (the Unsaved Changes Standard), with Undo changes; leaving the tab asks first.
 *  - **GPT instructions** (`firm-settings/ai-instructions/billing-note.md` in R2): the Markdown the AI model receives
 *    with every billing note request. It tells the model the firm's style, when to suggest hours ("only if the GPT
 *    Instructions provide guidance") and what sounds like a duplicate entry. Everyone may read it (Show) and download
 *    it; a super admin uploads a new `.md` file after "Replace the GPT instructions?". The API keeps each earlier
 *    file in a history folder.
 *
 *  - **Test** (super admin; web patch 610, the requester, Dec 1, 2026): opens `BillingNoteTestDialog`, which sends an
 *    editable sample note to a chosen model (or the firm default) with these instructions and shows the reply.
 *
 * The Markdown is drawn with the tools feature's reader (`parseHelpDocument`), as React elements, never as HTML.
 *
 * @returns The card (`data-kr-id="billing-note-ai-KRModuleCard"`).
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_BILLING_NOTE_AI_SETTINGS, BILLING_NOTE_INSTRUCTIONS_MAX_CHARS, type BillingNoteAiData, type BillingNoteAiSettings } from '@krhomebase/contracts'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { parseHelpDocument, type HelpBlock, type HelpInline } from '@/features/tools/helpDocument'
import { L } from '@/lib/KRUtilities'
import { fetchBillingNoteAi, saveBillingNoteAi } from '../api.client'
import BillingNoteTestDialog from './BillingNoteTestDialog.client'

const LAYOUT_STYLES = {
  body: 'gap-[6px] grid',
  row: 'gap-x-[8px] gap-y-[3px] flex flex-wrap items-center',
  field: 'gap-x-[3px] inline-flex items-center',
  actions: 'gap-[6px] flex flex-wrap items-center justify-end',
  viewer: 'p-[6px] max-h-[420px] overflow-y-auto',
  list: 'my-[3px] pl-[18px]',
  cell: 'px-[6px] py-[1px]',
} as const

const STYLES = {
  label: 'text-[12px] font-semibold text-(color:--kr-theme-text)',
  number: 'h-[24px] w-[64px] px-[4px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-right text-[12.5px] tabular-nums text-(color:--kr-theme-text) read-only:border-transparent read-only:bg-transparent',
  heading: 'm-0 text-[12.5px] font-semibold text-(color:--kr-theme-brand-primary)',
  note: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  error: 'm-0 text-[12px] font-semibold text-(color:--kr-theme-danger)',
  saved: 'm-0 text-[12px] font-semibold text-(color:--kr-theme-success)',
  ghostButton:
    'inline-flex min-h-[24px] cursor-pointer items-center rounded-[2px] border border-(--kr-theme-line) bg-transparent px-[8px] py-[2px] text-[12px] font-extrabold text-(color:--kr-theme-text) disabled:cursor-not-allowed disabled:opacity-[0.56] hover:enabled:border-(--kr-theme-brand-primary)',
  // Unsaved Changes Standard: Signal Orange with white text, the brightest button on the card.
  saveChanges:
    'inline-flex min-h-[24px] cursor-pointer items-center rounded-[2px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) px-[8px] py-[2px] text-[12px] font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-[0.56]',
  viewer: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface) text-(color:--kr-theme-text)',
  h1: 'mt-0 mb-[2px] text-[14px] leading-tight font-semibold',
  h2: 'mt-[8px] mb-[2px] text-[13px] leading-tight font-semibold text-(color:--kr-theme-brand-primary)',
  h3: 'mt-[6px] mb-[2px] text-[12.5px] leading-tight font-semibold',
  paragraph: 'my-[3px] text-[12.5px] leading-snug',
  item: 'text-[12.5px] leading-snug',
  table: 'my-[3px] w-full border-collapse text-[12px] leading-snug',
  th: 'text-left text-[10.5px] font-semibold uppercase text-(color:--kr-theme-text-muted) border-b border-(--kr-theme-line)',
  td: 'align-top border-b border-(--kr-theme-line)',
  code: 'px-[3px] rounded-[2px] bg-(--kr-theme-card-surface) font-mono text-[11.5px]',
} as const

/** One line's runs: plain, bold and code. */
function Inline({ runs }: { runs: HelpInline[] }) {
  return <>{runs.map((run, index) => (run.code ? <code key={index} className={STYLES.code}>{run.text}</code> : run.bold ? <strong key={index}>{run.text}</strong> : <span key={index}>{run.text}</span>))}</>
}

/** One block of the instructions. */
function Block({ block }: { block: HelpBlock }) {
  switch (block.kind) {
    case 'heading': {
      const Tag = block.level === 1 ? 'h4' : block.level === 2 ? 'h5' : 'h6'
      return <Tag className={block.level === 1 ? STYLES.h1 : block.level === 2 ? STYLES.h2 : STYLES.h3}><Inline runs={block.inline} /></Tag>
    }
    case 'small':
      return <p className={STYLES.note}>{block.text}</p>
    case 'paragraph':
      return <p className={STYLES.paragraph}><Inline runs={block.inline} /></p>
    case 'list': {
      const List = block.ordered ? 'ol' : 'ul'
      return <List className={`${LAYOUT_STYLES.list} ${block.ordered ? 'list-decimal' : 'list-disc'}`}>{block.items.map((item, index) => <li key={index} className={STYLES.item}><Inline runs={item} /></li>)}</List>
    }
    case 'table':
      return (
        <table className={STYLES.table}>
          <thead><tr>{block.header.map((cell, index) => <th key={index} className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}><Inline runs={cell} /></th>)}</tr></thead>
          <tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, index) => <td key={index} className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}><Inline runs={cell} /></td>)}</tr>)}</tbody>
        </table>
      )
  }
}

/**
 * A Markdown instructions file drawn as React elements, never as HTML (shared with Tidy with AI's card, web patch 687,
 * whose firm instructions are the same kind of file).
 */
export function InstructionsDocument({ blocks }: { blocks: HelpBlock[] }) {
  return <>{blocks.map((block, index) => <Block block={block} key={index} />)}</>
}

/** "Uploaded by Pat Sample, Dec 1, 2026 9:12 AM", or the sentence for no file. */
export function instructionsStatus(instructions: BillingNoteAiData['instructions'], missing = 'No GPT instructions uploaded yet. Until then the AI model gets only the built-in frame (no hours are suggested).'): string {
  if (!instructions.exists) return missing
  const when = instructions.updatedAt ? new Date(instructions.updatedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : null
  return `Uploaded${instructions.updatedByName ? ` by ${instructions.updatedByName}` : ''}${when ? `, ${when}` : ''}.`
}

const sameSettings = (a: BillingNoteAiSettings, b: BillingNoteAiSettings) => a.enabled === b.enabled && a.pastEntries === b.pastEntries && a.hourlyLimit === b.hourlyLimit
const whole = (value: string, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(value) || 0)))

/** The AI billing note card. */
export default function BillingNoteAiCard() {
  const [data, setData] = useState<BillingNoteAiData | null>(null)
  const [draft, setDraft] = useState<BillingNoteAiSettings>(DEFAULT_BILLING_NOTE_AI_SETTINGS)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<{ kind: 'saved' | 'error'; text: string } | null>(null)
  const [showInstructions, setShowInstructions] = useState(false)
  const [pendingUpload, setPendingUpload] = useState<{ name: string; markdown: string } | null>(null)
  const [testOpen, setTestOpen] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  // Read once.
  useEffect(() => {
    let cancelled = false
    fetchBillingNoteAi()
      .then((found) => {
        if (cancelled) return
        setData(found)
        setDraft(found.settings)
      })
      .catch((caught: unknown) => {
        L(`[BILLING_NOTE_CARD:117] read failed error=${caught instanceof Error ? caught.message : 'unknown'}`)
        if (!cancelled) setLoadError(caught instanceof Error ? caught.message : 'The AI billing note settings could not be read.')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const canEdit = data?.canEdit === true
  const dirty = !!data && !sameSettings(draft, data.settings)
  useReportUnsavedChanges('billing-note-ai', dirty)
  const blocks = useMemo(() => (data?.instructions.exists ? parseHelpDocument(data.instructions.markdown) : []), [data])

  async function saveSettings(): Promise<void> {
    setBusy(true)
    setStatus(null)
    try {
      const saved = await saveBillingNoteAi({ settings: draft })
      setData(saved)
      setDraft(saved.settings)
      setStatus({ kind: 'saved', text: 'Settings saved.' })
    } catch (caught) {
      setStatus({ kind: 'error', text: caught instanceof Error ? caught.message : 'The settings were not saved.' })
    } finally {
      setBusy(false)
    }
  }

  /** Reads the chosen file and asks before replacing the instructions. */
  async function chooseFile(file: File | undefined): Promise<void> {
    if (fileInput.current) fileInput.current.value = ''
    if (!file) return
    const markdown = await file.text()
    if (!markdown.trim()) return setStatus({ kind: 'error', text: `${file.name} is empty.` })
    if (markdown.length > BILLING_NOTE_INSTRUCTIONS_MAX_CHARS) return setStatus({ kind: 'error', text: `${file.name} is too long (at most ${BILLING_NOTE_INSTRUCTIONS_MAX_CHARS.toLocaleString()} characters).` })
    setPendingUpload({ name: file.name, markdown })
  }

  async function upload(): Promise<void> {
    if (!pendingUpload) return
    setBusy(true)
    setStatus(null)
    try {
      const saved = await saveBillingNoteAi({ instructionsMarkdown: pendingUpload.markdown })
      setData((current) => (current ? { ...current, instructions: saved.instructions } : saved))
      setPendingUpload(null)
      setShowInstructions(true)
      setStatus({ kind: 'saved', text: 'GPT instructions uploaded.' })
    } catch (caught) {
      setStatus({ kind: 'error', text: caught instanceof Error ? caught.message : 'The instructions were not uploaded.' })
      setPendingUpload(null)
    } finally {
      setBusy(false)
    }
  }

  /** Saves the instructions as `billing-note.md` on this computer. */
  function download(): void {
    if (!data?.instructions.exists) return
    const url = URL.createObjectURL(new Blob([data.instructions.markdown], { type: 'text/markdown;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'billing-note.md'
    link.click()
    URL.revokeObjectURL(url)
  }

  const actions = canEdit ? (
    <div className={LAYOUT_STYLES.actions}>
      {dirty ? (
        <button className={STYLES.ghostButton} disabled={busy} onClick={() => data && setDraft(data.settings)} type="button">
          Undo changes
        </button>
      ) : null}
      {/* The place is kept; the button shows only while the settings differ from what is saved. */}
      <button aria-hidden={!dirty} className={`${STYLES.saveChanges}${dirty ? '' : ' invisible'}`} data-kr-element="save-billing-note-ai" disabled={!dirty || busy} onClick={() => void saveSettings()} type="button">
        {busy ? 'Saving...' : 'Save Changes'}
      </button>
    </div>
  ) : null

  return (
    <KRModuleCard
      actions={actions}
      component="BillingNoteAiCard"
      krId="billing-note-ai"
      note={canEdit ? 'The AI billing note in the Workstream Entry Context: what it sends, its limit, and the GPT instructions the model follows.' : 'Only Super Admin can change the AI billing note.'}
      title="AI billing note"
    >
      <div className={LAYOUT_STYLES.body} data-kr-element="billing-note-ai-card">
        {!data ? loadError ? <p className={STYLES.error} role="alert">{loadError}</p> : <RainbowBusySpinner busy hideWhenIdle={false} label="Loading the AI billing note..." size={16} /> : null}
        {data ? (
          <>
            {/* Settings: on, past entries sent, hourly limit */}
            <div className={LAYOUT_STYLES.row} data-kr-element="billing-note-ai-settings-row">
              <label className={`${LAYOUT_STYLES.field} ${STYLES.label}`}>
                <input checked={draft.enabled} disabled={!canEdit || busy} onChange={(event) => setDraft((current) => ({ ...current, enabled: event.target.checked }))} type="checkbox" />
                On
              </label>
              <label className={`${LAYOUT_STYLES.field} ${STYLES.label}`} title="How many of the client's latest time entries (by anyone) are sent when Past billing is on">
                Past entries sent
                <input className={STYLES.number} disabled={busy} max={50} min={0} onChange={(event) => setDraft((current) => ({ ...current, pastEntries: whole(event.target.value, 0, 50) }))} readOnly={!canEdit} type="number" value={draft.pastEntries} />
              </label>
              <label className={`${LAYOUT_STYLES.field} ${STYLES.label}`} title="Most suggestions one person may ask for in an hour">
                Limit an hour
                <input className={STYLES.number} disabled={busy} max={1000} min={1} onChange={(event) => setDraft((current) => ({ ...current, hourlyLimit: whole(event.target.value, 1, 1000) }))} readOnly={!canEdit} type="number" value={draft.hourlyLimit} />
              </label>
            </div>

            {/* GPT instructions: status, Show, Download, Upload .md */}
            <div className={LAYOUT_STYLES.row} data-kr-element="billing-note-ai-instructions-row">
              <h4 className={STYLES.heading}>GPT instructions</h4>
              <p className={STYLES.note}>{instructionsStatus(data.instructions)}</p>
              {data.instructions.exists ? (
                <>
                  <button className={STYLES.ghostButton} onClick={() => setShowInstructions((shown) => !shown)} type="button">
                    {showInstructions ? 'Hide' : 'Show'}
                  </button>
                  <button className={STYLES.ghostButton} onClick={download} type="button">
                    Download .md
                  </button>
                </>
              ) : null}
              {canEdit ? (
                <>
                  <button className={STYLES.ghostButton} data-kr-element="upload-billing-note-instructions" disabled={busy} onClick={() => fileInput.current?.click()} type="button">
                    Upload .md
                  </button>
                  <input accept=".md,.markdown,.txt,text/markdown,text/plain" className="hidden" onChange={(event) => void chooseFile(event.target.files?.[0])} ref={fileInput} type="file" />
                  <button className={STYLES.ghostButton} data-kr-element="billing-note-ai-test" disabled={busy} onClick={() => setTestOpen(true)} title="Send a sample note to a model of your choice and see its answer" type="button">
                    Test
                  </button>
                </>
              ) : null}
            </div>
            {showInstructions && data.instructions.exists ? (
              <div className={`${LAYOUT_STYLES.viewer} ${STYLES.viewer}`} data-kr-element="billing-note-ai-instructions">
                <InstructionsDocument blocks={blocks} />
              </div>
            ) : null}
            {status ? <p className={status.kind === 'saved' ? STYLES.saved : STYLES.error} role={status.kind === 'error' ? 'alert' : 'status'}>{status.text}</p> : null}
          </>
        ) : null}
      </div>
      <U6ConfirmationDialog
        busy={busy}
        busyLabel="Uploading..."
        cancelLabel="Cancel"
        confirmLabel="Replace"
        description={pendingUpload ? `${pendingUpload.name} (${pendingUpload.markdown.length.toLocaleString()} characters) becomes the GPT instructions for every billing note from now on. The current file is kept in the history folder.` : ''}
        onCancel={() => setPendingUpload(null)}
        onConfirm={() => void upload()}
        open={pendingUpload !== null}
        title="Replace the GPT instructions?"
      />
      {canEdit ? <BillingNoteTestDialog onClose={() => setTestOpen(false)} open={testOpen} /> : null}
    </KRModuleCard>
  )
}
