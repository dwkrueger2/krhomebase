// file: apps/api/src/platform/toolCallCheck.ts
/**
 * Checks outside tools against the calls they use: stage 6 of `docs/05_Outside_Tools.md`, section 4a (API patch 100;
 * the requester, Dec 4, 2026). The rules themselves are in `toolCallWatch.ts` (`judgeToolCalls`).
 *
 * When a list is read (fresh, from `<origin>/tool-calls.json`):
 *  - when a person opens the tool (the frame's health check, `GET /v1/tools/menu/{clientId}/health`), kept as that
 *    person's list, so their calls are judged by the version their browser loaded;
 *  - when the tool's server gets a token (`POST /v1/tools/token`), kept as the list of 'server';
 *  - on a call, only when nothing is kept, or the kept list says stop: before a tool is stopped its list is read once
 *    more, so a tool updated a moment ago is not shut down by its old list.
 * Every list read is also kept as the tool's last good list (`workspace_tool_call_list`).
 *
 * What is done (`decideToolCall`, `decideToolOpening`):
 *
 * | Found | Verdict |
 * |---|---|
 * | the list it is judged by is fine | allow |
 * | a list read now says stop (a changed, closed or unknown call, a call not on it, or no list) | stop: status disabled, a super admin turns it back on |
 * | the list cannot be read now, and the kept list says stop, or nothing is kept | pause: its calls are refused until its list can be read |
 *
 * The switch (`lk_kr_tool_call_check`, `callCheckMode`): `watch` records the verdicts and refuses nothing (as stage 5);
 * `stop` acts on them. Not judged: a tool on a developer's computer, and anything under `pnpm dev`, where the numbers in
 * the code may not be live yet and the database is the live one.
 */

import type { ToolCallCheckMode, ToolCallProblem } from '@krhomebase/contracts'
import { readToolCallCheckMode } from '@krhomebase/contracts'
import type { ToolQueries } from '../features/tools/queries.ts'
import { logLine } from './log.ts'
import { isLocalTool, readToolCallList, type ToolCallListRead } from './toolCallList.ts'
import { judgeToolCalls, openToolCalls, recordToolFindings, savedListOf, wouldStop, type OpenCalls } from './toolCallWatch.ts'

type ListedRead = Extract<ToolCallListRead, { state: 'listed' }>

/** What to do with a tool now, and why. `problems` also holds `list_not_read` when its list did not answer. */
export interface ToolCallDecision {
  verdict: 'allow' | 'pause' | 'stop'
  problems: ToolCallProblem[]
}

/** The queries the check uses. */
export type CheckQueries = Pick<ToolQueries, 'findCallLists' | 'saveOpenList' | 'saveCallList' | 'recordWatch' | 'stopTool' | 'readCallCheckSetting'>

/** The tool being checked. */
export interface CheckedTool {
  id: string
  origin: string
}

/**
 * The verdict from a list read now, with the kept list used when it could not be read.
 *
 * @param list - What the tool's list route answered now.
 * @param kept - The list kept for this opener (or the last good one), for this address; null when none.
 * @param open - The calls open to tools.
 * @param called - The call being made, if any.
 */
export function verdictOf(list: ToolCallListRead, kept: ListedRead | null, open: OpenCalls, called: string | null): ToolCallDecision {
  if (list.state === 'local') return { verdict: 'allow', problems: [] }
  const problems = judgeToolCalls(list, open, called)
  if (list.state !== 'not_read') return { verdict: wouldStop(problems) ? 'stop' : 'allow', problems }
  if (!kept) return { verdict: 'pause', problems }
  const keptProblems = judgeToolCalls(kept, open, called)
  return { verdict: wouldStop(keptProblems) ? 'pause' : 'allow', problems: [...problems, ...keptProblems] }
}

/** Keeps a list that was read: as this opener's list and as the tool's last good list. Never throws. */
async function keepList(queries: CheckQueries, tool: CheckedTool, openedBy: string, list: ToolCallListRead, requestId: string): Promise<void> {
  if (list.state !== 'listed') return
  const saved = { origin: tool.origin, kit: list.kit, calls: list.calls, readAt: new Date(list.readAt ?? Date.now()).toISOString() }
  try {
    await queries.saveCallList(tool.id, saved)
    await queries.saveOpenList(tool.id, openedBy, saved)
  } catch (error) {
    // Before migrations 114 and 115 there is nowhere to keep it; the verdict still stands.
    logLine('TOOL_CHECK:list_not_kept', requestId, { toolId: tool.id, reason: error instanceof Error ? error.message.slice(0, 80) : 'unknown' })
  }
}

/** The kept list to judge by: this opener's, else the tool's last good one; only one read at the tool's address. */
async function keptListOf(queries: CheckQueries, tool: CheckedTool, openedBy: string, requestId: string): Promise<ListedRead | null> {
  try {
    const lists = await queries.findCallLists(tool.id, openedBy)
    return savedListOf(lists.opened ?? undefined, tool.origin) ?? savedListOf(lists.lastGood ?? undefined, tool.origin)
  } catch (error) {
    logLine('TOOL_CHECK:lists_not_read', requestId, { toolId: tool.id, reason: error instanceof Error ? error.message.slice(0, 80) : 'unknown' })
    return null
  }
}

/**
 * Decides one call. Reads the tool's list only when nothing is kept, or the kept list says stop.
 *
 * @param queries - The tools queries.
 * @param tool - The tool.
 * @param openedBy - The person's user id (frame) or 'server'.
 * @param called - The call (`GET /v1/contacts/{contactId}`), or null when the route has no number.
 * @param requestId - For the log lines.
 * @param options - `now` and `open` (tests).
 */
export async function decideToolCall(queries: CheckQueries, tool: CheckedTool, openedBy: string, called: string | null, requestId: string, options: { now?: number; open?: OpenCalls } = {}): Promise<ToolCallDecision> {
  if (isLocalTool(tool.origin)) return { verdict: 'allow', problems: [] }
  const open = options.open ?? openToolCalls()
  const kept = await keptListOf(queries, tool, openedBy, requestId)
  if (kept) {
    const problems = judgeToolCalls(kept, open, called)
    if (!wouldStop(problems)) return { verdict: 'allow', problems }
  }
  // Nothing kept, or the kept list says stop: read it now before deciding.
  const list = await readToolCallList(tool.origin, { now: options.now, fresh: true, reuseFailure: true })
  await keepList(queries, tool, openedBy, list, requestId)
  return verdictOf(list, kept, open, called)
}

/**
 * Decides when a person opens the tool, or its server gets a token: the list is always read now.
 *
 * @param queries - The tools queries.
 * @param tool - The tool.
 * @param openedBy - The person's user id, or 'server'.
 * @param requestId - For the log lines.
 * @param options - `now` and `open` (tests).
 */
export async function decideToolOpening(queries: CheckQueries, tool: CheckedTool, openedBy: string, requestId: string, options: { now?: number; open?: OpenCalls } = {}): Promise<ToolCallDecision> {
  if (isLocalTool(tool.origin)) return { verdict: 'allow', problems: [] }
  const list = await readToolCallList(tool.origin, { now: options.now, fresh: true })
  await keepList(queries, tool, openedBy, list, requestId)
  const kept = list.state === 'not_read' ? await keptListOf(queries, tool, openedBy, requestId) : null
  return verdictOf(list, kept, options.open ?? openToolCalls(), null)
}

/** How long one Worker instance trusts the switch it read: turning it back to Watch only works within this time. */
const MODE_REMEMBER_MS = 30_000
let mode: { value: ToolCallCheckMode; until: number } | null = null

/** Forgets the switch (tests, and the route that changes it). */
export function clearCallCheckMode(): void {
  mode = null
}

/** The switch: `stop` only when the setting says so; anything else, or a read that fails, is `watch`. */
export async function callCheckMode(queries: Pick<CheckQueries, 'readCallCheckSetting'>, now: number = Date.now()): Promise<ToolCallCheckMode> {
  if (mode && mode.until > now) return mode.value
  let value: ToolCallCheckMode = 'watch'
  try {
    value = readToolCallCheckMode(await queries.readCallCheckSetting())
  } catch {
    // No lookup table (a test database) or no answer: watching stops nothing.
  }
  mode = { value, until: now + MODE_REMEMBER_MS }
  return value
}

/**
 * Records a decision and, when KR Homebase stops plugins, acts on it. Never throws.
 *
 * @returns null when the tool may go on; else why it may not ('tool_stopped' or 'tool_calls_not_read').
 */
export async function actOnDecision(queries: CheckQueries, toolId: string, decision: ToolCallDecision, checkMode: ToolCallCheckMode, requestId: string): Promise<'tool_stopped' | 'tool_calls_not_read' | null> {
  await recordToolFindings(queries, toolId, decision.problems, requestId)
  if (checkMode !== 'stop' || decision.verdict === 'allow') return null
  if (decision.verdict === 'pause') {
    logLine('TOOL_CHECK:paused', requestId, { toolId })
    return 'tool_calls_not_read'
  }
  try {
    if (await queries.stopTool(toolId, decision.problems, new Date().toISOString(), requestId)) logLine('TOOL_CHECK:stopped', requestId, { toolId, first: decision.problems[0]?.problem ?? '' })
  } catch (error) {
    // The calls are refused all the same; the tool is shut down at its next call.
    logLine('TOOL_CHECK:stop_not_saved', requestId, { toolId, reason: error instanceof Error ? error.message.slice(0, 80) : 'unknown' })
  }
  return 'tool_stopped'
}

/** The sentence a refused call carries. */
export const TOOL_CHECK_WORDS = {
  tool_stopped: 'KR Homebase stopped this plugin because the KR Homebase calls it uses have changed. A super admin must turn it back on once the plugin is updated.',
  tool_calls_not_read: "KR Homebase could not read this plugin's list of calls, so the plugin is paused. Try again in a minute.",
} as const
