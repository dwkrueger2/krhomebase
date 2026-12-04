// file: apps/api/src/platform/toolCallList.ts
/**
 * Reads the list of KR Homebase calls an outside tool says it uses: `GET <origin>/tool-calls.json`
 * (`TOOL_CALLS_PATH`), JSON `{ "kit": "1.4.0", "calls": { "GET /v1/contacts": 1 } }` (tool kit 1.4.0; API patch 99,
 * stage 5 of `docs/05_Outside_Tools.md`, section 4a).
 *
 * The same narrow reading as the health route (`toolHealth.ts`): only that path, only https, no redirects, no cookies,
 * 5 seconds. A list may be 64 KB. An answer is remembered for 5 minutes per origin in this Worker instance, so a tool's
 * calls do not each read its list; a failed read is remembered for 1 minute.
 */

import { TOOL_CALLS_PATH } from '@krhomebase/contracts'
import { placeOf, readLimited, type Fetcher } from './toolHealth.ts'

const LIST_BYTES = 64 * 1024
const MOST_CALLS = 500
const REMEMBER_MS = 5 * 60_000
const REMEMBER_FAILURE_MS = 60_000
/** A remembered place for every tool ever registered would never be freed; this is far more than the firm has. */
const MOST_REMEMBERED = 200

/**
 * What a tool's list route answered:
 *  - `listed`: a list (`readAt`: when the tool was asked, in milliseconds; a remembered answer keeps its time);
 *  - `none`: it answered, but with no list;
 *  - `not_read`: it could not be asked now (no answer, a server error);
 *  - `local`: a developer's computer, which KR Homebase cannot reach.
 */
export type ToolCallListRead =
  | { state: 'listed'; kit: string; calls: Record<string, number>; readAt?: number }
  | { state: 'none' }
  | { state: 'not_read'; why: string }
  | { state: 'local' }

const remembered = new Map<string, { until: number; read: ToolCallListRead }>()

/** Forgets remembered lists (tests). */
export function clearToolCallLists(): void {
  remembered.clear()
}

/** Text another website sent, kept short and to plain characters. */
export const plainText = (text: string) => text.replace(/[^\x20-\x7e]/g, ' ').slice(0, 120)

/** True for a tool on a developer's computer, whose list KR Homebase cannot read and never judges. */
export const isLocalTool = (origin: string) => {
  const place = placeOf(origin, TOOL_CALLS_PATH)
  return !place.ok && place.state === 'not_checked'
}

/** Reads the answer's text. Anything that is not a list counts as no list. */
export function parseToolCallList(text: string): ToolCallListRead {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return { state: 'none' }
  }
  const { kit, calls } = (value ?? {}) as { kit?: unknown; calls?: unknown }
  if (typeof calls !== 'object' || calls === null || Array.isArray(calls)) return { state: 'none' }
  const entries = Object.entries(calls)
  if (entries.length > MOST_CALLS || !entries.every(([, number]) => Number.isInteger(number) && (number as number) >= 1)) return { state: 'none' }
  return { state: 'listed', kit: plainText(typeof kit === 'string' ? kit : 'not given'), calls: Object.fromEntries(entries.map(([call, number]) => [plainText(call), number as number])) }
}

/**
 * Reads a tool's list, or the remembered one.
 *
 * @param origin - The tool's origin, as stored on the registration.
 * @param options - `fetcher` (defaults to `fetch`), `now`, `fresh` (true: the remembered answer is not used) and
 *   `reuseFailure` (with `fresh`: a failure remembered from the last minute is still used, so a tool that does not
 *   answer is not asked on every call).
 */
export async function readToolCallList(origin: string, options: { fetcher?: Fetcher; now?: number; fresh?: boolean; reuseFailure?: boolean } = {}): Promise<ToolCallListRead> {
  const now = options.now ?? Date.now()
  const place = placeOf(origin, TOOL_CALLS_PATH)
  if (!place.ok) return place.state === 'not_checked' ? { state: 'local' } : { state: 'not_read', why: place.problem }
  const known = remembered.get(place.url.origin)
  if (known && known.until > now && (!options.fresh || (options.reuseFailure && known.read.state === 'not_read'))) return known.read

  const answer = await readLimited(place.url.href, 'application/json', options.fetcher, 'list of calls', LIST_BYTES)
  // "Not found" and a list that is too long are the tool's answer; anything else may be gone in a minute.
  const parsed: ToolCallListRead = answer.ok ? parseToolCallList(answer.text) : answer.status === 404 || answer.status === 200 ? { state: 'none' } : { state: 'not_read', why: answer.problem }
  const read: ToolCallListRead = parsed.state === 'listed' ? { ...parsed, readAt: now } : parsed
  if (remembered.size >= MOST_REMEMBERED) remembered.clear()
  remembered.set(place.url.origin, { until: now + (read.state === 'not_read' ? REMEMBER_FAILURE_MS : REMEMBER_MS), read })
  return read
}
