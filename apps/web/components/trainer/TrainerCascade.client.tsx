'use client'
// file: apps/web/components/trainer/TrainerCascade.client.tsx
/**
 * The overlapping pictures of a help tour step: each a little lower and to the right, the chosen one in front and full
 * strength. Next and Back move through them (`trainerSteps.ts`); a press on a picture brings it forward.
 */

import type { TrainerPicture } from './trainerTypes'

const LAYOUT_STYLES = {
  stage: 'my-[6px] relative w-full',
  picture: 'p-0 absolute block overflow-hidden',
  number: 'absolute top-[4px] right-[4px] size-[16px] inline-flex items-center justify-center',
  words: 'm-0',
} as const

const STYLES = {
  picture: 'rounded-[3px] border-2 bg-white cursor-pointer shadow-[0_6px_16px_rgba(0,20,40,.28)] focus-visible:outline-2 focus-visible:outline-(--kr-trainer-tab)',
  front: 'border-(--kr-trainer-tab)',
  behind: 'border-(--kr-trainer-rule) brightness-[.92]',
  number: 'rounded-full bg-(--kr-trainer-tab) text-[11px] leading-none font-bold text-(color:--kr-trainer-on-tab)',
  words: 'text-[13px] leading-[1.4]',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** How far each picture sits below the one before it, in pixels. */
const DROP = 14
/** A picture's height for its width (the drawings are 150 by 92). */
const RATIO = 92 / 150

/**
 * Draws the pictures and the words of the one in front.
 *
 * @param props - The pictures, which is in front, the width to fill, and the choose callback.
 */
export default function TrainerCascade({ pictures, current, width, onChoose }: { pictures: readonly TrainerPicture[]; current: number; width: number; onChoose: (index: number) => void }) {
  const count = pictures.length
  const pictureWidth = Math.round(width * (count > 2 ? 0.46 : count === 2 ? 0.54 : 0.7))
  const step = count > 1 ? (width - pictureWidth) / (count - 1) : 0
  const front = pictures[current]
  return (
    <div data-kr-element="trainer-cascade">
      {/* The pictures, the chosen one on top */}
      <div className={LAYOUT_STYLES.stage} style={{ height: Math.round(pictureWidth * RATIO) + DROP * (count - 1) + 4 }}>
        {pictures.map((picture, index) => (
          <button
            aria-label={`Picture ${index + 1} of ${count}: ${picture.title}`}
            aria-pressed={index === current}
            className={`kr-trainer-slide ${LAYOUT_STYLES.picture} ${STYLES.picture} ${index === current ? STYLES.front : STYLES.behind}`}
            data-kr-action="trainer-picture"
            key={picture.id}
            onClick={() => onChoose(index)}
            style={{ left: Math.round(index * step), top: index * DROP, width: pictureWidth, zIndex: index === current ? count + 1 : count - Math.abs(index - current) }}
            type="button"
          >
            {picture.art}
            <span aria-hidden="true" className={`${LAYOUT_STYLES.number} ${STYLES.number}`}>
              {index + 1}
            </span>
          </button>
        ))}
      </div>
      {/* The words of the picture in front */}
      {front ? (
        <p aria-live="polite" className={`${LAYOUT_STYLES.words} ${STYLES.words}`}>
          <strong>
            {current + 1} of {count}. {/[.?!]$/.test(front.title) ? front.title : `${front.title}.`}
          </strong>{' '}
          {front.text}
        </p>
      ) : null}
    </div>
  )
}
