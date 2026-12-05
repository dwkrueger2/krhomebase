// file: apps/api/test/activeSessions.test.ts
// Who is signed in before a deploy (repository patch 117, the requester, Dec 4, 2026): scripts/activeSessions.ts.
import { describe, expect, it } from 'vitest'
import { activeSessionsSql, idleMinutesOf, personName, signedInPeople, signedInReport, type SessionRow } from '../scripts/activeSessions.ts'

const NOW = new Date('2026-12-04T20:00:00.000Z')
const minutesBefore = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString()
const row = (over: Partial<SessionRow>): SessionRow => ({
  user_id: 'u1',
  email: 'pat@example.com',
  preferred_name: null,
  first_name: 'Pat',
  last_name: 'Sample',
  last_seen_at: minutesBefore(2),
  signed_in_at: minutesBefore(30),
  session_preference: null,
  ...over,
})

describe('who is signed in', () => {
  it('counts a session seen within the person’s idle limit, once per person', () => {
    const people = signedInPeople([row({}), row({ last_seen_at: minutesBefore(10) }), row({ user_id: 'u2', email: 'lee@example.com', first_name: 'Lee', last_seen_at: minutesBefore(45) })], NOW)
    expect(people.map((person) => [person.name, person.minutesAgo, person.sessions])).toEqual([['Pat Sample', 2, 2], ['Lee Sample', 45, 1]])
  })

  it('leaves out a session not seen within the idle limit (a tab closed without logging out)', () => {
    expect(signedInPeople([row({ last_seen_at: minutesBefore(61) })], NOW)).toEqual([])
    expect(signedInPeople([row({ last_seen_at: minutesBefore(20), session_preference: '{"autoLogoutMinutes":15}' })], NOW)).toEqual([])
    expect(signedInPeople([row({ last_seen_at: minutesBefore(100), session_preference: '{"autoLogoutMinutes":120}' })], NOW)).toHaveLength(1)
  })

  it('does not count the deploying person (-Me), in any case', () => {
    expect(signedInPeople([row({})], NOW, ['PAT@example.com'])).toEqual([])
  })

  it('reads the idle limit safely', () => {
    expect(idleMinutesOf(null)).toBe(60)
    expect(idleMinutesOf('not json')).toBe(60)
    expect(idleMinutesOf('{"autoLogoutMinutes":30}')).toBe(30)
  })

  it('names people once', () => {
    expect(personName({ preferred_name: 'Dan Krueger', first_name: 'Daniel', last_name: 'Krueger' })).toBe('Dan Krueger')
    expect(personName({ preferred_name: 'Dan', first_name: 'Daniel', last_name: 'Krueger' })).toBe('Dan Krueger')
    expect(personName({ preferred_name: null, first_name: 'Inger', last_name: 'Richard' })).toBe('Inger Richard')
  })

  it('reports in plain words, and never selects the token', () => {
    expect(signedInReport([], [])).toEqual(['Nobody is signed in.'])
    expect(signedInReport(signedInPeople([row({})], NOW), ['me@example.com'])[0]).toBe('1 person is signed in (not counting me@example.com):')
    const sql = activeSessionsSql(NOW)
    expect(sql).toContain("s.expires_at > '2026-12-04T20:00:00.000Z'")
    expect(sql).not.toContain('token')
  })
})
