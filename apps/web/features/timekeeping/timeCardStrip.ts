// file: apps/web/features/timekeeping/timeCardStrip.ts
/**
 * The words of the Time Card strip on User Settings → Employee File (web patch 688; the requester, Dec 8, 2026: "We
 * can move Time Card to the Employee File Contact card"): the pay period, the hours so far and the clock. Pure, so the
 * strip and its tests read the same rules.
 */

import type { ClockStateData, TimeCardData, TimekeepingTotals } from '@krhomebase/contracts'
import { formatTimeCardTime } from '@/features/timekeeping/timeCardRows'

/** The short codes of each kind of hours, as the time card shows them. */
const HOUR_PARTS: ReadonlyArray<{ key: keyof TimekeepingTotals; code: string }> = [
  { key: 'regularHours', code: 'RH' },
  { key: 'overtimeHours', code: 'OT' },
  { key: 'ptoHours', code: 'PTO' },
  { key: 'holidayHours', code: 'HOL' },
  { key: 'sickHours', code: 'SICK' },
  { key: 'otherHours', code: 'OTH' },
]

/** A date-only value as "Nov 30" or "Dec 13, 2026". */
function shortDate(value: string, withYear: boolean): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}) }).format(new Date(`${value}T12:00:00Z`))
}

/**
 * "Pay period 25 · Nov 30 – Dec 13, 2026".
 *
 * @param period - The current pay period.
 */
export function payPeriodLabel(period: Pick<TimeCardData['period'], 'number' | 'start' | 'end'>): string {
  return `Pay period ${period.number} · ${shortDate(period.start, false)} – ${shortDate(period.end, true)}`
}

/**
 * "31.5 h so far (RH 30.0 · PTO 1.5)": every kind of paid hours in the period, unpaid hours left out.
 *
 * @param totals - The card's totals.
 */
export function hoursSoFarLabel(totals: TimekeepingTotals): string {
  const parts = HOUR_PARTS.filter((part) => totals[part.key] > 0)
  const total = parts.reduce((sum, part) => sum + totals[part.key], 0)
  const detail = parts.map((part) => `${part.code} ${totals[part.key].toFixed(1)}`).join(' · ')
  return `${total.toFixed(1)} h so far${detail ? ` (${detail})` : ''}`
}

/**
 * "Clocked in 8:02 AM" (firm time zone), or "Clocked out".
 *
 * @param clock - The clock state.
 * @param timezone - The firm's time zone.
 */
export function clockLabel(clock: Pick<ClockStateData, 'isClockedIn' | 'openPunch'>, timezone: string): string {
  if (!clock.isClockedIn) return 'Clocked out'
  const at = formatTimeCardTime(clock.openPunch?.occurredAt ?? null, timezone)
  return at ? `Clocked in ${at}` : 'Clocked in'
}
