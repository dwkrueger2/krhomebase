'use client'
// file: apps/web/features/gpt/components/GptFailedReplyView.client.tsx
/**
 * One failed AI request, as the GPT Worker kept it for 7 days (web patch 700; super admin; the requester, Dec 10,
 * 2026: "keep both the failed reply and what was sent", and "color tools to show how the schema does not match").
 *
 * - **The reply**, line by line (`replyLines`): read as JSON it is printed again with indents, and a line the schema
 *   check points at is colored, red when KR Homebase could not use the reply because of it, amber for a warning, with
 *   the problem in words at the line's end. A reply cut off ends with a dashed "cut off here" line.
 * - **Missing fields**, the fields the schema asks for that the reply never had, each in red or amber.
 * - **Why**, the outcome's advice (`GPT_OUTCOME_ADVICE`) and the provider's failure or KR Homebase's refusal.
 * - **What was sent**: each message folded (system first), and the expected reply's JSON Schema.
 *
 * The text is client data: it is never logged; it is shown only here, to a super admin, and deleted by the Worker
 * after 7 days.
 *
 * @param props - The request id and the close handler.
 * @returns The viewer (`data-kr-element="gpt-failed-reply"`).
 */

import { GPT_OUTCOME_ADVICE, GPT_OUTCOME_LABELS, GPT_PURPOSE_LABELS, type GptFailedRequest, type GptGeneratePurpose } from '@krhomebase/contracts'
import { useEffect, useState } from 'react'
import KRCopyButton from '@/components/ui/KRCopyButton.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { fetchGptFailedRequest, gptErrorSentence } from '@/features/gpt/api.client'
import { mismatchWords, missingMismatches, outcomeTone, replyLines } from '@/features/gpt/gptOutcomeView'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  card: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  title: 'm-0 text-[13px] font-[800] text-(color:--kr-theme-text)',
  muted: 'text-[11px] text-(color:--kr-theme-text-muted)',
  heading: 'm-0 text-[11px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted)',
  closeButton: 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-transparent text-[12px] font-[700] text-(color:--kr-theme-text) hover:bg-(--kr-theme-muted-surface)',
  code: 'm-0 overflow-x-auto rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface) font-mono text-[11.5px] leading-[1.3] text-(color:--kr-theme-text)',
  line: 'whitespace-pre-wrap break-words',
  lineFatal: 'bg-[color-mix(in_srgb,var(--kr-theme-danger)_16%,transparent)] border-l-[3px] border-l-(--kr-theme-danger)',
  lineWarn: 'bg-[color-mix(in_srgb,var(--kr-theme-warning)_18%,transparent)] border-l-[3px] border-l-(--kr-theme-warning)',
  lineIdle: 'border-l-[3px] border-l-transparent',
  lineNote: 'font-sans text-[10.5px] font-[700]',
  noteFatal: 'text-(color:--kr-theme-danger)',
  noteWarn: 'text-(color:--kr-theme-text)',
  cutOff: 'border-t-2 border-dashed border-t-(--kr-theme-danger) font-sans text-[10.5px] font-[800] text-(color:--kr-theme-danger)',
  pillGood: 'rounded-[2px] bg-[color-mix(in_srgb,var(--kr-theme-success)_18%,transparent)] text-[11px] font-[800] text-(color:--kr-theme-text)',
  pillWarn: 'rounded-[2px] bg-[color-mix(in_srgb,var(--kr-theme-warning)_24%,transparent)] text-[11px] font-[800] text-(color:--kr-theme-text)',
  pillBad: 'rounded-[2px] bg-[color-mix(in_srgb,var(--kr-theme-danger)_18%,transparent)] text-[11px] font-[800] text-(color:--kr-theme-danger)',
  advice: 'm-0 text-[12px] leading-tight text-(color:--kr-theme-text)',
  missingFatal: 'rounded-[2px] border-l-[3px] border-l-(--kr-theme-danger) bg-[color-mix(in_srgb,var(--kr-theme-danger)_12%,transparent)] font-mono text-[11.5px] text-(color:--kr-theme-text)',
  missingWarn: 'rounded-[2px] border-l-[3px] border-l-(--kr-theme-warning) bg-[color-mix(in_srgb,var(--kr-theme-warning)_14%,transparent)] font-mono text-[11.5px] text-(color:--kr-theme-text)',
  legendSwatchFatal: 'inline-block h-[10px] w-[10px] rounded-[1px] bg-[color-mix(in_srgb,var(--kr-theme-danger)_40%,transparent)] border border-(--kr-theme-danger)',
  legendSwatchWarn: 'inline-block h-[10px] w-[10px] rounded-[1px] bg-[color-mix(in_srgb,var(--kr-theme-warning)_40%,transparent)] border border-(--kr-theme-warning)',
  summary: 'cursor-pointer text-[12px] font-[700] text-(color:--kr-theme-text)',
  error: 'm-0 text-[12px] font-[700] text-(color:--kr-theme-danger)',
  missingList: 'list-none',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  card: 'p-[8px] gap-[6px] grid min-w-0',
  header: 'gap-[6px] flex flex-wrap items-start justify-between',
  headerText: 'gap-[2px] grid min-w-0',
  headerActions: 'gap-[4px] flex items-center',
  closeButton: 'px-[8px] py-[2px] min-h-[24px]',
  block: 'gap-[3px] grid min-w-0',
  legend: 'gap-x-[8px] gap-y-[2px] flex flex-wrap items-center',
  legendItem: 'gap-x-[3px] inline-flex items-center',
  code: 'py-[3px] max-h-[420px] overflow-y-auto',
  line: 'px-[6px] py-0',
  lineNote: 'ml-[8px]',
  cutOff: 'mt-[2px] px-[6px] pt-[1px]',
  pill: 'px-[5px] py-[1px]',
  missingList: 'm-0 p-0 gap-[2px] grid',
  missing: 'px-[6px] py-[1px]',
  message: 'gap-[3px] grid',
} as const

/** The outcome as a colored pill. */
export function GptOutcomePill({ outcome }: { outcome: GptFailedRequest['outcome'] }) {
  const tone = outcomeTone(outcome)
  return (
    <span className={`${LAYOUT_STYLES.pill} ${tone === 'good' ? STYLES.pillGood : tone === 'warn' ? STYLES.pillWarn : STYLES.pillBad}`} data-kr-element="gpt-outcome-pill">
      {GPT_OUTCOME_LABELS[outcome]}
    </span>
  )
}

/** A purpose in words ("Tidy with AI"), or the code when it is not one KR Homebase knows. */
export function purposeLabel(purpose: string): string {
  return GPT_PURPOSE_LABELS[purpose as GptGeneratePurpose] ?? purpose
}

/**
 * A reply line by line, colored where the schema check points (see the file comment). Shared with the Tidy test.
 *
 * @param props - The reply as written, the mismatches and the outcome.
 * @returns The legend and the reply (`data-kr-element="gpt-failed-reply-text"`).
 */
export function GptReplyText({ replyText, mismatches, outcome }: { replyText: string; mismatches: GptFailedRequest['mismatches']; outcome: GptFailedRequest['outcome'] }) {
  const view = replyLines(replyText, mismatches, outcome)
  return (
    <div className={LAYOUT_STYLES.block}>
      <div className={LAYOUT_STYLES.legend}>
        <h5 className={STYLES.heading}>The reply{view.json ? ' (read as JSON, printed again)' : ' (as written)'}</h5>
        <span className={`${LAYOUT_STYLES.legendItem} ${STYLES.muted}`}>
          <span className={STYLES.legendSwatchFatal} /> could not be used
        </span>
        <span className={`${LAYOUT_STYLES.legendItem} ${STYLES.muted}`}>
          <span className={STYLES.legendSwatchWarn} /> warning
        </span>
      </div>
      <pre className={`${LAYOUT_STYLES.code} ${STYLES.code}`} data-kr-element="gpt-failed-reply-text">
        {replyText.trim() ? (
          view.lines.map((line, index) => {
            const mark = line.marks[0]
            return (
              <div className={`${LAYOUT_STYLES.line} ${STYLES.line} ${mark ? (mark.fatal ? STYLES.lineFatal : STYLES.lineWarn) : STYLES.lineIdle}`} key={index}>
                {line.text}
                {line.marks.map((found) => (
                  <span className={`${LAYOUT_STYLES.lineNote} ${STYLES.lineNote} ${found.fatal ? STYLES.noteFatal : STYLES.noteWarn}`} key={`${found.path}-${found.problem}`}>
                    ← {mismatchWords(found)}
                  </span>
                ))}
              </div>
            )
          })
        ) : (
          <div className={`${LAYOUT_STYLES.line} ${STYLES.line}`}>(no text)</div>
        )}
        {view.cutOff ? <div className={`${LAYOUT_STYLES.cutOff} ${STYLES.cutOff}`}>cut off here: the model reached its output limit</div> : null}
      </pre>
    </div>
  )
}

/** See the file comment. */
export default function GptFailedReplyView({ requestId, onClose }: { requestId: string; onClose: () => void }) {
  const [request, setRequest] = useState<GptFailedRequest | null | undefined>(undefined)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    setRequest(undefined)
    setProblem(null)
    fetchGptFailedRequest(requestId)
      .then((data) => {
        if (live) setRequest(data.request)
      })
      .catch((error: unknown) => {
        if (live) setProblem(gptErrorSentence(error, 'The kept reply could not be read.'))
      })
    return () => {
      live = false
    }
  }, [requestId])

  const missing = request ? missingMismatches(request.mismatches) : []
  return (
    <section aria-label="Kept reply" className={`${LAYOUT_STYLES.card} ${STYLES.card}`} data-kr-element="gpt-failed-reply">
      {/* Header: what it was for, the model, the outcome, when it goes */}
      <div className={LAYOUT_STYLES.header}>
        <div className={LAYOUT_STYLES.headerText}>
          <h4 className={STYLES.title}>{request ? `${purposeLabel(request.purpose)} · ${request.modelName}` : 'Kept reply'}</h4>
          <span className={STYLES.muted}>
            Request {requestId}
            {request ? ` · kept until ${new Date(request.expiresAt).toLocaleString()}` : ''}
          </span>
        </div>
        <div className={LAYOUT_STYLES.headerActions}>
          {request ? <GptOutcomePill outcome={request.outcome} /> : null}
          {request ? <KRCopyButton label="Copy reply" title="Copy the reply exactly as the model wrote it" value={request.replyText} /> : null}
          <button className={`${LAYOUT_STYLES.closeButton} ${STYLES.closeButton}`} data-kr-action="gpt-failed-reply-close" onClick={onClose} type="button">
            Close
          </button>
        </div>
      </div>

      {request === undefined && !problem ? <RainbowBusySpinner busy hideWhenIdle={false} label="Reading the kept reply..." size={18} /> : null}
      {problem ? <p className={STYLES.error}>{problem}</p> : null}
      {request === null ? <p className={STYLES.muted}>This reply is no longer kept (replies are kept 7 days), or it was never kept.</p> : null}

      {request ? (
        <>
          {/* Why: the advice for the outcome and the failure's own words */}
          <div className={LAYOUT_STYLES.block}>
            {request.outcome !== 'success' ? <p className={STYLES.advice}>{GPT_OUTCOME_ADVICE[request.outcome]}</p> : null}
            {request.refusal ? (
              <p className={STYLES.advice} data-kr-element="gpt-failed-reply-refusal">
                <strong>{request.refusal.code}</strong>
                {request.refusal.reason ? `: ${request.refusal.reason}` : ''}
              </p>
            ) : null}
          </div>

          {/* The reply, colored where it does not match */}
          <GptReplyText mismatches={request.mismatches} outcome={request.outcome} replyText={request.replyText} />

          {/* Fields the reply never had */}
          {missing.length ? (
            <div className={LAYOUT_STYLES.block}>
              <h5 className={STYLES.heading}>Missing from the reply</h5>
              <ul className={`${LAYOUT_STYLES.missingList} ${STYLES.missingList}`} data-kr-element="gpt-failed-reply-missing">
                {missing.map((found) => (
                  <li className={`${LAYOUT_STYLES.missing} ${found.fatal ? STYLES.missingFatal : STYLES.missingWarn}`} key={found.path}>
                    {found.path}: expected {found.expected}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* What was sent, folded */}
          <div className={LAYOUT_STYLES.block}>
            <h5 className={STYLES.heading}>What was sent</h5>
            {request.sent.map((message, index) => (
              <details className={LAYOUT_STYLES.message} key={index}>
                <summary className={STYLES.summary}>
                  {message.role === 'system' ? 'Instructions (system)' : message.role === 'user' ? 'The request (user)' : 'Assistant'} · {message.content.length.toLocaleString()} characters
                </summary>
                <pre className={`${LAYOUT_STYLES.code} ${STYLES.code}`}>
                  <div className={`${LAYOUT_STYLES.line} ${STYLES.line}`}>{message.content}</div>
                </pre>
              </details>
            ))}
            {request.schema ? (
              <details className={LAYOUT_STYLES.message}>
                <summary className={STYLES.summary}>Expected reply: {request.schema.name}</summary>
                <pre className={`${LAYOUT_STYLES.code} ${STYLES.code}`}>
                  <div className={`${LAYOUT_STYLES.line} ${STYLES.line}`}>{JSON.stringify(request.schema.schema, null, 2)}</div>
                </pre>
              </details>
            ) : null}
          </div>
        </>
      ) : null}
    </section>
  )
}
