'use client'
// file: apps/web/components/trainer/useTrainerFocus.client.ts
/**
 * The keyboard while a help tour is open: focus stays on the tour's buttons, Tab goes around them, the arrow keys move,
 * Escape skips, and the cursor returns to where it was when the tour ends.
 *
 * Dev View's Pick tool handles its keys first (on the window, in the capture phase) and marks them handled, so a key
 * meant for Pick is left alone. Dev View's own panel may take the focus.
 */

import { useEffect, useRef, type RefObject } from 'react'

const BUTTONS = 'button:not([disabled])'
/** The button that takes the focus first, in order of choice. */
const FIRST_FOCUS = '[data-kr-action="trainer-next"], [data-kr-action="trainer-done"], [data-kr-action="trainer-notice-ok"]'
/** Dev View's root (`components/dev-view/markers.ts`, `DEV_VIEW_ROOT_ATTRIBUTE`). */
const DEV_VIEW = '[data-dev-view-root]'

export interface TrainerKeys {
  onNext: () => void
  onBack: () => void
  onSkip: () => void
}

/**
 * @param doc - The document the tour is drawn in.
 * @param rootRef - The trainer's root.
 * @param stage - Changes with each step; the focus moves to the new card's main button.
 * @param keys - What the keys do.
 * @param hold - Lets go of the keyboard for a while (Pick is on in this window); the focus comes back after.
 */
export function useTrainerFocus(doc: Document, rootRef: RefObject<HTMLElement | null>, stage: string, keys: TrainerKeys, hold: boolean): void {
  const holdRef = useRef(hold)
  useEffect(() => {
    holdRef.current = hold
  })
  const keysRef = useRef(keys)
  useEffect(() => {
    keysRef.current = keys
  })

  // Where the cursor was, put back when the tour ends (if it is still on the page).
  useEffect(() => {
    const before = doc.activeElement as HTMLElement | null
    return () => {
      if (before?.isConnected) before.focus({ preventScroll: true })
    }
  }, [doc])

  useEffect(() => {
    if (!hold) rootRef.current?.querySelector<HTMLElement>(FIRST_FOCUS)?.focus({ preventScroll: true })
  }, [hold, rootRef, stage])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (holdRef.current || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return
      const root = rootRef.current
      if (!root || (event.target as Element | null)?.closest?.(DEV_VIEW)) return
      if (event.key === 'Escape') keysRef.current.onSkip()
      else if (event.key === 'ArrowRight') keysRef.current.onNext()
      else if (event.key === 'ArrowLeft') keysRef.current.onBack()
      else if (event.key === 'Tab') {
        const buttons = Array.from(root.querySelectorAll<HTMLElement>(BUTTONS))
        if (!buttons.length) return
        const at = buttons.indexOf(doc.activeElement as HTMLElement)
        buttons[(at + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length]!.focus()
      } else return
      event.preventDefault()
      event.stopPropagation()
    }
    const onFocusIn = (event: FocusEvent): void => {
      const root = rootRef.current
      const target = event.target as Element | null
      if (holdRef.current || !root || !target || root.contains(target) || target.closest?.(DEV_VIEW)) return
      root.querySelector<HTMLElement>(FIRST_FOCUS)?.focus({ preventScroll: true })
    }
    doc.addEventListener('keydown', onKeyDown, true)
    doc.addEventListener('focusin', onFocusIn)
    return () => {
      doc.removeEventListener('keydown', onKeyDown, true)
      doc.removeEventListener('focusin', onFocusIn)
    }
  }, [doc, rootRef])
}
