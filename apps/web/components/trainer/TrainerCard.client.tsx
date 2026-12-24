'use client'
// file: apps/web/components/trainer/TrainerCard.client.tsx
/**
 * The card of one help tour step (look B, the requester, Dec 2, 2026): a folder tab with the step count, a cream sheet
 * with the title, the words, a drawing or the overlapping pictures, then Skip tour, Back and Next.
 *
 * It draws only; `TrainerOverlay` owns the position, the keyboard and what the buttons do.
 *
 * Web patch 694 (the requester, Dec 9, 2026: "Put a little "X" on the tab where it says "Step 6 of 7" that the user can
 * click to exit the tours"): the tab ends with a small X (`trainer-card-close`, the `close` icon) that ends the tour as
 * Skip tour does (`onSkip`, so the message after Skip is shown once, as before).
 *
 * Web patch 721 (stage 8, spoken guidance; the requester, Dec 24, 2026): a tour with a spoken script has a **Listen** row
 * above the buttons (`listen`): Listen, Pause or Resume, and the time with "AI-generated voice" while the recording is used,
 * as OpenAI's rules ask.
 */

import type { CSSProperties, Ref } from 'react'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import TrainerCascade from './TrainerCascade.client'
import { TrainerButton, TrainerDeveloperButtons, TrainerWords } from './TrainerParts.client'
import type { TrainerStep } from './trainerTypes'

const LAYOUT_STYLES = {
  card: 'fixed flex flex-col items-start',
  tab: 'pl-[14px] pr-[4px] pt-[4px] pb-[3px] gap-[8px] inline-flex items-center',
  close: 'size-[16px] p-0 inline-flex items-center justify-center',
  closeIcon: 'size-[11px]',
  sheet: 'px-[14px] pt-[10px] pb-[12px] w-full',
  title: 'm-0 mb-[4px]',
  body: 'm-0',
  art: 'mt-[8px]',
  listen: 'mt-[8px] gap-[8px] flex items-center',
  listenIcon: 'mr-[4px] size-[11px]',
  actions: 'mt-[10px] gap-[6px] flex items-center',
  spacer: 'flex-1',
} as const

const STYLES = {
  card: 'max-h-full overflow-y-auto text-(color:--kr-trainer-text) outline-none drop-shadow-[0_10px_18px_rgba(0,20,40,.3)]',
  tab: 'rounded-t-[4px] rounded-tr-[10px] bg-(--kr-trainer-tab) text-[11px] font-extrabold tracking-[.03em] text-(color:--kr-trainer-on-tab)',
  close: 'cursor-pointer rounded-[2px] border-0 bg-transparent text-(color:--kr-trainer-on-tab) opacity-80 hover:opacity-100 hover:bg-[rgba(255,255,255,.18)] focus-visible:outline focus-visible:outline-1 focus-visible:outline-(--kr-trainer-on-tab)',
  sheet: 'rounded-b-[4px] rounded-tr-[4px] border-t-[3px] border-t-(--kr-trainer-tab) bg-(--kr-trainer-paper)',
  title: 'text-[17px] leading-[1.2] font-bold',
  body: 'text-[13px] leading-[1.4]',
  listenStatus: 'text-[11px] leading-[1.2] tabular-nums text-(color:--kr-trainer-muted)',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** The card's width in pixels: wider for pictures, never wider than the window. */
export const cardWidth = (step: TrainerStep, hostWidth: number): number => Math.min(step.pictures?.length ? 420 : 340, hostWidth - 16)

/** The Listen row of a tour with a spoken script. */
export interface TrainerListen {
  /** The button's word: Listen, Pause or Resume. */
  label: string
  /** The line beside it: the length, or the time read so far. */
  status: string
  playing: boolean
  loading: boolean
  onToggle: () => void
}

export interface TrainerCardProps {
  tourId: string
  step: TrainerStep
  index: number
  count: number
  picture: number
  width: number
  nextLabel: string
  onNext: () => void
  onBack: () => void
  onSkip: () => void
  onPicture: (index: number) => void
  /** Internal Developers only. */
  onReport?: () => void
  onPick?: () => void
  /** Left out: the tour has no spoken script, or the browser cannot read aloud. */
  listen?: TrainerListen
  cardRef?: Ref<HTMLDivElement>
  style?: CSSProperties
}

/** Renders the card (`data-kr-element="trainer-step-<tour>-<step>"`, so a step can be named in feedback). */
export default function TrainerCard({ tourId, step, index, count, picture, width, nextLabel, onNext, onBack, onSkip, onPicture, onReport, onPick, listen, cardRef, style }: TrainerCardProps) {
  const first = index === 0 && picture === 0
  return (
    <div
      aria-labelledby="kr-trainer-title"
      aria-modal="true"
      className={`kr-trainer-enter ${LAYOUT_STYLES.card} ${STYLES.card}`}
      data-kr-element={`trainer-step-${tourId}-${step.id}`}
      ref={cardRef}
      role="dialog"
      style={{ ...style, width }}
      tabIndex={-1}
    >
      {/* Folder tab: the step count */}
      <span className={`${LAYOUT_STYLES.tab} ${STYLES.tab}`} data-kr-element="trainer-card-tab">
        Step {index + 1} of {count}
        <button aria-label="Close the tour" className={`${LAYOUT_STYLES.close} ${STYLES.close}`} data-kr-action="trainer-close" title="Close the tour (the same as Skip tour)" type="button" onClick={onSkip}>
          <KRHomebaseIcon className={LAYOUT_STYLES.closeIcon} name="close" />
        </button>
      </span>
      {/* Sheet: title, words, drawing or pictures, then the buttons */}
      <div className={`${LAYOUT_STYLES.sheet} ${STYLES.sheet}`} data-kr-element="trainer-card-sheet">
        <h2 className={`${LAYOUT_STYLES.title} ${STYLES.title}`} id="kr-trainer-title">
          {step.title}
        </h2>
        {step.body ? (
          <p className={`${LAYOUT_STYLES.body} ${STYLES.body}`}>
            <TrainerWords text={step.body} />
          </p>
        ) : null}
        {step.art ? <div className={LAYOUT_STYLES.art}>{step.art}</div> : null}
        {step.pictures?.length ? <TrainerCascade current={picture} onChoose={onPicture} pictures={step.pictures} width={width - 28} /> : null}
        {/* Listen: reads the tour aloud from this step; the tour moves on as each step ends */}
        {listen ? (
          <div className={LAYOUT_STYLES.listen} data-kr-element="trainer-card-listen">
            <TrainerButton action="trainer-listen" disabled={listen.loading} look="secondary" onClick={listen.onToggle} title="Read this tour aloud from this step. It moves on as each step ends.">
              <KRHomebaseIcon className={LAYOUT_STYLES.listenIcon} name={listen.playing ? 'pause' : 'play'} />
              {listen.label}
            </TrainerButton>
            <span className={STYLES.listenStatus} data-kr-element="trainer-listen-status">
              {listen.status}
            </span>
          </div>
        ) : null}
        <div className={LAYOUT_STYLES.actions} data-kr-element="trainer-card-actions">
          <TrainerButton action="trainer-skip" look="quiet" onClick={onSkip}>
            Skip tour
          </TrainerButton>
          <TrainerDeveloperButtons onPick={onPick} onReport={onReport} />
          <span className={LAYOUT_STYLES.spacer} />
          {first ? null : (
            <TrainerButton action="trainer-back" look="secondary" onClick={onBack}>
              Back
            </TrainerButton>
          )}
          <TrainerButton action="trainer-next" look="primary" onClick={onNext}>
            {nextLabel}
          </TrainerButton>
        </div>
      </div>
    </div>
  )
}
