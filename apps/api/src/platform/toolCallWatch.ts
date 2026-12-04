// file: apps/api/src/platform/toolCallWatch.ts
/**
 * Watches which outside tools KR Homebase would stop, and stops none (API patch 99; stage 5 of
 * `docs/05_Outside_Tools.md`, section 4a; the requester, Dec 3, 2026). Stage 6 will refuse with the same rules.
 *
 *  - `judgeToolCalls` is the rule: a tool's list compared with the calls open now.
 *  - `watchToolCall` runs after a tool's call was answered (`authGuard.ts`) and writes what it found to
 *    `workspace_tool_watch` (migration 114). It never changes, delays or fails the call.
 *  - It also keeps each list it could read (`workspace_tool_call_list`). When a tool's list cannot be read, the last one
 *    kept is judged in its place (`judgeNowOrSaved`; the requester, Dec 3, 2026).
 *
 * Only the deployed API writes: under `pnpm dev` the numbers in the code may not be live yet, and the database is the
 * live one.
 */

import type { ToolCallProblem, ToolCallProblemKind } from '@krhomebase/contracts'
import type { SavedToolCallList, ToolQueries, ToolWatchEntry } from '../features/tools/queries.ts'
import { routeRegistry } from './defineRoute.ts'
import { logLine } from './log.ts'
import { TOOL_CALL_CHANGES, type ToolCallChange } from './toolCallChanges.ts'
import { readToolCallList, type ToolCallListRead } from './toolCallList.ts'

/** The calls open to tools now, with their numbers. */
export type OpenCalls = ReadonlyMap<string, number>

let calls: Map<string, number> | null = null

/** The calls open to tools in this API, by name (`GET /v1/contacts/{contactId}`). */
export function openToolCalls(): OpenCalls {
  if (!calls || calls.size === 0) {
    calls = new Map(routeRegistry.flatMap((route) => (route.meta.toolAccess ? [[`${route.config.method.toUpperCase()} ${route.config.path}`, route.meta.callNumber ?? 1] as const] : [])))
  }
  return calls
}

/** The problems that would stop a tool. A list that could not be read now says nothing about the tool. */
export const wouldStop = (problems: readonly ToolCallProblem[]) => problems.some((problem) => problem.problem !== 'list_not_read')

/**
 * Compares a tool's list with the calls open now.
 *
 * @param list - What the tool's list route answered.
 * @param open - The calls open to tools.
 * @param called - The call the tool just made, if any: it must be on the list.
 * @param changes - The log of changes, for the words.
 * @returns What is wrong; empty when the tool would keep running. A local tool is never judged.
 */
export function judgeToolCalls(list: ToolCallListRead, open: OpenCalls, called: string | null = null, changes: readonly ToolCallChange[] = TOOL_CALL_CHANGES): ToolCallProblem[] {
  if (list.state === 'local') return []
  const whole = (problem: ToolCallProblemKind, what: string[]): ToolCallProblem[] => [{ problem, call: null, listed: null, current: null, what }]
  if (list.state === 'none') return whole('no_list', [])
  if (list.state === 'not_read') return whole('list_not_read', [list.why])

  const problems: ToolCallProblem[] = []
  for (const [call, listed] of Object.entries(list.calls)) {
    const current = open.get(call) ?? null
    if (current === listed) continue
    const mine = changes.filter((change) => change.call === call && change.effect === 'stops-tools' && change.callNumber > listed)
    const problem: ToolCallProblemKind = current !== null ? 'number_changed' : changes.some((change) => change.call === call && change.retired) ? 'call_closed' : 'call_unknown'
    problems.push({ problem, call, listed, current, what: mine.map((change) => change.what) })
  }
  if (called && !Object.hasOwn(list.calls, called)) problems.push({ problem: 'call_not_listed', call: called, listed: null, current: open.get(called) ?? null, what: [] })
  return problems
}

/**
 * The kept list as a list to judge, or null when there is none for this address. A tool that moved to another address
 * is not judged by what stood at the old one.
 */
export const savedListOf = (saved: SavedToolCallList | undefined, origin: string): Extract<ToolCallListRead, { state: 'listed' }> | null =>
  saved && saved.origin === origin ? { state: 'listed', kit: saved.kit, calls: saved.calls } : null

/**
 * Judges a tool by its list, and by the last list kept when its list could not be read now.
 *
 * @param list - What the tool's list route answered.
 * @param saved - The last list kept for the tool's address, or null.
 * @param open - The calls open to tools.
 * @param called - The call the tool just made, if any.
 * @returns What is wrong. A list that was not read stays in it, as `list_not_read`.
 */
export function judgeNowOrSaved(list: ToolCallListRead, saved: ToolCallListRead | null, open: OpenCalls, called: string | null = null): ToolCallProblem[] {
  const problems = judgeToolCalls(list, open, called)
  return list.state === 'not_read' && saved ? [...problems, ...judgeToolCalls(saved, open, called)] : problems
}

/** A tool's same finding is written at most this often by one Worker instance. */
const WRITE_EVERY_MS = 10 * 60_000
const MOST_WRITTEN = 2000
const written = new Map<string, number>()
/** The read time of the list this Worker instance last kept, by tool. */
const kept = new Map<string, number>()

/** Forgets what was written (tests). */
export function clearToolCallWatch(): void {
  written.clear()
  kept.clear()
}

/**
 * Judges a tool after one of its calls and records the result. Never throws.
 *
 * @param queries - The tools queries.
 * @param tool - The tool's id and origin.
 * @param called - The call it made, or null when the route has no number.
 * @param requestId - For the log line.
 * @param now - The time (tests).
 */
export async function watchToolCall(queries: Pick<ToolQueries, 'recordWatch' | 'saveCallList' | 'listSavedCallLists'>, tool: { id: string; origin: string }, called: string | null, requestId: string, now: number = Date.now()): Promise<void> {
  try {
    const list = await readToolCallList(tool.origin, { now })
    if (list.state === 'local') return
    // Once per real reading of the list, so at most every 5 minutes.
    if (list.state === 'listed' && list.readAt !== undefined && kept.get(tool.id) !== list.readAt) {
      await queries.saveCallList(tool.id, { origin: tool.origin, kit: list.kit, calls: list.calls, readAt: new Date(list.readAt).toISOString() })
      if (kept.size >= MOST_WRITTEN) kept.clear()
      kept.set(tool.id, list.readAt)
    }
    const saved = list.state === 'not_read' ? savedListOf((await queries.listSavedCallLists(tool.id)).get(tool.id), tool.origin) : null
    const problems = judgeNowOrSaved(list, saved, openToolCalls(), called)
    const seen = new Date(now).toISOString()
    const entries: ToolWatchEntry[] = problems.length
      ? problems.map((problem) => ({ toolId: tool.id, problem: problem.problem, call: problem.call ?? '', listed: problem.listed, current: problem.current, seen }))
      : [{ toolId: tool.id, problem: 'ok', call: '', listed: null, current: null, seen }]
    const keyOf = (entry: ToolWatchEntry) => [entry.toolId, entry.problem, entry.call, entry.listed, entry.current].join('|')
    const due = entries.filter((entry) => now - (written.get(keyOf(entry)) ?? 0) >= WRITE_EVERY_MS)
    if (!due.length) return
    await queries.recordWatch(due)
    if (written.size >= MOST_WRITTEN) written.clear()
    for (const entry of due) written.set(keyOf(entry), now)
    if (problems.length) logLine('TOOL_WATCH:problem', requestId, { toolId: tool.id, problems: problems.length, first: problems[0]!.problem })
  } catch (error) {
    // Before migration 114 the tables are missing: watching waits, and tools are not affected.
    logLine('TOOL_WATCH:not_recorded', requestId, { reason: error instanceof Error ? error.message.slice(0, 80) : 'unknown' })
  }
}
