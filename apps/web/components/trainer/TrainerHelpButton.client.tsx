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
 */

import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'

const LAYOUT_STYLES = {
  button: 'size-[20px] p-0 inline-flex shrink-0 items-center justify-center',
  /** The outline flag, hidden while the button is hovered or focused. */
  restIcon: 'size-[20px] group-hover:hidden group-focus-visible:hidden',
  /** The shaded flag, shown only then. */
  hoverIcon: 'size-[20px] hidden group-hover:block group-focus-visible:block',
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

/** Renders the tour flag (`data-kr-element="trainer-help-button"`, kept from the ? so saved markers still find it). */
export default function TrainerHelpButton({ name, onStart }: { name: string; onStart: () => void }) {
  return (
    <button aria-label={`Help tour: ${name}`} className={`${LAYOUT_STYLES.button} ${STYLES.button}`} data-kr-action="trainer-start" data-kr-element="trainer-help-button" onClick={onStart} title={`Help tour: ${name}`} type="button">
      <KRHomebaseIcon className={LAYOUT_STYLES.restIcon} name="tour-flag-teal" />
      <KRHomebaseIcon className={LAYOUT_STYLES.hoverIcon} name="tour-flag-teal-shaded" />
    </button>
  )
}
