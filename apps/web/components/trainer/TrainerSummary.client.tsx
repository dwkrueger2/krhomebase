'use client'
// file: apps/web/components/trainer/TrainerSummary.client.tsx
/**
 * The end of a help tour: every part bright and numbered, every short note at once, and the last line that says how to
 * see the tour again (the plan, section 4a). `TrainerOverlay` measures the notes and gives their places; before that
 * they are drawn unseen. With no room for every note, one numbered list is drawn instead.
 *
 * Web patch 650 (the requester, Dec 4, 2026): when the screen has another tour, the last line offers it (**Next tour:**
 * its name, the main button; Done becomes the second), and says to press the tour flag to see this one again.
 */

import type { Ref } from 'react'
import { TrainerButton, TrainerDeveloperButtons, TrainerLines, TrainerWords } from './TrainerParts.client'
import type { SummaryLayout } from './trainerSummaryLayout'
import type { TrainerBox, TrainerStep } from './trainerTypes'

const LAYOUT_STYLES = {
  note: 'px-[9px] py-[6px] fixed',
  pictures: 'mt-[6px] gap-[8px] grid',
  badge: 'fixed size-[20px] flex items-center justify-center',
  footer: 'px-[12px] py-[9px] gap-[8px] fixed flex flex-col',
  footerRow: 'gap-[8px] flex items-center',
  footerWords: 'min-w-0 flex-1',
  list: 'm-0 pl-[20px] gap-[3px] grid overflow-y-auto',
} as const

const STYLES = {
  sheet: 'rounded-b-[4px] rounded-tr-[4px] border-t-[3px] border-t-(--kr-trainer-tab) bg-(--kr-trainer-paper) text-(color:--kr-trainer-text) shadow-(--kr-trainer-note-shadow)',
  note: 'text-[12px] leading-[1.3]',
  noteTitle: 'block font-bold',
  picture: 'block overflow-hidden rounded-[3px] border border-(--kr-trainer-rule) bg-white',
  pictureTitle: 'text-[11.5px] leading-[1.25] font-bold',
  badge: 'rounded-full border-2 border-white bg-(--kr-trainer-tab) text-[11px] leading-none font-extrabold text-(color:--kr-trainer-on-tab) pointer-events-none',
  footer: 'text-[12.5px] leading-[1.35] outline-none',
  list: 'max-h-[45vh] list-decimal text-[12px] leading-[1.35]',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** A note's width: about half the window, wide enough for its pictures when it has them. */
export const noteWidth = (step: TrainerStep, hostWidth: number): number =>
  step.pictures?.length ? Math.min(hostWidth - 16, 30 + step.pictures.length * 196) : Math.min(296, Math.floor(hostWidth * 0.46))

export interface TrainerSummaryProps {
  tourId: string
  steps: readonly TrainerStep[]
  host: TrainerBox
  /** Each step's part; a step whose part left the screen has none. */
  parts: Readonly<Record<string, TrainerBox | undefined>>
  /** Where the notes go; null while they are being measured. */
  layout: SummaryLayout | null
  onBack: () => void
  onDone: () => void
  /** The next tour on this screen, offered beside Done. */
  nextTour?: { name: string; start: () => void }
  /** Internal Developers only. */
  onReport?: () => void
  onPick?: () => void
  footerRef?: Ref<HTMLDivElement>
  noteRef?: (id: string, element: HTMLElement | null) => void
}

/** Renders the summary (`data-kr-element="trainer-summary-<tour>"`). */
export default function TrainerSummary({ tourId, steps, host, parts, layout, onBack, onDone, nextTour, onReport, onPick, footerRef, noteRef }: TrainerSummaryProps) {
  const notes = layout?.mode === 'notes' ? layout.notes : null
  const asList = layout?.mode === 'list'
  return (
    <div data-kr-element={`trainer-summary-${tourId}`}>
      <TrainerLines lines={steps.map((step) => notes?.[step.id]?.line ?? [])} />

      {/* Numbers: one on the corner of each part */}
      {steps.map((step, index) => {
        const part = parts[step.id]
        return part ? (
          <span
            aria-hidden="true"
            className={`${LAYOUT_STYLES.badge} ${STYLES.badge}`}
            data-kr-element="trainer-summary-number"
            key={step.id}
            style={{ left: Math.max(host.left + 1, part.left - 10), top: Math.max(host.top + 1, part.top - 10) }}
          >
            {index + 1}
          </span>
        ) : null
      })}

      {/* Notes: each beside its part, or unseen while they are measured */}
      {asList
        ? null
        : steps.map((step, index) => {
            const box = notes?.[step.id]?.box
            return (
              <div
                className={`${box ? 'kr-trainer-enter' : ''} ${LAYOUT_STYLES.note} ${STYLES.sheet} ${STYLES.note}`}
                data-kr-element={`trainer-note-${tourId}-${step.id}`}
                key={step.id}
                ref={(element) => noteRef?.(step.id, element)}
                style={{ width: noteWidth(step, host.width), left: box?.left ?? host.left, top: box?.top ?? host.top, visibility: box ? undefined : 'hidden' }}
              >
                <span className={STYLES.noteTitle}>
                  {index + 1}. {step.title}
                </span>
                <TrainerWords text={step.summary.text} />
                {step.pictures?.length ? (
                  <div className={LAYOUT_STYLES.pictures} style={{ gridTemplateColumns: `repeat(${step.pictures.length}, minmax(0, 1fr))` }}>
                    {step.pictures.map((picture) => (
                      <span key={picture.id}>
                        <span className={STYLES.picture}>{picture.art}</span>
                        <span className={STYLES.pictureTitle}>{picture.title}</span>
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            )
          })}

      {/* Last line: how to see the tour again, then Back and Done; the list of notes when they do not fit */}
      <div
        aria-label="Summary of this help tour"
        aria-modal="true"
        className={`${LAYOUT_STYLES.footer} ${STYLES.sheet} ${STYLES.footer}`}
        data-kr-element="trainer-summary-footer"
        ref={footerRef}
        role="dialog"
        style={{ left: host.left + 8, width: host.width - 16, top: host.top + host.height - 8, transform: 'translateY(-100%)' }}
        tabIndex={-1}
      >
        {asList ? (
          <ol className={`${LAYOUT_STYLES.list} ${STYLES.list}`} data-kr-element="trainer-summary-list">
            {steps.map((step) => (
              <li key={step.id}>
                <strong>{/[.?!]$/.test(step.title) ? step.title : `${step.title}.`}</strong> <TrainerWords text={step.summary.text} />
              </li>
            ))}
          </ol>
        ) : null}
        <div className={LAYOUT_STYLES.footerRow}>
          <span className={LAYOUT_STYLES.footerWords}>
            <TrainerWords text="**That is everything.** Press the **tour flag** to see this again. Turn tours off or on in **User Settings, Preferences, Help tours**." />
          </span>
          <TrainerDeveloperButtons onPick={onPick} onReport={onReport} />
          <TrainerButton action="trainer-back" look="secondary" onClick={onBack}>
            Back
          </TrainerButton>
          <TrainerButton action="trainer-done" look={nextTour ? 'secondary' : 'primary'} onClick={onDone}>
            Done
          </TrainerButton>
          {nextTour ? (
            <TrainerButton action="trainer-next-tour" look="primary" onClick={nextTour.start} title={`Start the next tour: ${nextTour.name}`}>
              Next tour: {nextTour.name}
            </TrainerButton>
          ) : null}
        </div>
      </div>
    </div>
  )
}
