'use client'
// file: apps/web/features/billing-note/components/BillingNoteSuggestBlock.client.tsx
/**
 * The AI billing note in Entry Context (web patch 609; the requester's plan, approved Dec 1, 2026): from the note being
 * written, the firm's AI model suggests a billing description (and hours and a category when the firm's GPT
 * instructions allow it), and warns when one of the client's past entries sounds the same.
 *
 *  - **Context** (kept as the preference `billingNoteContext`): Past billing (the client's latest entries, by anyone)
 *    and Past WorkStream notes (None, 1, 3 or 6 months, All). The note itself is always sent.
 *  - **Model:** the person's own (User Settings → Preferences → AI model), else the firm default; the API decides,
 *    the block shows the same choice (`chooseGptModel`).
 *  - **Suggest billing note** is sent only when pressed. The answer is editable; a past entry that sounds similar is a
 *    warning ("please review"), never a stop.
 *  - **Copy** puts the description on the clipboard. **Create Billing Entry** opens the billing area's own time entry
 *    dialog (`EditTimeAndFeeDialog`) filled with best-guess values: the client's matter (the composer's, else the
 *    General Matter), the date of the work, the description, hours, category, the person as staff at their default
 *    rate. Nothing is saved until Save Changes there (the billing area's write roles; a reader is told to copy).
 *
 * Web patch 610 (Dec 1, 2026): while Suggest waits, the seconds count beside the spinner (a thinking model may take
 * up to 90 seconds), and each press and its outcome are logged (`L`, never the note text).
 *
 * Web patch 612 (Dec 2, 2026, the requester): the response time stays beside the button after the answer (the whole wait,
 * and the model's part of it) until the next press or another client; an info button says how it works; a 3px Sea
 * Teal bar on the left marks the section (the clients below have a blue one); and the time entry dialog is drawn into the
 * page body, because Entry Context's sticky panel held it under the "Filter by activity" bar.
 *
 * Kept thin for the 300px sidebar. Density Contract; Communication Colors (the dark chat surface).
 */

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { BILLING_NOTE_WORKSTREAM_MONTHS, chooseGptModel, type BillingNoteSuggestionData, type BillingNoteWorkstreamMonths, type BillingRecord, type GptModelChoicesData, type WorkstreamSubgroup } from '@krhomebase/contracts'
import KRHomebaseIcon, { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { createTimeEntry, loadBilling } from '@/features/billing/api.client'
import type { BillingTimeEntry as DialogTimeEntry } from '@/features/billing/types'
import EditTimeAndFeeDialog from '@/features/billing/components/EditTimeAndFeeDialog.client'
import { fetchGptModels } from '@/features/gpt/api.client'
import { usePreferences } from '@/features/preferences/PreferencesProvider.client'
import { L } from '@/lib/KRUtilities'
import { BillingNoteApiError, suggestBillingNote } from '../api.client'
import { responseTimeText, type ResponseTime } from '../billingNoteText'
import BillingNoteInfoDialog from './BillingNoteInfoDialog.client'

export interface BillingNoteSuggestBlockProps {
  clientId: string
  /** The matter chosen in the composer, or null (the client's General Matter). */
  matterId: string | null
  /** The note as it is now: plain text and the date of the work (ISO), read when Suggest is pressed. */
  readNote: () => { text: string; activityAt: string | null }
  /** The types chosen for the note. */
  types: readonly WorkstreamSubgroup[]
}

const STYLES = {
  block: 'border-b border-l-[3px] border-b-(--kr-theme-communication-line) border-l-(--kr-theme-teal)',
  eyebrow: 'text-[10px] font-black uppercase tracking-[.08em] text-(color:--kr-theme-communication-accent)',
  model: 'min-w-0 truncate text-[10px] text-(color:--kr-theme-communication-text-subtle)',
  label: 'text-[11px] text-(color:--kr-theme-communication-text)',
  select: 'h-[20px] px-[2px] rounded-[2px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface) text-[11px] text-(color:--kr-theme-communication-text)',
  button:
    'h-[22px] px-[6px] cursor-pointer rounded-[3px] border border-(--kr-theme-communication-accent-strong) bg-transparent text-[11px] font-bold text-(color:--kr-theme-communication-text) disabled:cursor-not-allowed disabled:opacity-[0.5] hover:enabled:bg-(--kr-theme-communication-line)',
  iconButton:
    'size-[18px] cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-(color:--kr-theme-communication-text-muted) hover:border-(--kr-theme-communication-accent-strong) hover:text-(color:--kr-theme-communication-text)',
  icon: 'size-[11px]',
  textarea: 'w-full resize-y rounded-[2px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface) px-[4px] py-[2px] text-[11px] leading-[1.3] text-(color:--kr-theme-communication-text)',
  facts: 'text-[10.5px] text-(color:--kr-theme-communication-text-muted)',
  warning: 'm-0 text-[10.5px] leading-[1.3] text-(color:--kr-theme-warning)',
  error: 'm-0 text-[10.5px] leading-[1.3] font-bold text-(color:--kr-theme-danger)',
  status: 'm-0 text-[10px] text-(color:--kr-theme-communication-text-muted)',
} as const

const LAYOUT_STYLES = {
  // 5px after the 3px bar: the text stays 8px from the edge
  block: 'pr-[8px] pl-[5px] py-[4px] gap-[3px] grid',
  line: 'gap-[4px] flex min-w-0 items-center',
  grow: 'min-w-0 flex-1',
  choice: 'gap-[3px] inline-flex items-center',
  iconButton: 'flex shrink-0 items-center justify-center',
  dialogLayer: 'relative z-[1000]',
} as const

const MONTH_WORDS: Record<BillingNoteWorkstreamMonths, string> = { none: 'None', '1': '1 month', '3': '3 months', '6': '6 months', all: 'All' }

/** The date of the work as YYYY-MM-DD in this computer's time (today for Now). */
export function workDateOf(activityAt: string | null, now = new Date()): string {
  const date = activityAt ? new Date(activityAt) : now
  const day = Number.isNaN(date.getTime()) ? now : date
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
}

/** YYYY-MM-DD as the time entry dialog shows dates (MM/DD/YYYY). */
export const dialogDate = (workDate: string) => `${workDate.slice(5, 7)}/${workDate.slice(8, 10)}/${workDate.slice(0, 4)}`

/** The matter a new entry goes on: the composer's, else the client's General Matter (`.0`), else the first. */
export function entryMatterNumber(record: Pick<BillingRecord, 'matters'>, matterId: string | null): string {
  return record.matters.find((matter) => matter.id === matterId)?.matterNumber ?? record.matters.find((matter) => matter.matterNumber.endsWith('.0'))?.matterNumber ?? record.matters[0]?.matterNumber ?? ''
}

/** The AI billing note block. */
export default function BillingNoteSuggestBlock({ clientId, matterId, readNote, types }: BillingNoteSuggestBlockProps) {
  const { data, save } = usePreferences()
  const context = data.preferences.billingNoteContext
  const [models, setModels] = useState<GptModelChoicesData | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const [suggestion, setSuggestion] = useState<BillingNoteSuggestionData | null>(null)
  const [description, setDescription] = useState('')
  const [workDate, setWorkDate] = useState('')
  const [entryRecord, setEntryRecord] = useState<BillingRecord | null>(null)
  const [seconds, setSeconds] = useState(0)
  const [responseTime, setResponseTime] = useState<ResponseTime | null>(null)
  const [infoOpen, setInfoOpen] = useState(false)

  // The firm's models, read once, to name the one that will answer.
  useEffect(() => {
    let cancelled = false
    fetchGptModels()
      .then((found) => {
        if (!cancelled) setModels(found)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  // A new client starts clean.
  useEffect(() => {
    setSuggestion(null)
    setError(null)
    setStatus('')
    setResponseTime(null)
  }, [clientId])

  // Seconds waited, while Suggest is out.
  useEffect(() => {
    if (!busy) return
    setSeconds(0)
    const started = Date.now()
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 500)
    return () => window.clearInterval(timer)
  }, [busy])

  const model = useMemo(() => (models ? chooseGptModel(models.models, data.preferences.aiModelCode) : null), [data.preferences.aiModelCode, models])

  function changeContext(next: Partial<typeof context>): void {
    void save({ billingNoteContext: { ...context, ...next } }).catch((caught: unknown) => L(`[BILLING_NOTE_BLOCK:109] context not saved error=${caught instanceof Error ? caught.message : 'unknown'}`))
  }

  async function suggest(): Promise<void> {
    const note = readNote()
    L(`[BILLING_NOTE_BLOCK:142] suggest pressed clientId=${clientId} characters=${note.text.length} model=${model?.model?.gptCode ?? 'none'}`)
    if (!note.text.trim()) {
      setError('Write the note first.')
      return
    }
    const date = workDateOf(note.activityAt)
    setBusy(true)
    setError(null)
    setStatus('')
    setResponseTime(null)
    const started = Date.now()
    try {
      const answer = await suggestBillingNote({ clientId, matterId, noteText: note.text.slice(0, 20_000), workDate: date, types: [...types], context })
      const time = { totalMs: Date.now() - started, modelMs: answer.modelMs }
      setResponseTime(time)
      L(`[BILLING_NOTE_BLOCK:171] suggested gptCode=${answer.model.gptCode ?? '-'} totalTokens=${answer.totalTokens} totalMs=${time.totalMs} modelMs=${time.modelMs}`)
      setSuggestion(answer)
      setDescription(answer.description)
      setWorkDate(date)
    } catch (caught) {
      L(`[BILLING_NOTE_BLOCK:158] failed ${caught instanceof BillingNoteApiError ? `code=${caught.code} detail=${caught.detail ?? '-'} requestId=${caught.requestId ?? '-'}` : 'unknown'}`)
      setResponseTime({ totalMs: Date.now() - started, modelMs: null })
      setError(caught instanceof Error ? caught.message : 'The billing note was not suggested.')
    } finally {
      setBusy(false)
    }
  }

  function copy(): void {
    void navigator.clipboard?.writeText(description).then(
      () => setStatus('Copied the billing description.'),
      () => setStatus('The browser refused the clipboard.'),
    )
  }

  /** Reads the client's billing record, then opens the time entry dialog filled in. */
  async function openEntry(): Promise<void> {
    setStatus('')
    setError(null)
    try {
      const record = await loadBilling(clientId)
      if (!record.viewer.canWrite) {
        setError('You may not add billing entries. Copy the description instead.')
        return
      }
      setEntryRecord(record)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The billing record could not be read.')
    }
  }

  async function saveEntry(entry: DialogTimeEntry): Promise<void> {
    if (!entryRecord) return
    await createTimeEntry(clientId, {
      matterId: entryRecord.matters.find((matter) => matter.matterNumber === entry.matterNumber)?.id ?? entry.matterId,
      date: entry.date,
      description: entry.description,
      activityCategory: entry.activityCategory,
      kind: entry.kind,
      hours: entry.hours,
      rate: entry.rate,
      amount: entry.amount,
      billingStatus: entry.billingStatus,
      ...(entry.staffId ? { staffId: entry.staffId } : {}),
      internalTimeTracked: Boolean(entry.internalTimeTracked),
    })
    setEntryRecord(null)
    setStatus(`Billing entry saved on ${entry.matterNumber}.`)
  }

  return (
    <section className={`${LAYOUT_STYLES.block} ${STYLES.block}`} data-kr-element="entry-context-billing-note">
      {/* Header: what this is and the model that will answer */}
      <div className={LAYOUT_STYLES.line}>
        <span className={STYLES.eyebrow}>Billing note</span>
        <span className={`${LAYOUT_STYLES.grow} ${STYLES.model}`} title={model?.model ? `${model.model.name}${model.source === 'personal' ? ' (your model)' : ' (firm default)'}` : 'No AI model is set up'}>
          {model?.model ? `${model.model.gptCode}${model.source === 'personal' ? ' · yours' : ' · firm default'}` : models ? 'No AI model' : ''}
        </span>
        <button aria-haspopup="dialog" aria-label="How the billing note works" className={`${LAYOUT_STYLES.iconButton} ${STYLES.iconButton}`} data-kr-action="billing-note-info" onClick={() => setInfoOpen(true)} onMouseDown={(event) => event.preventDefault()} title="How the billing note works, and where its settings are" type="button">
          <KRHomebaseIcons.InfoLetter className={STYLES.icon} />
        </button>
      </div>

      {/* Context: past billing and WorkStream notes (the note is always sent) */}
      <div className={LAYOUT_STYLES.line} data-kr-element="billing-note-context-row">
        <label className={`${LAYOUT_STYLES.choice} ${STYLES.label}`} title="Send the client's latest time entries (by anyone), so the wording matches and similar entries are found">
          <input checked={context.pastBilling} onChange={(event) => changeContext({ pastBilling: event.target.checked })} type="checkbox" />
          Past billing
        </label>
        <label className={`${LAYOUT_STYLES.choice} ${STYLES.label}`} title="Send the client's earlier WorkStream notes">
          Notes
          <select className={STYLES.select} onChange={(event) => changeContext({ workstreamMonths: event.target.value as BillingNoteWorkstreamMonths })} value={context.workstreamMonths}>
            {BILLING_NOTE_WORKSTREAM_MONTHS.map((months) => (
              <option key={months} value={months}>
                {MONTH_WORDS[months]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className={LAYOUT_STYLES.line}>
        {/* Keeps the note's caret: the press does not take focus from the editor */}
        <button className={STYLES.button} data-kr-action="billing-note-suggest" disabled={busy || (models !== null && !model?.model)} onClick={() => void suggest()} onMouseDown={(event) => event.preventDefault()} type="button">
          {suggestion ? 'Suggest again' : 'Suggest billing note'}
        </button>
        {busy ? <RainbowBusySpinner busy hideWhenIdle={false} label={`Asking... ${seconds}s`} size={12} /> : responseTime ? <span className={STYLES.facts} data-kr-element="billing-note-response-time" title="Response time: the whole wait, and the AI model's part of it">{responseTimeText(responseTime)}</span> : null}
      </div>

      {suggestion ? (
        // The answer: editable description, hours and category, warnings, Copy and Create Billing Entry
        <>
          <textarea aria-label="Suggested billing description" className={STYLES.textarea} data-kr-element="billing-note-description" onChange={(event) => setDescription(event.target.value)} rows={4} value={description} />
          <div className={LAYOUT_STYLES.line}>
            <span className={`${LAYOUT_STYLES.grow} ${STYLES.facts}`}>
              {suggestion.hours !== null ? `${suggestion.hours.toFixed(1)} h` : 'Hours: none suggested'}
              {suggestion.activityCategory ? ` · ${suggestion.activityCategory}` : ''}
            </span>
            <button aria-label="Copy the billing description" className={`${LAYOUT_STYLES.iconButton} ${STYLES.iconButton}`} onClick={copy} title="Copy the billing description" type="button">
              <KRHomebaseIcon className={STYLES.icon} name="copy" />
            </button>
            <button className={STYLES.button} data-kr-action="billing-note-create-entry" disabled={!description.trim()} onClick={() => void openEntry()} title="Open the billing time entry dialog filled with these values" type="button">
              Create Billing Entry
            </button>
          </div>
          {suggestion.similarEntries.map((similar, index) => (
            <p className={STYLES.warning} data-kr-element="billing-note-similar" key={index}>
              {`Similar: the entry on ${similar.date}${similar.matterNumber ? ` (${similar.matterNumber})` : ''} sounds like this one${similar.reason ? `: ${similar.reason}` : ''}. Please review.`}
            </p>
          ))}
          <p className={STYLES.status}>{`Sent: the note${suggestion.sent.pastEntries ? `, ${suggestion.sent.pastEntries} past entries` : ''}${suggestion.sent.workstreamNotes ? `, ${suggestion.sent.workstreamNotes} notes` : ''}${suggestion.sent.instructions ? ', the firm instructions' : ''} · ${suggestion.totalTokens} tokens`}</p>
        </>
      ) : null}
      {error ? <p className={STYLES.error} role="alert">{error}</p> : null}
      {status ? <p className={STYLES.status} role="status">{status}</p> : null}

      <BillingNoteInfoDialog onClose={() => setInfoOpen(false)} open={infoOpen} />
      {/* The billing area's time entry dialog, in the page body: the sticky panel would hold it under the filter bar */}
      {entryRecord && suggestion
        ? createPortal(
            <div className={LAYOUT_STYLES.dialogLayer} data-kr-theme-scope="krhomebase">
              <EditTimeAndFeeDialog
                billingRates={{ classes: entryRecord.rateClasses ?? [], viewerUserId: entryRecord.viewer.userId }}
                matterNumbers={entryRecord.matters.map((matter) => matter.matterNumber)}
                matterTitles={Object.fromEntries(entryRecord.matters.map((matter) => [matter.matterNumber, matter.title]))}
                onCancel={() => setEntryRecord(null)}
                onSave={saveEntry}
                prefill={{
                  matterNumber: entryMatterNumber(entryRecord, matterId),
                  date: dialogDate(workDate),
                  description: description.trim(),
                  activityCategory: suggestion.activityCategory ?? undefined,
                  hours: suggestion.hours ?? undefined,
                }}
                staffOptions={entryRecord.staffOptions}
              />
            </div>,
            document.body,
          )
        : null}
    </section>
  )
}
