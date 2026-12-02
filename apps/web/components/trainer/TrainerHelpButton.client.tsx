'use client'
// file: apps/web/components/trainer/TrainerHelpButton.client.tsx
/**
 * The ? button that starts a screen's help tour again. It takes the color of the words around it, so it fits a dark
 * or a light header. The screen draws it and passes `useTrainerTour().start`.
 */

const LAYOUT_STYLES = { button: 'size-[20px] p-0 inline-flex shrink-0 items-center justify-center' } as const

const STYLES = {
  button: 'rounded-full border border-current bg-transparent text-[12px] leading-none font-bold text-inherit opacity-85 cursor-pointer hover:opacity-100 focus-visible:outline-2 focus-visible:outline-current',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Renders the button (`data-kr-element="trainer-help-button"`). */
export default function TrainerHelpButton({ name, onStart }: { name: string; onStart: () => void }) {
  return (
    <button aria-label={`Help tour: ${name}`} className={`${LAYOUT_STYLES.button} ${STYLES.button}`} data-kr-action="trainer-start" data-kr-element="trainer-help-button" onClick={onStart} title={`Help tour: ${name}`} type="button">
      ?
    </button>
  )
}
