// file: apps/api/src/platform/toolCallWatch.ts
/**
 * The rules for a tool's list of calls, and the record of what was found (API patch 99, stage 5 of
 * `docs/05_Outside_Tools.md`, section 4a; the requester, Dec 3, 2026). Stage 6 (API patch 100) decides with the same
 * rules in `toolCallCheck.ts`, which says when a list is read and what is done.
 *
 *  - `judgeToolCalls` is the rule: a tool's list compared with the calls open now.
 *  - `recordToolFindings` writes what was found to `workspace_tool_watch` (migration 114).
 *  - `judgeNowOrSaved`: when a tool's list cannot be read, the last good one is judged in its place (the requester,
 *    Dec 3, 2026). The Plugins screen's Calls panel uses it.
 *
 * Only the deployed API writes: under `pnpm dev` the numbers in the code may not be live yet, and the database is the
 * live one.
 */

import type { ToolCallProblem, ToolCallProblemKind } from '@krhomebase/contracts'
import type { SavedToolCallList, ToolQueries, ToolWatchEntry } from '../features/tools/queries.ts'
import { routeRegistry } from './defineRoute.ts'
import { logLine } from './log.ts'
import { TOOL_CALL_CHANGES, type ToolCallChange } from './toolCallChanges.ts'
import type { ToolCallListRead } from './toolCallList.ts'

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

/** Forgets what was written (tests). */
export function clearToolCallWatch(): void {
  written.clear()
}

/**
 * Records what was found about a tool: one row per problem, or one `ok` row. The same finding is written at most every
 * ten minutes per Worker instance. Never throws.
 *
 * @param queries - The tools queries.
 * @param toolId - The tool.
 * @param problems - What was found (`decideToolCall` or `decideToolOpening`, `toolCallCheck.ts`).
 * @param requestId - For the log line.
 * @param now - The time (tests).
 */
export async function recordToolFindings(queries: Pick<ToolQueries, 'recordWatch'>, toolId: string, problems: readonly ToolCallProblem[], requestId: string, now: number = Date.now()): Promise<void> {
  try {
    const seen = new Date(now).toISOString()
    const entries: ToolWatchEntry[] = problems.length
      ? problems.map((problem) => ({ toolId, problem: problem.problem, call: problem.call ?? '', listed: problem.listed, current: problem.current, seen }))
      : [{ toolId, problem: 'ok', call: '', listed: null, current: null, seen }]
    const keyOf = (entry: ToolWatchEntry) => [entry.toolId, entry.problem, entry.call, entry.listed, entry.current].join('|')
    const due = entries.filter((entry) => now - (written.get(keyOf(entry)) ?? 0) >= WRITE_EVERY_MS)
    if (!due.length) return
    await queries.recordWatch(due)
    if (written.size >= MOST_WRITTEN) written.clear()
    for (const entry of due) written.set(keyOf(entry), now)
    if (problems.length) logLine('TOOL_WATCH:problem', requestId, { toolId, problems: problems.length, first: problems[0]!.problem })
  } catch (error) {
    // Before migration 114 the tables are missing: recording waits, and tools are not affected.
    logLine('TOOL_WATCH:not_recorded', requestId, { reason: error instanceof Error ? error.message.slice(0, 80) : 'unknown' })
  }
}
