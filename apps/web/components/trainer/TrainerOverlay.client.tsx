'use client'
// file: apps/web/components/trainer/TrainerOverlay.client.tsx
/**
 * One open help tour, drawn into the window being taught (the main window, or a pop-out's own document).
 *
 * Stages: (1) on opening, keep the steps this person sees and whose parts are on the screen; (2) after each draw or
 * page change, measure the bright parts and the card, and place the card (`placeCard`) or the summary's notes
 * (`layoutSummary`); (3) move with Next, Back, Skip and the keys (`trainerSteps.ts`, `useTrainerFocus`); (4) tell the
 * parent how it ended. It reads the page and changes nothing on it.
 *
 * The grey layer covers the window, or only `host` (`cover="host"`, for a panel drawn inside the main window). The
 * layer sits under the app's dialogs, and the tour closes when one opens, so a warning is never hidden.
 *
 * Web patch 664 (the requester, Dec 6, 2026: the contact editor's tour flag was "unresponsive"): a tour that teaches a
 * dialog (`layer="dialog"`) is drawn over that dialog's layer (1000) and still under any dialog opened from it (1010
 * and up), which closes the tour anyway. Before, it opened behind the dialog and could not be seen.
 *
 * Web patch 721 (stage 8; the requester, Dec 24, 2026): a tour with a spoken script (`tour.narration`) is read aloud when the
 * person presses Listen, with the player of the spoken guides (`useNarration`). The reading leads: each step shows as it is
 * reached, and the summary at the end. Next and Back move the reading along; anything else stops it. Steps left out of the
 * tour are left out of the reading.
 */

import type { NarrationStep } from '@krhomebase/contracts'
import { useEffect, useLayoutEffect, useRef, useState, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import { clockWords } from '@/components/narration/narrationText'
import { useNarration } from '@/components/narration/useNarration.client'
import { useShellPreferences } from '@/components/shell/shellPreferences'
import TrainerBackdrop from './TrainerBackdrop.client'
import TrainerCard, { cardWidth, type TrainerListen } from './TrainerCard.client'
import { TrainerLines } from './TrainerParts.client'
import TrainerSkipNotice from './TrainerSkipNotice.client'
import TrainerSummary from './TrainerSummary.client'
import { placeCard, type TrainerCardPlace } from './trainerPlacement'
import { backPosition, nextIsSummary, nextPosition, skipPosition, stepsFor, TRAINER_START, type TrainerPosition } from './trainerSteps'
import { layoutSummary, type SummaryLayout } from './trainerSummaryLayout'
import { boxOf, findParts, growBox, measurePart, rightSideFree, TRAINER_ROOT_ID } from './trainerTargets'
import type { TrainerBox, TrainerTour } from './trainerTypes'
import { useTrainerFocus } from './useTrainerFocus.client'
import { useTrainerFrame } from './useTrainerFrame.client'

/** How a tour ended. `closed`: by another dialog, or nothing to show; it may open again another time. */
export type TrainerEnd = 'done' | 'skipped' | 'closed'

export interface TrainerOverlayProps {
  tour: TrainerTour
  /** The element that holds the screen being taught. Parts are looked for only inside it. */
  host: HTMLElement
  /** Grey the whole window `host` is in, or only `host`. */
  cover: 'window' | 'host'
  isDeveloper: boolean
  /** The one-time message after Skip was shown before. */
  noticeSeen: boolean
  onNoticeShown: () => void
  onEnd: (end: TrainerEnd) => void
  onOpenSettings?: () => void
  /** Internal Developers: report a marker of the tour; the tour closes. */
  onReport?: (marker: string) => void
  /** Internal Developers: pick a part of the window behind the tour. */
  onPick?: () => void
  /** Pick is on in this window: the tour lets go of the keyboard. */
  hold?: boolean
  /** The tour the summary offers next (web patch 650): this tour ends as done, then `start` opens that one. */
  next?: { name: string; start: () => void }
  /** `dialog`: `host` is (or is in) one of the app's dialogs, so the tour is drawn over it (web patch 664). */
  layer?: 'page' | 'dialog'
}

const LAYOUT_STYLES = {
  // Over pages and in-page pop-outs (300), under the app's dialogs (1000 and up).
  root: 'relative z-[900]',
  // Over the dialog being taught (1000), under a dialog opened from it (1010 and up; web patch 664).
  rootOverDialog: 'relative z-[1005]',
} as const

const STYLES = {
  root: 'font-(family-name:--kr-theme-font-body)',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Space between a part and its outline: tighter in the summary, where the parts are side by side. */
const STEP_PAD = 4
const SUMMARY_PAD = 1

/** A tour with no spoken script. One array, so the reading's effects do not run again on each draw. */
const NO_STEPS: readonly NarrationStep[] = []

/** React passes a press in a portal on to the parents in the tree; a tour's presses stay in it. */
const keepInside = (event: SyntheticEvent): void => event.stopPropagation()

interface Measured {
  host: TrainerBox
  parts: Record<string, TrainerBox | undefined>
  card: TrainerCardPlace | null
  summary: SummaryLayout | null
}

/** The notes' sizes, kept for the list, where the notes are not drawn and cannot be measured. */
interface NoteSizes {
  hostWidth: number
  footer: number
  notes: Record<string, { width: number; height: number }>
}

/** Draws the open tour. */
export default function TrainerOverlay({ tour, host, cover, isDeveloper, noticeSeen, onNoticeShown, onEnd, onOpenSettings, onReport, onPick, hold = false, next: nextTour, layer = 'page' }: TrainerOverlayProps) {
  const doc = host.ownerDocument
  const { theme } = useShellPreferences()
  const rootRef = useRef<HTMLDivElement | null>(null)
  const cardRef = useRef<HTMLDivElement | null>(null)
  const footerRef = useRef<HTMLDivElement | null>(null)
  const noteRefs = useRef(new Map<string, HTMLElement>())
  const sizesRef = useRef<NoteSizes | null>(null)
  const ended = useRef(false)

  // Stage 1: the steps are chosen once, when the tour opens.
  const [steps] = useState(() => stepsFor(tour, isDeveloper, (step) => measurePart(host, step.target) !== null))
  const [at, setAt] = useState<TrainerPosition>(TRAINER_START)
  const [measured, setMeasured] = useState<Measured | null>(null)
  const step = steps[at.step]

  // The spoken script, without the steps this tour leaves out. No script: nothing is loaded and no Listen shows.
  const script = tour.narration
  const said = script?.steps ?? NO_STEPS
  const [unread] = useState<ReadonlySet<number>>(() => new Set(said.flatMap((item, index) => (steps.some((shown) => shown.id === item.id) ? [] : [index]))))
  const voice = useNarration(said, script?.id ?? null, unread)
  const spokenIndex = (position: TrainerPosition): number => said.findIndex((item) => item.id === steps[position.step]?.id)

  const end = (how: TrainerEnd): void => {
    if (ended.current) return
    ended.current = true
    onEnd(how)
  }
  const tick = useTrainerFrame(doc, rootRef, () => end('closed'))

  /** The person moves: the reading goes to the new step, or stops where there is none. */
  const moveTo = (to: TrainerPosition): void => {
    setAt(to)
    if (!voice.playing) return
    if (to.phase !== 'step') voice.pause()
    else if (to.step !== at.step) voice.jumpTo(spokenIndex(to))
  }
  const next = (): void => moveTo(nextPosition(at, steps))
  const back = (): void => moveTo(backPosition(at, steps))
  const skip = (): void => moveTo(skipPosition(at, noticeSeen))

  // The reading moves: the tour follows to the step being read, and to the summary when the last one ends.
  const readStep = voice.step
  const readBefore = useRef<number | null>(null)
  useEffect(() => {
    if (readStep === readBefore.current) return
    readBefore.current = readStep
    const index = readStep === null ? -1 : steps.findIndex((item) => item.id === said[readStep]?.id)
    setAt((now) => {
      if (now.phase !== 'step') return now
      if (readStep === null) return { ...now, phase: 'summary' }
      return index < 0 || index === now.step ? now : { phase: 'step', step: index, picture: 0 }
    })
  }, [readStep, said, steps])

  const midway = readStep !== null && readStep === spokenIndex(at)
  const voiceNote = voice.recorded ? ' · AI-generated voice' : ''
  const listen: TrainerListen | undefined = voice.supported
    ? {
        label: voice.playing ? 'Pause' : midway ? 'Resume' : 'Listen',
        status: voice.loading ? 'Loading the recorded tour...' : voice.playing || midway ? `${clockWords(voice.elapsed)} / ${clockWords(voice.total)}${voiceNote}` : `${clockWords(voice.total)}${voiceNote}`,
        playing: voice.playing,
        loading: voice.loading,
        // Listen reads from the step on screen; Resume goes on where it was paused.
        onToggle: () => (voice.playing || midway ? voice.toggle() : voice.jumpTo(spokenIndex(at))),
      }
    : undefined
  useTrainerFocus(doc, rootRef, `${at.phase}-${at.step}-${measured === null}`, { onNext: next, onBack: back, onSkip: skip }, hold)

  /** Closes the tour (it may open again another time) and hands its marker to a feedback request. */
  const report = (element: string): (() => void) | undefined =>
    isDeveloper && onReport
      ? () => {
          end('closed')
          onReport(`data-kr-element="${element}"`)
        }
      : undefined
  const pick = isDeveloper ? onPick : undefined

  // Stage 4: the tour ended, or had nothing to show.
  useEffect(() => {
    if (!steps.length) end('closed')
    else if (at.phase === 'done' || at.phase === 'skipped') end(at.phase)
    else if (at.phase === 'notice') onNoticeShown()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the callbacks may change on any draw; only the phase matters
  }, [at.phase, steps.length])

  // The part comes into view when its step starts.
  useEffect(() => {
    if (at.phase !== 'step' && at.phase !== 'summary') return
    const shown = at.phase === 'summary' ? steps[0] : steps[at.step]
    if (shown) findParts(host, shown.target)[0]?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [at.phase, at.step, host, steps])

  // Stage 2: measure and place. Runs after every draw that may have moved something; a same result stops there.
  useLayoutEffect(() => {
    const win = doc.defaultView
    if (!win || !steps.length) return
    const view: TrainerBox = { left: 0, top: 0, width: win.innerWidth, height: win.innerHeight }
    const hostBox = cover === 'window' ? view : growBox(boxOf(host), 0, view)
    const pad = at.phase === 'summary' ? SUMMARY_PAD : STEP_PAD
    const shown = at.phase === 'summary' ? steps : at.phase === 'step' && step ? [step] : []
    const parts: Measured['parts'] = {}
    for (const item of shown) {
      const box = measurePart(host, item.target)
      parts[item.id] = box ? growBox(box, pad, hostBox) : undefined
    }

    let card: TrainerCardPlace | null = null
    if (at.phase === 'step' && step && cardRef.current) {
      const part = parts[step.id] ?? { ...hostBox, height: 0 }
      card = placeCard(part, { width: cardWidth(step, hostBox.width), height: cardRef.current.offsetHeight }, hostBox)
    }

    let summary: SummaryLayout | null = null
    if (at.phase === 'summary' && footerRef.current) {
      const drawn = steps.every((item) => noteRefs.current.has(item.id))
      if (drawn) {
        sizesRef.current = {
          hostWidth: hostBox.width,
          footer: footerRef.current.offsetHeight,
          notes: Object.fromEntries(steps.map((item) => [item.id, { width: noteRefs.current.get(item.id)!.offsetWidth, height: noteRefs.current.get(item.id)!.offsetHeight }])),
        }
      }
      const sizes = sizesRef.current
      // A list drawn at another width: draw the notes again first, to measure them (summary stays null).
      if (sizes && sizes.hostWidth === hostBox.width) {
        const footer = { left: hostBox.left + 8, width: hostBox.width - 16, height: sizes.footer, top: hostBox.top + hostBox.height - 8 - sizes.footer }
        const items = steps.flatMap((item) => {
          const part = parts[item.id]
          return part ? [{ id: item.id, part, note: sizes.notes[item.id]!, place: item.summary.place }] : []
        })
        const free = (id: string) => rightSideFree(host, steps.find((item) => item.id === id)?.target ?? [])
        // Too narrow for notes side by side: the list.
        summary = hostBox.width < 480 ? { mode: 'list' } : layoutSummary(items, hostBox, footer, free)
      }
    }

    const result: Measured = { host: hostBox, parts, card, summary }
    setMeasured((before) => (JSON.stringify(before) === JSON.stringify(result) ? before : result))
  }, [at, cover, doc, host, measured, step, steps, tick, voice.supported])

  if (!steps.length || at.phase === 'done' || at.phase === 'skipped') return null
  const hostBox = measured?.host ?? { left: 0, top: 0, width: 0, height: 0 }
  const bright = (at.phase === 'summary' ? steps : at.phase === 'step' && step ? [step] : []).flatMap((item) => measured?.parts[item.id] ?? [])

  return createPortal(
    <div
      className={`${layer === 'dialog' ? LAYOUT_STYLES.rootOverDialog : LAYOUT_STYLES.root} ${STYLES.root}`}
      data-kr-id={TRAINER_ROOT_ID}
      data-kr-theme={theme}
      data-kr-theme-scope="krhomebase"
      onClick={keepInside}
      onDoubleClick={keepInside}
      onKeyDown={keepInside}
      onMouseDown={keepInside}
      ref={rootRef}
    >
      {/* The grey layer, with an opening around each bright part */}
      <TrainerBackdrop host={hostBox} parts={bright} />

      {/* One step: its joining line and its card */}
      {at.phase === 'step' && step ? (
        <>
          <TrainerLines lines={[measured?.card?.line ?? []]} />
          <TrainerCard
            cardRef={cardRef}
            count={steps.length}
            index={at.step}
            key={step.id}
            listen={listen}
            nextLabel={nextIsSummary(at, steps) ? 'See it all' : 'Next'}
            onBack={back}
            onNext={next}
            onPick={pick}
            onPicture={(picture) => setAt((now) => ({ ...now, picture }))}
            onReport={report(`trainer-step-${tour.id}-${step.id}`)}
            onSkip={skip}
            picture={at.picture}
            step={step}
            style={{ left: measured?.card?.left ?? 0, top: measured?.card?.top ?? 0, visibility: measured?.card ? undefined : 'hidden' }}
            tourId={tour.id}
            width={cardWidth(step, hostBox.width || 356)}
          />
        </>
      ) : null}

      {/* The summary: every part and every note */}
      {at.phase === 'summary' ? (
        <TrainerSummary
          footerRef={footerRef}
          host={hostBox}
          layout={measured?.summary ?? null}
          noteRef={(id, element) => {
            if (element) noteRefs.current.set(id, element)
            else noteRefs.current.delete(id)
          }}
          onBack={back}
          onDone={next}
          nextTour={
            nextTour
              ? {
                  name: nextTour.name,
                  start: () => {
                    end('done')
                    nextTour.start()
                  },
                }
              : undefined
          }
          onPick={pick}
          onReport={report(`trainer-summary-${tour.id}`)}
          parts={measured?.parts ?? {}}
          steps={steps}
          tourId={tour.id}
        />
      ) : null}

      {/* The one-time message after Skip */}
      {at.phase === 'notice' ? (
        <TrainerSkipNotice
          cardRef={cardRef}
          host={hostBox}
          onClose={next}
          onOpenSettings={
            onOpenSettings
              ? () => {
                  next()
                  onOpenSettings()
                }
              : undefined
          }
        />
      ) : null}
    </div>,
    doc.body,
  )
}
