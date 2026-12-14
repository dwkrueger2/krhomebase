'use client'
// file: apps/web/components/trainer/TrainerHelpButton.client.tsx
/**
 * The tour flag: the button that starts a screen's help tour again (the requester, Dec 4, 2026; `DESIGN.md`,
 * Components, "Tour button"). It sits beside the title of the card or window the tour teaches, 20px. The flag is the
 * teal outline icon `tour-flag-teal` from `KRHomebaseIcon`; nothing else may draw a tour sign. The screen draws it and
 * passes `useTrainerTour().start`.
 *
 * Web patch 650: the flag replaced the older **?** circle.
 * Web patch 655 (the requester, Dec 4, 2026: "Make the Tour flags also change appearance on hover"): under the pointer,
 * or with keyboard focus, the flag shows `tour-flag-teal-shaded` (the pennant filled), so it reads as a button.
 * Web patch 707 (the requester, Dec 13, 2026): a tour that changed since the person saw it has the notification bell's red
 * dot on its flag (`UnreadDot`), and the tip says what changed. Playing the tour, or skipping it, clears the dot.
 */

import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import UnreadDot from '@/components/ui/UnreadDot'
import type { TrainerTourChange } from './trainerTypes'

const LAYOUT_STYLES = {
  button: 'relative size-[20px] p-0 inline-flex shrink-0 items-center justify-center',
  /** The outline flag, hidden while the button is hovered or focused. */
  restIcon: 'size-[20px] group-hover:hidden group-focus-visible:hidden',
  /** The shaded flag, shown only then. */
  hoverIcon: 'size-[20px] hidden group-hover:block group-focus-visible:block',
  /** The flag's free corner, beside the top of the pole. */
  dot: 'absolute top-[-2px] right-[-2px]',
} as const

const STYLES = {
  button: 'group rounded-[3px] border-0 bg-transparent opacity-90 cursor-pointer hover:opacity-100 focus-visible:outline-2 focus-visible:outline-current',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/**
 * The flag's tip, which a screen reader reads too.
 *
 * @param name - The tour's name.
 * @param changes - What is new since the person saw it; empty for nothing.
 */
export function trainerHelpTip(name: string, changes: readonly TrainerTourChange[]): string {
  const latest = changes.at(-1)
  return latest ? `Help tour: ${name}. Updated ${latest.date}: ${changes.map((change) => change.what).join(' ')} Press to see it again.` : `Help tour: ${name}`
}

/** Renders the tour flag (`data-kr-element="trainer-help-button"`, kept from the ? so saved markers still find it). */
export default function TrainerHelpButton({ changes, name, onStart }: { changes: readonly TrainerTourChange[]; name: string; onStart: () => void }) {
  const tip = trainerHelpTip(name, changes)
  return (
    <button aria-label={tip} className={`${LAYOUT_STYLES.button} ${STYLES.button}`} data-kr-action="trainer-start" data-kr-element="trainer-help-button" onClick={onStart} title={tip} type="button">
      <KRHomebaseIcon className={LAYOUT_STYLES.restIcon} name="tour-flag-teal" />
      <KRHomebaseIcon className={LAYOUT_STYLES.hoverIcon} name="tour-flag-teal-shaded" />
      {changes.length ? <UnreadDot className={LAYOUT_STYLES.dot} /> : null}
    </button>
  )
}
