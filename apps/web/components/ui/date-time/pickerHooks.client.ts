'use client'
// file: apps/web/components/ui/date-time/pickerHooks.client.ts
/**
 * Small hooks the date and time picker family shares (the requester, Dec 6, 2026; built in `apps/test` in web patch 661,
 * moved here with plan stage D4): the firm's today, read only in the browser, and closing a pop-up on a press outside
 * it (outside the picker and outside its layer, which may be drawn into the page's body, `KRPickerLayer`).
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
 * Calls `onOutside` when a press lands outside every element in `refs` while `open`. Listens on the page the first
 * element is drawn on (the main window's or a pop-out's, as `WorkstreamWorkDate` did since web patch 627).
 *
 * @param refs - The picker's outer element (its button) and its layer (the pop-up, perhaps drawn into the body).
 * @param open - Whether the pop-up is open (no listener while it is closed).
 * @param onOutside - Closes the pop-up.
 */
export function usePressOutside(refs: ReadonlyArray<RefObject<HTMLElement | null>>, open: boolean, onOutside: () => void): void {
  // The latest handler and elements, so a new function on each draw does not add the listener again.
  const latest = useRef({ onOutside, refs })
  useEffect(() => {
    latest.current = { onOutside, refs }
  })
  useEffect(() => {
    if (!open) return
    function closeOutside(event: PointerEvent): void {
      const target = event.target as Node
      if (!latest.current.refs.some((ref) => ref.current?.contains(target))) latest.current.onOutside()
    }
    const page = latest.current.refs[0]?.current?.ownerDocument ?? document
    page.addEventListener('pointerdown', closeOutside, true)
    return () => page.removeEventListener('pointerdown', closeOutside, true)
  }, [open])
}
