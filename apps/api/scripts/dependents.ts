// file: apps/api/scripts/dependents.ts
/**
 * The rules of the check after a deploy (repository patch 178, the requester, Dec 23, 2026: "build a dependency tree
 * so that we know the next time the API shape changes, that this is one of the things in the tree that needs to get
 * updated"): which Workers built from the API or the tool kit (`IT_DEPENDENTS` in contracts) are behind this folder.
 * `check-dependents.ts` reads the real values and prints the answer.
 *
 *  - Built from the API: the health answer's `meta.compatibility.api` (`1.2.0 p146`), or its `meta.version` and
 *    `meta.patchNum` when its `meta.track` is `api`. Another patch than this folder's is behind only when a file it is
 *    built from (`watch`) changed since the commit that made that patch; otherwise it is current.
 *  - Built from the tool kit: the health answer's `meta.compatibility.toolKit`. Older than this folder's kit is behind;
 *    none at all is behind too, because KR Homebase refuses a tool's health answer without it (API patch 149).
 *  - A Worker that reports no version, or whose health route could not be read, is "not sure": said out loud.
 *
 * Development tooling: nothing here is bundled into the Worker.
 */

import type { ItCatalogDependent } from '@krhomebase/contracts'
import { olderKit } from './deployToolCheck.ts'

/** What was read at the Worker's health route. */
export type DependentHealth = { state: 'read'; body: unknown } | { state: 'unreadable'; why: string } | { state: 'none' }

/** What changed since a build, from git: the files, or why it is not known. */
export type ChangedSince = { state: 'known'; files: readonly string[] } | { state: 'unknown'; why: string }

export interface DependentInput {
  dependent: ItCatalogDependent
  health: DependentHealth
  /** This folder's API track, for example `{ version: '1.2.0', patchNum: '149' }`. */
  api: { version: string; patchNum: string }
  /** This folder's tool kit version. */
  toolKit: string
  /** The files of `watch` changed since the commit that made API patch `patchNum`. */
  changedSince: (patchNum: string, watch: readonly string[]) => ChangedSince
}

export type DependentState = 'current' | 'behind' | 'not_sure'

export interface DependentAnswer {
  worker: string
  state: DependentState
  /** What it was built from, in words, for example `API 1.2.0 p146, tool kit 1.4.2`. */
  builtFrom: string
  lines: string[]
  deployCommand: string
}

/** The API a health answer says the Worker was built from, as `{ version, patchNum }`, or null. */
export function reportedApi(body: unknown): { version: string; patchNum: string } | null {
  const meta = (body as { meta?: Record<string, unknown> } | null)?.meta
  const said = (meta?.compatibility as { api?: unknown } | undefined)?.api
  if (typeof said === 'string') {
    const match = /^([0-9]+(?:\.[0-9]+){1,3}) p([0-9]+)$/.exec(said)
    return match ? { version: match[1]!, patchNum: match[2]! } : null
  }
  if (meta?.track === 'api' && typeof meta.version === 'string' && typeof meta.patchNum === 'string' && /^[0-9]+$/.test(meta.patchNum)) return { version: meta.version, patchNum: meta.patchNum }
  return null
}

/** The tool kit a health answer says the Worker was built with, or null. */
export function reportedToolKit(body: unknown): string | null {
  const kit = ((body as { meta?: { compatibility?: { toolKit?: unknown } } } | null)?.meta?.compatibility)?.toolKit
  return typeof kit === 'string' && /^[0-9]+(\.[0-9]+){1,3}$/.test(kit) ? kit : null
}

/** Judges one dependent. */
export function judgeDependent(input: DependentInput): DependentAnswer {
  const { dependent, health } = input
  const answer: DependentAnswer = { worker: dependent.worker, state: 'current', builtFrom: 'not reported', lines: [], deployCommand: dependent.deployCommand }
  const unsure = (line: string) => {
    if (answer.state === 'current') answer.state = 'not_sure'
    answer.lines.push(line)
  }
  const behind = (line: string) => {
    answer.state = 'behind'
    answer.lines.push(line)
  }

  if (health.state === 'none') {
    unsure(`It reports no version, so it cannot be compared. Deploy it when one of these changed: ${dependent.watch.join(', ')}.`)
    return answer
  }
  if (health.state === 'unreadable') {
    unsure(`Its health route was not read (${health.why}).`)
    return answer
  }

  const parts: string[] = []
  if (dependent.builtFrom.includes('api')) {
    const api = reportedApi(health.body)
    if (!api) unsure('Its health route does not say which API it was built from.')
    else {
      parts.push(`API ${api.version} p${api.patchNum}`)
      if (api.version !== input.api.version || api.patchNum !== input.api.patchNum) {
        const changed = input.changedSince(api.patchNum, dependent.watch)
        const here = `${input.api.version} p${input.api.patchNum}`
        if (changed.state === 'unknown') behind(`Built from API p${api.patchNum}; the API here is ${here}. What changed since is not known (${changed.why}).`)
        else if (changed.files.length) behind(`Built from API p${api.patchNum}; the API here is ${here}, and what it is built from changed: ${changed.files.slice(0, 5).join(', ')}${changed.files.length > 5 ? ` and ${changed.files.length - 5} more` : ''}.`)
        else answer.lines.push(`Built from API p${api.patchNum}; nothing it is built from changed since, so it stays as it is.`)
      }
    }
  }
  if (dependent.builtFrom.includes('tool-kit')) {
    const kit = reportedToolKit(health.body)
    if (!kit) behind('Its health route does not say which tool kit it was built with (meta.compatibility.toolKit).')
    else {
      parts.push(`tool kit ${kit}`)
      if (olderKit(kit, input.toolKit)) behind(`Built with tool kit ${kit}; the kit here is ${input.toolKit}.`)
    }
  }
  if (parts.length) answer.builtFrom = parts.join(', ')
  return answer
}

/** The exit code of the whole check: 0 all current, 10 something to deploy, 20 not sure. */
export function dependentsExitCode(answers: readonly DependentAnswer[]): number {
  if (answers.some((answer) => answer.state === 'behind')) return 10
  return answers.some((answer) => answer.state === 'not_sure') ? 20 : 0
}

/** The answer in plain words, one line at a time. */
export function dependentsReport(answers: readonly DependentAnswer[], here: string): string[] {
  const lines = [`Here: ${here}.`, '']
  for (const answer of answers) {
    const state = answer.state === 'behind' ? 'DEPLOY AGAIN' : answer.state === 'not_sure' ? 'NOT SURE' : 'current'
    lines.push(`  ${state.padEnd(14)} ${answer.worker} - built from ${answer.builtFrom}`)
    for (const line of answer.lines) lines.push(`                 - ${line}`)
    if (answer.state !== 'current') lines.push(`                 - Command: ${answer.deployCommand}`)
  }
  lines.push('')
  const due = answers.filter((answer) => answer.state === 'behind')
  if (due.length) lines.push(`Result: ${due.length} to deploy again: ${due.map((answer) => answer.deployCommand).join(', then ')}.`)
  else if (answers.some((answer) => answer.state === 'not_sure')) lines.push('Result: NOT SURE. Read the lines above.')
  else lines.push('Result: every Worker built from the API or the tool kit matches this folder.')
  return lines
}
