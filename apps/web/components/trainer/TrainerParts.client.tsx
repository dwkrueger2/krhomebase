'use client'
// file: apps/web/components/trainer/TrainerParts.client.tsx
/**
 * Small pieces the help tour's card, summary and notices share: its buttons, its bold-aware words and its joining line.
 */

import type { ReactNode } from 'react'
import type { TrainerPoint } from './trainerPlacement'

const LAYOUT_STYLES = {
  button: 'h-[26px] px-[12px] inline-flex shrink-0 items-center justify-center',
  quiet: 'h-[26px] px-[4px] inline-flex shrink-0 items-center',
  lines: 'fixed inset-0 h-full w-full pointer-events-none',
} as const

const STYLES = {
  button:
    'rounded-[3px] border text-[12px] font-bold whitespace-nowrap cursor-pointer disabled:cursor-default disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--kr-trainer-tab)',
  primary: 'border-(--kr-trainer-tab) bg-(--kr-trainer-tab) text-(color:--kr-trainer-on-tab) hover:brightness-110',
  secondary: 'border-(--kr-trainer-rule) bg-transparent text-(color:--kr-trainer-text) hover:border-(--kr-trainer-tab)',
  quiet:
    'border-0 bg-transparent text-[12px] font-semibold text-(color:--kr-trainer-muted) underline underline-offset-2 cursor-pointer hover:text-(color:--kr-trainer-text) focus-visible:outline-2 focus-visible:outline-(--kr-trainer-tab)',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

export interface TrainerButtonProps {
  children: ReactNode
  onClick: () => void
  look: 'primary' | 'secondary' | 'quiet'
  /** `data-kr-action` value. */
  action: string
  title?: string
  disabled?: boolean
}

/** A help tour button. `type="button"`, so it never submits the form underneath in the React tree. */
export function TrainerButton({ children, onClick, look, action, title, disabled }: TrainerButtonProps) {
  const classes = look === 'quiet' ? `${LAYOUT_STYLES.quiet} ${STYLES.quiet}` : `${LAYOUT_STYLES.button} ${STYLES.button} ${STYLES[look]}`
  return (
    <button className={classes} data-kr-action={action} disabled={disabled} onClick={onClick} title={title} type="button">
      {children}
    </button>
  )
}

/** For Internal Developers: report this step, or pick a part of the window behind it. Nothing when neither is given. */
export function TrainerDeveloperButtons({ onReport, onPick }: { onReport?: () => void; onPick?: () => void }) {
  return (
    <>
      {onReport ? (
        <TrainerButton action="trainer-report" look="quiet" onClick={onReport} title="Report this: closes the tour and puts its marker in a feedback request">
          Report
        </TrainerButton>
      ) : null}
      {onPick ? (
        <TrainerButton action="trainer-pick" look="quiet" onClick={onPick} title="Pick: click any part of this window, the tour included, and its marker goes into your request. Escape stops.">
          Pick
        </TrainerButton>
      ) : null}
    </>
  )
}

/** Words with `**bold**` drawn bold; everything else is plain text. */
export function TrainerWords({ text }: { text: string }) {
  return <>{text.split('**').map((part, index) => (index % 2 ? <strong key={index}>{part}</strong> : part))}</>
}

/** The lines that join parts to their cards; a dot marks the end at the part. */
export function TrainerLines({ lines }: { lines: ReadonlyArray<readonly TrainerPoint[]> }) {
  return (
    <svg aria-hidden="true" className={LAYOUT_STYLES.lines}>
      {lines
        .filter((line) => line.length > 1)
        .map((line, index) => (
          <g key={index}>
            <polyline fill="none" points={line.map((point) => point.join(',')).join(' ')} stroke="var(--kr-trainer-line)" strokeWidth={2} />
            <circle cx={line[0]![0]} cy={line[0]![1]} fill="var(--kr-trainer-tab)" r={4.5} stroke="var(--kr-trainer-line)" strokeWidth={2} />
          </g>
        ))}
    </svg>
  )
}
