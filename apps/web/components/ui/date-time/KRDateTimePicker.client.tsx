'use client'
// file: apps/web/components/ui/date-time/KRDateTimePicker.client.tsx
/**
 * The date and time picker of the family, the "WorkStream DTP" (the requester, Dec 6, 2026: "I like the visual layout
 * of the WorkStream DTP"; built in `apps/test` in web patch 661, moved here with plan stage D4):
 * `WorkstreamWorkDate`'s chip and pop-up, one component for adding and for editing a work date, with the family's keys
 * (`KRDateTimePopup`). Plan: `docs/16_Date_Time_Picker_Plan.md`, stages D3, D5 and D6.
 *
 * Used by the WorkStream editor's work date (stage D5, in place of `WorkstreamWorkDate`) and the WorkStream filters'
 * From and To (stage D6, `withTime={false}`).
 *
 * - **With a time** (the default): the value is an ISO time in UTC, as WorkStream sends `activityAt`; the picker shows
 *   and takes it as Central Time. `allowNow` (adding): the chip reads "Now" while the value is null, and Now (or N)
 *   gives null (the API uses the time of the save). Without it (editing), Now gives the current time.
 * - **A date alone** (`withTime={false}`): the value is `YYYY-MM-DD` or null.
 * - `noFuture`: nothing after the end of today (a work date).
 * - `locked`: the date with a padlock and no pop-up (an entry KR Homebase wrote itself).
 * - `tone`: `work` (default; WorkStream's dark Communication Colors) or `page` (the ordinary theme, light or dark).
 * - `layer`: `absolute` (default; the pop-up under the chip, inside the picker) or `portal` (in the page's body, for a
 *   chip inside something that cuts off what overflows it, such as the filter menu); see `KRPickerLayer`.
 * - A chosen value stands out (accent border and words), so a back-dated entry is not sent by mistake.
 */

import { useCallback, useId, useRef, useState } from 'react'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { dateLabel, firmToday, isoToWall, wallLabel, wallToIso, type DateLimits } from './dateTimeRules'
import KRDateTimePopup from './KRDateTimePopup.client'
import KRPickerLayer, { type PickerLayerKind } from './KRPickerLayer.client'
import { useFirmToday, usePressOutside } from './pickerHooks.client'
import { PICKER_TONES, type PickerTone } from './pickerTones'

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  root: 'relative inline-flex',
  chip: 'px-[6px] h-[22px] gap-[4px] inline-flex items-center',
  icon: 'size-[12px] shrink-0',
} as const

interface CommonProps {
  tone?: PickerTone
  disabled?: boolean
  /** The date cannot change: shown with a padlock, no pop-up. */
  locked?: boolean
  /** The padlock's tip: why the date cannot change. */
  lockedTitle?: string
  /** Nothing after the end of today (Central Time). */
  noFuture?: boolean
  /** Other limits (`YYYY-MM-DD`); `noFuture` sets the latest to today. */
  limits?: DateLimits
  /** Which side of the chip the pop-up hangs from. Default `left`. */
  align?: 'left' | 'right'
  /** Where the pop-up is drawn. Default `absolute`. */
  layer?: PickerLayerKind
  /** The chip's words when there is no value (default "Now" with a time, "Any date" for a date alone). */
  emptyLabel?: string
  /** The chip's name for a screen reader and its tip ("When the work was done"). */
  'aria-label'?: string
  /** The pop-up's name for a screen reader (default the chip's). */
  popupLabel?: string
  /** Placement of the picker in its row (a Tailwind class on the outer element, such as `ml-auto`). */
  className?: string
  /** The chip's `data-kr-element` (the locked chip adds `-locked`). Default `kr-date-time-picker`. */
  markerElement?: string
  /** The pop-up's `data-kr-element`. Default `kr-date-time-popup`. */
  popupMarkerElement?: string
  /** The time box's `data-kr-element` (its list adds `-list`). Default `kr-time-box`. */
  timeMarkerElement?: string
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
  const { align = 'left', className, disabled = false, emptyLabel, layer = 'absolute', locked = false, lockedTitle, markerElement = 'kr-date-time-picker', noFuture = false, tone = 'work' } = props
  const withTime = props.withTime !== false
  const look = PICKER_TONES[tone]
  const today = useFirmToday()
  const [open, setOpen] = useState(false)
  const [openToday, setOpenToday] = useState('')
  const openedWith = useRef<string | null>(null)
  const rootRef = useRef<HTMLSpanElement>(null)
  const layerRef = useRef<HTMLDivElement>(null)
  const chipRef = useRef<HTMLButtonElement>(null)
  const popupId = useId()

  // The picker works in Central wall time (with a time) or dates (without); the screen's value is converted here.
  const inner = withTime ? isoToWall(props.value) : props.value
  const label = inner ? (withTime ? wallLabel(inner, today) : dateLabel(inner, today)) : (emptyLabel ?? (withTime ? 'Now' : 'Any date'))
  const chosen = Boolean(inner) && (!withTime || ('allowNow' in props && props.allowNow))
  const limits: DateLimits = { ...props.limits, ...(noFuture && openToday ? { max: openToday } : {}) }
  const rootClass = className ? `${LAYOUT_STYLES.root} ${className}` : LAYOUT_STYLES.root

  const close = useCallback((refocus: boolean) => {
    setOpen(false)
    if (refocus) chipRef.current?.focus()
  }, [])
  const closeOutside = useCallback(() => close(false), [close])
  usePressOutside([rootRef, layerRef], open, closeOutside)

  /** Gives the screen the pop-up's value: a wall clock as ISO (UTC), a date as it is. */
  function emit(next: string | null): void {
    props.onChange(withTime && next ? wallToIso(next) : next)
  }

  if (locked) {
    return (
      <span className={rootClass}>
        <span className={`${LAYOUT_STYLES.chip} ${look.chipLocked}`} data-kr-element={`${markerElement}-locked`} title={lockedTitle ?? 'This date cannot change.'}>
          <KRHomebaseIcon className={LAYOUT_STYLES.icon} name="lock" />
          {label}
        </span>
      </span>
    )
  }

  return (
    <span className={rootClass} ref={rootRef}>
      <button
        aria-controls={open ? popupId : undefined}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`${props['aria-label'] ?? (withTime ? 'Date and time' : 'Date')}: ${label}`}
        className={`${LAYOUT_STYLES.chip} ${chosen ? look.chipChosen : look.chip}`}
        data-kr-element={markerElement}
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
        <KRPickerLayer align={align} anchorRef={chipRef} layer={layer} layerRef={layerRef}>
          <KRDateTimePopup
            allowEmpty={!withTime && 'allowEmpty' in props ? props.allowEmpty !== false : true}
            aria-label={props.popupLabel ?? props['aria-label']}
            id={popupId}
            limits={limits}
            markerElement={props.popupMarkerElement}
            nowIsNull={withTime && 'allowNow' in props && props.allowNow}
            timeMarkerElement={props.timeMarkerElement}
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
        </KRPickerLayer>
      ) : null}
    </span>
  )
}
