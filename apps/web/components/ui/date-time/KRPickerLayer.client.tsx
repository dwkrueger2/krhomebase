'use client'
// file: apps/web/components/ui/date-time/KRPickerLayer.client.tsx
/**
 * Where a pop-up of the date and time picker family is drawn (the requester, Dec 6, 2026, plan stages D4 to D6). Two
 * ways, chosen by the picker's screen:
 *
 * - `absolute`: under its button, inside the picker (WorkStream's work date in the editor's formatting row, as
 *   `WorkstreamWorkDate` drew it, so the editor's own "press elsewhere" rule still sees the pop-up as inside).
 * - `portal`: drawn into the body of the page the button is on (the main window's or a pop-out's) and fixed beside the
 *   button, so a dialog that hides what overflows it (the Billing dialogs, the task rows, the WorkStream filter menu)
 *   does not cut the calendar off. It sits under the button, or above it when there is no room below, inside the
 *   window's edges, and follows the button when the page under it scrolls or the window changes size. It carries the
 *   theme scope (so the `--kr-theme-*` tokens and the light or dark theme reach it) and `data-kr-picker-layer`, which a
 *   screen's own "press outside" rule reads with `isInPickerLayer` (the filter menu does). Presses, double presses and
 *   keys inside it go no further up the screen (as `TaskRowPopover`'s did): a press on a day is not a press on a row.
 */

import { useLayoutEffect, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  portal: 'font-(family-name:--kr-theme-font-body)',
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
  absoluteLeft: 'absolute top-[calc(100%+3px)] left-0 z-[60]',
  absoluteRight: 'absolute top-[calc(100%+3px)] right-0 z-[60]',
  // Over every dialog (they reach 1300) and under Dev View and the Feedback window (9980 and up).
  fixed: 'fixed z-[1500]',
} as const

/** How a picker's pop-up is drawn (see the file comment). */
export type PickerLayerKind = 'absolute' | 'portal'

/** The space kept between the button and its pop-up, and between the pop-up and the window's edge. */
const GAP = 3
const EDGE = 4

/** Props of the layer. The picker owns whether it is drawn. */
export interface KRPickerLayerProps {
  /** The picker's button (or its whole outer element): the pop-up is placed beside it. */
  anchorRef: RefObject<HTMLElement | null>
  /** The layer's own element, for the picker's "press outside" rule. */
  layerRef: RefObject<HTMLDivElement | null>
  layer: PickerLayerKind
  /** Which edge of the button the pop-up lines up with. */
  align?: 'left' | 'right'
  children: ReactNode
}

/**
 * True when an element (or the element of a text) is inside a picker's layer drawn into the body: a screen with its own
 * "press outside" or "focus left" rule treats it as inside (the WorkStream filter menu, around its From and To).
 *
 * @param target - An event's target, or the page's focused element.
 * @returns Whether it is inside a picker's pop-up.
 */
export function isInPickerLayer(target: EventTarget | null): boolean {
  const node = target as (Node & { closest?: (selector: string) => Element | null }) | null
  const element = node?.closest ? node : (node?.parentElement ?? null)
  return Boolean(element?.closest?.('[data-kr-picker-layer]'))
}

/**
 * Draws a picker's pop-up: under its button inside the picker (`absolute`), or in the page's body beside it (`portal`).
 *
 * @returns The pop-up's place, with the pop-up inside.
 */
export default function KRPickerLayer({ align = 'left', anchorRef, children, layer, layerRef }: KRPickerLayerProps) {
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null)

  // The fixed place beside the button, measured once drawn (hidden until then), and again on scroll or a new size.
  useLayoutEffect(() => {
    if (layer !== 'portal') return undefined
    const anchor = anchorRef.current
    const box = layerRef.current
    const view = anchor?.ownerDocument.defaultView
    if (!anchor || !box || !view) return undefined
    function placeBesideButton(): void {
      if (!anchor || !box || !view) return
      const at = anchor.getBoundingClientRect()
      const width = box.offsetWidth
      const height = box.offsetHeight
      const fitsBelow = at.bottom + GAP + height <= view.innerHeight - EDGE || at.top - GAP - height < EDGE
      const left = align === 'right' ? at.right - width : at.left
      setPlace({ left: Math.max(EDGE, Math.min(left, view.innerWidth - width - EDGE)), top: fitsBelow ? at.bottom + GAP : at.top - GAP - height })
    }
    function onScroll(event: Event): void {
      // A list scrolled inside the pop-up (the half-hour times) does not move it.
      if (!box?.contains(event.target as Node)) placeBesideButton()
    }
    placeBesideButton()
    view.addEventListener('resize', placeBesideButton)
    anchor.ownerDocument.addEventListener('scroll', onScroll, true)
    return () => {
      view.removeEventListener('resize', placeBesideButton)
      anchor.ownerDocument.removeEventListener('scroll', onScroll, true)
    }
  }, [align, anchorRef, layer, layerRef])

  if (layer === 'absolute') {
    return (
      <div className={align === 'right' ? LAYOUT_STYLES.absoluteRight : LAYOUT_STYLES.absoluteLeft} ref={layerRef}>
        {children}
      </div>
    )
  }
  const page = anchorRef.current?.ownerDocument
  if (!page) return null
  return createPortal(
    <div
      className={STYLES.portal}
      data-kr-picker-layer=""
      data-kr-theme-scope="krhomebase"
      // Nothing pressed or typed in here reaches the screen under it (React passes events up the component tree).
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div className={LAYOUT_STYLES.fixed} ref={layerRef} style={place ?? { left: 0, top: 0, visibility: 'hidden' }}>
        {children}
      </div>
    </div>,
    page.body,
  )
}
