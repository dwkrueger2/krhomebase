'use client'
// file: apps/web/features/contact-reading/components/ContactReadingTestDialog.client.tsx
/**
 * Test Read with AI (web patch 636; the requester, Dec 2, 2026), opened by **Test** on its card (super admin). Sends an
 * editable made-up sample to a chosen model (or the firm default) and shows the fields read, the fields left out, the reply
 * as written, tokens, cost and times. The pattern is the AI billing note's test.
 *
 * Nothing is saved, so closing does not ask. A custom `role="dialog"` drawn into the page's body (root `AGENTS.md`,
 * User-Response Dialog Standard). Escape, the backdrop and Close close it; an answer after closing is ignored.
 */

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CONTACT_READING_TEST_SAMPLE, CONTACT_READING_TEXT_MAX_CHARS, type ContactReadingTestData, type GptModelChoicesData } from '@krhomebase/contracts'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { secondsText } from '@/features/billing-note/billingNoteText'
import { costText } from '@/features/billing-note/components/BillingNoteTestDialog.client'
import { fetchGptModels } from '@/features/gpt/api.client'
import { pickedModelLine, withModelLine } from '@/features/gpt/modelInUse'
import { diagnosisLabel, diagnosisLines, type GptProblem } from '@/features/gpt/gptDiagnosis'
import { L } from '@/lib/KRUtilities'
import { ContactReadingApiError, testContactReading } from '../api.client'
import { failureLine, readingLines } from '../contactReadingText'

export interface ContactReadingTestDialogProps {
  open: boolean
  onClose: () => void
}

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  backdrop: 'bg-(--kr-theme-brand-secondary)/40',
  dialog: 'rounded-[4px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) shadow-[0_18px_50px_rgba(16,42,58,0.22)] text-(color:--kr-theme-text)',
  title: 'm-0 text-[14px] leading-tight font-semibold',
  heading: 'm-0 text-[10.5px] leading-tight font-semibold uppercase tracking-[0.045em] text-(color:--kr-theme-text-muted)',
  label: 'text-[12px] font-semibold',
  select: 'h-[24px] max-w-[340px] px-[3px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] text-(color:--kr-theme-text)',
  textarea: 'w-full resize-y rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) px-[4px] py-[3px] text-[12.5px] leading-[1.3] text-(color:--kr-theme-text)',
  term: 'text-[12px] leading-tight font-semibold',
  value: 'text-[12px] leading-tight break-words whitespace-pre-wrap',
  note: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  warning: 'm-0 text-[12px] leading-snug text-(color:--kr-theme-warning)',
  error: 'm-0 text-[12px] font-semibold text-(color:--kr-theme-danger)',
  pre: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface) font-mono text-[11.5px] leading-snug whitespace-pre-wrap break-words',
  summary: 'cursor-pointer text-[12px] font-semibold',
  ghostButton:
    'inline-flex min-h-[24px] cursor-pointer items-center rounded-[2px] border border-(--kr-theme-line) bg-transparent px-[8px] py-[2px] text-[12px] font-extrabold text-(color:--kr-theme-text) disabled:cursor-not-allowed disabled:opacity-[0.56] hover:enabled:border-(--kr-theme-brand-primary)',
  primaryButton:
    'inline-flex min-h-[24px] cursor-pointer items-center rounded-[2px] border border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) px-[10px] py-[2px] text-[12px] font-extrabold text-(color:--kr-theme-text-inverse) disabled:cursor-not-allowed disabled:opacity-[0.56]',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  backdrop: 'p-[10px] fixed inset-0 z-[1000] flex items-center justify-center',
  dialog: 'gap-[6px] p-[10px] w-full max-w-[760px] max-h-[90dvh] flex flex-col overflow-y-auto',
  header: 'gap-[6px] flex items-center justify-between',
  field: 'gap-x-[3px] inline-flex items-center',
  // Keeps its rows when the answer fills the dialog; the dialog scrolls instead
  text: 'shrink-0',
  facts: 'gap-x-[8px] gap-y-[1px] grid grid-cols-[92px_minmax(0,1fr)]',
  actions: 'gap-[6px] flex items-center justify-end',
  pre: 'p-[6px] m-0 max-h-[30dvh] overflow-auto',
  result: 'gap-[6px] flex flex-col',
} as const

/** The test dialog. */
export default function ContactReadingTestDialog({ onClose, open }: ContactReadingTestDialogProps) {
  const [models, setModels] = useState<GptModelChoicesData | null>(null)
  const [modelsError, setModelsError] = useState<string | null>(null)
  const [gptCode, setGptCode] = useState('')
  const [text, setText] = useState(CONTACT_READING_TEST_SAMPLE)
  const [busy, setBusy] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [result, setResult] = useState<ContactReadingTestData | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Why it failed, when the API explained it.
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
    setProblem(null)
    setResult(null)
    L(`[CONTACT_READING_TEST:143] send gptCode=${gptCode || 'default'}`)
    try {
      const answer = await testContactReading({ gptCode: gptCode || null, text })
      if (mine !== sendNumber.current) return
      L(`[CONTACT_READING_TEST:147] answered gptCode=${answer.model.gptCode ?? '-'} readable=${answer.reading !== null} elapsedMs=${answer.elapsedMs}`)
      setResult(answer)
    } catch (caught) {
      if (mine !== sendNumber.current) return
      L(`[CONTACT_READING_TEST:151] failed code=${caught instanceof ContactReadingApiError ? caught.code : 'unknown'}`)
      setError(failureLine(caught))
      setProblem(caught instanceof ContactReadingApiError && caught.diagnosis ? { ...caught.diagnosis, requestId: caught.requestId } : null)
    } finally {
      if (mine === sendNumber.current) setBusy(false)
    }
  }

  return createPortal(
    <div className={`${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`} data-kr-theme-scope="krhomebase" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div aria-labelledby="contact-reading-test-title" aria-modal="true" className={`${LAYOUT_STYLES.dialog} ${STYLES.dialog}`} data-kr-id="contact-reading-test-dialog" role="dialog">
        {/* Header */}
        <div className={LAYOUT_STYLES.header}>
          <h3 className={STYLES.title} id="contact-reading-test-title">Test Read with AI</h3>
          <button className={STYLES.ghostButton} onClick={close} type="button">
            Close
          </button>
        </div>
        <p className={STYLES.note}>A made-up sample. Nothing is created. The model may take up to 60 seconds.</p>

        {/* Model */}
        <label className={`${LAYOUT_STYLES.field} ${STYLES.label}`} data-kr-element="contact-reading-test-model-row">
          Model
          <select className={STYLES.select} data-kr-element="contact-reading-test-model" disabled={busy || !models} onChange={(event) => setGptCode(event.target.value)} value={gptCode}>
            <option value="">{firmDefault ? `Firm default (${firmDefault.gptCode} · ${firmDefault.name})` : 'Firm default (none set)'}</option>
            {models?.models.map((model) => (
              <option disabled={!model.usable} key={model.gptCode} value={model.gptCode}>
                {`${model.gptCode} · ${model.name}${model.isDefault ? ' (default)' : ''}${model.usable ? '' : ' (cannot be called)'}`}
              </option>
            ))}
          </select>
        </label>
        {modelsError ? <p className={STYLES.error}>{modelsError}</p> : null}

        {/* The text: the sample, editable */}
        <div className={LAYOUT_STYLES.header}>
          <h4 className={STYLES.heading}>The text</h4>
          <button className={STYLES.ghostButton} disabled={busy || text === CONTACT_READING_TEST_SAMPLE} onClick={() => setText(CONTACT_READING_TEST_SAMPLE)} title="Put the sample back" type="button">
            Sample
          </button>
        </div>
        <textarea aria-label="The text to send" className={`${LAYOUT_STYLES.text} ${STYLES.textarea}`} data-kr-element="contact-reading-test-text" disabled={busy} maxLength={CONTACT_READING_TEXT_MAX_CHARS} onChange={(event) => setText(event.target.value)} rows={8} value={text} />

        {/* Send and the wait */}
        <div className={LAYOUT_STYLES.actions}>
          {busy ? <RainbowBusySpinner busy hideWhenIdle={false} label={`Waiting for ${chosenName ?? 'the model'}... ${seconds}s`} size={14} /> : null}
          <button className={STYLES.primaryButton} data-kr-action="contact-reading-test-send" disabled={busy || !text.trim() || !models} onClick={() => void send()} title={withModelLine('Sends the text to the model chosen above.', pickedModelLine(models?.models ?? null, gptCode))} type="button">
            {busy ? 'Sending...' : 'Send'}
          </button>
        </div>
        {error ? <p className={STYLES.error} data-kr-element="contact-reading-test-error" role="alert">{error}</p> : null}
        {/* Why it failed: the kind of problem, what to do and the provider's words */}
        {error && problem ? (
          <div data-kr-element="contact-reading-test-problem">
            <p className={STYLES.error}>{diagnosisLabel(problem.kind)}</p>
            {diagnosisLines(problem).map((line) => (
              <p className={STYLES.note} key={line}>{line}</p>
            ))}
          </div>
        ) : null}

        {result ? (
          // The answer: the fields, the facts, the reply as written, and what was sent
          <section className={LAYOUT_STYLES.result} data-kr-element="contact-reading-test-result">
            <h4 className={STYLES.heading}>Fields read</h4>
            {result.reading ? (
              <>
                <div className={LAYOUT_STYLES.facts}>
                  {readingLines(result.reading).flatMap(([label, value]) => [
                    <span className={STYLES.term} key={label}>{label}</span>,
                    <span className={STYLES.value} key={`${label}-value`}>{value}</span>,
                  ])}
                </div>
                {result.reading.dropped.length ? <p className={STYLES.warning}>{`Left out, because it is not in the text: ${result.reading.dropped.join(', ')}.`}</p> : null}
              </>
            ) : (
              <p className={STYLES.error}>The reply could not be read. See it below.</p>
            )}
            <div className={LAYOUT_STYLES.facts}>
              <span className={STYLES.term}>Model</span>
              <span className={STYLES.value}>{`${result.model.gptCode} · ${result.model.name} (${result.route})`}</span>
              <span className={STYLES.term}>Tokens</span>
              <span className={STYLES.value}>{`${result.inputTokens.toLocaleString()} in · ${result.outputTokens.toLocaleString()} out · ${result.totalTokens.toLocaleString()} total · ${costText(result.totalCost)}`}</span>
              <span className={STYLES.term}>Time</span>
              <span className={STYLES.value}>{`${secondsText(result.modelMs)} the model · ${secondsText(result.elapsedMs)} in all`}</span>
            </div>
            <h4 className={STYLES.heading}>Reply as written</h4>
            <pre className={`${LAYOUT_STYLES.pre} ${STYLES.pre}`} data-kr-element="contact-reading-test-reply">{result.replyText || '(empty)'}</pre>
            <details>
              <summary className={STYLES.summary}>What was sent</summary>
              {result.messages.map((message) => (
                <div key={message.role}>
                  <h5 className={STYLES.heading}>{message.role === 'system' ? 'Built-in instructions' : 'The text'}</h5>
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
