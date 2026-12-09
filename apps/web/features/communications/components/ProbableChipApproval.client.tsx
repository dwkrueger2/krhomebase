'use client'
// file: apps/web/features/communications/components/ProbableChipApproval.client.tsx
/**
 * **Approve auto chips** (web patch 687; voice notes stage V3b, `docs/20_Voice_Notes_Plan.md`, decision 4, answer B; the
 * requester, Dec 8, 2026: "have the > 85% confidence prompt the user to auto match ... Approve Auto Chips pop up and
 * [Text] --> [KRH Context] example something like Bob Smith ---> Bob Smith, Email, Phone etc"). Shown under the note right
 * after a tidied note is accepted, for the yellow names with exactly one sure match (`autoChipOffers`; the fuzzy
 * matcher's own decision with New contact's thresholds, question 6).
 *
 * One row per name, ticked: **[Bob Smith] → 307 Bob Smith · Client 307 · bob@example.com · (555) 010-0123 · Dallas**.
 * **Approve selected** hands the ticked ones to the editor, which turns each into its chip; **Not now** leaves them yellow.
 * Nothing becomes a chip without the press. It holds no note and calls nothing.
 */

import { useState } from 'react'
import type { AutoChipOffer } from '../probableMatches'

export interface ProbableChipApprovalProps {
  offers: readonly AutoChipOffer[]
  tone: 'dark' | 'page'
  /** The probable chips' ids the person approved. */
  onApprove: (ids: string[]) => void
  onDismiss: () => void
}

/** Color, type, border, and general-esthetic utilities, on the dark Communication Colors and on a page. */
const STYLES = {
  dark: {
    box: 'rounded-[3px] border border-(--kr-theme-workstream-tag-probable-line) bg-(--kr-theme-communication-composer-surface)',
    heading: 'text-[10.5px] font-bold uppercase tracking-[.04em] text-(color:--kr-theme-communication-text-muted)',
    row: 'text-[12px] text-(color:--kr-theme-communication-text)',
    words: 'font-semibold text-(color:--kr-theme-workstream-tag-probable-text)',
    arrow: 'text-(color:--kr-theme-communication-text-muted)',
    record: 'font-semibold text-(color:--kr-theme-communication-accent)',
    context: 'text-[11px] text-(color:--kr-theme-communication-text-muted)',
    keep: 'cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-[12px] font-bold text-(color:--kr-theme-communication-text) hover:border-(--kr-theme-communication-accent-strong)',
  },
  page: {
    box: 'rounded-[3px] border border-(--kr-theme-workstream-tag-probable-line) bg-(--kr-theme-card-surface)',
    heading: 'text-[10.5px] font-bold uppercase tracking-[.04em] text-(color:--kr-theme-text-muted)',
    row: 'text-[12px] text-(color:--kr-theme-text)',
    words: 'font-semibold text-[color-mix(in_srgb,var(--kr-theme-workstream-tag-probable-line)_35%,var(--kr-theme-text))]',
    arrow: 'text-(color:--kr-theme-text-muted)',
    record: 'font-semibold text-(color:--kr-theme-accent)',
    context: 'text-[11px] text-(color:--kr-theme-text-muted)',
    keep: 'cursor-pointer rounded-[3px] border border-(--kr-theme-line) bg-transparent text-[12px] font-bold text-(color:--kr-theme-text) hover:border-(--kr-theme-accent)',
  },
  // Approve is the step that changes the note: the brightest button in the box.
  approve: 'cursor-pointer rounded-[3px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[12px] font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-[0.56]',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  box: 'mt-[3px] px-[6px] py-[4px] gap-[3px] grid',
  head: 'gap-[6px] flex flex-wrap items-center justify-between',
  actions: 'gap-[4px] flex items-center',
  button: 'min-h-[22px] px-[8px] py-[2px]',
  list: 'm-0 p-0 gap-[2px] grid list-none',
  row: 'gap-x-[4px] flex flex-wrap items-baseline',
  check: 'mr-[2px] self-center',
} as const

/** See the file comment. */
export default function ProbableChipApproval({ offers, onApprove, onDismiss, tone }: ProbableChipApprovalProps) {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set(offers.map((offer) => offer.name.id)))
  const look = STYLES[tone]

  function toggle(id: string): void {
    setTicked((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div aria-label="Approve auto chips" className={`${LAYOUT_STYLES.box} ${look.box}`} data-kr-element="rich-note-auto-chips" role="region">
      {/* Head: what this is, and the two choices */}
      <div className={LAYOUT_STYLES.head}>
        <span className={look.heading}>Approve auto chips</span>
        <span className={LAYOUT_STYLES.actions}>
          <button className={`${LAYOUT_STYLES.button} ${look.keep}`} data-kr-element="rich-note-auto-chips-not-now" onClick={onDismiss} type="button">
            Not now
          </button>
          <button className={`${LAYOUT_STYLES.button} ${STYLES.approve}`} data-kr-element="rich-note-auto-chips-approve" disabled={!ticked.size} onClick={() => onApprove(offers.map((offer) => offer.name.id).filter((id) => ticked.has(id)))} type="button">
            Approve selected
          </button>
        </span>
      </div>
      {/* One row per yellow name: [words] → the record, and what makes it that record */}
      <ul className={LAYOUT_STYLES.list}>
        {offers.map((offer) => (
          <li key={offer.name.id}>
            <label className={`${LAYOUT_STYLES.row} ${look.row}`} data-kr-element="rich-note-auto-chip-row">
              <input checked={ticked.has(offer.name.id)} className={LAYOUT_STYLES.check} onChange={() => toggle(offer.name.id)} type="checkbox" />
              <span className={look.words}>{offer.name.text}</span>
              <span aria-hidden="true" className={look.arrow}>→</span>
              <span className={look.record}>{offer.match.candidate.label}</span>
              {offer.match.context ? <span className={look.context}>{offer.match.context}</span> : null}
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}
