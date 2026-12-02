'use client'
// file: apps/web/components/trainer/TrainerBackdrop.client.tsx
/**
 * The grey layer of a help tour, with an opening and an outline around each bright part.
 *
 * It covers the window (or the panel) being taught and takes every press, the bright parts included, so nothing under
 * it can be clicked. The page is not switched off with `inert`: that would hide it from Dev View's Pick. The layer
 * carries `data-kr-trainer-backdrop` and no `data-kr-id` or `data-kr-element` of its own, so Pick can look through it.
 */

import type { SyntheticEvent } from 'react'
import type { TrainerBox } from './trainerTypes'

const LAYOUT_STYLES = { layer: 'fixed' } as const

const STYLES = {
  layer: 'cursor-default touch-none',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** The outline of a box with slightly round corners, as an SVG path. */
export function roundedPath({ left, top, width, height }: TrainerBox, radius = 3): string {
  const r = Math.min(radius, width / 2, height / 2)
  return `M${left + r} ${top}h${width - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${height - 2 * r}a${r} ${r} 0 0 1 -${r} ${r}h-${width - 2 * r}a${r} ${r} 0 0 1 -${r} -${r}v-${height - 2 * r}a${r} ${r} 0 0 1 ${r} -${r}z`
}

/** Stops a press from reaching the page, and keeps the cursor where it is. */
const stop = (event: SyntheticEvent): void => {
  event.preventDefault()
  event.stopPropagation()
}

/**
 * Draws the grey layer.
 *
 * @param props - The box being taught and the bright parts, both in window pixels.
 */
export default function TrainerBackdrop({ host, parts }: { host: TrainerBox; parts: readonly TrainerBox[] }) {
  // The drawing uses the layer's own corner as its start.
  const local = parts.map((part) => ({ ...part, left: part.left - host.left, top: part.top - host.top }))
  return (
    <div
      className={`${LAYOUT_STYLES.layer} ${STYLES.layer}`}
      data-kr-trainer-backdrop=""
      onClick={stop}
      onContextMenu={stop}
      onDoubleClick={stop}
      onMouseDown={stop}
      onPointerDown={stop}
      style={{ left: host.left, top: host.top, width: host.width, height: host.height }}
    >
      <svg aria-hidden="true" height="100%" width="100%">
        <path d={`M0 0H${host.width}V${host.height}H0z ${local.map((part) => roundedPath(part)).join(' ')}`} fill="var(--kr-trainer-backdrop)" fillRule="evenodd" />
        {local.map((part, index) => (
          <path d={roundedPath(part)} fill="none" key={index} stroke="var(--kr-trainer-tab)" strokeWidth={2} />
        ))}
      </svg>
    </div>
  )
}
