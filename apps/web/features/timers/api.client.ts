'use client'
// file: apps/web/features/timers/api.client.ts
/**
 * The timers area's calls to the API from the browser (web patch 692; API patch 126): `GET /api/v1/me/timers` and
 * `PUT /api/v1/me/timers`, which this site forwards to the API Worker. Replies are checked against the shared contract
 * (`packages/contracts/src/timers.ts`).
 *
 * A failure throws `TimersApiError` with the API's code, the HTTP status and a sentence for the person. A note's text
 * is never logged.
 */

import { ErrorEnvelope, type SaveTimersBody, successEnvelope, TimersData, type UserTimer } from '@krhomebase/contracts'
import { L } from '@/lib/KRUtilities'

/** A refused or failed timers call. */
export class TimersApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'TimersApiError'
  }
}

/** Sentences for the codes a person may meet. */
const ERROR_SENTENCES: Record<string, string> = {
  TIMERS_UNAVAILABLE: 'Your timers cannot be saved on the server right now; they are kept in this browser until they can.',
  TIMERS_LIMIT: 'You may keep at most 20 timers. Make an entry from one, or discard one, first.',
  TIMERS_ID_TAKEN: 'That timer could not be saved. Start it again.',
  MAINTENANCE_LOCKED: 'Changes are paused for maintenance. Your timers are kept in this browser until then.',
  UNAUTHENTICATED: 'Your session has ended. Sign in again.',
}

/** One call; the reply's timers, or a `TimersApiError`. */
async function call(init: RequestInit, action: string): Promise<UserTimer[]> {
  let response: Response
  try {
    response = await fetch('/api/v1/me/timers', { credentials: 'same-origin', cache: 'no-store', ...init })
  } catch (error) {
    L(`[TIMERS_API:40] ${action} network failure error=${error instanceof Error ? error.message.slice(0, 80) : 'unknown'}`)
    throw new TimersApiError('NETWORK_ERROR', 'KR Homebase could not be reached. Your timers are kept in this browser until it can.', 0)
  }
  const body: unknown = await response.json().catch(() => null)
  const parsed = successEnvelope(TimersData).safeParse(body)
  if (response.ok && parsed.success) return parsed.data.data.timers
  const refusal = ErrorEnvelope.safeParse(body)
  const code = refusal.success ? refusal.data.error.code : 'UNEXPECTED_REPLY'
  L(`[TIMERS_API:48] ${action} refused status=${response.status} code=${code}`)
  throw new TimersApiError(code, ERROR_SENTENCES[code] ?? (refusal.success ? refusal.data.error.message : 'Your timers could not be saved.'), response.status)
}

/** The signed-in person's open timers, each with its note. */
export function fetchTimers(): Promise<UserTimer[]> {
  return call({ method: 'GET' }, 'read')
}

/** Saves the timers that changed and removes the ones discarded; answers the open timers. */
export function saveTimers(body: SaveTimersBody): Promise<UserTimer[]> {
  return call({ method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }, 'save')
}
