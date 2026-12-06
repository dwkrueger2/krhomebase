'use client'
// file: apps/web/components/ui/date-time/KRTaskDuePicker.client.tsx
/**
 * The task due date of the family (the requester, Dec 6, 2026; built in `apps/test` in web patch 661, moved here with
 * plan stage D4 and used by Tasks' `TaskDueCell` since stage D6): the quick choices (Tasks' Today, Tomorrow, Next week,
 * then No date), whose last item, **Pick a date...**, opens the family's date pop-up (`KRDateTimePopup`, a date alone)
 * in place of the browser's date box. Plan: `docs/16_Date_Time_Picker_Plan.md`.
 *
 * - The quick choices and the words for a date come from the screen (`choices`, `describe`; Tasks gives `dueChoices`
 *   and `shortDue`), with the firm's today (Central Time). Without them: Today and Tomorrow, and MM/DD/YYYY.
 * - Keys on the button: T and N today, + and − a day (from the due date, or today), Delete no date; Down or Enter
 *   opens the choices. In the choices: Up and Down move, Escape closes.
 * - The date pop-up keeps its choice to itself until Done, Enter, a day or a press outside, so a task is saved once,
 *   not on every key; Escape there puts back the due date and returns to the button.
 * - The button may wear the screen's own look and words (`buttonClassName`, `words`): a task row's quiet cell.
 * - The choices and the pop-up are drawn into the page's body by default (`layer="portal"`), so a scrolling task list
 *   does not cut them off (as `TaskRowPopover` did).
 * - The value is `YYYY-MM-DD` or null (no date), as Tasks sends `dueDate`.
 */

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { applyDateKey, defaultQuickDates, firmToday, formatDisplayDate, readPickerKey } from './dateTimeRules'
import KRDateTimePopup from './KRDateTimePopup.client'
import KRPickerLayer, { type PickerLayerKind } from './KRPickerLayer.client'
import { useFirmToday, usePressOutside } from './pickerHooks.client'
import { PICKER_TONES, type PickerTone } from './pickerTones'

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  root: 'relative inline-flex min-w-0',
  // A row's cell fills its column (the screen's look decides the rest).
  rootFill: 'relative flex min-w-0',
  button: 'px-[6px] h-[22px] min-w-[72px] inline-flex items-center justify-start',
  choices: 'w-[150px] p-[3px] gap-[1px] grid',
  choice: 'px-[6px] h-[22px] w-full gap-[6px] flex items-center justify-between',
} as const

/** Props of the due date picker. The screen owns the value. */
export interface KRTaskDuePickerProps {
  /** The due date (`YYYY-MM-DD`), or null for no date. */
  value: string | null
  onChange: (value: string | null) => void
  /** The colors of the choices and the pop-up (and of the button, without `buttonClassName`). Default `page`. */
  tone?: PickerTone
  disabled?: boolean
  /** The button's name for a screen reader; its words follow it. */
  'aria-label'?: string
  /** The quick choices for a day (Tasks' `dueChoices`). */
  choices?: (today: string) => Array<{ label: string; date: string }>
  /** The words for a date (Tasks' `shortDue`). */
  describe?: (date: string, today: string) => string
  /** What the button shows, in place of the date's words ("Wed 12/2 (overdue)"). */
  words?: ReactNode
  /** The screen's own look for the button, in place of the tone's chip; the picker then fills its cell. */
  buttonClassName?: string
  /** The button's tip. */
  title?: string
  /** The button's `data-kr-element`. Default `kr-task-due-picker`. */
  markerElement?: string
  /** The button's `data-kr-action` (Homebase Feedback and the tests read it). */
  actionMarker?: string
  /** The choices' `data-kr-element`. Default `kr-task-due-choices`. */
  menuMarkerElement?: string
  /** Where the choices and the pop-up are drawn. Default `portal`. */
  layer?: PickerLayerKind
}

/**
 * The due date button, its quick choices and the date pop-up behind "Pick a date...". Holds which of the two is open,
 * and the pop-up's choice until it is kept.
 *
 * @returns The button and, while open, the choices (`role="menu"`) or the date pop-up (`role="dialog"`).
 */
export default function KRTaskDuePicker({ actionMarker, buttonClassName, choices: choicesFor = defaultQuickDates, describe, disabled = false, layer = 'portal', markerElement = 'kr-task-due-picker', menuMarkerElement = 'kr-task-due-choices', onChange, title, tone = 'page', value, words: shownWords, 'aria-label': ariaLabel }: KRTaskDuePickerProps) {
  const look = PICKER_TONES[tone]
  const today = useFirmToday()
  const [open, setOpen] = useState<'choices' | 'date' | null>(null)
  const [openToday, setOpenToday] = useState('')
  // The pop-up's choice, kept here until Done (one save, not one on every key). Also in a ref: a day or Enter keeps
  // the choice in the same moment it is made, before the next draw.
  const [draft, setDraftState] = useState<string | null>(null)
  const draftRef = useRef<string | null>(null)
  const setDraft = useCallback((next: string | null) => {
    draftRef.current = next
    setDraftState(next)
  }, [])
  const rootRef = useRef<HTMLSpanElement>(null)
  const layerRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const wordsOf = (date: string, day: string): string => (describe ? describe(date, day) : formatDisplayDate(date))

  const close = useCallback((refocus: boolean) => {
    setOpen(null)
    if (refocus) buttonRef.current?.focus()
  }, [])

  /** Keeps the pop-up's choice (Done, a day, Enter, a press outside), then closes. */
  const keepDraft = useCallback(
    (refocus: boolean) => {
      if (open === 'date' && draftRef.current !== value) onChange(draftRef.current)
      close(refocus)
    },
    [close, onChange, open, value],
  )
  const closeOutside = useCallback(() => keepDraft(false), [keepDraft])
  usePressOutside([rootRef, layerRef], open !== null, closeOutside)

  // The choices take the focus when they open (the chosen one, else the first).
  useEffect(() => {
    if (open !== 'choices') return
    const menu = menuRef.current
    ;(menu?.querySelector<HTMLElement>('[aria-checked="true"]') ?? menu?.querySelector<HTMLElement>('[role="menuitemradio"]'))?.focus({ preventScroll: true })
  }, [open])

  function choose(date: string | null): void {
    if (date !== value) onChange(date)
    close(true)
  }

  function openChoices(): void {
    setOpenToday(firmToday())
    setOpen('choices')
  }

  /** Keys on the button: T, N, + and −, Delete; Down or Enter opens the choices. */
  function handleButtonKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    if (event.ctrlKey || event.altKey || event.metaKey) return
    if (event.key === 'ArrowDown' || event.key === 'Enter') {
      event.preventDefault()
      openChoices()
      return
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      if (value !== null) onChange(null)
      return
    }
    const key = readPickerKey(event, 'date')
    if (key !== 'today' && key !== 'now' && key !== 'next' && key !== 'previous') return
    event.preventDefault()
    const next = applyDateKey(key, value, firmToday())
    if (next && next !== value) onChange(next)
  }

  /** Up and Down move through the choices; Escape closes them. */
  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === 'Escape') {
      event.preventDefault()
      close(true)
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])
    const at = items.indexOf(event.target as HTMLElement)
    items[(at + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus()
  }

  const words = value ? (today ? wordsOf(value, today) : formatDisplayDate(value)) : 'No date'
  const choices = openToday ? choicesFor(openToday) : []

  return (
    <span className={buttonClassName ? LAYOUT_STYLES.rootFill : LAYOUT_STYLES.root} ref={rootRef}>
      <button
        aria-controls={open ? menuId : undefined}
        aria-expanded={open !== null}
        aria-haspopup="menu"
        aria-label={`${ariaLabel ?? 'Due date'}: ${words}`}
        className={buttonClassName ?? `${LAYOUT_STYLES.button} ${value ? look.chipChosen : look.chip}`}
        data-kr-action={actionMarker}
        data-kr-element={markerElement}
        disabled={disabled}
        ref={buttonRef}
        title={`${title ?? 'Due date: press to change'}. T today · + and − a day · Delete no date`}
        type="button"
        onClick={() => (open ? close(false) : openChoices())}
        onKeyDown={handleButtonKeyDown}
      >
        {shownWords ?? words}
      </button>
      {open === 'choices' ? (
        <KRPickerLayer anchorRef={buttonRef} layer={layer} layerRef={layerRef}>
          <div aria-label="Due date" className={`${LAYOUT_STYLES.choices} ${look.popup}`} data-kr-element={menuMarkerElement} id={menuId} ref={menuRef} role="menu" onKeyDown={handleMenuKeyDown}>
            {/* Quick choices: Today, Tomorrow, Next week, then No date */}
            {choices.map((choice) => (
              <button aria-checked={choice.date === value} className={`${LAYOUT_STYLES.choice} ${choice.date === value ? look.optionChosen : look.option}`} key={choice.label} role="menuitemradio" type="button" onClick={() => choose(choice.date)}>
                <span>{choice.label}</span>
                <span>{wordsOf(choice.date, openToday)}</span>
              </button>
            ))}
            <button aria-checked={value === null} className={`${LAYOUT_STYLES.choice} ${value === null ? look.optionChosen : look.option}`} role="menuitemradio" type="button" onClick={() => choose(null)}>
              No date
            </button>
            {/* The last item: the family's date pop-up */}
            <button
              className={`${LAYOUT_STYLES.choice} ${look.option}`}
              role="menuitem"
              type="button"
              onClick={() => {
                setDraft(value)
                setOpen('date')
              }}
            >
              <span>Pick a date...</span>
              <span>{value && !choices.some((choice) => choice.date === value) ? wordsOf(value, openToday) : ''}</span>
            </button>
          </div>
        </KRPickerLayer>
      ) : null}
      {open === 'date' ? (
        <KRPickerLayer anchorRef={buttonRef} layer={layer} layerRef={layerRef}>
          <KRDateTimePopup aria-label="Pick a due date" id={menuId} today={openToday} tone={tone} value={draft} withTime={false} onCancel={() => close(true)} onChange={setDraft} onDone={() => keepDraft(true)} />
        </KRPickerLayer>
      ) : null}
    </span>
  )
}
