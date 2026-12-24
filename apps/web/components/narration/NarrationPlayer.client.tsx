'use client'
// file: apps/web/components/narration/NarrationPlayer.client.tsx
/**
 * The spoken guide's player bar (web patch 702; the requester, Dec 11, 2026), shared by every screen that reads a
 * guide aloud: How to use AI keys, and the billing Help tab's guides ("Build the a separate audio for the flat fee
 * portions"). Moved here from `AiKeysWalkthrough` with its look unchanged.
 *
 * Listen / Pause / Resume, Start over, the speeds (1×, 1.1×, 1.5×, 2×), the Voice list (the recorded "KR Homebase
 * voice" first when the guide's current words are recorded, then the browser's own voices), the status line (the step
 * being read, the time, and "AI-generated voice" while the recording plays, as OpenAI's rules ask) and the progress bar.
 * The screen draws its own steps and lights the one being read with `narrationCardLook`.
 *
 * Markers: `marker` names the player (`data-kr-element`), and its parts add `-play`, `-restart`, `-speed-<n>`, `-voice`
 * and `-status` (the AI keys guide keeps its `ai-keys-narration` names).
 *
 * Styling: Tailwind in the two maps below; no CSS file.
 */

import type { KeyboardEvent } from 'react'
import type { NarrationStep } from '@krhomebase/contracts'
import { clockWords, NARRATION_SPEEDS } from '@/components/narration/narrationText'
import type { Narration } from '@/components/narration/useNarration.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'

const STYLES = {
  play: 'cursor-pointer rounded-[3px] border border-[#21394f] bg-[#21394f] text-[12px] font-[700] text-white hover:bg-(--kr-theme-brand-primary-active) disabled:cursor-not-allowed disabled:opacity-50',
  quiet: 'cursor-pointer rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] text-(color:--kr-theme-text) hover:bg-(--kr-theme-muted-surface) disabled:cursor-not-allowed disabled:opacity-50',
  speed: 'cursor-pointer border-0 border-l border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[11.5px] tabular-nums text-(color:--kr-theme-text) first:border-l-0 hover:bg-(--kr-theme-muted-surface)',
  speedOn: 'bg-[#21394f] font-[800] text-white hover:bg-[#21394f]',
  speeds: 'overflow-hidden rounded-[3px] border border-(--kr-theme-line)',
  voiceLabel: 'text-[11.5px] text-(color:--kr-theme-text-muted)',
  voiceSelect: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] text-(color:--kr-theme-text)',
  status: 'text-[11.5px] text-(color:--kr-theme-text-muted) tabular-nums',
  bar: 'h-[3px] rounded-[2px] bg-(--kr-theme-line)',
  barFill: 'h-full rounded-[2px] bg-(--kr-theme-orange) transition-[width] duration-500 motion-reduce:transition-none',
} as const

const LAYOUT_STYLES = {
  wrap: 'grid gap-y-[3px]',
  player: 'flex flex-wrap items-center gap-x-[6px] gap-y-[3px]',
  button: 'min-h-[24px] px-[8px] py-[2px] inline-flex items-center gap-x-[4px]',
  speedButton: 'min-h-[22px] px-[6px]',
  voice: 'inline-flex items-center gap-x-[3px]',
  voiceSelect: 'max-w-[220px] min-h-[22px] px-[2px] py-[1px]',
} as const

/** The look of a step's card while a guide is read: the step being read outlined in Signal Orange, the others dimmed. */
const CARD_LOOK = {
  base: 'transition-[opacity,box-shadow,transform] duration-300 motion-reduce:transition-none',
  active: 'ring-2 ring-(color:--kr-theme-orange) shadow-md -translate-y-[1px]',
  dim: 'opacity-55',
} as const

/** The classes for step `index`'s card: lit while it is read, dimmed while another is, plain otherwise. */
export function narrationCardLook(narration: Pick<Narration, 'step'>, index: number): string {
  if (narration.step === null) return CARD_LOOK.base
  return `${CARD_LOOK.base} ${narration.step === index ? CARD_LOOK.active : CARD_LOOK.dim}`
}

/**
 * What makes a step's card start its guide there: a press, Enter or Space (web patch 721: one copy for the billing Help
 * tab's cards). Spread on the card. Nothing without `onListen` (no voice in this browser).
 */
export function narrationListenProps(name: string, reading: boolean, onListen?: () => void) {
  if (!onListen) return {}
  return {
    'aria-current': reading ? ('step' as const) : undefined,
    onClick: onListen,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      onListen()
    },
    role: 'button',
    tabIndex: 0,
    title: `Read ${name} aloud`,
  }
}

export interface NarrationPlayerProps {
  narration: Narration
  /** The guide's steps, for the status line's step title. */
  steps: readonly NarrationStep[]
  /** The player's marker, for example `ai-keys-narration` or `billing-workflow-narration`. */
  marker: string
  /** The Listen button's words before anything is read (default "Listen to this guide"). */
  listenLabel?: string
  /** Runs before Listen, Resume or Start over starts the reading (the billing Help tab pauses its other guide). */
  onBeforeStart?: () => void
}

export default function NarrationPlayer({ narration, steps, marker, listenLabel = 'Listen to this guide', onBeforeStart }: NarrationPlayerProps) {
  const reading = narration.step !== null
  const share = narration.total > 0 ? Math.min(100, (narration.elapsed / narration.total) * 100) : 0
  const length = `${narration.recorded ? '' : 'about '}${clockWords(narration.total)}`
  const voiceNote = narration.recorded ? ' · AI-generated voice' : ''
  const status = narration.loading
    ? 'Loading the recorded guide...'
    : reading
      ? `Step ${narration.step! + 1} of ${steps.length}: ${steps[narration.step!]!.title} · ${clockWords(narration.elapsed)} / ${length}${voiceNote}`
      : narration.supported
        ? `${narration.recorded ? '' : 'About '}${clockWords(narration.total)}${voiceNote}.`
        : 'This browser cannot read aloud.'

  return (
    <div className={LAYOUT_STYLES.wrap}>
      {/* ---- Player ---- */}
      <div className={LAYOUT_STYLES.player} data-kr-element={marker}>
        <button
          aria-pressed={narration.playing}
          className={`${LAYOUT_STYLES.button} ${STYLES.play}`}
          data-kr-action={`${marker}-play`}
          disabled={!narration.supported || narration.loading}
          onClick={() => {
            if (!narration.playing) onBeforeStart?.()
            narration.toggle()
          }}
          type="button"
        >
          <KRHomebaseIcon className="size-[12px]" name={narration.playing ? 'pause' : 'play'} />
          {narration.playing ? 'Pause' : reading ? 'Resume' : listenLabel}
        </button>
        <button
          className={`${LAYOUT_STYLES.button} ${STYLES.quiet}`}
          data-kr-action={`${marker}-restart`}
          disabled={!narration.supported || !reading}
          onClick={() => {
            onBeforeStart?.()
            narration.restart()
          }}
          title="Start the guide again from step 1"
          type="button"
        >
          <KRHomebaseIcon className="size-[12px]" name="undo" />
          Start over
        </button>
        <span aria-label="Reading speed" className={`${STYLES.speeds} inline-flex`} role="group">
          {NARRATION_SPEEDS.map((speed) => (
            <button
              aria-pressed={narration.speed === speed}
              className={`${LAYOUT_STYLES.speedButton} ${STYLES.speed} ${narration.speed === speed ? STYLES.speedOn : ''}`}
              data-kr-action={`${marker}-speed-${speed}`}
              key={speed}
              onClick={() => narration.setSpeed(speed)}
              type="button"
            >
              {`${speed}×`}
            </button>
          ))}
        </span>
        {narration.voices.length > 0 ? (
          <label className={`${LAYOUT_STYLES.voice} ${STYLES.voiceLabel}`}>
            Voice
            <select
              className={`${LAYOUT_STYLES.voiceSelect} ${STYLES.voiceSelect}`}
              data-kr-element={`${marker}-voice`}
              onChange={(event) => narration.setVoice(event.target.value)}
              title="KR Homebase voice: the guide recorded once with an AI voice (OpenAI). The others are your browser's own voices, the most natural first; Edge's Natural and Google's voices are read online by the browser's maker. Your choice is kept in this browser."
              value={narration.voiceName ?? ''}
            >
              {narration.voices.map((voice) => (
                <option key={voice.name} value={voice.name}>
                  {voice.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <span aria-live="polite" className={STYLES.status} data-kr-element={`${marker}-status`}>
          {status}
        </span>
      </div>
      {reading ? (
        <div className={STYLES.bar}>
          <div className={STYLES.barFill} style={{ width: `${share}%` }} />
        </div>
      ) : null}
    </div>
  )
}
