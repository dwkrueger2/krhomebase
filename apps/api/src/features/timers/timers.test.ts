// file: apps/api/src/features/timers/timers.test.ts
/**
 * The top bar's timers saved for each person (API patch 126) against an in-memory Schema 9.0 with migration 149, and
 * the contracts' auto-pause rule. Made-up people only.
 *
 * Checks: an empty list at first; a save read back with its note cleaned and one audit row holding counts only; each
 * person sees and changes only their own timers; a removed timer is deleted; a save of nothing writes nothing; the
 * 20-timer limit; another person's id refused; a client refused; 503 without the table; and the auto-pause rule
 * (hours, the Central Time clock, the earlier first, a resumed run counted afresh).
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/timers/timers.test.ts
 */

import type { DatabaseSync } from 'node:sqlite'
import { autoPauseOf, autoPauseWords, centralInstant, nextClockAfter, pausedAt, TimersData, type TimerInput } from '@krhomebase/contracts'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'

const app = createApp()

let env: { db: D1Database; sqlite: DatabaseSync }
const count = (sql: string) => (env.sqlite.prepare(sql).get() as { n: number }).n

beforeEach(() => {
  env = createTestD1({ fullSchema: true })
  env.sqlite.exec(`INSERT INTO user (id, email, password_hash, role) VALUES ('u-ann', 'ann@example.com', 'x', 'staff'), ('u-bob', 'bob@example.com', 'x', 'attorney')`)
  clearSessionCache()
})

async function send(method: 'GET' | 'PUT', body?: unknown, userId = 'u-ann', role = 'staff', database: D1Database = env.db) {
  clearSessionCache()
  const init: RequestInit = { method, headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json' } }
  if (body !== undefined) init.body = JSON.stringify(body)
  return app.request('/v1/me/timers', init, signedInEnv(role, { krhomebase: database }, userId))
}

async function timersOf(res: Response) {
  expect(res.status).toBe(200)
  return TimersData.parse(((await res.json()) as { data: unknown }).data).timers
}

/** A paused timer with a note. */
function timer(id: string, change: Partial<TimerInput> = {}): TimerInput {
  return {
    id,
    clientId: 'cl-107',
    matterId: 'mt-107-1',
    matterNumber: '107.1',
    mode: 'stop-others',
    savedMs: 600_000,
    startedAt: null,
    touchedAt: 1_765_000_000_000,
    noteHtml: '<p>Called the bank</p>',
    autoPaused: null,
    workstreamWsid: null,
    timeEntryId: null,
    ...change,
  }
}

const ID_A = '11111111-aaaa-4aaa-8aaa-111111111111'
const ID_B = '22222222-bbbb-4bbb-8bbb-222222222222'

describe('GET and PUT /v1/me/timers', () => {
  it('starts empty, then saves a timer with its note cleaned and one audit row holding counts only', async () => {
    expect(await timersOf(await send('GET'))).toEqual([])
    const saved = await timersOf(await send('PUT', { timers: [timer(ID_A, { noteHtml: '<p>Called <script>x</script><b>the bank</b></p>' })], removedIds: [] }))
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({ id: ID_A, matterNumber: '107.1', savedMs: 600_000, startedAt: null })
    expect(saved[0]?.noteHtml).not.toContain('script')
    expect(saved[0]?.noteHtml).toContain('the bank')
    const audit = env.sqlite.prepare(`SELECT action, new_json FROM audit_log WHERE resource = 'timers'`).all() as Array<{ action: string; new_json: string }>
    expect(audit).toHaveLength(1)
    expect(audit[0]?.action).toBe('SAVE')
    expect(audit[0]?.new_json).not.toContain('bank')
    expect(await timersOf(await send('GET'))).toEqual(saved)
  })

  it('keeps each person to their own timers, and refuses an id that is another person\'s', async () => {
    await send('PUT', { timers: [timer(ID_A)], removedIds: [] })
    expect(await timersOf(await send('GET', undefined, 'u-bob', 'attorney'))).toEqual([])
    const res = await send('PUT', { timers: [timer(ID_A, { noteHtml: '<p>Mine now</p>' })], removedIds: [] }, 'u-bob', 'attorney')
    expect(res.status).toBe(409)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('TIMERS_ID_TAKEN')
    await send('PUT', { timers: [], removedIds: [ID_A] }, 'u-bob', 'attorney')
    expect(await timersOf(await send('GET'))).toHaveLength(1)
  })

  it('updates a running timer, deletes a removed one, and writes nothing for a save of nothing', async () => {
    await send('PUT', { timers: [timer(ID_A), timer(ID_B)], removedIds: [] })
    const running = await timersOf(await send('PUT', { timers: [timer(ID_A, { startedAt: 1_765_000_100_000, touchedAt: 1_765_000_100_000 })], removedIds: [ID_B] }))
    expect(running.map((item) => [item.id, item.startedAt])).toEqual([[ID_A, 1_765_000_100_000]])
    const before = count(`SELECT COUNT(*) AS n FROM audit_log WHERE resource = 'timers'`)
    expect(await timersOf(await send('PUT', { timers: [], removedIds: [] }))).toHaveLength(1)
    expect(count(`SELECT COUNT(*) AS n FROM audit_log WHERE resource = 'timers'`)).toBe(before)
  })

  it('keeps at most 20 open timers', async () => {
    const twenty = Array.from({ length: 20 }, (_, index) => timer(`timer-${String(index).padStart(4, '0')}`))
    expect((await send('PUT', { timers: twenty, removedIds: [] })).status).toBe(200)
    const res = await send('PUT', { timers: [timer(ID_A)], removedIds: [] })
    expect(res.status).toBe(409)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('TIMERS_LIMIT')
    expect((await send('PUT', { timers: [timer(ID_A)], removedIds: ['timer-0000'] })).status).toBe(200)
  })

  it('refuses a body that saves and removes the same timer, and a client', async () => {
    expect((await send('PUT', { timers: [timer(ID_A)], removedIds: [ID_A] })).status).toBe(422)
    expect((await send('GET', undefined, 'u-ann', 'client')).status).toBe(403)
  })

  it('answers 503 TIMERS_UNAVAILABLE without the table', async () => {
    env.sqlite.exec('DROP TABLE user_timer')
    const res = await send('GET')
    expect(res.status).toBe(503)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('TIMERS_UNAVAILABLE')
  })
})

describe('auto-pause (contracts autoPauseOf)', () => {
  const preference = { afterHours: 8, atClock: '02:30', onSignOut: false }
  // Dec 9, 2026, 9:00 a.m. Central (UTC-6).
  const nine = centralInstant(2026, 12, 9, 9, 0)

  it('reads Central Time wall clocks, summer and winter', () => {
    expect(new Date(nine).toISOString()).toBe('2026-12-09T15:00:00.000Z')
    expect(new Date(centralInstant(2026, 7, 1, 2, 30)).toISOString()).toBe('2026-07-01T07:30:00.000Z')
    expect(new Date(nextClockAfter(nine, '02:30')).toISOString()).toBe('2026-12-10T08:30:00.000Z')
    expect(nextClockAfter(centralInstant(2026, 12, 9, 1, 0), '02:30')).toBe(centralInstant(2026, 12, 9, 2, 30))
  })

  it('pauses at the hours limit of the current run, or at the clock, whichever is first', () => {
    const running = { savedMs: 0, startedAt: nine }
    expect(autoPauseOf(running, preference, nine + 7 * 3_600_000)).toBeNull()
    expect(autoPauseOf(running, preference, nine + 9 * 3_600_000)).toEqual({ reason: 'hours', at: nine + 8 * 3_600_000 })
    const late = { savedMs: 5 * 3_600_000, startedAt: centralInstant(2026, 12, 9, 22, 0) }
    expect(autoPauseOf(late, preference, centralInstant(2026, 12, 10, 9, 0))).toEqual({ reason: 'clock', at: centralInstant(2026, 12, 10, 2, 30) })
    expect(autoPauseOf({ savedMs: 0, startedAt: null }, preference, nine)).toBeNull()
    expect(autoPauseOf(running, { afterHours: 0, atClock: null, onSignOut: false }, nine + 100 * 3_600_000)).toBeNull()
  })

  it('keeps the time up to the pause and says why', () => {
    const paused = pausedAt({ savedMs: 60_000, startedAt: nine, touchedAt: nine, autoPaused: null }, { reason: 'hours', at: nine + 8 * 3_600_000 })
    expect(paused).toEqual({ savedMs: 60_000 + 8 * 3_600_000, startedAt: null, touchedAt: nine + 8 * 3_600_000, autoPaused: { reason: 'hours', at: nine + 8 * 3_600_000 } })
    expect(autoPauseWords({ reason: 'hours', at: 0 }, preference)).toBe('8-hour limit')
    expect(autoPauseWords({ reason: 'clock', at: 0 }, preference)).toBe('2:30 a.m. limit')
    expect(autoPauseWords({ reason: 'clock', at: 0 }, { ...preference, atClock: '23:05' })).toBe('11:05 p.m. limit')
  })
})
