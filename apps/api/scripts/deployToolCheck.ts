// file: apps/api/scripts/deployToolCheck.ts
/**
 * The rules of the check before a deploy (API patch 98; stage 4 of the tool compatibility plan, the requester, Dec 3,
 * 2026): which outside tools a deploy, or a migration still waiting, would stop. `check-tools-before-deploy.ts` reads
 * the real values and prints the answer.
 *
 *  - A call whose number goes up, or that is closed, stops every tool built for the old number.
 *  - A waiting migration is tried on an empty copy of the live tables, in memory. A table or column it removes, or a
 *    rule it makes stricter, can stop every tool whose calls use that table.
 *
 *  - A tool whose health check does not say which tool kit it was built with (`meta.compatibility.toolKit`, required
 *    since API patch 149, the requester, Dec 23, 2026) cannot be opened by the new API, so it stops too. A tool built
 *    on an older kit than this folder's is named in a note, and keeps running.
 *
 * "Not sure" is said out loud; it never passes by itself. Development tooling: nothing here is bundled into the Worker.
 */

import { DatabaseSync } from 'node:sqlite'
import { parseToolCallList, plainText } from '../src/platform/toolCallList.ts'
import { toolKitOf } from '../src/platform/toolHealth.ts'
import type { ToolCalls } from './toolCallShapes.ts'

export { plainText }

/* ---------------------------------------------------------------------------------------------------------------- *
 * What is live
 * ---------------------------------------------------------------------------------------------------------------- */

/** The parts of one entry of `wrangler versions list --json` used here. */
export interface WorkerVersion {
  id: string
  number: number
  annotations?: Record<string, string | undefined>
}

/**
 * The commit the live API was built from, read from the message the deploy script gives every version
 * (`deploy: <commit> <subject>`). A version made by `wrangler secret put` has the code of the version before it.
 *
 * @param versions - `wrangler versions list --json`, in any order.
 * @param liveId - The version that serves all requests now.
 * @returns The short commit, or the problem in words.
 */
export function liveCommit(versions: readonly WorkerVersion[], liveId: string): { commit: string } | { problem: string } {
  const newestFirst = [...versions].sort((a, b) => b.number - a.number)
  const at = newestFirst.findIndex((version) => version.id === liveId)
  if (at === -1) return { problem: `the live API version ${liveId} is not in Cloudflare's list of recent versions` }
  const built = newestFirst.slice(at).find((version) => version.annotations?.['workers/triggered_by'] !== 'secret')
  const message = built?.annotations?.['workers/message'] ?? ''
  const commit = /^deploy: ([0-9a-f]{7,40}) /.exec(message)?.[1]
  if (!commit) return { problem: 'the live API was not deployed with the deploy script, so its commit is not known' }
  if (message.includes('(with uncommitted changes)')) return { problem: `the live API was built from ${commit} with uncommitted changes, so what it holds is not known` }
  return { commit }
}

/* ---------------------------------------------------------------------------------------------------------------- *
 * The tools
 * ---------------------------------------------------------------------------------------------------------------- */

/** What was read at `<tool origin>/health-check`: the kit it says it was built with (null: it does not say). */
export type ToolHealthRead = { state: 'read'; toolKit: string | null } | { state: 'unreadable'; why: string }

/** Reads a tool's health answer, as the API does: only the kit it was built with matters here. */
export function readToolHealth(text: string): ToolHealthRead {
  try {
    return { state: 'read', toolKit: toolKitOf(JSON.parse(text)) }
  } catch {
    return { state: 'read', toolKit: null }
  }
}

/** True when kit version `a` is older than `b` (`1.4.1` before `1.5.0`). */
export function olderKit(a: string, b: string): boolean {
  const left = a.split('.').map(Number)
  const right = b.split('.').map(Number)
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0)
    if (difference) return difference < 0
  }
  return false
}

/** What was read at `<tool origin>/tool-calls.json`. */
export type ToolList = { state: 'listed'; kit: string; calls: Record<string, number> } | { state: 'none' } | { state: 'unreadable'; why: string }

export interface RegisteredTool {
  label: string
  list: ToolList
  /** The calls KR Homebase has recorded for it (`workspace_tool_audit`), by call key. Used when it has no list. */
  used: string[]
  /** Its health answer (left out: not read, as in older checks). */
  health?: ToolHealthRead
}

/** Reads a tool's answer, as the API does. Anything that is not a list counts as no list. */
export function readToolList(text: string): ToolList {
  const read = parseToolCallList(text)
  return read.state === 'listed' ? read : { state: 'none' }
}

/**
 * The call a recorded request was, for example `GET /v1/contacts/{contactId}` for `GET /v1/contacts/123`.
 *
 * @param keys - The calls open to tools.
 * @returns The call key, or null for anything else (a call not open to tools, a registration change).
 */
export function callOfRequest(keys: readonly string[], method: string, path: string): string | null {
  const parts = path.split(/[?#]/)[0]!.split('/')
  const matches = keys.filter((key) => {
    const [keyMethod, keyPath = ''] = key.split(' ')
    const keyParts = keyPath.split('/')
    return keyMethod === method && keyParts.length === parts.length && keyParts.every((part, index) => part === parts[index] || (part.startsWith('{') && parts[index] !== ''))
  })
  // Fewest `{values}` first, so /v1/workstream/feed is not read as an entry's number.
  return matches.sort((a, b) => a.split('{').length - b.split('{').length)[0] ?? null
}

/* ---------------------------------------------------------------------------------------------------------------- *
 * Waiting migrations
 * ---------------------------------------------------------------------------------------------------------------- */

export interface SchemaObject {
  type: string
  name: string
  sql: string
}

export interface Migration {
  file: string
  sql: string
}

/** One change to a table that a tool's call could notice. */
export interface TableFinding {
  table: string
  text: string
}

/** The migration files not yet in the database's own log, in order. */
export function waitingMigrations(files: readonly string[], applied: readonly { id: string; file_name: string }[]): string[] {
  const ids = new Set(applied.map((row) => row.id))
  const names = new Set(applied.map((row) => row.file_name))
  return files.filter((file) => /^Migration_.*\.sql$/.test(file) && !names.has(file) && !ids.has(/^Migration_Patch(\d{3})_/.exec(file)?.[1] ?? '')).sort()
}

interface Column {
  name: string
  type: string
  notnull: number
  dflt_value: unknown
}

/** One table as it is in a database: what a call could notice. */
interface TableShape {
  columns: Column[]
  checks: string[]
  /** `column -> table.column`, one per reference. */
  references: string[]
  /** The columns of each unique rule. */
  uniques: string[][]
  triggers: string[]
}

/** Every `CHECK (...)` of a CREATE TABLE statement, with one space between words. */
function checksOf(sql: string): string[] {
  const text = sql.replace(/--.*$/gm, ' ').replace(/\s+/g, ' ')
  const found: string[] = []
  for (const match of text.matchAll(/\bCHECK ?\(/gi)) {
    let depth = 0
    let end = match.index + match[0].length - 1
    for (; end < text.length; end += 1) {
      if (text[end] === '(') depth += 1
      if (text[end] === ')') depth -= 1
      if (depth === 0) break
    }
    found.push(text.slice(match.index, end + 1))
  }
  return found
}

/** Reads every table of a database, and its views. */
function shapesOf(db: DatabaseSync): { tables: Map<string, TableShape>; views: Map<string, string> } {
  const rows = db.prepare('SELECT type, name, tbl_name, sql FROM sqlite_master').all() as { type: string; name: string; tbl_name: string; sql: string | null }[]
  const tables = new Map<string, TableShape>()
  for (const row of rows.filter((entry) => entry.type === 'table' && !entry.name.startsWith('sqlite_'))) {
    const pragma = (name: string, of = row.name) => db.prepare(`PRAGMA ${name}("${of}")`).all() as Record<string, any>[]
    tables.set(row.name, {
      columns: pragma('table_info') as unknown as Column[],
      checks: checksOf(row.sql ?? ''),
      references: pragma('foreign_key_list').map((entry) => `${entry.from} -> ${entry.table}.${entry.to}`),
      uniques: pragma('index_list').filter((entry) => entry.unique).map((entry) => pragma('index_info', entry.name).map((column) => String(column.name))),
      triggers: rows.filter((entry) => entry.type === 'trigger' && entry.tbl_name === row.name).map((entry) => `${entry.name} ${entry.sql}`),
    })
  }
  return { tables, views: new Map(rows.filter((entry) => entry.type === 'view').map((entry) => [entry.name, entry.sql ?? ''])) }
}

/**
 * Tries the waiting migrations on an empty copy of the live tables and lists what a tool's call could notice. New
 * tables, new columns that may be left out, and looser rules are not listed.
 *
 * @param live - The live database's tables, indexes, views and triggers (`sqlite_master`; no rows).
 * @param migrations - The waiting migrations, in order.
 * @returns What was found, and what could not be tried.
 */
export function tryMigrations(live: readonly SchemaObject[], migrations: readonly Migration[]): { findings: TableFinding[]; problems: string[] } {
  const findings: TableFinding[] = []
  const problems: string[] = []
  const db = new DatabaseSync(':memory:')
  try {
    db.exec('PRAGMA foreign_keys = OFF;')
    for (const type of ['table', 'index', 'view', 'trigger']) for (const object of live.filter((entry) => entry.type === type)) db.exec(object.sql)
    const before = shapesOf(db)
    for (const migration of migrations) {
      try {
        db.exec(migration.sql)
      } catch (error) {
        problems.push(`${migration.file} could not be tried on an empty copy of the live tables (${plainText(String(error instanceof Error ? error.message : error))}). Read it by eye.`)
      }
    }
    const after = shapesOf(db)

    for (const [table, old] of before.tables) {
      const now = after.tables.get(table)
      const add = (text: string) => findings.push({ table, text })
      if (!now) {
        add(`the table ${table} is removed or renamed`)
        continue
      }
      const added = now.columns.filter((column) => !old.columns.some((entry) => entry.name === column.name))
      for (const column of old.columns) {
        const same = now.columns.find((entry) => entry.name === column.name)
        if (!same) add(`the column ${table}.${column.name} is removed or renamed`)
        else if (same.type !== column.type) add(`the column ${table}.${column.name} changes from ${column.type || 'any type'} to ${same.type || 'any type'}`)
        if (same && same.notnull && !column.notnull) add(`the column ${table}.${column.name} may no longer be empty`)
      }
      for (const column of added) if (column.notnull && column.dflt_value === null) add(`the new column ${table}.${column.name} must be filled in`)
      // A rule that names only new columns cannot refuse what an old call saves.
      const namesOldColumn = (rule: string) => old.columns.some((column) => new RegExp(`\\b${column.name}\\b`).test(rule))
      for (const check of now.checks) if (!old.checks.includes(check) && (namesOldColumn(check) || !added.length)) add(`${table} gets another rule: ${check.slice(0, 160)}`)
      for (const reference of now.references) if (!old.references.includes(reference) && namesOldColumn(reference.split(' ')[0]!)) add(`${table} must now match another table: ${reference}`)
      for (const unique of now.uniques) {
        const key = unique.join(', ')
        if (!old.uniques.some((entry) => entry.join(', ') === key) && unique.some((name) => old.columns.some((column) => column.name === name))) add(`${table} may no longer hold the same ${key} twice`)
      }
      for (const trigger of now.triggers) if (!old.triggers.includes(trigger)) add(`${table} gets a new or changed trigger: ${trigger.split(' ')[0]}`)
    }
    for (const [view, sql] of before.views) if (after.views.get(view) !== sql) problems.push(`The view ${view} is changed or removed. The record of tables does not cover views: check by eye which calls read it.`)
  } catch (error) {
    problems.push(`The waiting migrations could not be tried on an empty copy of the live tables (${plainText(String(error instanceof Error ? error.message : error))}).`)
  } finally {
    db.close()
  }
  return { findings, problems }
}

/* ---------------------------------------------------------------------------------------------------------------- *
 * The answer
 * ---------------------------------------------------------------------------------------------------------------- */

export interface ToolAnswer {
  label: string
  /** Why the deploy or a waiting migration would stop it. Empty: it keeps running. */
  stops: string[]
  /** Why nobody can say. */
  unsure: string[]
  /** Other things worth knowing. */
  notes: string[]
  /** How its calls are known, in words. */
  source: string
}

export interface CheckInput {
  /** The record of the live API. */
  live: ToolCalls
  /** The record of the API about to be deployed. */
  next: ToolCalls
  tools: readonly RegisteredTool[]
  tables: readonly TableFinding[]
  /** The tool kit in this folder (`packages/tool-sdk`), to name tools built on an older one. */
  currentKit?: string
}

/** The calls whose number is not the same after the deploy, with the reason in words. */
export function changedCalls(live: ToolCalls, next: ToolCalls): Map<string, string> {
  const changed = new Map<string, string>()
  for (const [call, old] of Object.entries(live.calls)) {
    const now = next.calls[call]
    if (now && now.callNumber === old.callNumber) continue
    const what = next.changes.filter((entry) => entry.call === call && entry.effect === 'stops-tools' && entry.callNumber > old.callNumber).map((entry) => entry.what)
    const words = now ? `goes from number ${old.callNumber} to ${now.callNumber}` : 'is closed to tools'
    changed.set(call, `${words}${what.length ? `: ${what.join(' ')}` : ''}`)
  }
  return changed
}

/**
 * Says, for each tool that is turned on, whether it would stop.
 *
 * @param input - Both records, the tools, and what the waiting migrations change.
 */
export function judgeTools(input: CheckInput): ToolAnswer[] {
  const { live, next } = input
  const changed = changedCalls(live, next)
  /** The tables a call uses: before the deploy, after it, and the ones every call uses. */
  const tablesOf = (call: string) => new Set([...live.everyCallTables, ...next.everyCallTables, ...(live.calls[call]?.tables ?? []), ...(next.calls[call]?.tables ?? [])])
  const openTables = new Set([...Object.keys(live.calls), ...Object.keys(next.calls)].flatMap((call) => [...tablesOf(call)]))
  const tablesThatMatter = input.tables.filter((finding) => openTables.has(finding.table))

  return input.tools.map((tool) => {
    const answer: ToolAnswer = { label: plainText(tool.label), stops: [], unsure: [], notes: [], source: '' }
    const listed = tool.list.state === 'listed' ? tool.list.calls : null
    const calls = listed ? Object.keys(listed) : tool.used

    if (tool.list.state === 'listed') {
      answer.source = `its list (${calls.length} calls, kit ${tool.list.kit})`
      for (const [call, number] of Object.entries(tool.list.calls)) {
        const liveNumber = live.calls[call]?.callNumber
        const nextNumber = next.calls[call]?.callNumber
        if (nextNumber === number) continue
        if (liveNumber === number) answer.stops.push(`${plainText(call)} ${changed.get(call) ?? 'changes'}`)
        else answer.notes.push(`${plainText(call)}: its list says number ${number}; live is ${liveNumber ?? 'no such call'}, and after this deploy ${nextNumber ?? 'no such call'}. It does not match before or after.`)
      }
    } else {
      answer.source = `the calls KR Homebase has recorded for it (${calls.length})`
      answer.notes.push(tool.list.state === 'none' ? 'It has no list of the calls it uses.' : `Its list was not read (${plainText(tool.list.why)}).`)
      for (const call of calls) if (changed.has(call)) answer.stops.push(`${call} ${changed.get(call)}`)
      if (!answer.stops.length && (changed.size || tablesThatMatter.length)) answer.unsure.push('Calls or tables change, and without a list nobody can say whether it uses them.')
    }

    // The kit it was built with: required since API patch 149, so a tool that does not say cannot be opened.
    if (tool.health?.state === 'unreadable') answer.unsure.push(`Its health check was not read (${plainText(tool.health.why)}), so nobody can say whether it names its tool kit.`)
    else if (tool.health?.state === 'read' && !tool.health.toolKit) answer.stops.push('Its health check does not say which tool kit it was built with (meta.compatibility.toolKit). Rebuild and deploy it on tool kit 1.5.0 or later first.')
    else if (tool.health?.state === 'read' && tool.health.toolKit && input.currentKit && olderKit(tool.health.toolKit, input.currentKit)) answer.notes.push(`Built on tool kit ${tool.health.toolKit}; the kit here is ${input.currentKit}. It keeps running while its call numbers match.`)

    for (const finding of tablesThatMatter) {
      const using = calls.filter((call) => tablesOf(call).has(finding.table) && (call in live.calls || call in next.calls))
      if (!using.length) continue
      // The order matters: a table only the live API uses is safe to remove once the new API is live.
      const newUses = next.everyCallTables.includes(finding.table) || using.some((call) => next.calls[call]?.tables.includes(finding.table))
      answer.stops.push(`Waiting migration: ${finding.text} (used by ${using.slice(0, 4).join(', ')}${using.length > 4 ? ` and ${using.length - 4} more` : ''})${newUses ? '' : '. The new API no longer uses this table: apply the migration after the deploy.'}`)
    }
    return answer
  })
}

/** What the check says in the end: `safe`, `stops` (tools named) or `unsure`. */
export type Verdict = 'safe' | 'stops' | 'unsure'

/** The verdict over every tool and every problem. */
export function verdictOf(answers: readonly ToolAnswer[], problems: readonly string[]): Verdict {
  if (answers.some((answer) => answer.stops.length)) return 'stops'
  return problems.length || answers.some((answer) => answer.unsure.length) ? 'unsure' : 'safe'
}

/** The exit code of each verdict, read by `scripts/Deploy-Krhomebase.ps1`. Any other code: the check itself failed. */
export const EXIT_CODES: Record<Verdict, number> = { safe: 0, stops: 10, unsure: 20 }

export interface ReportInput {
  liveCommit: string | null
  nextCommit: string
  answers: readonly ToolAnswer[]
  problems: readonly string[]
  /** Tools left out, with the reason. */
  skipped: readonly string[]
  waiting: readonly string[]
}

/** The answer in plain words, one line at a time. */
export function reportLines(input: ReportInput): string[] {
  const verdict = verdictOf(input.answers, input.problems)
  const lines = [`Live API: ${input.liveCommit ?? 'commit not known'}. About to deploy: ${input.nextCommit}.`]
  lines.push(input.waiting.length ? `Migrations waiting: ${input.waiting.join(', ')}.` : 'Migrations waiting: none.', '')
  for (const answer of input.answers) {
    const state = answer.stops.length ? 'WOULD STOP' : answer.unsure.length ? 'NOT SURE' : 'keeps running'
    lines.push(`  ${state.padEnd(14)} ${answer.label} - judged by ${answer.source}`)
    for (const text of [...answer.stops, ...answer.unsure, ...answer.notes]) lines.push(`                 - ${text}`)
  }
  for (const text of input.skipped) lines.push(`  not checked    ${text}`)
  if (input.problems.length) lines.push('', 'Could not be checked:', ...input.problems.map((problem) => `  - ${problem}`))
  lines.push('')
  const stopped = input.answers.filter((answer) => answer.stops.length).map((answer) => answer.label)
  if (verdict === 'safe') lines.push('Result: SAFE. No tool would stop.')
  if (verdict === 'unsure') lines.push('Result: NOT SURE. Read the lines above before going on.')
  if (verdict === 'stops') {
    lines.push(`Result: ${stopped.length} TOOL(S) WOULD STOP: ${stopped.join(', ')}.`)
    lines.push('KR Homebase does not shut tools down by itself yet (stage 6). Until then, turn these off in Settings, Plugins, before the deploy.')
  }
  return lines
}
