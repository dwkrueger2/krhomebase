'use client'
// file: apps/web/features/tasks/components/TaskRowPopover.client.tsx
/**
 * A small pop-up under a cell of a task row (web patch 626): the due date choices, the people. Drawn into the body of the
 * page its button is on (the Tasks list scrolls inside itself, and may be in a pop-out window). A press outside, Escape, or
 * scrolling the page closes it; closing gives the keyboard back to the button.
 */

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import workDark from '@/components/ui/WorkDark.module.css'

const STYLES = {
  popover: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface) font-(family-name:--kr-theme-font-body) text-[12px] text-(color:--kr-theme-text) shadow-[0_8px_24px_rgba(0,0,0,0.5)] outline-none',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

const LAYOUT_STYLES = {
  popover: 'p-[4px] gap-[3px] fixed z-[950] grid max-h-[260px] min-w-[130px] overflow-y-auto',
} as const

export interface TaskRowPopoverProps {
  /** The cell's button. */
  anchor: HTMLElement
  label: string
  marker: string
  onClose: () => void
  children: ReactNode
}

/** Draws the pop-up beside its button. */
export default function TaskRowPopover({ anchor, children, label, marker, onClose }: TaskRowPopoverProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  // Under the button, or above it when there is no room below; inside the window's edges.
  useLayoutEffect(() => {
    const view = anchor.ownerDocument.defaultView
    const box = ref.current
    if (!view || !box) return
    const at = anchor.getBoundingClientRect()
    const below = at.bottom + 2 + box.offsetHeight <= view.innerHeight
    setPlace({ left: Math.max(4, Math.min(at.left, view.innerWidth - box.offsetWidth - 4)), top: below ? at.bottom + 2 : Math.max(4, at.top - 2 - box.offsetHeight) })
  }, [anchor])

  // The keyboard goes in once it is in place (a hidden element cannot take it).
  useLayoutEffect(() => {
    if (place) ref.current?.querySelector<HTMLElement>('button, input')?.focus({ preventScroll: true })
  }, [place])

  useEffect(() => {
    const page = anchor.ownerDocument
    const onPress = (event: Event): void => {
      const target = event.target as Node
      if (!ref.current?.contains(target) && !anchor.contains(target)) closeRef.current()
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      closeRef.current()
      anchor.focus()
    }
    const onScroll = (event: Event): void => {
      if (!ref.current?.contains(event.target as Node)) closeRef.current()
    }
    page.addEventListener('pointerdown', onPress, { capture: true })
    page.addEventListener('keydown', onKey, { capture: true })
    page.addEventListener('scroll', onScroll, { capture: true })
    return () => {
      page.removeEventListener('pointerdown', onPress, { capture: true })
      page.removeEventListener('keydown', onKey, { capture: true })
      page.removeEventListener('scroll', onScroll, { capture: true })
    }
  }, [anchor])

  return createPortal(
    <div
      className={workDark.scope}
      data-kr-theme-scope="krhomebase"
      // Nothing pressed in here is a press on the row underneath (React passes events up the component tree).
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div aria-label={label} className={`${LAYOUT_STYLES.popover} ${STYLES.popover} ${workDark.dark}`} data-kr-element={marker} ref={ref} role="dialog" style={place ?? { left: 0, top: 0, visibility: 'hidden' }}>
        {children}
      </div>
    </div>,
    anchor.ownerDocument.body,
  )
}
