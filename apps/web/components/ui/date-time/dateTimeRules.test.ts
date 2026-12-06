// file: apps/web/components/ui/date-time/dateTimeRules.test.ts
/**
 * The date and time picker family's rules (web patch 661, the requester, Dec 6, 2026; the keys changed the same day:
 * Up and Down the hour, Ctrl + Up and Ctrl + Down the minute, N now, no words). Run:
 * pnpm --dir apps/web exec vitest run components/ui/date-time/dateTimeRules.test.ts
 */

import { describe, expect, it } from 'vitest'
import {
  HALF_HOUR_CHOICES,
  addMinutes,
  applyDateKey,
  applyTimeKey,
  clockLabel,
  firmNowWall,
  firmToday,
  formatDisplayDate,
  isoToWall,
  keyActs,
  monthGrid,
  parseTypedDate,
  parseTypedLine,
  parseTypedTime,
  readPickerKey,
  wallLabel,
  wallToIso,
} from './dateTimeRules'

const TODAY = '2026-12-04'

describe('today is Central Time, whatever the computer says', () => {
  it('reads the wall clock in Chicago', () => {
    // 05:30 UTC on Dec 5 is still 11:30 PM on Dec 4 in Chicago (UTC−6 in winter).
    const late = new Date('2026-12-05T05:30:00Z')
    expect(firmNowWall(late)).toBe('2026-12-04T23:30')
    expect(firmToday(late)).toBe('2026-12-04')
    // Summer: UTC−5.
    expect(firmNowWall(new Date('2026-07-04T17:00:00Z'))).toBe('2026-07-04T12:00')
  })

  it('turns a Chicago wall clock into UTC and back, either side of daylight saving', () => {
    expect(wallToIso('2026-12-04T15:00')).toBe('2026-12-04T21:00:00.000Z')
    expect(wallToIso('2026-07-04T15:00')).toBe('2026-07-04T20:00:00.000Z')
    expect(wallToIso('2026-03-08T01:30')).toBe('2026-03-08T07:30:00.000Z') // just before the spring change
    expect(wallToIso('2026-03-08T03:30')).toBe('2026-03-08T08:30:00.000Z') // just after it
    expect(isoToWall('2026-12-04T21:00:00.000Z')).toBe('2026-12-04T15:00')
    expect(isoToWall(null)).toBeNull()
    expect(isoToWall('not a time')).toBeNull()
    expect(wallToIso('12/4/2026')).toBeNull()
  })
})

describe('reading typed dates (the Billing forms, and more)', () => {
  const read = (text: string, max?: string) => parseTypedDate(text, TODAY, { max })
  it('reads every form the accounting date reads', () => {
    expect(read('2026-12-04')).toBe('2026-12-04')
    expect(read('12/04/2026')).toBe('2026-12-04')
    expect(read('1204')).toBe('2026-12-04')
    expect(read('120425')).toBe('2025-12-04')
    expect(read('12042025')).toBe('2025-12-04')
    expect(read('3/5')).toBe('2026-03-05')
    expect(read('3/5/26')).toBe('2026-03-05')
    expect(read('03-05-2026')).toBe('2026-03-05')
  })
  it('takes a two-digit year from the century before when this one is after the latest date (a date of birth)', () => {
    expect(read('4/12/61', TODAY)).toBe('1961-04-12')
    expect(read('041261', TODAY)).toBe('1961-04-12')
    expect(read('4/12/21', TODAY)).toBe('2021-04-12')
    expect(read('4/12/1961', TODAY)).toBe('1961-04-12')
  })
  it('refuses what is not a date, words included', () => {
    for (const text of ['', '13/01/2026', '02/30/2026', 'abc', '12345', 'today', 'yesterday', '11/05/20262025', '1/2/3/4', '12/4/202']) expect(read(text)).toBeNull()
  })
  it('writes MM/DD/YYYY for the box', () => {
    expect(formatDisplayDate('2026-03-05')).toBe('03/05/2026')
    expect(formatDisplayDate('')).toBe('')
  })
})

describe('reading typed times and the typing line', () => {
  it('reads what WorkStream and Attendance read', () => {
    expect(parseTypedTime('4:02 PM')).toBe('16:02')
    expect(parseTypedTime('4pm')).toBe('16:00')
    expect(parseTypedTime('16:02')).toBe('16:02')
    expect(parseTypedTime('9a')).toBe('09:00')
    expect(parseTypedTime('830p')).toBe('20:30')
    expect(parseTypedTime('1630')).toBe('16:30')
    expect(parseTypedTime('12am')).toBe('00:00')
    expect(parseTypedTime('25:00')).toBeNull()
    expect(clockLabel('16:02')).toBe('4:02 PM')
    expect(clockLabel('00:05')).toBe('12:05 AM')
  })
  it('reads a date and a time on one line, keeping the time when only a date is typed', () => {
    expect(parseTypedLine('11/24 3pm', TODAY, null)).toEqual({ date: '2026-11-24', clock: '15:00' })
    expect(parseTypedLine('11/24', TODAY, '08:15')).toEqual({ date: '2026-11-24', clock: '08:15' })
    expect(parseTypedLine('2026-11-24 15:00', TODAY, null)).toEqual({ date: '2026-11-24', clock: '15:00' })
    expect(parseTypedLine('12/5', TODAY, null, { max: TODAY })).toBeNull()
    expect(parseTypedLine('11/24 3pm', TODAY, null, {}, false)).toBeNull()
    expect(parseTypedLine('11/24', TODAY, null, {}, false)).toEqual({ date: '2026-11-24', clock: null })
  })
  it('reads no words (the requester, Dec 6, 2026)', () => {
    for (const words of ['yesterday 9am', 'today', 'tomorrow 3pm', 'now']) expect(parseTypedLine(words, TODAY, null)).toBeNull()
  })
  it('gives a chip its words, with the year only when it is not this year', () => {
    expect(wallLabel('2026-11-24T15:00', TODAY)).toBe('Nov 24, 3:00 PM')
    expect(wallLabel('2025-12-30T09:00', TODAY)).toBe('Dec 30, 2025, 9:00 AM')
  })
})

describe('the keys', () => {
  it('reads letters, + and −, arrows, Enter and Escape in a date box', () => {
    expect(readPickerKey({ key: 't' }, 'date')).toBe('today')
    expect(readPickerKey({ key: 'N' }, 'date')).toBe('now')
    expect(readPickerKey({ key: 'M' }, 'date')).toBe('monthStart')
    expect(readPickerKey({ key: 'h' }, 'date')).toBe('monthEnd')
    expect(readPickerKey({ key: 'y' }, 'date')).toBe('yearStart')
    expect(readPickerKey({ key: 'r' }, 'date')).toBe('yearEnd')
    expect(readPickerKey({ key: '+' }, 'date')).toBe('next')
    expect(readPickerKey({ key: '=' }, 'date')).toBe('next')
    expect(readPickerKey({ key: 'ArrowUp' }, 'date')).toBe('next')
    expect(readPickerKey({ key: '-' }, 'date')).toBe('previous')
    expect(readPickerKey({ key: 'ArrowDown' }, 'date')).toBe('previous')
    expect(readPickerKey({ key: 'Enter' }, 'date')).toBe('accept')
    expect(readPickerKey({ key: 'Escape' }, 'date')).toBe('cancel')
    expect(readPickerKey({ key: '5' }, 'date')).toBeNull()
  })
  it('steps the hour with Up and Down, and + and −, in a time box', () => {
    expect(readPickerKey({ key: 'ArrowUp' }, 'time')).toBe('next')
    expect(readPickerKey({ key: 'ArrowDown' }, 'time')).toBe('previous')
    expect(readPickerKey({ key: '+', code: 'NumpadAdd' }, 'time')).toBe('next')
    expect(readPickerKey({ key: '-' }, 'time')).toBe('previous')
  })
  it('steps the minute with Ctrl + Up and Ctrl + Down in a time box only', () => {
    expect(readPickerKey({ key: 'ArrowUp', ctrlKey: true }, 'time')).toBe('nextFine')
    expect(readPickerKey({ key: 'ArrowDown', ctrlKey: true }, 'time')).toBe('previousFine')
    expect(readPickerKey({ key: 'ArrowUp', ctrlKey: true }, 'date')).toBeNull()
    expect(readPickerKey({ key: 'ArrowDown', ctrlKey: true, shiftKey: true }, 'time')).toBeNull()
  })
  it('leaves the browser its keys: Ctrl + and Ctrl − (zoom), Ctrl shortcuts, Meta, every Alt key, Shift + an arrow', () => {
    expect(readPickerKey({ key: '+', ctrlKey: true }, 'time')).toBeNull()
    expect(readPickerKey({ key: '-', ctrlKey: true }, 'date')).toBeNull()
    expect(readPickerKey({ key: '=', ctrlKey: true }, 'time')).toBeNull()
    for (const key of ['a', 'c', 'v', 'x', 'z']) expect(readPickerKey({ key, ctrlKey: true }, 'date')).toBeNull()
    expect(readPickerKey({ key: 't', metaKey: true }, 'date')).toBeNull()
    expect(readPickerKey({ key: '=', altKey: true }, 'time')).toBeNull()
    expect(readPickerKey({ key: '-', altKey: true }, 'time')).toBeNull()
    expect(readPickerKey({ key: 'ArrowDown', altKey: true }, 'date')).toBeNull()
    expect(readPickerKey({ key: 'Alt', altKey: true }, 'time')).toBeNull()
    expect(readPickerKey({ key: 'ArrowUp', shiftKey: true }, 'date')).toBeNull()
    for (const key of ['Tab', 'Home', 'End', 'ArrowLeft', 'ArrowRight', 'Backspace', 'Delete']) {
      expect(readPickerKey({ key }, 'date')).toBeNull()
      expect(readPickerKey({ key }, 'time')).toBeNull()
    }
  })
  it('takes only T and N as letters in a time box (A, P and M are typed for am and pm)', () => {
    expect(readPickerKey({ key: 't' }, 'time')).toBe('today')
    expect(readPickerKey({ key: 'n' }, 'time')).toBe('now')
    expect(readPickerKey({ key: 'm' }, 'time')).toBeNull()
    expect(readPickerKey({ key: 'p' }, 'time')).toBeNull()
    expect(readPickerKey({ key: 'a' }, 'time')).toBeNull()
  })
  it('types − inside a date being typed, and steps with it on a whole date', () => {
    const minus = { key: '-' }
    expect(keyActs('previous', minus, { text: '2026', selectionStart: 4, selectionEnd: 4 }, false)).toBe(false)
    expect(keyActs('previous', minus, { text: '12/04/2026', selectionStart: 10, selectionEnd: 10 }, true)).toBe(true)
    expect(keyActs('previous', minus, { text: '12/04/2026', selectionStart: 0, selectionEnd: 10 }, true)).toBe(true)
    expect(keyActs('previous', { key: 'ArrowDown' }, { text: '2026', selectionStart: 4, selectionEnd: 4 }, false)).toBe(true)
  })
  it('treats the letters as keys always, even halfway through typing (no words)', () => {
    const y = { key: 'y' }
    expect(keyActs('yearStart', y, { text: 'ye', selectionStart: 2, selectionEnd: 2 }, false)).toBe(true)
    expect(keyActs('yearStart', y, { text: '11/24 3pm', selectionStart: 0, selectionEnd: 9 }, true, true)).toBe(true)
    expect(keyActs('today', { key: 't' }, { text: '11/2', selectionStart: 4, selectionEnd: 4 }, true, true)).toBe(true)
  })
  it('types an M right after an A or a P in a line that takes a time (3pm), and nowhere else', () => {
    const m = { key: 'm' }
    expect(keyActs('monthStart', m, { text: '11/24 3p', selectionStart: 8, selectionEnd: 8 }, true, true)).toBe(false)
    expect(keyActs('monthStart', m, { text: '11/24 9a', selectionStart: 8, selectionEnd: 8 }, true, true)).toBe(false)
    expect(keyActs('monthStart', m, { text: '11/24 3', selectionStart: 7, selectionEnd: 7 }, true, true)).toBe(true)
    expect(keyActs('monthStart', m, { text: '11/24 3p', selectionStart: 8, selectionEnd: 8 }, true, false)).toBe(true)
    expect(keyActs('monthStart', m, { text: '11/24 3p', selectionStart: 0, selectionEnd: 8 }, true, true)).toBe(true)
  })
})

describe('what a key does to a date', () => {
  const key = (k: Parameters<typeof applyDateKey>[0], from: string | null, max?: string) => applyDateKey(k, from, TODAY, { max })
  it('T and N today; + and − a day; an empty box starts at today', () => {
    expect(key('today', '2020-01-01')).toBe(TODAY)
    expect(key('now', '2020-01-01')).toBe(TODAY)
    expect(key('next', '2026-12-31')).toBe('2027-01-01')
    expect(key('previous', '2026-03-01')).toBe('2026-02-28')
    expect(key('next', null)).toBe(TODAY)
  })
  it('M and H go to the first and end of the month, and a step further when already there', () => {
    expect(key('monthStart', '2026-12-17')).toBe('2026-12-01')
    expect(key('monthStart', '2026-12-01')).toBe('2026-11-01')
    expect(key('monthStart', '2026-01-01')).toBe('2025-12-01')
    expect(key('monthEnd', '2026-02-10')).toBe('2026-02-28')
    expect(key('monthEnd', '2026-02-28')).toBe('2026-03-31')
  })
  it('Y and R go to the first and end of the year, and a step further when already there', () => {
    expect(key('yearStart', '2026-06-15')).toBe('2026-01-01')
    expect(key('yearStart', '2026-01-01')).toBe('2025-01-01')
    expect(key('yearEnd', '2026-06-15')).toBe('2026-12-31')
    expect(key('yearEnd', '2026-12-31')).toBe('2027-12-31')
  })
  it('never leaves the limits', () => {
    expect(key('yearEnd', '2026-06-15', TODAY)).toBe(TODAY)
    expect(key('next', TODAY, TODAY)).toBe(TODAY)
    expect(key('accept', TODAY)).toBeNull()
  })
})

describe('what a key does to a time', () => {
  const now = '2026-12-04T14:05'
  it('T and N now; + and − (Up and Down) an hour; Ctrl + Up and Ctrl + Down a minute; midnight rolls the date', () => {
    expect(applyTimeKey('today', '2026-11-01T09:00', now)).toBe(now)
    expect(applyTimeKey('now', '2026-11-01T09:00', now)).toBe(now)
    expect(applyTimeKey('previous', '2026-11-01T09:00', now)).toBe('2026-11-01T08:00')
    expect(applyTimeKey('nextFine', '2026-11-01T09:00', now)).toBe('2026-11-01T09:01')
    expect(applyTimeKey('next', '2026-11-01T09:00', now)).toBe('2026-11-01T10:00')
    expect(applyTimeKey('previousFine', '2026-11-01T09:00', now)).toBe('2026-11-01T08:59')
    expect(applyTimeKey('next', '2026-11-01T23:30', now)).toBe('2026-11-02T00:30')
    expect(applyTimeKey('next', null, now)).toBe('2026-12-04T15:05')
    expect(addMinutes('2026-12-31T23:59', 1)).toBe('2027-01-01T00:00')
  })
  it('stops at the end of the latest day', () => {
    expect(applyTimeKey('next', '2026-12-04T23:30', now, { max: TODAY })).toBe('2026-12-04T23:59')
    expect(applyTimeKey('accept', null, now)).toBeNull()
  })
})

describe('the month grid', () => {
  it('draws whole weeks, Sunday first, with today and the limits marked', () => {
    const days = monthGrid(2026, 12, TODAY, { max: TODAY })
    expect(days).toHaveLength(35) // Dec 2026 starts on a Tuesday: five rows
    expect(days[0]?.date).toBe('2026-11-29')
    expect(days.find((day) => day.today)?.date).toBe(TODAY)
    expect(days.find((day) => day.date === '2026-12-05')?.disabled).toBe(true)
    expect(days.find((day) => day.date === '2026-12-01')?.inMonth).toBe(true)
    expect(monthGrid(2026, 8, TODAY)).toHaveLength(42) // Aug 2026: six rows
  })
})

describe('the half-hour list', () => {
  it('lists every half hour of the day, in words', () => {
    expect(HALF_HOUR_CHOICES).toHaveLength(48)
    expect(HALF_HOUR_CHOICES[0]).toEqual({ value: '00:00', label: '12:00 AM' })
    expect(HALF_HOUR_CHOICES[33]).toEqual({ value: '16:30', label: '4:30 PM' })
  })
})
