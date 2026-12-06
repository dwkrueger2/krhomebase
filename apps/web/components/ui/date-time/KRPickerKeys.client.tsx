'use client'
// file: apps/web/components/ui/date-time/KRPickerKeys.client.tsx
/**
 * The keys of the date and time picker family, written once (the requester, Dec 6, 2026: "I love the keys as built
 * table ... work it into a help panel for the pickers"):
 *
 * - `PICKER_KEY_ROWS`: every key, what it does in a date box and in a time box. The one list the test page
 *   (`/test/components/date-time-pickers`) and every help panel draw, so they never disagree.
 * - `KRPickerKeyTable`: the table (Key, Date box, Time box), for one kind of picker or all of them.
 * - `KRPickerHelp`: a small help button (the `info` icon) and, while open, a compact panel over the picker's pop-up
 *   with that picker's keys. A custom `role="dialog"` (never the browser's own boxes): Escape, its × or a press outside
 *   it closes the panel only, and the keyboard goes back to the button.
 */

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { usePressOutside } from './pickerHooks.client'
import { PICKER_TONES, type PickerTone } from './pickerTones'

/**
 * Which picker a table is for: `date` the typed date box (`KRDatePicker`), `date-time` the WorkStream pop-up with a
 * time (`KRDateTimePicker`), `date-only` that pop-up without a time (the filters, the task due date's "Pick a date"),
 * `all` every key (the test page).
 */
export type PickerKeyKind = 'date' | 'date-time' | 'date-only' | 'all'

/** One key: what it does in a date box (and, where it differs, in a pop-up) and in a time box. */
export interface PickerKeyRow {
  key: string
  /** In the typed date box (`KRDatePicker`), and on the test page. */
  date: string
  /** In a pop-up's typing line and calendar, where it differs from the date box. */
  dateInPopup?: string
  /** In a pop-up with a time, where it differs again. */
  dateWithTime?: string
  /** In a time box; '' where the key does nothing there. */
  time: string
  /** Only for these kinds of picker. */
  only?: PickerKeyKind[]
}

/** The keys as built (the requester's decisions of Dec 6, 2026; `readPickerKey`, `applyDateKey`, `applyTimeKey`). */
export const PICKER_KEY_ROWS: ReadonlyArray<PickerKeyRow> = [
  { key: 'T', date: 'today', time: 'now' },
  { key: 'N', date: 'today (now)', dateWithTime: 'Now', time: 'now (in a pop-up: its Now)' },
  { key: 'M / H', date: 'first / end of the month (again: the month before / after)', time: 'typed (am, pm)' },
  { key: 'Y / R', date: 'first / end of the year (again: the year before / after)', time: '' },
  { key: '+ or =, ↑', date: 'a day on', time: 'an hour on' },
  { key: '−, ↓', date: 'a day back (typed inside a date being typed)', time: 'an hour back' },
  { key: 'Ctrl ↑ / Ctrl ↓', date: "the browser's", time: 'a minute on / back' },
  { key: 'Alt ↓', date: 'opens the calendar', time: '', only: ['date', 'all'] },
  { key: 'Ctrl + / Ctrl −', date: "the browser's zoom", time: "the browser's zoom" },
  { key: 'Enter', date: 'takes the typed date', dateInPopup: 'takes the typed date and closes', time: 'takes the typed time' },
  { key: 'Escape', date: 'closes the calendar, else puts the date back', dateInPopup: 'closes and puts back the first value', time: 'puts the time back; again, closes and puts back the first value' },
  { key: 'Typed', date: '1204, 120426, 12/4/2026, 2026-12-04', dateWithTime: '11/24 3pm, 2026-11-24 15:00', time: '4:02 PM, 4pm, 16:02, 830p' },
]

/** Whether a kind of picker has a time box column. */
const hasTime = (kind: PickerKeyKind): boolean => kind === 'date-time' || kind === 'all'

/** The date column's words for one kind of picker. */
function dateWords(row: PickerKeyRow, kind: PickerKeyKind): string {
  if (kind === 'date-time') return row.dateWithTime ?? row.dateInPopup ?? row.date
  if (kind === 'date-only') return row.dateInPopup ?? row.date
  return row.date
}

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  table: 'w-full border-collapse',
  cell: 'px-[4px] py-[1px]',
  keyCell: 'px-[4px] py-[1px] whitespace-nowrap',
  helpButton: 'h-[20px] w-[18px] p-0 shrink-0 inline-flex items-center justify-center',
  // Over the picker's pop-up from its top left corner; wider than a pop-up, so three columns read on one or two lines.
  panel: 'absolute left-0 top-0 z-[5] p-[5px] gap-[3px] grid max-h-[320px] overflow-y-auto',
  panelWide: 'w-[300px]',
  panelNarrow: 'w-[236px]',
  panelHeader: 'gap-[4px] flex items-center justify-between',
  close: 'h-[18px] w-[18px] p-0 inline-flex items-center justify-center',
} as const

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  icon: 'size-[13px]',
  closeIcon: 'size-[10px]',
  key: 'font-mono font-[700]',
} as const

/** Props of the key table. */
export interface KRPickerKeyTableProps {
  kind: PickerKeyKind
  tone?: PickerTone
}

/**
 * The key table for one kind of picker: Key and Date box, and Time box where the picker has a time.
 *
 * @returns A `<table>` of `PICKER_KEY_ROWS`.
 */
export function KRPickerKeyTable({ kind, tone = 'page' }: KRPickerKeyTableProps) {
  const look = PICKER_TONES[tone]
  const time = hasTime(kind)
  const rows = PICKER_KEY_ROWS.filter((row) => (!row.only || row.only.includes(kind)) && (time || dateWords(row, kind)))
  return (
    <table className={LAYOUT_STYLES.table} data-kr-element="kr-picker-key-table">
      <thead>
        <tr>
          <th className={`${LAYOUT_STYLES.cell} ${look.helpTh}`}>Key</th>
          <th className={`${LAYOUT_STYLES.cell} ${look.helpTh}`}>{kind === 'date' || kind === 'all' ? 'Date box' : 'Date'}</th>
          {time ? <th className={`${LAYOUT_STYLES.cell} ${look.helpTh}`}>{kind === 'all' ? 'Time box' : 'Time'}</th> : null}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <td className={`${LAYOUT_STYLES.keyCell} ${look.helpTd} ${STYLES.key}`}>{row.key}</td>
            <td className={`${LAYOUT_STYLES.cell} ${look.helpTd}`}>{dateWords(row, kind) || '—'}</td>
            {time ? <td className={`${LAYOUT_STYLES.cell} ${look.helpTd}`}>{row.time || '—'}</td> : null}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Props of the help button and its panel. */
export interface KRPickerHelpProps {
  kind: PickerKeyKind
  tone: PickerTone
}

/**
 * The help button and, while open, the panel of keys. Drawn inside a picker's pop-up, which must be `relative`: the
 * panel covers it from its top left corner and moves left when it would leave the window.
 *
 * @returns The button, and the panel (`role="dialog"`) while open.
 */
export function KRPickerHelp({ kind, tone }: KRPickerHelpProps) {
  const look = PICKER_TONES[tone]
  const [open, setOpen] = useState(false)
  const [shift, setShift] = useState(0)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const panelId = useId()

  const close = useCallback((refocus: boolean) => {
    setOpen(false)
    if (refocus) buttonRef.current?.focus()
  }, [])
  const closeOutside = useCallback(() => close(false), [close])
  usePressOutside([panelRef, buttonRef], open, closeOutside)

  // The panel takes the keyboard when it opens, so Escape reaches it.
  useEffect(() => {
    if (open) panelRef.current?.focus({ preventScroll: true })
  }, [open])

  // Inside the window: a panel that would leave it on the right moves left.
  useLayoutEffect(() => {
    const panel = panelRef.current
    const view = panel?.ownerDocument.defaultView
    if (!open || !panel || !view) {
      setShift(0)
      return
    }
    const over = panel.getBoundingClientRect().right - (view.innerWidth - 4)
    setShift(over > 0 ? over : 0)
  }, [open])

  /** Escape closes the panel only; it is marked handled, so the pop-up and the dialog around it stay open. */
  function handleKeyDown(event: KeyboardEvent<HTMLElement>): void {
    if (event.key !== 'Escape' || !open) return
    event.preventDefault()
    event.stopPropagation()
    close(true)
  }

  return (
    <>
      <button
        aria-controls={open ? panelId : undefined}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Keys for this date box"
        className={`${LAYOUT_STYLES.helpButton} ${look.toggle}`}
        data-kr-element="kr-picker-help"
        ref={buttonRef}
        title="Keys"
        type="button"
        onClick={() => (open ? close(false) : setOpen(true))}
        onKeyDown={handleKeyDown}
        onMouseDown={(event) => event.preventDefault()}
      >
        <KRHomebaseIcon className={STYLES.icon} name="info" />
      </button>
      {open ? (
        <div
          aria-label="Keys"
          className={`${LAYOUT_STYLES.panel} ${hasTime(kind) ? LAYOUT_STYLES.panelWide : LAYOUT_STYLES.panelNarrow} ${look.help}`}
          data-kr-element="kr-picker-help-panel"
          id={panelId}
          ref={panelRef}
          role="dialog"
          style={shift ? { transform: `translateX(-${shift}px)` } : undefined}
          tabIndex={-1}
          onKeyDown={handleKeyDown}
        >
          {/* Panel heading: what it shows, and its close button */}
          <div className={LAYOUT_STYLES.panelHeader}>
            <span className={look.helpTitle}>Keys</span>
            <button aria-label="Close the keys" className={`${LAYOUT_STYLES.close} ${look.toggle}`} title="Close (Esc)" type="button" onClick={() => close(true)}>
              <KRHomebaseIcon className={STYLES.closeIcon} name="close" />
            </button>
          </div>
          <KRPickerKeyTable kind={kind} tone={tone} />
        </div>
      ) : null}
    </>
  )
}
