// file: packages/tool-sdk/src/calls.ts
/**
 * The KR Homebase calls open to tools, and the list a tool keeps of the ones it uses (kit 1.4.0).
 *
 * Every open call has a number. KR Homebase raises it when a change could make a tool built earlier fail or save the
 * wrong data. A tool lists each call it uses with the number it was built for:
 *
 *   calls: { 'GET /v1/contacts': 1, 'POST /v1/leads': 1 }
 *
 * The numbers are written by hand on purpose. A newer kit never changes them, so a raised number is a person's job:
 * read what changed, fix the tool, then write the new number. TypeScript and `defineTool` refuse a number that is not
 * the installed kit's, and the `krh-tool-calls` command compares a list with a newer release.
 *
 * The list promises nothing by itself: KR Homebase checks each call.
 */

import { TOOL_CALLS } from './calls.generated.ts'
import { TOOL_SDK_VERSION } from './version.ts'

export { TOOL_CALLS } from './calls.generated.ts'

/** A call open to tools, for example `GET /v1/contacts/{contactId}`. */
export type ToolCallName = keyof typeof TOOL_CALLS

/** A tool's list: each call it uses, with the number it was built for. */
export type ToolCallList = { readonly [Name in ToolCallName]?: (typeof TOOL_CALLS)[Name] }

/** What `GET <tool origin>/tool-calls.json` answers (`TOOL_CALLS_PATH`), as JSON. */
export interface ToolCallsDocument {
  /** The kit the tool was built with. */
  kit: string
  calls: Record<string, number>
}

/** A change to an open call, from a release's `tool-calls.json`. */
export interface ToolCallChangeNote {
  call: string
  /** The call's number after the change. */
  callNumber: number
  /** The day, `YYYY-MM-DD`. */
  date: string
  /** `stops-tools`: a tool built for the number before must be fixed. `keeps-tools`: it is still safe. */
  effect: 'stops-tools' | 'keeps-tools'
  /** What changed, in a sentence. */
  what: string
  /** True when the call was closed to tools. */
  retired?: true
}

/** The calls of one kit release: what a list is compared with. */
export interface ToolCallsReference {
  kit: string
  calls: Record<string, { number: number; tools: string }>
  changes: readonly ToolCallChangeNote[]
}

/**
 * One listed call, compared with a kit release:
 *  - `same`: the tool is up to date for this call;
 *  - `changed`: the number went up; the tool must be fixed;
 *  - `closed`: the call is no longer open to tools;
 *  - `unknown`: the release has no such call (a wrong name, or a call newer than the release);
 *  - `older-kit`: the list has a higher number than the release (the release is older than the list).
 */
export interface ToolCallComparison {
  call: string
  state: 'same' | 'changed' | 'closed' | 'unknown' | 'older-kit'
  listed: number
  /** The release's number; null when it has no such call. */
  current: number | null
  /** What changed since the listed number, oldest first. */
  what: string[]
}

/**
 * Compares a tool's list with the calls of a kit release.
 *
 * @param list - The tool's calls and numbers.
 * @param reference - The release's `tool-calls.json`.
 * @returns One answer per listed call, in the list's order.
 */
export function compareToolCallList(list: Readonly<Record<string, number>>, reference: ToolCallsReference): ToolCallComparison[] {
  return Object.entries(list).map(([call, listed]) => {
    const current = Object.hasOwn(reference.calls, call) ? reference.calls[call]!.number : null
    const changes = reference.changes.filter((change) => change.call === call && change.effect === 'stops-tools' && change.callNumber > listed)
    const what = changes.map((change) => change.what)
    if (current === null) return { call, state: reference.changes.some((change) => change.call === call && change.retired) ? ('closed' as const) : ('unknown' as const), listed, current, what }
    return { call, state: current === listed ? ('same' as const) : current > listed ? ('changed' as const) : ('older-kit' as const), listed, current, what }
  })
}

/** The open calls as patterns, calls without a `{value}` first, so `/v1/workstream/feed` is not read as an entry's number. */
const PATTERNS = (Object.keys(TOOL_CALLS) as ToolCallName[])
  .map((name) => {
    const [method = '', path = ''] = name.split(' ')
    return { name, method, values: path.split('{').length - 1, pattern: new RegExp(`^${path.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{[^}]+\}/g, '[^/]+')}$`) }
  })
  .sort((a, b) => a.values - b.values)

/**
 * The open call a request is, by this kit.
 *
 * @param method - For example `GET`.
 * @param path - The path as sent, with or without a query.
 * @returns The call's name, or null when this kit knows no such call.
 */
export function toolCallOf(method: string, path: string): ToolCallName | null {
  const plain = path.split(/[?#]/)[0] ?? ''
  return PATTERNS.find((entry) => entry.method === method && entry.pattern.test(plain))?.name ?? null
}

/**
 * The problem with making a request that is not on the tool's list, or null when it may go.
 *
 * @param calls - The tool's list; undefined when the tool did not pass one (nothing is checked).
 * @param method - For example `GET`.
 * @param path - The path as sent.
 */
export function notListed(calls: ToolCallList | undefined, method: string, path: string): string | null {
  if (!calls) return null
  const name = toolCallOf(method, path)
  if (name && Object.hasOwn(calls, name)) return null
  return name
    ? `"${name}" is not on this tool's list. Add it to calls in defineTool ('${name}': ${TOOL_CALLS[name]}).`
    : `${method} ${path.split(/[?#]/)[0]} is not a call open to tools in kit ${TOOL_SDK_VERSION}.`
}

/**
 * Checks a list against the installed kit. Used by `defineTool`.
 *
 * @param calls - The tool's list.
 * @returns The first problem in words, or null.
 */
export function toolCallListProblem(calls: Readonly<Record<string, number>>): string | null {
  for (const [call, number] of Object.entries(calls)) {
    if (!Object.hasOwn(TOOL_CALLS, call)) return `"${call}" is not a call open to tools in kit ${TOOL_SDK_VERSION}. The names are in the API reference, for example "GET /v1/contacts/{contactId}".`
    const current: number = TOOL_CALLS[call as ToolCallName]
    if (number !== current) return `"${call}" is number ${number} on your list and ${current} in kit ${TOOL_SDK_VERSION}. Run krh-tool-calls to see what changed, fix the tool, then write ${current}.`
  }
  return null
}

/**
 * The answer of the tool's calls route, `GET <tool origin>/tool-calls.json` (`TOOL_CALLS_PATH`). Serve it as JSON from
 * the same origin as `entryUrl`; a static file written at build time is enough.
 *
 * @param manifest - A value returned by `defineTool`.
 * @returns `{ kit, calls }`.
 * @throws Error when the tool lists no calls (`calls: {}` is a list; leaving `calls` out is not).
 */
export function callsDocument(manifest: { readonly calls?: ToolCallList }): ToolCallsDocument {
  if (!manifest.calls) throw new Error('callsDocument: list the calls the tool uses (calls in defineTool; {} when it uses none).')
  return { kit: TOOL_SDK_VERSION, calls: { ...manifest.calls } as Record<string, number> }
}
