'use client'
// file: apps/web/features/gpt/components/GptTidyTestCard.client.tsx
/**
 * The Tidy test on GPT Performance Reports (web patch 700; super admin; the requester, Dec 10, 2026: "I do like the
 * idea of a tidy test page"). It sends one note to a chosen model, or the firm default, with the firm's two-part
 * instructions, as Tidy with AI does, but with no retry, so what the model does is seen as it is
 * (`POST /api/v1/firm/note-cleanup/test`). It starts with the made-up sample note (`NOTE_CLEANUP_TEST_SAMPLE_NOTE`),
 * which may be edited; never paste a real client's note here.
 *
 * The answer shows the outcome, Tidy's own check (`problem`), the tidied note, the names and tasks it found, the reply
 * colored where it does not match the expected reply (`GptReplyText`), the model, route, tokens, cost and times, and
 * the messages sent. Every test calls a real model and costs money; the hourly limit does not count it.
 *
 * @returns The card (`data-kr-element="gpt-tidy-test"`).
 */

import { NOTE_CLEANUP_TEST_SAMPLE_NOTE, type GptModelChoice, type NoteCleanupTestData } from '@krhomebase/contracts'
import { useEffect, useRef, useState } from 'react'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { fetchGptModels, gptErrorSentence, testNoteCleanup } from '@/features/gpt/api.client'
import { GptOutcomePill, GptReplyText } from '@/features/gpt/components/GptFailedReplyView.client'
import { pickedModelLine } from '@/features/gpt/modelInUse'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  card: 'rounded-[3px] border border-(--kr-theme-line) border-l-[3px] border-l-(--kr-theme-accent2) bg-(--kr-theme-card-surface)',
  title: 'm-0 text-[13px] font-[800] text-(color:--kr-theme-text)',
  muted: 'm-0 text-[11px] leading-tight text-(color:--kr-theme-text-muted)',
  label: 'text-[12px] font-[700] text-(color:--kr-theme-text)',
  heading: 'm-0 text-[11px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted)',
  field:
    'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12.5px] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active)',
  button: 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-transparent text-[12px] font-[700] text-(color:--kr-theme-text) hover:bg-(--kr-theme-muted-surface) disabled:cursor-not-allowed disabled:opacity-55',
  send: 'cursor-pointer rounded-[2px] border-0 bg-(--kr-theme-brand-primary) text-[12px] font-[800] text-white hover:bg-(--kr-theme-brand-primary-active) disabled:cursor-not-allowed disabled:opacity-55',
  note: 'm-0 rounded-[2px] bg-(--kr-theme-muted-surface) text-[12.5px] leading-tight text-(color:--kr-theme-text)',
  facts: 'text-[11.5px] text-(color:--kr-theme-text)',
  problem: 'm-0 text-[12px] font-[700] text-(color:--kr-theme-danger)',
  ok: 'm-0 text-[12px] font-[700] text-(color:--kr-theme-text)',
  summary: 'cursor-pointer text-[12px] font-[700] text-(color:--kr-theme-text)',
  code: 'm-0 max-h-[260px] overflow-auto rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface) whitespace-pre-wrap break-words font-mono text-[11.5px] leading-[1.3] text-(color:--kr-theme-text)',
  list: 'list-disc',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  card: 'p-[8px] gap-[6px] grid min-w-0',
  row: 'gap-x-[3px] gap-y-[3px] flex flex-wrap items-center',
  field: 'px-[4px] py-[2px] h-[24px] min-w-[220px]',
  text: 'px-[4px] py-[3px] w-full min-h-[72px]',
  button: 'px-[8px] py-[2px] min-h-[24px]',
  block: 'gap-[3px] grid min-w-0',
  note: 'px-[6px] py-[4px]',
  facts: 'gap-x-[10px] gap-y-[2px] flex flex-wrap',
  code: 'px-[6px] py-[3px]',
  list: 'm-0 pl-[16px] gap-[1px] grid',
} as const

/** See the file comment. */
export default function GptTidyTestCard({ initialGptCode = null }: { initialGptCode?: string | null }) {
  const [models, setModels] = useState<GptModelChoice[] | null>(null)
  const [gptCode, setGptCode] = useState<string | null>(initialGptCode)
  const [text, setText] = useState(NOTE_CLEANUP_TEST_SAMPLE_NOTE)
  const [busy, setBusy] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [answer, setAnswer] = useState<NoteCleanupTestData | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    let live = true
    fetchGptModels()
      .then((data) => {
        if (live) setModels(data.models.filter((model) => model.usable))
      })
      .catch(() => {
        if (live) setModels([])
      })
    return () => {
      live = false
      if (timer.current) clearInterval(timer.current)
    }
  }, [])

  // The report's chosen model becomes the test's model too.
  useEffect(() => setGptCode(initialGptCode), [initialGptCode])

  /** Sends the note once, counting the seconds. */
  async function send() {
    setBusy(true)
    setAnswer(null)
    setProblem(null)
    setSeconds(0)
    const started = Date.now()
    timer.current = setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 1000)
    try {
      setAnswer(await testNoteCleanup({ gptCode, text }))
    } catch (error) {
      setProblem(gptErrorSentence(error, 'The Tidy test did not complete.'))
    } finally {
      if (timer.current) clearInterval(timer.current)
      timer.current = null
      setBusy(false)
    }
  }

  const sendTip = ['Send this note to the model once, with no retry. It costs a real request.', pickedModelLine(models, gptCode)].filter(Boolean).join(' ')
  return (
    <section aria-label="Tidy test" className={`${LAYOUT_STYLES.card} ${STYLES.card}`} data-kr-element="gpt-tidy-test">
      {/* Header and the choices */}
      <h4 className={STYLES.title}>Tidy test</h4>
      <p className={STYLES.muted}>Sends one note to a model with the firm&apos;s Tidy instructions, with no retry, so you see what the model does. Use the made-up sample or your own words, never a real client&apos;s note.</p>
      <div className={LAYOUT_STYLES.row}>
        <label className={STYLES.label} htmlFor="gpt-tidy-test-model">
          Model
        </label>
        <select
          className={`${LAYOUT_STYLES.field} ${STYLES.field}`}
          data-kr-element="gpt-tidy-test-model"
          disabled={busy}
          id="gpt-tidy-test-model"
          onChange={(event) => setGptCode(event.target.value || null)}
          value={gptCode ?? ''}
        >
          <option value="">The firm default</option>
          {(models ?? []).map((model) => (
            <option key={model.gptCode} value={model.gptCode}>
              {model.name} ({model.gptCode}){model.isDefault ? ' · default' : ''}
            </option>
          ))}
        </select>
        <button className={`${LAYOUT_STYLES.button} ${STYLES.button}`} disabled={busy || text === NOTE_CLEANUP_TEST_SAMPLE_NOTE} onClick={() => setText(NOTE_CLEANUP_TEST_SAMPLE_NOTE)} type="button">
          Sample note
        </button>
        <button className={`${LAYOUT_STYLES.button} ${STYLES.send}`} data-kr-action="gpt-tidy-test-send" disabled={busy || !text.trim()} onClick={() => void send()} title={sendTip} type="button">
          {busy ? `Sending... ${seconds}s` : 'Send'}
        </button>
      </div>
      <textarea
        aria-label="Note to tidy"
        className={`${LAYOUT_STYLES.text} ${STYLES.field}`}
        data-kr-element="gpt-tidy-test-note"
        disabled={busy}
        maxLength={5000}
        onChange={(event) => setText(event.target.value)}
        value={text}
      />

      {busy ? <RainbowBusySpinner busy hideWhenIdle={false} label="Waiting for the model..." size={18} /> : null}
      {problem ? <p className={STYLES.problem}>{problem}</p> : null}

      {/* The answer */}
      {answer ? (
        <div className={LAYOUT_STYLES.block} data-kr-element="gpt-tidy-test-result">
          <div className={LAYOUT_STYLES.row}>
            <GptOutcomePill outcome={answer.outcome} />
            {answer.problem ? <p className={STYLES.problem}>Tidy would refuse it: {answer.problem}</p> : answer.result ? <p className={STYLES.ok}>Tidy would accept it.</p> : null}
          </div>
          <div className={`${LAYOUT_STYLES.facts} ${STYLES.facts}`}>
            <span>
              {answer.model.name}
              {answer.model.gptCode ? ` (${answer.model.gptCode})` : ''}
            </span>
            <span>route {answer.route}</span>
            <span>finish {answer.finishReason ?? '—'}</span>
            <span>
              {answer.inputTokens.toLocaleString()} in · {answer.outputTokens.toLocaleString()} out · {answer.totalTokens.toLocaleString()} tokens
            </span>
            <span>${answer.totalCost.toFixed(6)}</span>
            <span>
              model {(answer.modelMs / 1000).toFixed(1)}s · in all {(answer.elapsedMs / 1000).toFixed(1)}s
            </span>
          </div>
          {answer.result ? (
            <>
              <h5 className={STYLES.heading}>Tidied note</h5>
              <p className={`${LAYOUT_STYLES.note} ${STYLES.note}`}>{answer.result.note}</p>
              {answer.result.mentions.length ? (
                <>
                  <h5 className={STYLES.heading}>Names found</h5>
                  <ul className={`${LAYOUT_STYLES.list} ${STYLES.list} ${STYLES.facts}`}>
                    {answer.result.mentions.map((mention, index) => (
                      <li key={index}>
                        {mention.text} · {mention.kind}
                        {mention.hint ? ` · ${mention.hint}` : ''}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              {answer.result.tasks.length ? (
                <>
                  <h5 className={STYLES.heading}>Tasks found</h5>
                  <ul className={`${LAYOUT_STYLES.list} ${STYLES.list} ${STYLES.facts}`}>
                    {answer.result.tasks.map((task, index) => (
                      <li key={index}>{task.what}</li>
                    ))}
                  </ul>
                </>
              ) : null}
            </>
          ) : null}
          <GptReplyText mismatches={answer.mismatches} outcome={answer.outcome} replyText={answer.replyText} />
          <details>
            <summary className={STYLES.summary}>What was sent ({answer.messages.length} messages)</summary>
            {answer.messages.map((message, index) => (
              <pre className={`${LAYOUT_STYLES.code} ${STYLES.code}`} key={index}>
                {message.role}: {message.content}
              </pre>
            ))}
          </details>
        </div>
      ) : null}
    </section>
  )
}
