'use client'
// file: apps/web/features/billing-note/components/BillingNotePopOut.client.tsx
/**
 * The AI billing note in a floating pop-out (web patch 615; the requester, Dec 2, 2026: the billing note in the client's
 * WorkStream "as a button that will create a pop out ... the same as ... the suggested billing note in the regular
 * workstream"). It draws the same block (`BillingNoteSuggestBlock`) in `PopOutWindow`, which can be dragged and sized, so
 * the note stays readable beside it.
 *
 * Drawn into the page body, above an open Add activity dialog. Escape does not close it (only its X does), so an Escape
 * meant for the time entry dialog over it cannot throw that entry away. Presses inside it stay inside it: React would
 * otherwise pass them to the WorkStream row it was opened from.
 */

import { createPortal } from 'react-dom'
import type { SyntheticEvent } from 'react'
import PopOutWindow from '@/components/shell/PopOutWindow.client'
import BillingNoteSuggestBlock, { type BillingNoteSuggestBlockProps } from './BillingNoteSuggestBlock.client'

/** Color, type, border, and general-esthetic utilities (Communication Colors). */
const STYLES = {
  body: 'bg-(--kr-theme-communication-surface) text-(color:--kr-theme-communication-text)',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  layer: 'relative z-[1000]',
  body: 'min-h-full',
} as const

const keepInside = (event: SyntheticEvent) => event.stopPropagation()

/** The pop-out. */
export default function BillingNotePopOut({ onClose, ...block }: BillingNoteSuggestBlockProps & { onClose: () => void }) {
  if (typeof document === 'undefined') return null
  return createPortal(
    <div className={LAYOUT_STYLES.layer} data-kr-element="billing-note-popout" data-kr-theme-scope="krhomebase" onClick={keepInside} onDoubleClick={keepInside} onKeyDown={keepInside} onMouseDown={keepInside}>
      <PopOutWindow closeOnEscape={false} onClose={onClose} size="small" title="Billing note">
        <div className={`${LAYOUT_STYLES.body} ${STYLES.body}`}>
          <BillingNoteSuggestBlock {...block} />
        </div>
      </PopOutWindow>
    </div>,
    document.body,
  )
}
