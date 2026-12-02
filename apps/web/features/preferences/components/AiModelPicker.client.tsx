'use client'
// file: apps/web/features/preferences/components/AiModelPicker.client.tsx
/**
 * The AI model list on User Settings → Preferences (web patch 612; the requester, Dec 2, 2026: the seven-character code
 * was hard to read in the page font). A browser `select` cannot draw part of an option in another font, so this is a
 * button and a list that look like one: the code is a small fixed-width chip on Identifier Blue, and the rest of each
 * line keeps the field's own type.
 *
 * The list is placed against the window (`fixed`, from the field's place on screen), because the card around it hides
 * whatever goes past its edge. Scrolling the page or resizing the window closes it.
 *
 * Keyboard as a `select`: Enter, Space or an arrow opens it; arrows, Home and End move; Enter or Space chooses; Escape or
 * Tab closes. The parent owns the value and saves it.
 */

import { Fragment, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useDismissablePopup } from '@/components/ui/useDismissablePopup.client'

/** One line of the list. `text` holds the code inside it, for example "3LXI43O Gemini". */
export interface AiModelOption {
  value: string
  text: string
  disabled?: boolean
}

export interface AiModelPickerProps {
  id: string
  /** The codes to draw as chips wherever they stand in a line. */
  codes: readonly string[]
  options: readonly AiModelOption[]
  value: string
  disabled?: boolean
  onChange: (value: string) => void
}

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  field:
    'px-[4px] h-[24px] w-full cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-left text-[12.5px] text-(color:--kr-theme-text) focus-visible:border-(--kr-theme-brand-primary-active) focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-[0.6]',
  fieldText: 'min-w-0 truncate',
  arrow: 'text-[9px] text-(color:--kr-theme-text-muted)',
  list: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) shadow-[0_6px_18px_rgba(16,42,58,0.18)]',
  option: 'px-[4px] py-[2px] cursor-pointer text-[12.5px] leading-tight text-(color:--kr-theme-text)',
  optionActive: 'bg-(--kr-theme-table-row-hover)',
  optionChosen: 'font-[700]',
  optionDisabled: 'cursor-not-allowed opacity-[0.55]',
  code: 'px-[3px] rounded-[2px] bg-[color-mix(in_srgb,var(--kr-theme-accent2)_14%,var(--kr-theme-card-surface))] font-mono text-[10.5px] font-normal text-(color:--kr-theme-accent2)',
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
  root: 'relative min-w-0 max-w-full w-[340px]',
  field: 'gap-[4px] flex items-center justify-between',
  list: 'm-0 p-0 py-[1px] fixed z-[1000] max-h-[220px] list-none overflow-y-auto',
} as const

/** How long the open list waits without any activity before it closes. */
const IDLE_MS = 60_000
/** The list's greatest height (`max-h` above). */
const LIST_HEIGHT = 220

/** Where the list goes: under the field, or above it when the window has less than `LIST_HEIGHT` left below. */
export function listPlace(field: { top: number; bottom: number; left: number; width: number }, windowHeight: number): { left: number; width: number; top?: number; bottom?: number } {
  const base = { left: field.left, width: field.width }
  return windowHeight - field.bottom < LIST_HEIGHT && field.top > windowHeight - field.bottom ? { ...base, bottom: windowHeight - field.top + 1 } : { ...base, top: field.bottom + 1 }
}

/** A line with each known code drawn as a chip. */
export function withCodeChips(text: string, codes: readonly string[]): ReactNode {
  if (!codes.length) return text
  return text.split(new RegExp(`(${codes.join('|')})`)).map((part, index) =>
    codes.includes(part) ? (
      <code className={STYLES.code} data-kr-element="gpt-code-chip" key={index}>
        {part}
      </code>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  )
}

/** The next line that can be chosen, from `start` in direction `step`; stays put at the ends. */
export function nextOption(options: readonly AiModelOption[], start: number, step: 1 | -1): number {
  for (let index = start + step; index >= 0 && index < options.length; index += step) if (!options[index]!.disabled) return index
  return start
}

/** The picker. */
export default function AiModelPicker({ codes, disabled = false, id, onChange, options, value }: AiModelPickerProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const listRef = useRef<HTMLUListElement>(null)
  const [active, setActive] = useState(0)
  const [place, setPlace] = useState<ReturnType<typeof listPlace> | null>(null)
  const chosen = options.find((option) => option.value === value)
  const isOpen = open && !disabled
  useDismissablePopup(isOpen, rootRef, () => setOpen(false), IDLE_MS)

  // The list would stay behind when the page moves, so it closes (its own scrolling does not).
  useEffect(() => {
    if (!isOpen) return
    const close = (event: Event) => {
      if (event.target instanceof Node && listRef.current?.contains(event.target)) return
      setOpen(false)
    }
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [isOpen])

  function show(): void {
    const field = rootRef.current?.getBoundingClientRect()
    if (field) setPlace(listPlace(field, window.innerHeight))
    setActive(Math.max(0, options.findIndex((option) => option.value === value)))
    setOpen(true)
  }

  function choose(option: AiModelOption | undefined): void {
    if (!option || option.disabled) return
    setOpen(false)
    onChange(option.value)
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Tab') {
      setOpen(false)
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(event.key)) return
    event.preventDefault()
    if (!isOpen) show()
    else if (event.key === 'ArrowDown') setActive(nextOption(options, active, 1))
    else if (event.key === 'ArrowUp') setActive(nextOption(options, active, -1))
    else if (event.key === 'Home') setActive(nextOption(options, -1, 1))
    else if (event.key === 'End') setActive(nextOption(options, options.length, -1))
    else choose(options[active])
  }

  return (
    <div className={LAYOUT_STYLES.root} data-kr-element="ai-model-picker" ref={rootRef}>
      {/* The field: the chosen model */}
      <button
        aria-activedescendant={isOpen ? `${id}-option-${active}` : undefined}
        aria-controls={`${id}-list`}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        className={`${LAYOUT_STYLES.field} ${STYLES.field}`}
        disabled={disabled}
        id={id}
        onClick={() => (isOpen ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        role="combobox"
        type="button"
      >
        <span className={STYLES.fieldText}>{chosen ? withCodeChips(chosen.text, codes) : ''}</span>
        <span aria-hidden="true" className={STYLES.arrow}>
          ▼
        </span>
      </button>
      {/* The list */}
      {isOpen ? (
        <ul className={`${LAYOUT_STYLES.list} ${STYLES.list}`} id={`${id}-list`} ref={listRef} role="listbox" style={place ?? undefined}>
          {options.map((option, index) => (
            <li
              aria-disabled={option.disabled || undefined}
              aria-selected={option.value === value}
              className={`${STYLES.option} ${index === active ? STYLES.optionActive : ''} ${option.value === value ? STYLES.optionChosen : ''} ${option.disabled ? STYLES.optionDisabled : ''}`}
              id={`${id}-option-${index}`}
              key={option.value}
              onClick={() => choose(option)}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActive(index)}
              role="option"
            >
              {withCodeChips(option.text, codes)}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
