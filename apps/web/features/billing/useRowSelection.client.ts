'use client'
// file: apps/web/features/billing/useRowSelection.client.ts
// The mouse and keyboard side of selecting rows as Windows Explorer does (web patch 720; the rules are
// `rowSelection.ts`). The list spreads `rowProps(id)` on each row, which becomes one focusable `role="row"` of a grid:
//  - Mouse: click, Ctrl, Shift, drag; a double-click opens the row.
//  - Keyboard: Up and Down move (Shift extends), Space toggles, Enter opens, Ctrl+A selects all shown, Escape clears.
//  - A button inside a row stops these events itself (`ROW_CONTROL_PROPS`), so it stays a single click.
// Drag is for a mouse or pen: on a touch screen the same movement scrolls the list.

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type SyntheticEvent } from 'react'
import { EMPTY_SELECTION, keepShown, selectByClick, selectByDrag, type RowSelection } from './rowSelection'

const stop = (event: SyntheticEvent) => event.stopPropagation()

/** For the cell of a row's own button: its presses never select or open the row. */
export const ROW_CONTROL_PROPS = { onClick: stop, onDoubleClick: stop, onKeyDown: stop, onPointerDown: stop } as const

/**
 * @param order - The ids of the rows shown, top to bottom. A row that is no longer shown leaves the selection.
 * @param onOpen - Opens a row (double-click or Enter).
 */
export function useRowSelection(order: readonly string[], onOpen: (id: string) => void) {
  const [saved, setSaved] = useState<RowSelection>(EMPTY_SELECTION)
  const selection = useMemo(() => keepShown(saved, order), [saved, order])
  // A hidden row is dropped for good, not only while hidden: it must not come back selected with the next filter.
  useEffect(() => setSaved((current) => keepShown(current, order)), [order])
  const [focusId, setFocusId] = useState<string | null>(null)
  const drag = useRef<{ from: string; kept: readonly string[]; moved: boolean } | null>(null)
  const clear = useCallback(() => setSaved(EMPTY_SELECTION), [])
  // One row takes the Tab key: the last one used, else the first.
  const tabStop = focusId !== null && order.includes(focusId) ? focusId : order[0]

  function onKeyDown(event: KeyboardEvent<HTMLElement>, id: string): void {
    const ctrl = event.ctrlKey || event.metaKey
    if (event.key === 'Enter') onOpen(id)
    else if (event.key === ' ') setSaved((current) => selectByClick(current, order, id, { ctrl: true, shift: false }))
    else if (ctrl && event.key.toLowerCase() === 'a') setSaved({ ids: new Set(order), anchor: id })
    else if (event.key === 'Escape' && selection.ids.size) clear()
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const nextId = order[order.indexOf(id) + (event.key === 'ArrowDown' ? 1 : -1)]
      if (nextId !== undefined) {
        const rows = event.currentTarget.closest('[role="grid"]')?.querySelectorAll<HTMLElement>('[data-row-id]') ?? []
        for (const row of rows) if (row.dataset.rowId === nextId) row.focus()
        // Ctrl with an arrow moves the focus alone, as Explorer does.
        if (!ctrl || event.shiftKey) setSaved((current) => selectByClick(current, order, nextId, { ctrl: false, shift: event.shiftKey }))
      }
    } else return
    event.preventDefault()
  }

  /** The row's attributes and listeners. */
  function rowProps(id: string) {
    return {
      'aria-selected': selection.ids.has(id),
      'data-row-id': id,
      role: 'row',
      tabIndex: id === tabStop ? 0 : -1,
      onFocus: () => setFocusId(id),
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        drag.current = null
        if (event.button !== 0 || event.pointerType === 'touch' || event.shiftKey) return
        drag.current = { from: id, kept: event.ctrlKey || event.metaKey ? [...selection.ids] : [], moved: false }
      },
      onPointerEnter: (event: PointerEvent<HTMLElement>) => {
        const start = drag.current
        if (!start) return
        // The button was let go outside the list: the drag is over.
        if (!(event.buttons & 1)) {
          drag.current = null
          return
        }
        if (id === start.from && !start.moved) return
        start.moved = true
        setSaved(selectByDrag(order, start.from, id, start.kept))
      },
      onClick: (event: MouseEvent<HTMLElement>) => {
        // The press ended a drag that came back to its first row: the drag already chose.
        const dragged = drag.current?.moved
        drag.current = null
        if (!dragged) setSaved((current) => selectByClick(current, order, id, { ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey }))
      },
      onDoubleClick: (event: MouseEvent<HTMLElement>) => {
        if (!event.ctrlKey && !event.metaKey && !event.shiftKey) onOpen(id)
      },
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => onKeyDown(event, id),
    } as const
  }

  return { selectedIds: selection.ids, rowProps, clear }
}
