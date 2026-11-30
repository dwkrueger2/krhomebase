// file: apps/web/features/communications/workstreamWorkDate.test.tsx
/**
 * The date of the work (web patch 594): the field's value and back in this computer's time zone, no time after the
 * end of today, the Yesterday pick, the chip's words, and a saved entry taking its place by the date of the work.
 * Web patch 595: the compact picker (typed dates, the month's days, a day or a time on the current choice), the
 * chip's short words, and the locked chip of an entry KR Homebase wrote itself.
 *
 * Run: pnpm --dir apps/web exec vitest run features/communications/workstreamWorkDate.test.tsx
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { WorkstreamActivity } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import WorkstreamWorkDate from './components/WorkstreamWorkDate.client'
import { mergeSavedActivity } from './workstreamLedgerRows'
import {
  workDateAtClock,
  workDateClockValue,
  workDateFromInput,
  workDateInputValue,
  workDateLabel,
  workDateMax,
  workDateMonthDays,
  workDateOnDay,
  workDateParseClock,
  workDateClockLabel,
  WORK_DATE_CLOCK_CHOICES,
  workDateParseTyped,
  workDateShortLabel,
  workDateTypedValue,
  workDateYesterday,
} from './workstreamWorkDate'

// Local times, so the checks hold in any time zone.
const NOW = new Date(2026, 10, 25, 9, 40)

describe('the date of the work (web patch 594)', () => {
  it('turns a time into the field value and back, in local time', () => {
    const yesterday = new Date(2026, 10, 24, 15, 0).toISOString()
    expect(workDateInputValue(yesterday)).toBe('2026-11-24T15:00')
    expect(workDateFromInput('2026-11-24T15:00', NOW)).toBe(yesterday)
    expect(workDateInputValue(null, NOW)).toBe('2026-11-25T09:40')
  })

  it('refuses an unfinished value and a time after the end of today', () => {
    expect(workDateMax(NOW)).toBe('2026-11-25T23:59')
    expect(workDateFromInput('', NOW)).toBeNull()
    expect(workDateFromInput('2026-11-2', NOW)).toBeNull()
    expect(workDateFromInput('2026-11-25T23:59', NOW)).not.toBeNull()
    expect(workDateFromInput('2026-11-26T08:00', NOW)).toBeNull()
  })

  it('picks yesterday at this time, and names the choice on the chip', () => {
    expect(workDateYesterday(NOW)).toBe(new Date(2026, 10, 24, 9, 40).toISOString())
    expect(workDateLabel(null)).toBe('Now')
    expect(workDateLabel(new Date(2026, 10, 24, 15, 0).toISOString())).toBe('Nov 24, 2026, 3:00 PM')
  })

  it('draws the chip as the date alone ("Now"), and a chosen time standing out (web patch 595: no "When:")', () => {
    const now = renderToStaticMarkup(<WorkstreamWorkDate allowNow value={null} onChange={() => {}} />)
    expect(now).toContain('data-kr-element="workstream-work-date"')
    expect(now).toContain('>Now</button>')
    expect(now).not.toContain('When:')
    expect(now).toContain('aria-label="When the work was done: Now"')
    expect(now).toContain('aria-expanded="false"')
    const thisYear = new Date().getFullYear()
    const chosen = renderToStaticMarkup(<WorkstreamWorkDate allowNow value={new Date(thisYear, 0, 2, 15, 0).toISOString()} onChange={() => {}} />)
    expect(chosen).toContain('Jan 2, 3:00 PM')
    expect(chosen).toContain('text-(color:--kr-theme-communication-accent)')
    // Only one color set on the chip: Tailwind's stylesheet order, not the class order, settles two (seen Nov 25, 2026).
    expect(chosen).not.toContain('text-(color:--kr-theme-communication-text-muted)')
    expect(now).not.toContain('text-(color:--kr-theme-communication-accent)')
  })

  it('reports a changed time to the editor, so + AddActivity and Edit note see it', () => {
    // The shared editor tells its parent about the draft in an effect. Without the chosen time among that effect's
    // inputs, a time changed alone was never reported: the dialog did not ask before closing and saved the old time
    // (seen in the browser Nov 25, 2026). No DOM test setup exists here, so the effect's inputs are read from the source.
    const source = readFileSync(fileURLToPath(new URL('./components/WorkStreamRTE.client.tsx', import.meta.url)), 'utf8')
    const effect = /onDraftChange\?\.\(\{ body, html: [^\n]*activityAt: workAt \}\)\r?\n(?:[^\n]*\r?\n)*?\s*\}, \[([^\]]*)\]\)/.exec(source)
    expect(effect).not.toBeNull()
    expect((effect?.[1] ?? '').split(',').map((name) => name.trim())).toContain('workAt')
  })

  it('reads typed dates: numbers, words, a time or none, and refuses tomorrow and nonsense (web patch 595)', () => {
    const at = (y: number, m: number, d: number, h: number, min = 0) => new Date(y, m, d, h, min).toISOString()
    expect(workDateParseTyped('11/24/2026 1:23 PM', null, NOW)).toBe(at(2026, 10, 24, 13, 23))
    expect(workDateParseTyped('11/24 3pm', null, NOW)).toBe(at(2026, 10, 24, 15))
    expect(workDateParseTyped('11/24/26 9:05a', null, NOW)).toBe(at(2026, 10, 24, 9, 5))
    expect(workDateParseTyped('2026-11-20 15:00', null, NOW)).toBe(at(2026, 10, 20, 15))
    expect(workDateParseTyped('yesterday 9am', null, NOW)).toBe(at(2026, 10, 24, 9))
    expect(workDateParseTyped('Today 12am', null, NOW)).toBe(at(2026, 10, 25, 0))
    // No time: the current choice's time of day, else noon.
    expect(workDateParseTyped('11/20', at(2026, 10, 24, 8, 30), NOW)).toBe(at(2026, 10, 20, 8, 30))
    expect(workDateParseTyped('11/20', null, NOW)).toBe(at(2026, 10, 20, 12))
    expect(workDateParseTyped('11/26 9am', null, NOW)).toBeNull() // tomorrow
    expect(workDateParseTyped('2/30', null, NOW)).toBeNull()
    expect(workDateParseTyped('13pm', null, NOW)).toBeNull()
    expect(workDateParseTyped('11/24 25:00', null, NOW)).toBeNull()
    expect(workDateParseTyped('next week', null, NOW)).toBeNull()
  })

  it('lays out the month in whole weeks, Sunday first, marking today and the days after it (web patch 595)', () => {
    const days = workDateMonthDays(2026, 10, NOW)
    // November 2026 starts on a Sunday and has 30 days: five weeks.
    expect(days).toHaveLength(35)
    expect(days[0]).toMatchObject({ year: 2026, month: 10, day: 1, inMonth: true })
    expect(days.find((day) => day.today)).toMatchObject({ day: 25 })
    expect(days.filter((day) => day.inMonth && day.future).map((day) => day.day)).toEqual([26, 27, 28, 29, 30])
    expect(days[34]).toMatchObject({ month: 11, day: 5, inMonth: false })
  })

  it('moves the day or the time and keeps the other part; the typing line and the short words (web patch 595)', () => {
    const chosen = new Date(2026, 10, 24, 15, 30).toISOString()
    expect(workDateOnDay(chosen, 2026, 10, 3, NOW)).toBe(new Date(2026, 10, 3, 15, 30).toISOString())
    expect(workDateOnDay(chosen, 2026, 10, 26, NOW)).toBeNull()
    expect(workDateAtClock(chosen, '08:15', NOW)).toBe(new Date(2026, 10, 24, 8, 15).toISOString())
    expect(workDateAtClock(chosen, '8:15', NOW)).toBeNull()
    expect(workDateClockValue(chosen, NOW)).toBe('15:30')
    expect(workDateTypedValue(chosen, NOW)).toBe('11/24/2026 3:30 PM')
    expect(workDateShortLabel(null, NOW)).toBe('Now')
    expect(workDateShortLabel(chosen, NOW)).toBe('Nov 24, 3:30 PM')
    expect(workDateShortLabel(new Date(2025, 11, 30, 9, 0).toISOString(), NOW)).toBe('Dec 30, 2025, 9:00 AM')
  })

  it('reads a typed time, lists every half hour, and draws a small time field, not the browser one (web patch 596)', () => {
    expect(['4:02 PM', '4pm', '16:02', '9a', '12am', '12:30 pm'].map(workDateParseClock)).toEqual(['16:02', '16:00', '16:02', '09:00', '00:00', '12:30'])
    expect(['13pm', '25:00', '4:61', 'soon'].map(workDateParseClock)).toEqual([null, null, null, null])
    expect(workDateClockLabel(new Date(2026, 10, 24, 16, 2).toISOString(), NOW)).toBe('4:02 PM')
    expect(WORK_DATE_CLOCK_CHOICES).toHaveLength(48)
    expect(WORK_DATE_CLOCK_CHOICES[19]).toEqual({ value: '09:30', label: '9:30 AM' })
  })

  it('shows the date of an entry KR Homebase wrote itself with a padlock and no picker (web patch 595)', () => {
    const locked = renderToStaticMarkup(<WorkstreamWorkDate allowNow={false} locked value={new Date(new Date().getFullYear(), 0, 2, 15, 0).toISOString()} onChange={() => {}} />)
    expect(locked).toContain('data-kr-element="workstream-work-date-locked"')
    expect(locked).toContain('Jan 2, 3:00 PM')
    expect(locked).toContain('its date cannot change')
    expect(locked).not.toContain('<button')
  })

  it('puts a saved entry in the client list by the date of the work', () => {
    const entry = (wsid: string, activityAt: string) => ({ wsid, activityAt, clientId: 'cl-306' }) as WorkstreamActivity
    const list = [entry('A000003', '2026-11-25T15:00:00.000Z'), entry('A000002', '2026-11-23T15:00:00.000Z')]
    expect(mergeSavedActivity(list, entry('NEW0001', '2026-11-24T15:00:00.000Z'), 'cl-306').map((item) => item.wsid)).toEqual(['A000003', 'NEW0001', 'A000002'])
    // A changed date moves the entry.
    expect(mergeSavedActivity(list, entry('A000003', '2026-11-20T15:00:00.000Z'), 'cl-306').map((item) => item.wsid)).toEqual(['A000002', 'A000003'])
  })
})
