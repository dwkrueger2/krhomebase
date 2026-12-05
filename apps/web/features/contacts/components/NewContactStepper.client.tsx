'use client'
// file: apps/web/features/contacts/components/NewContactStepper.client.tsx
/**
 * People in the text: `‹ 2 of 3 · wife ›` (web patch 657; the requester, Dec 5, 2026: "the <1 of 3> arrows. Lets put in
 * both places"). Moves between the contacts one paste named (`newContactSteps.ts`); a step already created or chosen
 * shows a tick. Drawn in the New contact box (Communication Colors) and in the contact editor (page colors).
 */

import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { stepLabel } from '../newContactSteps'

export interface NewContactStepperProps {
  /** Each step's relation words and whether it is done. */
  steps: ReadonlyArray<{ relation: string; done: boolean }>
  current: number
  disabled?: boolean
  onStep: (index: number) => void
  tone?: 'communication' | 'page'
}

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  communication: {
    label: 'text-[11px] font-bold text-(color:--kr-theme-communication-text)',
    muted: 'text-[10px] text-(color:--kr-theme-communication-text-muted)',
    arrow: 'cursor-pointer rounded-[2px] border border-(--kr-theme-communication-line) bg-transparent text-(color:--kr-theme-communication-text) hover:enabled:border-(--kr-theme-communication-accent-strong) disabled:cursor-not-allowed disabled:opacity-40',
    tick: 'text-(color:--kr-theme-success)',
  },
  page: {
    label: 'text-[11px] font-bold text-(color:--kr-theme-text)',
    muted: 'text-[10px] text-(color:--kr-theme-text-muted)',
    arrow: 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-transparent text-(color:--kr-theme-text) hover:enabled:border-(--kr-theme-brand-primary-active) disabled:cursor-not-allowed disabled:opacity-40',
    tick: 'text-(color:--kr-theme-success)',
  },
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  row: 'gap-[4px] flex min-w-0 items-center',
  arrow: 'size-[20px] p-0 grid shrink-0 place-items-center',
  // The down-pointing chevron, turned to point left or right
  left: 'size-[10px] rotate-90',
  right: 'size-[10px] -rotate-90',
  label: 'min-w-0 truncate',
  tick: 'size-[11px] shrink-0',
} as const

/** See the file comment. */
export default function NewContactStepper({ current, disabled = false, onStep, steps, tone = 'communication' }: NewContactStepperProps) {
  const looks = STYLES[tone]
  const step = steps[current]
  const done = steps.filter((item) => item.done).length
  return (
    <div aria-label="People in the text" className={LAYOUT_STYLES.row} data-kr-element="new-contact-stepper" role="group">
      <span className={looks.muted}>People in the text:</span>
      <button aria-label="Previous person" className={`${LAYOUT_STYLES.arrow} ${looks.arrow}`} data-kr-action="new-contact-step-back" disabled={disabled || current === 0} title="Previous person in the text" type="button" onClick={() => onStep(current - 1)}>
        <KRHomebaseIcon className={LAYOUT_STYLES.left} name="chevron" />
      </button>
      <span className={`${LAYOUT_STYLES.label} ${looks.label}`} title={step?.relation || undefined}>{stepLabel(current, steps.length, step?.relation)}</span>
      {step?.done ? <KRHomebaseIcon title="Done" className={`${LAYOUT_STYLES.tick} ${looks.tick}`} name="check" /> : null}
      <button aria-label="Next person" className={`${LAYOUT_STYLES.arrow} ${looks.arrow}`} data-kr-action="new-contact-step-next" disabled={disabled || current >= steps.length - 1} title="Next person in the text" type="button" onClick={() => onStep(current + 1)}>
        <KRHomebaseIcon className={LAYOUT_STYLES.right} name="chevron" />
      </button>
      {done ? <span className={looks.muted}>{done} done</span> : null}
    </div>
  )
}
