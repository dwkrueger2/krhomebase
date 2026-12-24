// file: apps/web/features/billing/rowSelection.ts
/**
 * Selecting rows as Windows Explorer selects files (web patch 720; the requester, Dec 23, 2026). Pure rules; the
 * listeners are in `useRowSelection.client.ts`.
 *
 *  - Click: that row only. Ctrl+click: adds or removes it. Both make it the anchor.
 *  - Shift+click: the range from the anchor, in place of the selection. Ctrl+Shift+click: adds the range.
 *  - Drag: the rows from the first to the one under the pointer; with Ctrl held, added to what was selected.
 */

export interface RowSelection {
  readonly ids: ReadonlySet<string>
  /** The row a range starts from: the last one clicked without Shift. */
  readonly anchor: string | null
}

export const EMPTY_SELECTION: RowSelection = { ids: new Set(), anchor: null }

/** The ids from one row to another in the order shown, either way round; only `to` when `from` is not shown. */
export function rowRange(order: readonly string[], from: string | null, to: string): string[] {
  const end = order.indexOf(to)
  if (end < 0) return []
  const found = from === null ? -1 : order.indexOf(from)
  const start = found < 0 ? end : found
  return order.slice(Math.min(start, end), Math.max(start, end) + 1)
}

/** The selection after a click. `ctrl` is Ctrl, or Command on a Mac. */
export function selectByClick(current: RowSelection, order: readonly string[], id: string, keys: { ctrl: boolean; shift: boolean }): RowSelection {
  if (keys.shift) {
    const anchor = current.anchor !== null && order.includes(current.anchor) ? current.anchor : id
    const range = rowRange(order, anchor, id)
    return { ids: new Set(keys.ctrl ? [...current.ids, ...range] : range), anchor }
  }
  if (!keys.ctrl) return { ids: new Set([id]), anchor: id }
  const ids = new Set(current.ids)
  if (!ids.delete(id)) ids.add(id)
  return { ids, anchor: id }
}

/** The selection while dragging from `from` to `to`; `kept` is what stays selected besides (Ctrl held at the start). */
export function selectByDrag(order: readonly string[], from: string, to: string, kept: Iterable<string> = []): RowSelection {
  return { ids: new Set([...kept, ...rowRange(order, from, to)]), anchor: from }
}

/** The selection without the rows no longer shown; the same object when nothing changes. */
export function keepShown(current: RowSelection, order: readonly string[]): RowSelection {
  const shown = new Set(order)
  const ids = [...current.ids].filter((id) => shown.has(id))
  const anchor = current.anchor !== null && shown.has(current.anchor) ? current.anchor : null
  return ids.length === current.ids.size && anchor === current.anchor ? current : { ids: new Set(ids), anchor }
}
