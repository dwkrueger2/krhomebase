'use client'
// file: apps/web/features/gpt/components/GptPerformancePage.client.tsx
/**
 * Firm Settings → Firm IT → GPT Performance Reports (web patch 700; super admin; needs API patch 134 and GPT
 * migration GPT006; the requester, Dec 10, 2026: "I got the error 'The AI model did not answer in the expected
 * form' ... are we tracking this error ... so that we are not wasting GPT requests?"). The GPT Worker writes the
 * report: every AI request's outcome (answered, cut off, no text, not JSON, wrong form, refused by KR Homebase, provider
 * error, timed out) and, for a failure, the reply and what was sent, kept 7 days (`GET /api/v1/gpt/outcomes`).
 *
 * - **Models:** each model asked in the period, most failures first: requests, failures and their share, each outcome
 *   as a colored count, tokens and dollars spent on failures, and the last failure.
 * - **Failures:** the newest 100, each with its tries (finish reason, output tokens of the limit). **View** opens the
 *   kept reply (`GptFailedReplyView`), colored where it does not match.
 * - **Tidy test** (`GptTidyTestCard`), and the way to the other two tests (Firm → Billing Rates: the AI billing note's
 *   and Read with AI's Test).
 *
 * Days (1, 3 or 7) and one model may be chosen; a model editor's Report button opens the page on its model
 * (`gptReportRequest.ts`). Nothing is written; the Tidy test calls a real model when Send is pressed.
 *
 * @returns The page (`data-kr-id="GptPerformancePage"`).
 */

import { GPT_OUTCOME_ADVICE, GPT_OUTCOME_LABELS, GPT_OUTCOMES, type GptOutcome, type GptOutcomeFailure, type GptOutcomesData } from '@krhomebase/contracts'
import { useCallback, useEffect, useState } from 'react'
import { useShellNavigation } from '@/components/shell/shellNavigation'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { fetchGptOutcomes, gptErrorSentence } from '@/features/gpt/api.client'
import GptFailedReplyView, { GptOutcomePill, purposeLabel } from '@/features/gpt/components/GptFailedReplyView.client'
import GptTidyTestCard from '@/features/gpt/components/GptTidyTestCard.client'
import { outcomeTone, percentOf } from '@/features/gpt/gptOutcomeView'
import { subscribeGptReportRequest, takeGptReportRequest } from '@/features/gpt/gptReportRequest'
import { L } from '@/lib/KRUtilities'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  title: 'm-0 text-[14px] font-[800] text-(color:--kr-theme-text)',
  muted: 'm-0 text-[11px] leading-tight text-(color:--kr-theme-text-muted)',
  label: 'text-[12px] font-[700] text-(color:--kr-theme-text)',
  field:
    'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12.5px] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active)',
  button: 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-transparent text-[12px] font-[700] text-(color:--kr-theme-text) hover:bg-(--kr-theme-muted-surface) disabled:cursor-not-allowed disabled:opacity-55',
  card: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  cardTitle: 'm-0 text-[13px] font-[800] text-(color:--kr-theme-text)',
  table: 'w-full border-collapse text-[10pt] leading-tight text-(color:--kr-theme-text)',
  th: 'border-b border-(--kr-theme-line) text-center text-[10px] font-[850] uppercase tracking-[0.04em] text-(color:--kr-theme-text-muted)',
  thText: 'text-left',
  td: 'border-b border-(--kr-theme-line) align-top',
  num: 'text-right tabular-nums',
  center: 'text-center',
  rowChosen: 'bg-(--kr-theme-table-row-selected)',
  count: 'rounded-[2px] text-[10.5px] font-[800] tabular-nums',
  countGood: 'bg-[color-mix(in_srgb,var(--kr-theme-success)_18%,transparent)] text-(color:--kr-theme-text)',
  countWarn: 'bg-[color-mix(in_srgb,var(--kr-theme-warning)_24%,transparent)] text-(color:--kr-theme-text)',
  countBad: 'bg-[color-mix(in_srgb,var(--kr-theme-danger)_18%,transparent)] text-(color:--kr-theme-danger)',
  failShare: 'font-[800] text-(color:--kr-theme-danger)',
  link: 'cursor-pointer border-0 bg-transparent p-0 text-[12px] font-[700] text-(color:--kr-theme-brand-primary) underline hover:text-(color:--kr-theme-brand-primary-active)',
  small: 'text-[10.5px] text-(color:--kr-theme-text-muted)',
  error: 'm-0 text-[12px] font-[700] text-(color:--kr-theme-danger)',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  page: 'gap-[8px] grid min-w-0',
  header: 'gap-[6px] flex flex-wrap items-start justify-between',
  headerText: 'gap-[2px] grid min-w-0',
  controls: 'gap-x-[3px] gap-y-[3px] flex flex-wrap items-center',
  field: 'px-[4px] py-[2px] h-[24px]',
  button: 'px-[8px] py-[2px] min-h-[24px]',
  card: 'p-[8px] gap-[6px] grid min-w-0',
  tableWrap: 'overflow-x-auto',
  cell: 'px-[3px] py-[1px]',
  counts: 'gap-[2px] flex flex-wrap',
  count: 'px-[4px] py-0',
  links: 'gap-x-[8px] gap-y-[2px] flex flex-wrap items-center',
} as const

/** The day choices (the Worker keeps failures 7 days). */
const DAY_CHOICES = [1, 3, 7] as const

/** A count's color by its outcome. */
function countStyle(outcome: GptOutcome): string {
  const tone = outcomeTone(outcome)
  return tone === 'good' ? STYLES.countGood : tone === 'warn' ? STYLES.countWarn : STYLES.countBad
}

/** A failure's tries in a few words: "2 tries · MAX_TOKENS · 2,048 of 2,048 out". */
function triesWords(failure: GptOutcomeFailure): string {
  const attempts = failure.detail?.attempts ?? []
  if (!attempts.length) return '—'
  const last = attempts[attempts.length - 1]!
  return [
    `${attempts.length} ${attempts.length === 1 ? 'try' : 'tries'}`,
    last.finishReason,
    `${last.outputTokens.toLocaleString()} of ${last.maxOutputTokens.toLocaleString()} out`,
    last.thoughtsTokens ? `${last.thoughtsTokens.toLocaleString()} thinking` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** See the file comment. */
export default function GptPerformancePage() {
  const navigation = useShellNavigation()
  const [days, setDays] = useState<number>(7)
  const [gptCode, setGptCode] = useState<string | null>(() => takeGptReportRequest())
  const [report, setReport] = useState<GptOutcomesData | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [openRequestId, setOpenRequestId] = useState<string | null>(null)
  // Every model asked in the period (from an unfiltered read), so the Model list keeps them while one is chosen.
  const [modelChoices, setModelChoices] = useState<{ gptCode: string; name: string }[]>([])

  // A model editor's Report button while this page is already open.
  useEffect(
    () =>
      subscribeGptReportRequest(() => {
        const code = takeGptReportRequest()
        if (code) setGptCode(code)
      }),
    [],
  )

  const load = useCallback(async () => {
    setBusy(true)
    setProblem(null)
    try {
      const data = await fetchGptOutcomes(days, gptCode)
      setReport(data)
      if (!gptCode) setModelChoices(data.models.flatMap((model) => (model.gptCode ? [{ gptCode: model.gptCode, name: model.name }] : [])))
      L(`[GPT_PERFORMANCE:121] read days=${days} gptCode=${gptCode ?? '-'} models=${data.models.length} failures=${data.failures.length}`)
    } catch (error) {
      setProblem(gptErrorSentence(error, 'The report could not be read.'))
    } finally {
      setBusy(false)
    }
  }, [days, gptCode])

  useEffect(() => {
    void load()
  }, [load])

  const choices = gptCode && !modelChoices.some((choice) => choice.gptCode === gptCode) ? [...modelChoices, { gptCode, name: gptCode }] : modelChoices
  return (
    <div className={LAYOUT_STYLES.page} data-kr-id="GptPerformancePage">
      {/* Header: what the page is, the days and the model */}
      <div className={LAYOUT_STYLES.header}>
        <div className={LAYOUT_STYLES.headerText}>
          <h3 className={STYLES.title}>GPT Performance Reports</h3>
          <p className={STYLES.muted}>
            How each AI model answered. Failed replies are kept {report?.keepDays ?? 7} days with what was sent, then deleted. Failures do not count toward the hourly limits.
          </p>
        </div>
        <div className={LAYOUT_STYLES.controls}>
          <label className={STYLES.label} htmlFor="gpt-performance-days">
            Days
          </label>
          <select className={`${LAYOUT_STYLES.field} ${STYLES.field}`} data-kr-element="gpt-performance-days" id="gpt-performance-days" onChange={(event) => setDays(Number(event.target.value))} value={days}>
            {DAY_CHOICES.map((choice) => (
              <option key={choice} value={choice}>
                {choice === 1 ? 'Last day' : `Last ${choice} days`}
              </option>
            ))}
          </select>
          <label className={STYLES.label} htmlFor="gpt-performance-model">
            Model
          </label>
          <select className={`${LAYOUT_STYLES.field} ${STYLES.field}`} data-kr-element="gpt-performance-model" id="gpt-performance-model" onChange={(event) => setGptCode(event.target.value || null)} value={gptCode ?? ''}>
            <option value="">All models</option>
            {choices.map((choice) => (
              <option key={choice.gptCode} value={choice.gptCode}>
                {choice.name} ({choice.gptCode})
              </option>
            ))}
          </select>
          <button className={`${LAYOUT_STYLES.button} ${STYLES.button}`} data-kr-action="gpt-performance-refresh" disabled={busy} onClick={() => void load()} type="button">
            Refresh
          </button>
        </div>
      </div>

      {busy && !report ? <RainbowBusySpinner busy hideWhenIdle={false} label="Reading the report..." size={18} /> : null}
      {problem ? <p className={STYLES.error}>{problem}</p> : null}

      {/* Models */}
      {report ? (
        <section aria-label="Models" className={`${LAYOUT_STYLES.card} ${STYLES.card}`} data-kr-element="gpt-performance-models">
          <h4 className={STYLES.cardTitle}>Models</h4>
          {report.models.length ? (
            <div className={LAYOUT_STYLES.tableWrap}>
              <table className={STYLES.table}>
                <thead>
                  <tr>
                    <th className={`${LAYOUT_STYLES.cell} ${STYLES.th} ${STYLES.thText}`}>Model</th>
                    <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Requests</th>
                    <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Failed</th>
                    <th className={`${LAYOUT_STYLES.cell} ${STYLES.th} ${STYLES.thText}`}>By outcome</th>
                    <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`} title="Tokens spent on requests that failed">Failed tokens</th>
                    <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`} title="Dollars spent on requests that failed, from the saved rates">Failed cost</th>
                    <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Total cost</th>
                    <th className={`${LAYOUT_STYLES.cell} ${STYLES.th} ${STYLES.thText}`}>Last failure</th>
                  </tr>
                </thead>
                <tbody>
                  {report.models.map((model) => (
                    <tr className={model.gptCode && model.gptCode === gptCode ? STYLES.rowChosen : undefined} data-kr-element="gpt-performance-model-row" key={`${model.connectionId ?? model.name}`}>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>
                        {model.name}
                        {model.gptCode ? <span className={STYLES.small}> {model.gptCode}</span> : <span className={STYLES.small}> (deleted)</span>}
                      </td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td} ${STYLES.num}`}>{model.requests.toLocaleString()}</td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td} ${STYLES.num}`}>
                        <span className={model.failures ? STYLES.failShare : undefined}>{model.failures.toLocaleString()}</span> <span className={STYLES.small}>{percentOf(model.failures, model.requests)}</span>
                      </td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>
                        <span className={LAYOUT_STYLES.counts}>
                          {GPT_OUTCOMES.filter((outcome) => model.byOutcome[outcome]).map((outcome) => (
                            <span className={`${LAYOUT_STYLES.count} ${STYLES.count} ${countStyle(outcome)}`} key={outcome} title={outcome === 'success' ? undefined : GPT_OUTCOME_ADVICE[outcome]}>
                              {GPT_OUTCOME_LABELS[outcome]} {model.byOutcome[outcome]}
                            </span>
                          ))}
                        </span>
                      </td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td} ${STYLES.num}`}>{model.failedTokens.toLocaleString()}</td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td} ${STYLES.num}`}>${model.failedCost.toFixed(4)}</td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td} ${STYLES.num}`}>${model.totalCost.toFixed(4)}</td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>{model.lastFailureAt ? new Date(model.lastFailureAt).toLocaleString() : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className={STYLES.muted}>No AI requests in this period.</p>
          )}
        </section>
      ) : null}

      {/* The kept reply chosen below */}
      {openRequestId ? <GptFailedReplyView onClose={() => setOpenRequestId(null)} requestId={openRequestId} /> : null}

      {/* Failures */}
      {report ? (
        <section aria-label="Failures" className={`${LAYOUT_STYLES.card} ${STYLES.card}`} data-kr-element="gpt-performance-failures">
          <h4 className={STYLES.cardTitle}>Failures ({report.failures.length})</h4>
          {report.failures.length ? (
            <div className={LAYOUT_STYLES.tableWrap}>
              <table className={STYLES.table}>
                <thead>
                  <tr>
                    <th className={`${LAYOUT_STYLES.cell} ${STYLES.th} ${STYLES.thText}`}>When</th>
                    <th className={`${LAYOUT_STYLES.cell} ${STYLES.th} ${STYLES.thText}`}>For</th>
                    <th className={`${LAYOUT_STYLES.cell} ${STYLES.th} ${STYLES.thText}`}>Model</th>
                    <th className={`${LAYOUT_STYLES.cell} ${STYLES.th} ${STYLES.thText}`}>Outcome</th>
                    <th className={`${LAYOUT_STYLES.cell} ${STYLES.th} ${STYLES.thText}`}>Tries</th>
                    <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Tokens</th>
                    <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Cost</th>
                    <th className={`${LAYOUT_STYLES.cell} ${STYLES.th} ${STYLES.thText}`}>Asked by</th>
                    <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Reply</th>
                  </tr>
                </thead>
                <tbody>
                  {report.failures.map((failure) => (
                    <tr className={failure.requestId === openRequestId ? STYLES.rowChosen : undefined} data-kr-element="gpt-performance-failure-row" key={failure.requestId}>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>{new Date(failure.requestedAt).toLocaleString()}</td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>{purposeLabel(failure.purpose)}</td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>
                        {failure.modelName}
                        {failure.gptCode ? <span className={STYLES.small}> {failure.gptCode}</span> : null}
                      </td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>
                        <GptOutcomePill outcome={failure.outcome} />
                      </td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td} ${STYLES.small}`}>{triesWords(failure)}</td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td} ${STYLES.num}`}>{failure.totalTokens.toLocaleString()}</td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td} ${STYLES.num}`}>${failure.totalCost.toFixed(4)}</td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>{failure.requestedByEmail ?? '—'}</td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td} ${STYLES.center}`}>
                        {failure.kept ? (
                          <button className={STYLES.link} data-kr-action="gpt-performance-view-reply" onClick={() => setOpenRequestId(failure.requestId)} type="button">
                            View
                          </button>
                        ) : (
                          <span className={STYLES.small}>not kept</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className={STYLES.muted}>No failures in this period.</p>
          )}
        </section>
      ) : null}

      {/* Tests: the Tidy test here, the other two on Billing Rates */}
      <GptTidyTestCard initialGptCode={gptCode} />
      <div className={LAYOUT_STYLES.links}>
        <span className={STYLES.muted}>The AI billing note and Read with AI have their own Test:</span>
        <button className={STYLES.link} data-kr-action="gpt-performance-open-billing-rates" onClick={() => navigation.openSection('firm-settings', 'billing-rates')} type="button">
          Firm → Billing Rates
        </button>
      </div>
    </div>
  )
}
