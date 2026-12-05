// file: apps/api/scripts/activeSessions.ts
/**
 * Who is signed in to KR Homebase now: the rules of `check-active-sessions.ts`, pure so they can be tested
 * (`test/activeSessions.test.ts`). The requester (Dec 4, 2026; repository patch 117): a warn deploy
 * (`pnpm deploy:hotDelay3`) first asks whether anyone is signed in; with nobody, it deploys at once, without the countdown.
 *
 * Sessions are rows of `kr_session` (D1 `krhomebase`). A session counts when it is not revoked, not expired, its account
 * is active, and it was seen within the person's own idle limit (the preference `session.autoLogoutMinutes`, default 60).
 * An open tab reads the API every 5 minutes, so it stays "seen" until the idle sign-out ends it; a tab closed without
 * logging out stops being seen and drops out once the idle limit has passed. The server never ends an idle session
 * itself, so `expires_at` alone (8 hours, or 30 days with remember-me) would count closed tabs for hours.
 */

/** The idle limit when a person has not chosen one (contracts `DEFAULT_USER_PREFERENCES`). */
export const DEFAULT_IDLE_MINUTES = 60

/**
 * The read-only SELECT. Never the token hash. Times are ISO text (`toISOString()`), so they compare as text; `?1` is
 * now. The idle cut-off is applied after the read, per person.
 */
export const ACTIVE_SESSIONS_SQL = `SELECT s.user_id AS user_id, u.email AS email,
  i.preferred_name AS preferred_name, i.first_name AS first_name, i.last_name AS last_name,
  s.last_seen_at AS last_seen_at, s.created_at AS signed_in_at, p.value_json AS session_preference
FROM kr_session s
JOIN [user] u ON u.id = s.user_id
LEFT JOIN individual i ON i.id = u.individual_id
LEFT JOIN user_preference p ON p.user_id = s.user_id AND p.preference_key = 'session'
WHERE s.revoked_at IS NULL AND s.expires_at > '__NOW__' AND u.is_active = 1
ORDER BY s.last_seen_at DESC`

/** One `kr_session` row as the SELECT reads it. */
export interface SessionRow {
  user_id: string
  email: string | null
  preferred_name: string | null
  first_name: string | null
  last_name: string | null
  last_seen_at: string | null
  signed_in_at: string | null
  session_preference: string | null
}

/** One person signed in, with their sessions (one per browser) together. */
export interface SignedInPerson {
  userId: string
  email: string
  name: string
  lastSeenAt: string
  minutesAgo: number
  sessions: number
  idleMinutes: number
}

/** The SELECT with now written in (ISO text with no quote in it, so it is safe to place). */
export function activeSessionsSql(now: Date): string {
  return ACTIVE_SESSIONS_SQL.replace('__NOW__', now.toISOString())
}

/** "Dan Krueger": the preferred name, else the first name, then the last name unless the preferred name holds it. */
export function personName(row: Pick<SessionRow, 'preferred_name' | 'first_name' | 'last_name'>): string {
  const given = (row.preferred_name ?? '').trim() || (row.first_name ?? '').trim()
  const last = (row.last_name ?? '').trim()
  if (!last || given.toLowerCase().split(/\s+/).includes(last.toLowerCase())) return given
  return `${given} ${last}`.trim()
}

/** The person's idle limit from their `session` preference row, else the default. */
export function idleMinutesOf(valueJson: string | null): number {
  if (!valueJson) return DEFAULT_IDLE_MINUTES
  try {
    const minutes = (JSON.parse(valueJson) as { autoLogoutMinutes?: unknown }).autoLogoutMinutes
    return typeof minutes === 'number' && Number.isFinite(minutes) && minutes > 0 ? minutes : DEFAULT_IDLE_MINUTES
  } catch {
    return DEFAULT_IDLE_MINUTES
  }
}

/**
 * The people signed in now: sessions seen within their idle limit, one line per person (newest first). `ignoreEmails`
 * (the deploying person, `-Me`) are left out; case does not matter.
 */
export function signedInPeople(rows: readonly SessionRow[], now: Date, ignoreEmails: readonly string[] = []): SignedInPerson[] {
  const ignored = new Set(ignoreEmails.map((email) => email.trim().toLowerCase()).filter(Boolean))
  const people = new Map<string, SignedInPerson>()
  for (const row of rows) {
    const email = (row.email ?? '').trim()
    if (ignored.has(email.toLowerCase())) continue
    const seen = Date.parse(row.last_seen_at ?? row.signed_in_at ?? '')
    if (!Number.isFinite(seen)) continue
    const idleMinutes = idleMinutesOf(row.session_preference)
    const minutesAgo = Math.max(0, Math.floor((now.getTime() - seen) / 60_000))
    if (minutesAgo > idleMinutes) continue
    const current = people.get(row.user_id)
    if (current) {
      current.sessions += 1
      if (minutesAgo < current.minutesAgo) Object.assign(current, { minutesAgo, lastSeenAt: new Date(seen).toISOString() })
      continue
    }
    people.set(row.user_id, { userId: row.user_id, email, name: personName(row) || email || row.user_id, lastSeenAt: new Date(seen).toISOString(), minutesAgo, sessions: 1, idleMinutes })
  }
  return [...people.values()].sort((a, b) => a.minutesAgo - b.minutesAgo || a.name.localeCompare(b.name))
}

/** The lines the deploy prints. */
export function signedInReport(people: readonly SignedInPerson[], ignored: readonly string[]): string[] {
  const note = ignored.length ? ` (not counting ${ignored.join(', ')})` : ''
  if (!people.length) return [`Nobody is signed in${note}.`]
  return [
    `${people.length} ${people.length === 1 ? 'person is' : 'people are'} signed in${note}:`,
    ...people.map((person) => `  ${person.name}: last active ${person.minutesAgo === 0 ? 'just now' : `${person.minutesAgo} min ago`}${person.sessions > 1 ? `, ${person.sessions} browsers` : ''} (idle sign-out after ${person.idleMinutes} min)`),
  ]
}

/** 0 nobody signed in, 10 someone is, 20 the sessions could not be read. */
export const SESSION_EXIT_CODES = { nobody: 0, someone: 10, unsure: 20 } as const
