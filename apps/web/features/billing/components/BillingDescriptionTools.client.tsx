'use client'
// file: apps/web/features/billing/components/BillingDescriptionTools.client.tsx
/**
 * The tools beside "Billing description" in the billing entry dialog (docs/21_WorkStream_WIP_Plan.md, stage B; B002,
 * the requester, Dec 9, 2026: "Have the dictate and Tidy up buttons next the 'Billing description'. The Tidy up will do
 * the AI work now."):
 *
 *  - **The microphone** (`DictationButton`, the note editors' own, on this computer only): words go in at the caret.
 *  - **Tidy** (the wand, with the note editors' rainbow ring): sends the description, with the context chosen beside
 *    it, to the firm's AI model for a billing description, hours and category (`suggestBillingNote`, the AI billing
 *    note's route). Only when pressed. The dialog lays the answer over the entry and marks what changed
 *    (`tidyBillingEntry.ts`).
 *  - **The context** (the requester's answer "In the dialog, beside Tidy (Recommended)"): Past billing and Notes, kept
 *    as the person's preference `billingNoteContext`, as Entry Context's block kept it.
 *
 * Without `tidy` (no client known) only the microphone shows. Density Contract; the page colors (the dialog is light).
 */

import { useEffect, useRef, useState, type RefObject } from 'react'
import { BILLING_NOTE_WORKSTREAM_MONTHS, type BillingNoteSuggestionData, type BillingNoteWorkstreamMonths, type WorkstreamSubgroup } from '@krhomebase/contracts'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { BillingNoteApiError, suggestBillingNote } from '@/features/billing-note/api.client'
import DictationButton, { type DictationControl } from '@/features/communications/components/DictationButton.client'
import { useModelInUse } from '@/features/gpt/useModelInUse.client'
import { withModelLine } from '@/features/gpt/modelInUse'
import { usePreferences } from '@/features/preferences/PreferencesProvider.client'
import { L } from '@/lib/KRUtilities'

/** What Tidy needs to know about the entry's client; left out, Tidy is not offered. */
export interface BillingTidyTarget {
  clientId: string
  /** The matter id for a matter number of the client (the AI is told the matter). */
  matterIdOf: (matterNumber: string) => string | null
  /** The WorkStream entry's types, when the entry was made from one. */
  types?: readonly WorkstreamSubgroup[]
}

export interface BillingDescriptionToolsProps {
  /** The description box. */
  textRef: RefObject<HTMLTextAreaElement | null>
  description: string
  matterNumber: string
  /** The date of the work as the AI is told it (YYYY-MM-DD). */
  workDate: string
  disabled: boolean
  tidy?: BillingTidyTarget
  /** Where the words not yet final, and the reasons, are shown (under the description). */
  line: HTMLElement | null
  onTidied: (answer: BillingNoteSuggestionData) => void
  /** A failure (or null when a new press starts). */
  onProblem: (problem: string | null) => void
}

const STYLES = {
  tool: 'w-[22px] h-[22px] p-0 inline-flex items-center justify-center cursor-pointer rounded-[3px] border border-(--kr-theme-line) bg-transparent text-[12px] leading-none font-normal text-(color:--kr-theme-text) hover:enabled:border-(--kr-theme-accent) hover:enabled:text-(color:--kr-theme-accent) disabled:cursor-not-allowed disabled:opacity-40',
  icon: 'size-[13px]',
  // The note editors' rainbow ring over the wand's border (web patch 690)
  rainbow: 'pointer-events-none rounded-[3px] [background:linear-gradient(135deg,#ff0000,#ff9900,#ffff00,#00cc00,#0066ff,#6600cc)] [mask:linear-gradient(#000_0_0)_content-box_exclude,linear-gradient(#000_0_0)]',
  choice: 'text-[11px] font-normal text-(color:--kr-theme-text-muted)',
  select: 'h-[20px] px-[2px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[11px] font-normal text-(color:--kr-theme-text)',
  line: 'text-[11px] font-normal text-(color:--kr-theme-text-muted)',
  waited: 'text-[10.5px] font-normal text-(color:--kr-theme-text-muted)',
} as const

const LAYOUT_STYLES = {
  tools: 'gap-[3px] flex flex-wrap items-center',
  wand: 'relative',
  rainbow: 'absolute inset-[-1px] p-px',
  choice: 'gap-[3px] inline-flex items-center',
  gap: 'ml-[3px]',
} as const

const MONTH_WORDS: Record<BillingNoteWorkstreamMonths, string> = { none: 'None', '1': '1 month', '3': '3 months', '6': '6 months', all: 'All' }

/** The microphone, Tidy and Tidy's context. */
export default function BillingDescriptionTools({ description, disabled, line, matterNumber, onProblem, onTidied, textRef, tidy, workDate }: BillingDescriptionToolsProps) {
  const { data, save } = usePreferences()
  const context = data.preferences.billingNoteContext
  const model = useModelInUse()
  const dictation = useRef<DictationControl | null>(null)
  const [busy, setBusy] = useState(false)
  const [seconds, setSeconds] = useState(0)

  // Seconds waited while Tidy is out (a thinking model may take up to 90 seconds).
  useEffect(() => {
    if (!busy) return
    setSeconds(0)
    const started = Date.now()
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 500)
    return () => window.clearInterval(timer)
  }, [busy])

  function changeContext(next: Partial<typeof context>): void {
    void save({ billingNoteContext: { ...context, ...next } }).catch((caught: unknown) => L(`[BILLING_DESCRIPTION_TOOLS:96] context not saved error=${caught instanceof Error ? caught.message : 'unknown'}`))
  }

  async function runTidy(): Promise<void> {
    if (!tidy || busy) return
    dictation.current?.stop()
    const text = description.trim()
    if (!text) {
      onProblem('Write the billing description first.')
      return
    }
    onProblem(null)
    setBusy(true)
    L(`[BILLING_DESCRIPTION_TOOLS:108] tidy pressed clientId=${tidy.clientId} characters=${text.length} model=${model.choice?.model?.gptCode ?? 'none'}`)
    try {
      const answer = await suggestBillingNote({ clientId: tidy.clientId, matterId: tidy.matterIdOf(matterNumber), noteText: text.slice(0, 20_000), workDate, types: [...(tidy.types ?? [])], context })
      L(`[BILLING_DESCRIPTION_TOOLS:111] tidied gptCode=${answer.model.gptCode ?? '-'} totalTokens=${answer.totalTokens} modelMs=${answer.modelMs}`)
      onTidied(answer)
    } catch (caught) {
      L(`[BILLING_DESCRIPTION_TOOLS:114] failed ${caught instanceof BillingNoteApiError ? `code=${caught.code} requestId=${caught.requestId ?? '-'}` : 'unknown'}`)
      onProblem(caught instanceof Error ? caught.message : 'The AI model did not answer.')
    } finally {
      setBusy(false)
    }
  }

  const noModel = model.choice !== null && !model.choice.model
  return (
    <span className={LAYOUT_STYLES.tools} data-kr-element="edit-time-fee-description-tools" role="toolbar" aria-label="Dictate or tidy the billing description">
      <DictationButton buttonClassName={STYLES.tool} control={dictation} disabled={disabled || busy} editorRef={textRef} line={line} lineClassName={STYLES.line} onInserted={() => undefined} />
      {tidy ? (
        <>
          {/* Tidy: the AI billing note, from the description and the context beside it */}
          <button
            aria-label="Tidy with AI"
            className={`${STYLES.tool} ${LAYOUT_STYLES.wand}`}
            data-kr-action="edit-time-fee-tidy"
            disabled={disabled || busy || noModel || !description.trim()}
            onClick={() => void runTidy()}
            onMouseDown={(event) => event.preventDefault()}
            title={withModelLine('Tidy with AI: sends the billing description (and the context beside it) to the AI model, which suggests the description, the hours and the category. Changed fields are marked.', model.line)}
            type="button"
          >
            <span aria-hidden="true" className={`${LAYOUT_STYLES.rainbow} ${STYLES.rainbow}`} />
            <KRHomebaseIcon className={STYLES.icon} name="wand" />
          </button>
          <label className={`${LAYOUT_STYLES.choice} ${LAYOUT_STYLES.gap} ${STYLES.choice}`} title="Send the client's latest time entries (by anyone), so the wording matches and similar entries are found">
            <input checked={context.pastBilling} data-kr-element="edit-time-fee-tidy-past-billing" disabled={disabled || busy} onChange={(event) => changeContext({ pastBilling: event.target.checked })} type="checkbox" />
            Past billing
          </label>
          <label className={`${LAYOUT_STYLES.choice} ${STYLES.choice}`} title="Send the client's earlier WorkStream notes">
            Notes
            <select className={STYLES.select} data-kr-element="edit-time-fee-tidy-notes" disabled={disabled || busy} onChange={(event) => changeContext({ workstreamMonths: event.target.value as BillingNoteWorkstreamMonths })} value={context.workstreamMonths}>
              {BILLING_NOTE_WORKSTREAM_MONTHS.map((months) => (
                <option key={months} value={months}>
                  {MONTH_WORDS[months]}
                </option>
              ))}
            </select>
          </label>
          {busy ? <RainbowBusySpinner busy hideWhenIdle={false} label={`Tidying... ${seconds}s`} size={12} /> : <span className={STYLES.waited} />}
        </>
      ) : null}
    </span>
  )
}
