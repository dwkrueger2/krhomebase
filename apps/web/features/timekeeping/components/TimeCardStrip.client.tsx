'use client'
// file: apps/web/features/timekeeping/components/TimeCardStrip.client.tsx
/**
 * The Time Card strip at the foot of the person's own contact card on User Settings → Employee File (web patch 688;
 * the requester, Dec 8, 2026: "We can move Time Card to the Employee File Contact card"; designed in
 * `apps/test/user-settings`). It replaces the Time Card tab (`TimeCardPage`, removed): the current pay period, the
 * hours so far, whether the person is clocked in, and **Open my time card**, which opens Attendance on the person's own
 * card for the current pay period, as the tab's button did.
 *
 * Reads `GET /v1/timekeeping/clock-state` and `GET /v1/timekeeping/time-card` once when it is drawn (the clock widget's
 * two calls); nothing is written. A person who is not set up as an employee, or has no Attendance access, sees the
 * API's sentence in place of the facts; the button stays.
 *
 * @returns The strip (`data-kr-element="employee-file-time-card-strip"`).
 */

import { useEffect, useState } from 'react'
import type { ClockStateData, TimeCardData } from '@krhomebase/contracts'
import { useShellNavigation } from '@/components/shell/shellNavigation'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { ATTENDANCE_ACCESS_CODES, getClockState, getTimeCard, TimekeepingApiError } from '@/features/timekeeping/api.client'
import { clockLabel, hoursSoFarLabel, payPeriodLabel } from '@/features/timekeeping/timeCardStrip'
import { L } from '@/lib/KRUtilities'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  // A band at the foot of the contact card, on the muted surface (the card draws the rule above it).
  strip: 'bg-(--kr-theme-muted-surface)',
  icon: 'size-[16px] text-(color:--kr-theme-accent2)',
  title: 'text-[12.5px] font-[850] text-(color:--kr-theme-text)',
  fact: 'text-[12px] tabular-nums text-(color:--kr-theme-text)',
  muted: 'text-[12px] text-(color:--kr-theme-text-muted)',
  clockedIn: 'rounded-[2px] border border-(--kr-theme-success) text-[11px] font-[800] text-(color:--kr-theme-success)',
  clockedOut: 'rounded-[2px] border border-(--kr-theme-line) text-[11px] font-[800] text-(color:--kr-theme-text-muted)',
  button:
    'min-h-[24px] px-[8px] py-[2px] rounded-[2px] border border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) text-[12px] font-extrabold text-(color:--kr-theme-text-inverse) cursor-pointer hover:bg-(--kr-theme-button-primary-hover-background) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--kr-theme-brand-primary-active)',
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
  // Icon and facts on the left, the button at the right; wraps on a phone. Its sides match the card's padding above it.
  strip: 'px-[12px] py-[4px] gap-x-[10px] gap-y-[3px] flex flex-wrap items-center md:px-[16px]',
  facts: 'gap-x-[8px] gap-y-[1px] flex flex-wrap items-center min-w-0',
  title: 'gap-[4px] inline-flex items-center',
  clock: 'px-[4px] py-[0px]',
  action: 'ml-auto gap-[6px] flex items-center',
} as const

/** The clock and the card, read together. */
interface StripData {
  clock: ClockStateData
  card: TimeCardData
}

/** See the file comment. */
export default function TimeCardStrip() {
  const navigation = useShellNavigation()
  const [data, setData] = useState<StripData | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // One read when drawn; a refusal (not an employee, no Attendance access) shows the API's sentence.
  useEffect(() => {
    let current = true
    void Promise.all([getClockState(), getTimeCard()])
      .then(([clock, card]) => {
        if (current) setData({ clock, card })
      })
      .catch((caught: unknown) => {
        if (!current) return
        if (caught instanceof TimekeepingApiError && ATTENDANCE_ACCESS_CODES.has(caught.code)) setNotice(caught.message)
        else {
          L(`[TIME_CARD_STRIP:79] read failed error=${caught instanceof Error ? caught.message : 'unknown'}`)
          setNotice('Your time card could not be read just now.')
        }
      })
    return () => {
      current = false
    }
  }, [])

  return (
    <div className={`${LAYOUT_STYLES.strip} ${STYLES.strip}`} data-kr-element="employee-file-time-card-strip">
      {/* Facts: the period, the hours so far and the clock (or why they are not shown) */}
      <div className={LAYOUT_STYLES.facts}>
        <span className={`${LAYOUT_STYLES.title} ${STYLES.title}`}>
          <KRHomebaseIcon className={STYLES.icon} name="attendance" />
          Time Card
        </span>
        {data ? (
          <>
            <span className={STYLES.fact}>{payPeriodLabel(data.card.period)}</span>
            <span className={STYLES.muted}>·</span>
            <span className={STYLES.fact}>{hoursSoFarLabel(data.card.totals)}</span>
            <span className={`${LAYOUT_STYLES.clock} ${data.clock.isClockedIn ? STYLES.clockedIn : STYLES.clockedOut}`}>{clockLabel(data.clock, data.card.policy.timezone)}</span>
          </>
        ) : notice ? (
          <span className={STYLES.muted}>{notice}</span>
        ) : (
          <RainbowBusySpinner busy hideWhenIdle={false} label="Reading your time card..." size={14} />
        )}
      </div>

      {/* The one action: open Attendance on your own card for the current pay period */}
      <div className={LAYOUT_STYLES.action}>
        <button className={STYLES.button} data-kr-action="open-my-time-card" onClick={() => navigation.openSection('timekeeping')} title="Opens Attendance on your own time card for the current pay period." type="button">
          Open my time card
        </button>
      </div>
    </div>
  )
}
