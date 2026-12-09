'use client'
// file: apps/web/features/billing-note/components/BillingNoteTestDialog.client.tsx
/**
 * Test the AI billing note (web patch 610; the requester, Dec 1, 2026: "add a test button ... to test the GPT note.
 * Have a pop up with a canned response that can be edited, select the available models (default or others), send the
 * message and wait for response"). Opened by **Test** on Firm Settings → Billing Rates → AI billing note (super admin).
 *
 *  - **Model:** the firm default (named) or any model of the GPT Model Gateway (`fetchGptModels`); one KR Homebase
 *    cannot call is listed but cannot be chosen.
 *  - **The note** starts as the sample (`BILLING_NOTE_TEST_SAMPLE_NOTE`) and may be changed; **Sample** puts it back.
 *    **Sample past entries** sends three made-up entries (one sounds like the sample), so the similar-entry warning can
 *    be tried. No client's records are sent; the firm's uploaded GPT instructions are.
 *  - **Send** waits for the answer (up to 90 seconds in the API), counting the seconds. The answer shows the suggestion
 *    as the Entry Context would, the reply exactly as written, the model, route, tokens, cost and times, and "What was
 *    sent" (the system and user messages). A failure shows its sentence, the GPT Worker's code and the request id.
 *
 * Nothing is saved, so closing does not ask (only an audit row and the GPT usage row are written). A custom
 * `role="dialog"` drawn into the page's body with `data-kr-theme-scope="krhomebase"` (root `AGENTS.md`, User-Response
 * Dialog Standard). Escape, the backdrop and Close close it; an answer that arrives after closing is ignored.
 *
 * Dec 6, 2026 (date and time picker plan, stage D6): the date of the work is the family's `KRDatePicker`
 * (`components/ui/date-time`) in place of the browser's date box; it cannot be emptied, as before. Escape inside it is
 * the picker's (marked handled), so the dialog stays open.
 */

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BILLING_NOTE_TEST_SAMPLE_NOTE, BILLING_NOTE_TEXT_MAX_CHARS, type BillingNoteTestData, type GptModelChoicesData } from '@krhomebase/contracts'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import KRDatePicker from '@/components/ui/date-time/KRDatePicker.client'
import { fetchGptModels } from '@/features/gpt/api.client'
import { pickedModelLine, withModelLine } from '@/features/gpt/modelInUse'
import { L } from '@/lib/KRUtilities'
import { diagnosisLabel, diagnosisLines, type GptProblem } from '@/features/gpt/gptDiagnosis'
import { BillingNoteApiError, testBillingNote } from '../api.client'
import { secondsText } from '../billingNoteText'
import { workDateOf } from './BillingNoteSuggestBlock.client'

export interface BillingNoteTestDialogProps {
  open: boolean
  onClose: () => void
}

const LAYOUT_STYLES = {
  backdrop: 'p-[10px] fixed inset-0 z-[1000] flex items-center justify-center',
  dialog: 'gap-[6px] p-[10px] w-full max-w-[760px] max-h-[90dvh] flex flex-col overflow-y-auto',
  header: 'gap-[6px] flex items-center justify-between',
  row: 'gap-x-[8px] gap-y-[3px] flex flex-wrap items-center',
  field: 'gap-x-[3px] inline-flex items-center',
  // The date of the work: room for MM/DD/YYYY and the calendar button.
  date: 'w-[124px]',
  facts: 'gap-x-[8px] gap-y-[1px] grid grid-cols-[92px_minmax(0,1fr)]',
  actions: 'gap-[6px] flex items-center justify-end',
  pre: 'p-[6px] m-0 max-h-[30dvh] overflow-auto',
  result: 'gap-[6px] flex flex-col',
} as const

const STYLES = {
  backdrop: 'bg-(--kr-theme-brand-secondary)/40',
  dialog: 'rounded-[4px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) shadow-[0_18px_50px_rgba(16,42,58,0.22)] text-(color:--kr-theme-text)',
  title: 'm-0 text-[14px] leading-tight font-semibold',
  heading: 'm-0 text-[10.5px] leading-tight font-semibold uppercase tracking-[0.045em] text-(color:--kr-theme-text-muted)',
  label: 'text-[12px] font-semibold',
  select: 'h-[24px] max-w-[340px] px-[3px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] text-(color:--kr-theme-text)',
  date: 'h-[24px] px-[3px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] text-(color:--kr-theme-text)',
  textarea: 'w-full resize-y rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) px-[4px] py-[3px] text-[12.5px] leading-[1.3] text-(color:--kr-theme-text)',
  term: 'text-[12px] leading-tight font-semibold',
  value: 'text-[12px] leading-tight break-words',
  description: 'm-0 text-[12.5px] leading-snug font-semibold',
  note: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  warning: 'm-0 text-[12px] leading-snug text-(color:--kr-theme-warning)',
  error: 'm-0 text-[12px] font-semibold text-(color:--kr-theme-danger)',
  pre: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface) font-mono text-[11.5px] leading-snug whitespace-pre-wrap break-words',
  summary: 'cursor-pointer text-[12px] font-semibold',
  ghostButton:
    'inline-flex min-h-[24px] cursor-pointer items-center rounded-[2px] border border-(--kr-theme-line) bg-transparent px-[8px] py-[2px] text-[12px] font-extrabold text-(color:--kr-theme-text) disabled:cursor-not-allowed disabled:opacity-[0.56] hover:enabled:border-(--kr-theme-brand-primary)',
  primaryButton:
    'inline-flex min-h-[24px] cursor-pointer items-center rounded-[2px] border border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) px-[10px] py-[2px] text-[12px] font-extrabold text-(color:--kr-theme-text-inverse) disabled:cursor-not-allowed disabled:opacity-[0.56]',
} as const

/** "$0.0012" (four places: a test costs fractions of a cent). */
export const costText = (dollars: number) => `$${dollars.toFixed(4)}`

/** A failure as one line: the sentence, then the GPT Worker's code and the request id when known. */
export function testFailureText(error: unknown): string {
  if (!(error instanceof BillingNoteApiError)) return error instanceof Error ? error.message : 'The test did not complete.'
  const parts = [error.code, error.detail, error.requestId ? `request ${error.requestId}` : null].filter(Boolean)
  return `${error.message} (${parts.join(' · ')})`
}

/** The test dialog. */
export default function BillingNoteTestDialog({ open, onClose }: BillingNoteTestDialogProps) {
  const [models, setModels] = useState<GptModelChoicesData | null>(null)
  const [modelsError, setModelsError] = useState<string | null>(null)
  const [gptCode, setGptCode] = useState('')
  const [noteText, setNoteText] = useState(BILLING_NOTE_TEST_SAMPLE_NOTE)
  const [workDate, setWorkDate] = useState(() => workDateOf(null))
  const [samplePastEntries, setSamplePastEntries] = useState(true)
  const [busy, setBusy] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [result, setResult] = useState<BillingNoteTestData | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Why it failed, when the API explained it (web patch 612).
  const [problem, setProblem] = useState<GptProblem | null>(null)
  // Each send gets a number; an answer for an older send (or one after closing) is ignored.
  const sendNumber = useRef(0)

  // The models, read when the dialog first opens.
  useEffect(() => {
    if (!open || models) return
    let cancelled = false
    fetchGptModels()
      .then((found) => {
        if (!cancelled) setModels(found)
      })
      .catch((caught: unknown) => {
        if (!cancelled) setModelsError(caught instanceof Error ? caught.message : 'The models could not be read.')
      })
    return () => {
      cancelled = true
    }
  }, [models, open])

  // Seconds waited, while a send is out.
  useEffect(() => {
    if (!busy) return
    setSeconds(0)
    const started = Date.now()
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 500)
    return () => window.clearInterval(timer)
  }, [busy])

  // Escape closes.
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!open || typeof document === 'undefined') return null

  const firmDefault = models?.models.find((model) => model.isDefault) ?? null
  const chosenName = gptCode ? models?.models.find((model) => model.gptCode === gptCode)?.name : firmDefault?.name

  function close(): void {
    sendNumber.current += 1
    setBusy(false)
    onClose()
  }

  async function send(): Promise<void> {
    const mine = ++sendNumber.current
    setBusy(true)
    setError(null)
    setResult(null)
    L(`[BILLING_NOTE_TEST:131] send gptCode=${gptCode || 'default'} samplePastEntries=${samplePastEntries}`)
    try {
      const answer = await testBillingNote({ gptCode: gptCode || null, noteText: noteText.slice(0, BILLING_NOTE_TEXT_MAX_CHARS), workDate, samplePastEntries })
      if (mine !== sendNumber.current) return
      L(`[BILLING_NOTE_TEST:136] answered gptCode=${answer.model.gptCode} readable=${answer.suggestion !== null} elapsedMs=${answer.elapsedMs}`)
      setResult(answer)
    } catch (caught) {
      if (mine !== sendNumber.current) return
      L(`[BILLING_NOTE_TEST:140] failed ${caught instanceof BillingNoteApiError ? `code=${caught.code} detail=${caught.detail ?? '-'} requestId=${caught.requestId ?? '-'}` : 'unknown'}`)
      setError(testFailureText(caught))
      setProblem(caught instanceof BillingNoteApiError && caught.diagnosis ? { ...caught.diagnosis, requestId: caught.requestId } : null)
    } finally {
      if (mine === sendNumber.current) setBusy(false)
    }
  }

  return createPortal(
    <div className={`${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`} data-kr-theme-scope="krhomebase" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div aria-labelledby="billing-note-test-title" aria-modal="true" className={`${LAYOUT_STYLES.dialog} ${STYLES.dialog}`} data-kr-id="billing-note-test-dialog" role="dialog">
        {/* Header */}
        <div className={LAYOUT_STYLES.header}>
          <h3 className={STYLES.title} id="billing-note-test-title">Test the AI billing note</h3>
          <button className={STYLES.ghostButton} onClick={close} type="button">
            Close
          </button>
        </div>
        <p className={STYLES.note}>A sample note with the firm&apos;s GPT instructions; no client&apos;s records are sent. The model may take up to 90 seconds.</p>

        {/* Choices: model, date of the work, sample past entries */}
        <div className={LAYOUT_STYLES.row} data-kr-element="billing-note-test-choices-row">
          <label className={`${LAYOUT_STYLES.field} ${STYLES.label}`}>
            Model
            <select className={STYLES.select} data-kr-element="billing-note-test-model" disabled={busy || !models} onChange={(event) => setGptCode(event.target.value)} value={gptCode}>
              <option value="">{firmDefault ? `Firm default (${firmDefault.gptCode} · ${firmDefault.name})` : 'Firm default (none set)'}</option>
              {models?.models.map((model) => (
                <option disabled={!model.usable} key={model.gptCode} value={model.gptCode}>
                  {`${model.gptCode} · ${model.name}${model.isDefault ? ' (default)' : ''}${model.usable ? '' : ' (cannot be called)'}${model.ready || !model.usable ? '' : ' (not checked)'}`}
                </option>
              ))}
            </select>
          </label>
          <label className={`${LAYOUT_STYLES.field} ${STYLES.label}`}>
            Date of the work
            <KRDatePicker allowEmpty={false} aria-label="Date of the work" className={LAYOUT_STYLES.date} disabled={busy} fieldClassName={STYLES.date} value={workDate} onChange={(date) => date && setWorkDate(date)} />
          </label>
          <label className={`${LAYOUT_STYLES.field} ${STYLES.label}`} title="Three made-up past entries; one sounds like the sample note, so the similar-entry warning can be tried">
            <input checked={samplePastEntries} disabled={busy} onChange={(event) => setSamplePastEntries(event.target.checked)} type="checkbox" />
            Sample past entries
          </label>
        </div>
        {modelsError ? <p className={STYLES.error}>{modelsError}</p> : null}

        {/* The note: the sample, editable */}
        <div className={LAYOUT_STYLES.header}>
          <h4 className={STYLES.heading}>The note</h4>
          <button className={STYLES.ghostButton} disabled={busy || noteText === BILLING_NOTE_TEST_SAMPLE_NOTE} onClick={() => setNoteText(BILLING_NOTE_TEST_SAMPLE_NOTE)} title="Put the sample note back" type="button">
            Sample
          </button>
        </div>
        <textarea aria-label="The note to send" className={STYLES.textarea} data-kr-element="billing-note-test-note" disabled={busy} maxLength={BILLING_NOTE_TEXT_MAX_CHARS} onChange={(event) => setNoteText(event.target.value)} rows={5} value={noteText} />

        {/* Send and the wait */}
        <div className={LAYOUT_STYLES.actions}>
          {busy ? <RainbowBusySpinner busy hideWhenIdle={false} label={`Waiting for ${chosenName ?? 'the model'}... ${seconds}s`} size={14} /> : null}
          <button className={STYLES.primaryButton} data-kr-action="billing-note-test-send" disabled={busy || !noteText.trim() || !models} onClick={() => void send()} title={withModelLine('Sends the sample note to the model chosen above.', pickedModelLine(models?.models ?? null, gptCode))} type="button">
            {busy ? 'Sending...' : 'Send'}
          </button>
        </div>
        {error ? <p className={STYLES.error} data-kr-element="billing-note-test-error" role="alert">{error}</p> : null}
        {/* Why it failed: the kind of problem, what to do and the provider's words */}
        {error && problem ? (
          <div data-kr-element="billing-note-test-problem">
            <p className={STYLES.error}>{diagnosisLabel(problem.kind)}</p>
            {diagnosisLines(problem).map((line) => (
              <p className={STYLES.note} key={line}>{line}</p>
            ))}
          </div>
        ) : null}

        {result ? (
          // The answer: the suggestion, the facts, the reply as written, and what was sent
          <section className={LAYOUT_STYLES.result} data-kr-element="billing-note-test-result">
            <h4 className={STYLES.heading}>Suggestion</h4>
            {result.suggestion ? (
              <>
                <p className={STYLES.description}>{result.suggestion.description}</p>
                <p className={STYLES.note}>
                  {result.suggestion.hours !== null ? `${result.suggestion.hours.toFixed(1)} h` : 'Hours: none suggested'}
                  {result.suggestion.activityCategory ? ` · ${result.suggestion.activityCategory}` : ' · No category'}
                </p>
                {result.suggestion.similarEntries.map((similar, index) => (
                  <p className={STYLES.warning} key={index}>
                    {`Similar: the entry on ${similar.date}${similar.matterNumber ? ` (${similar.matterNumber})` : ''} sounds like this one${similar.reason ? `: ${similar.reason}` : ''}. Please review.`}
                  </p>
                ))}
              </>
            ) : (
              <p className={STYLES.error}>The reply could not be read as a suggestion (no JSON with a description). In the Entry Context this would be refused; see the reply below.</p>
            )}
            <div className={LAYOUT_STYLES.facts}>
              <span className={STYLES.term}>Model</span>
              <span className={STYLES.value}>{`${result.model.gptCode} · ${result.model.name} (${result.route})`}</span>
              <span className={STYLES.term}>Tokens</span>
              <span className={STYLES.value}>{`${result.inputTokens.toLocaleString()} in · ${result.outputTokens.toLocaleString()} out · ${result.totalTokens.toLocaleString()} total · ${costText(result.totalCost)}`}</span>
              <span className={STYLES.term}>Time</span>
              <span className={STYLES.value}>{`${secondsText(result.modelMs)} the model · ${secondsText(result.elapsedMs)} in all`}</span>
              <span className={STYLES.term}>Sent</span>
              <span className={STYLES.value}>{`The note${result.sent.pastEntries ? `, ${result.sent.pastEntries} sample past entries` : ''}${result.sent.instructions ? ', the firm instructions' : ', no firm instructions (none uploaded)'}`}</span>
            </div>
            <h4 className={STYLES.heading}>Reply as written</h4>
            <pre className={`${LAYOUT_STYLES.pre} ${STYLES.pre}`} data-kr-element="billing-note-test-reply">{result.replyText || '(empty)'}</pre>
            <details>
              <summary className={STYLES.summary}>What was sent</summary>
              {result.messages.map((message, index) => (
                <div key={index}>
                  <h5 className={STYLES.heading}>{message.role === 'system' ? 'System (frame and instructions)' : 'User'}</h5>
                  <pre className={`${LAYOUT_STYLES.pre} ${STYLES.pre}`}>{message.content}</pre>
                </div>
              ))}
            </details>
          </section>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}
