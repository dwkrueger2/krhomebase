'use client'
// file: apps/test/components/date-time-pickers/KRDateTimePicker.client.tsx
/**
 * Development only (web patch 661; the requester, Dec 6, 2026: "I like the visual layout of the WorkStream DTP"). The
 * date and time picker of the family, the "WorkStream DTP": `WorkstreamWorkDate`'s chip and pop-up, one component for
 * adding and for editing a work date, with the family's keys (`KRDateTimePopup`). Plan:
 * `docs/16_Date_Time_Picker_Plan.md`, stages D3 and D5.
 *
 * - **With a time** (the default): the value is an ISO time in UTC, as WorkStream sends `activityAt`; the picker shows
 *   and takes it as Central Time. `allowNow` (adding): the chip reads "Now" while the value is null, and Now gives null
 *   (the API uses the time of the save). Without it (editing), Now gives the current time.
 * - **A date alone** (`withTime={false}`, the WorkStream filters' From and To): the value is `YYYY-MM-DD` or null.
 * - `noFuture`: nothing after the end of today (a work date, a posting date).
 * - `locked`: the date with a padlock and no pop-up (an entry KR Homebase wrote itself).
 * - `tone`: `work` (default; WorkStream's dark Communication Colors) or `page` (the ordinary theme, light or dark).
 * - A chosen value stands out (accent border and words), so a back-dated entry is not sent by mistake.
 */

import { useCallback, useId, useRef, useState } from 'react'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { dateLabel, firmToday, isoToWall, wallLabel, wallToIso, type DateLimits } from './dateTimeRules'
import KRDateTimePopup from './KRDateTimePopup.client'
import { usePressOutside, useFirmToday } from './pickerHooks.client'
import { PICKER_TONES, type PickerTone } from './pickerTones'

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  root: 'relative inline-flex',
  chip: 'px-[6px] h-[22px] gap-[4px] inline-flex items-center',
  icon: 'size-[12px] shrink-0',
  popupLeft: 'absolute top-[calc(100%+3px)] left-0 z-[60]',
  popupRight: 'absolute top-[calc(100%+3px)] right-0 z-[60]',
} as const

interface CommonProps {
  tone?: PickerTone
  disabled?: boolean
  /** The date cannot change: shown with a padlock, no pop-up. */
  locked?: boolean
  /** Nothing after the end of today (Central Time). */
  noFuture?: boolean
  /** Other limits (`YYYY-MM-DD`); `noFuture` sets the latest to today. */
  limits?: DateLimits
  /** Which side of the chip the pop-up hangs from. Default `left`. */
  align?: 'left' | 'right'
  /** The chip's words when there is no value (default "Now" with a time, "Any date" for a date alone). */
  emptyLabel?: string
  'aria-label'?: string
  dataKrElement?: string
}

/** With a time: an ISO time in UTC, or null (Now). */
interface WithTimeProps extends CommonProps {
  withTime?: true
  value: string | null
  onChange: (value: string | null) => void
  /** Adding: Now means "the time of the save" (null). Editing: Now picks the current time. */
  allowNow: boolean
}

/** A date alone: `YYYY-MM-DD`, or null (no date). */
interface DateOnlyProps extends CommonProps {
  withTime: false
  value: string | null
  onChange: (value: string | null) => void
  /** Whether Clear is offered. Default true. */
  allowEmpty?: boolean
}

/** Props of the date and time picker: with a time (the default) or a date alone. */
export type KRDateTimePickerProps = WithTimeProps | DateOnlyProps

/**
 * The chip and, while open, its pop-up. Holds only whether the pop-up is open and the value it opened with (Escape
 * puts it back); the screen owns the value.
 *
 * @returns The chip (`aria-haspopup="dialog"`) and the pop-up.
 */
export default function KRDateTimePicker(props: KRDateTimePickerProps) {
  const { align = 'left', dataKrElement, disabled = false, emptyLabel, locked = false, noFuture = false, tone = 'work' } = props
  const withTime = props.withTime !== false
  const look = PICKER_TONES[tone]
  const today = useFirmToday()
  const [open, setOpen] = useState(false)
  const [openToday, setOpenToday] = useState('')
  const openedWith = useRef<string | null>(null)
  const rootRef = useRef<HTMLSpanElement>(null)
  const chipRef = useRef<HTMLButtonElement>(null)
  const popupId = useId()

  // The picker works in Central wall time (with a time) or dates (without); the screen's value is converted here.
  const inner = withTime ? isoToWall(props.value) : props.value
  const label = inner ? (withTime ? wallLabel(inner, today) : dateLabel(inner, today)) : (emptyLabel ?? (withTime ? 'Now' : 'Any date'))
  const chosen = Boolean(inner) && (!withTime || ('allowNow' in props && props.allowNow))
  const limits: DateLimits = { ...props.limits, ...(noFuture && openToday ? { max: openToday } : {}) }

  const close = useCallback((refocus: boolean) => {
    setOpen(false)
    if (refocus) chipRef.current?.focus()
  }, [])
  const closeOutside = useCallback(() => close(false), [close])
  usePressOutside(rootRef, open, closeOutside)

  /** Gives the screen the pop-up's value: a wall clock as ISO (UTC), a date as it is. */
  function emit(next: string | null): void {
    props.onChange(withTime && next ? wallToIso(next) : next)
  }

  if (locked) {
    return (
      <span className={LAYOUT_STYLES.root}>
        <span className={`${LAYOUT_STYLES.chip} ${look.chipLocked}`} data-kr-element={`${dataKrElement ?? 'kr-date-time-picker'}-locked`} title="This date cannot change.">
          <KRHomebaseIcon className={LAYOUT_STYLES.icon} name="lock" />
          {label}
        </span>
      </span>
    )
  }

  return (
    <span className={LAYOUT_STYLES.root} ref={rootRef}>
      <button
        aria-controls={open ? popupId : undefined}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`${props['aria-label'] ?? (withTime ? 'Date and time' : 'Date')}: ${label}`}
        className={`${LAYOUT_STYLES.chip} ${chosen ? look.chipChosen : look.chip}`}
        data-kr-element={dataKrElement ?? 'kr-date-time-picker'}
        disabled={disabled}
        ref={chipRef}
        title={props['aria-label'] ?? (withTime ? 'Date and time' : 'Date')}
        type="button"
        onClick={() => {
          if (open) return close(false)
          openedWith.current = props.value
          setOpenToday(firmToday())
          setOpen(true)
        }}
        onMouseDown={(event) => event.preventDefault()}
      >
        <KRHomebaseIcon className={LAYOUT_STYLES.icon} name="calendar" />
        {label}
      </button>
      {open && openToday ? (
        <div className={align === 'right' ? LAYOUT_STYLES.popupRight : LAYOUT_STYLES.popupLeft}>
          <KRDateTimePopup
            allowEmpty={!withTime && 'allowEmpty' in props ? props.allowEmpty !== false : true}
            aria-label={props['aria-label']}
            id={popupId}
            limits={limits}
            nowIsNull={withTime && 'allowNow' in props && props.allowNow}
            today={openToday}
            tone={tone}
            value={inner}
            withTime={withTime}
            onCancel={() => {
              props.onChange(openedWith.current)
              close(true)
            }}
            onChange={emit}
            onDone={() => close(true)}
          />
        </div>
      ) : null}
    </span>
  )
}
