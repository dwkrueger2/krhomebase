'use client'
// file: apps/test/components/date-time-pickers/pickerHooks.client.ts
/**
 * Development only (web patch 661; the requester, Dec 6, 2026). Two small hooks the date and time picker family
 * shares: the firm's today, read only in the browser, and closing a pop-up on a press outside it.
 */

import { useEffect, useRef, useSyncExternalStore, type RefObject } from 'react'
import { firmToday } from './dateTimeRules'

/** Nothing to listen to: the day is read again on each draw. */
const subscribeNever = (): (() => void) => () => {}

/**
 * Today in Central Time (`YYYY-MM-DD`), or '' on the server and during the first draw in the browser, so a page drawn
 * on the server and in the browser agree (the clock is read only after the page is live).
 *
 * @returns The firm's today, or '' before the page is live.
 */
export function useFirmToday(): string {
  return useSyncExternalStore(subscribeNever, () => firmToday(), () => '')
}

/**
 * Calls `onOutside` when a press lands outside `ref` while `open`. Listens on the page the element is drawn on (the
 * main window's or a pop-out's, as `WorkstreamWorkDate` does since web patch 627).
 *
 * @param ref - The picker's outer element: its button and its pop-up.
 * @param open - Whether the pop-up is open (no listener while it is closed).
 * @param onOutside - Closes the pop-up.
 */
export function usePressOutside(ref: RefObject<HTMLElement | null>, open: boolean, onOutside: () => void): void {
  // The latest handler, so a new function on each draw does not add the listener again.
  const latest = useRef(onOutside)
  useEffect(() => {
    latest.current = onOutside
  })
  useEffect(() => {
    if (!open) return
    function closeOutside(event: PointerEvent): void {
      if (!ref.current?.contains(event.target as Node)) latest.current()
    }
    const page = ref.current?.ownerDocument ?? document
    page.addEventListener('pointerdown', closeOutside, true)
    return () => page.removeEventListener('pointerdown', closeOutside, true)
  }, [open, ref])
}
