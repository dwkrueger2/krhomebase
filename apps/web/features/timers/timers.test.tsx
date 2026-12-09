// file: apps/web/features/timers/timers.test.tsx
// The top bar's timers and Create new menu (FB-0018, web patch 613): the timer rules (starting, pausing, running beside
// the others or not, the clock, the hours of an entry, reading the stored list), what a press does, the matter a time
// entry goes on, the menu's choices, the entry body, and the top bar's two rows. Since web patch 692: the note, Adjust,
// Reset, the links, auto-pause, the time entry's date and description, and the saved shape. Made-up values only.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import TopTitleBar from '@/components/shell/TopTitleBar.client'
import { newTimeEntryBody } from '@/features/billing/newTimeEntryBody'
import type { BillingTimeEntry } from '@/features/billing/types'
import { chosenMatter } from './components/ClientMatterDialog.client'
import CreateNewMenu, { createChoices } from './components/CreateNewMenu.client'
import TopBarTimers, { entryDate, timerPress } from './components/TopBarTimers.client'
import { adjustTimer, applyAutoPause, assignTimer, BLANK_CHOICE, clockText, currentTimer, elapsedMs, entryHours, hasNote, hasPausedTime, isRunning, linkTimer, noteWords, pauseForSignOut, pauseTimer, readTimers, removeTimer, resetTimer, resumeTimer, setTimerNote, startTimer, timerFromSaved, timerInput, type Timer } from './timers'
import { entryDescription, timerLabel } from './useTimerActions.client'

const MINUTE = 60_000
const running = (timers: readonly Timer[]) => timers.filter(isRunning).map((timer) => timer.id)

describe('timers', () => {
  it('counts up, holds its value while paused, and goes on from there', () => {
    let timers = startTimer([], 'a', BLANK_CHOICE, 0)
    expect(elapsedMs(timers[0]!, 5 * MINUTE)).toBe(5 * MINUTE)
    timers = pauseTimer(timers, 'a', 5 * MINUTE)
    expect(elapsedMs(timers[0]!, 60 * MINUTE)).toBe(5 * MINUTE)
    expect(hasPausedTime(timers)).toBe(true)
    timers = resumeTimer(timers, 'a', 60 * MINUTE)
    expect(hasPausedTime(timers)).toBe(false)
    expect(elapsedMs(timers[0]!, 61 * MINUTE)).toBe(6 * MINUTE)
  })

  it('pauses the others when a "stop others" timer runs, and not when it runs beside them', () => {
    let timers = startTimer([], 'a', BLANK_CHOICE, 0)
    timers = startTimer(timers, 'b', { ...BLANK_CHOICE, mode: 'together' }, MINUTE)
    expect(running(timers).sort()).toEqual(['a', 'b'])
    timers = startTimer(timers, 'c', BLANK_CHOICE, 2 * MINUTE)
    expect(running(timers)).toEqual(['c'])
    expect(elapsedMs(timers.find((timer) => timer.id === 'a')!, 9 * MINUTE)).toBe(2 * MINUTE)
    // Running it again follows its own choice.
    expect(running(resumeTimer(timers, 'b', 3 * MINUTE)).sort()).toEqual(['b', 'c'])
    expect(running(resumeTimer(timers, 'a', 3 * MINUTE))).toEqual(['a'])
    // Running a running timer again changes nothing.
    expect(resumeTimer(timers, 'c', 3 * MINUTE)).toEqual(timers)
  })

  it('shows the running timer started last, else the one touched last', () => {
    let timers = startTimer([], 'a', BLANK_CHOICE, 0)
    timers = startTimer(timers, 'b', { ...BLANK_CHOICE, mode: 'together' }, 10)
    expect(currentTimer(timers)?.id).toBe('b')
    timers = pauseTimer(timers, 'b', 20)
    expect(currentTimer(timers)?.id).toBe('a')
    expect(currentTimer(pauseTimer(timers, 'a', 30))?.id).toBe('a')
    expect(currentTimer([])).toBeNull()
    expect([timerPress(null), timerPress(timers.find((timer) => timer.id === 'a')!), timerPress(timers.find((timer) => timer.id === 'b')!)]).toEqual(['start', 'pause', 'resume'])
  })

  it('keeps its time when given a client, and goes when removed', () => {
    let timers = pauseTimer(startTimer([], 'a', BLANK_CHOICE, 0), 'a', MINUTE)
    timers = assignTimer(timers, 'a', { clientId: 'cl-1', matterId: 'm-1', matterNumber: '501.1', mode: 'together' })
    expect(timers[0]).toMatchObject({ clientId: 'cl-1', matterNumber: '501.1', mode: 'together', savedMs: MINUTE })
    expect(removeTimer(timers, 'a')).toEqual([])
  })

  it('writes the clock and the hours of an entry (tenths, at least 0.1)', () => {
    expect([clockText(0), clockText(3_723_900), clockText(-5)]).toEqual(['00:00:00', '01:02:03', '00:00:00'])
    expect([entryHours(20_000), entryHours(6 * MINUTE), entryHours(40 * MINUTE)]).toEqual([0.1, 0.1, 0.7])
    expect(entryDate(new Date(2026, 11, 2))).toBe('12/02/2026')
  })

  it('reads the stored list, leaving out what it cannot read, and stores no names', () => {
    const timers = startTimer([], 'a', { ...BLANK_CHOICE, clientId: 'cl-1' }, 5)
    expect(readTimers(JSON.stringify(timers))).toEqual(timers)
    expect(Object.keys(timers[0]!).sort()).toEqual(['autoPaused', 'clientId', 'createdAt', 'id', 'matterId', 'matterNumber', 'mode', 'noteHtml', 'savedMs', 'startedAt', 'timeEntryId', 'touchedAt', 'workstreamWsid'])
    expect([readTimers(null), readTimers('not json'), readTimers('{}'), readTimers('[null, {"id": 5}]')]).toEqual([[], [], [], []])
    expect(readTimers('[{"id":"x","savedMs":-4,"mode":"odd"}]')).toMatchObject([{ id: 'x', clientId: null, matterId: null, matterNumber: null, mode: 'stop-others', savedMs: 0, startedAt: null, touchedAt: 0, noteHtml: '', autoPaused: null }])
  })

  it('keeps a note, adjusts and resets the time, and records the entry made from it', () => {
    let timers = startTimer([], 'a', BLANK_CHOICE, 0)
    timers = setTimerNote(timers, 'a', '<p>Called the <b>bank</b> &amp; the trust officer.</p>')
    expect(noteWords(timers[0]!.noteHtml)).toBe('Called the bank & the trust officer.')
    expect([hasNote(timers[0]!), hasNote({ noteHtml: '<p><br></p>' })]).toEqual([true, false])
    timers = pauseTimer(timers, 'a', 10 * MINUTE)
    expect(elapsedMs(adjustTimer(timers, 'a', 6 * MINUTE, 10 * MINUTE)[0]!, 20 * MINUTE)).toBe(16 * MINUTE)
    expect(elapsedMs(adjustTimer(timers, 'a', -60 * MINUTE, 10 * MINUTE)[0]!, 20 * MINUTE)).toBe(0)
    const reset = resetTimer(timers, 'a', 10 * MINUTE)
    expect([elapsedMs(reset[0]!, 20 * MINUTE), reset[0]!.noteHtml]).toEqual([0, timers[0]!.noteHtml])
    expect(linkTimer(timers, 'a', { timeEntryId: 'te-1' })[0]).toMatchObject({ timeEntryId: 'te-1', workstreamWsid: null })
    expect(entryDescription(timers[0]!)).toBe('Called the bank & the trust officer.')
    expect(timerLabel({ clientId: null, matterNumber: null }, [])).toBe('No client yet')
  })

  it('pauses by itself at the hours limit and at the clock, says why, and runs again without the notice', () => {
    const HOUR = 60 * MINUTE
    const started = Date.UTC(2026, 11, 9, 15, 0) // 9:00 a.m. Central
    const timers = startTimer([], 'a', BLANK_CHOICE, started)
    const choice = { afterHours: 8, atClock: '02:30', onSignOut: false }
    expect(applyAutoPause(timers, choice, started + 7 * HOUR).paused).toEqual([])
    const hours = applyAutoPause(timers, choice, started + 9 * HOUR)
    expect([hours.paused.length, hours.timers[0]!.autoPaused?.reason, elapsedMs(hours.timers[0]!, started + 20 * HOUR)]).toEqual([1, 'hours', 8 * HOUR])
    const clock = applyAutoPause(timers, { ...choice, afterHours: 0 }, started + 20 * HOUR)
    expect([clock.timers[0]!.autoPaused?.reason, elapsedMs(clock.timers[0]!, started + 20 * HOUR)]).toEqual(['clock', 17.5 * HOUR])
    expect(resumeTimer(hours.timers, 'a', started + 21 * HOUR)[0]!.autoPaused).toBeNull()
    expect(pauseForSignOut(timers, started + HOUR)[0]).toMatchObject({ startedAt: null, savedMs: HOUR, autoPaused: { reason: 'sign-out' } })
  })

  it('dates a time entry by the day the timer started, and round-trips the saved shape', () => {
    const timers = startTimer([], 'a', { ...BLANK_CHOICE, clientId: 'cl-1' }, new Date(2026, 11, 2, 23, 0).getTime())
    expect(entryDate(new Date(timers[0]!.createdAt))).toBe('12/02/2026')
    const saved = { ...timerInput(timers[0]!), createdAt: new Date(timers[0]!.createdAt).toISOString(), updatedAt: new Date(timers[0]!.createdAt).toISOString() }
    expect(timerFromSaved(saved)).toEqual(timers[0])
  })
})

describe('the top bar', () => {
  it('puts a time entry on the chosen matter, else the General Matter when asked', () => {
    const matters = [{ id: 'm1', matterNumber: '501.1' }, { id: 'm0', matterNumber: '501.0' }]
    expect(chosenMatter(matters, 'm1', true)?.id).toBe('m1')
    expect(chosenMatter(matters, null, true)?.id).toBe('m0')
    expect(chosenMatter(matters, null, false)).toBeNull()
    const entry = { matterNumber: '501.1', matterId: 'other', date: '12/02/2026', description: 'Call', activityCategory: 'Calls', kind: 'Time', hours: 0.7, rate: 300, amount: 210, billingStatus: 'Bill Next Invoice' } as unknown as BillingTimeEntry
    expect(newTimeEntryBody({ matters: [{ id: 'm1', matterNumber: '501.1', title: 'Estate' }] }, entry)).toMatchObject({ matterId: 'm1', hours: 0.7, internalTimeTracked: false })
  })

  it('offers a contact only to people who may add one', () => {
    expect(createChoices(true).map((choice) => choice.id)).toEqual(['contact', 'matter', 'lead', 'note'])
    expect(createChoices(false).map((choice) => choice.id)).toEqual(['matter', 'lead', 'note'])
  })

  it('draws the buttons, and the breadcrumb after the title, search and actions', () => {
    const html = renderToStaticMarkup(
      <TopTitleBar breadcrumbItems={[{ label: 'Settings' }, { label: 'Firm' }]} createNew={<CreateNewMenu />} timers={<TopBarTimers userId="u1" />} title="Firm Settings" userDisplayName="Pat Sample" />,
    )
    expect(html).toContain('aria-label="Start a timer, 00:00:00"')
    expect(html).toContain('data-kr-action="timer-list"')
    expect(html).not.toContain('top-bar-time-entry')
    expect(html).toContain('data-kr-action="create-new"')
    expect(html).not.toContain('TBD')
    const order = ['application-title-cluster', 'application-search', 'application-actions', 'application-breadcrumb'].map((marker) => html.indexOf(marker))
    expect(order).toEqual([...order].sort((left, right) => left - right))
    expect(order.every((place) => place > 0)).toBe(true)
  })
})
