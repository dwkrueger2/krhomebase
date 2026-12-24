// file: apps/api/scripts/check-tools-before-deploy.ts
/**
 * Says which outside tools a deploy would stop (`pnpm deploy:check-tools`; API patch 98, stage 4 of the tool
 * compatibility plan). `scripts/Deploy-Krhomebase.ps1` runs it before it uploads the API. The rules are in
 * `deployToolCheck.ts`.
 *
 * Reads only: the live API's version list (wrangler), its record of calls in git, the live database's migration log,
 * table definitions, tool registrations and recorded tool calls (one SELECT each, no client data), and each active
 * tool's public `/tool-calls.json`. Writes nothing.
 *
 * Ends with 0 (safe), 10 (tools would stop), 20 (not sure) or another number (the check itself failed).
 */

import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EXIT_CODES, callOfRequest, judgeTools, liveCommit, plainText, readToolHealth, readToolList, reportLines, tryMigrations, verdictOf, waitingMigrations, type RegisteredTool, type SchemaObject, type ToolHealthRead, type ToolList, type WorkerVersion } from './deployToolCheck.ts'
import { committedToolCalls, currentToolCalls } from './toolCallRecord.ts'
import { toolCallsText, type ToolCalls } from './toolCallShapes.ts'

const apiRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const migrationFolder = join(apiRoot, '..', '..', 'docs', 'Schema_9.0', 'migrations')
const CONFIG = 'kr-api-wrangler.jsonc'
/** A tool's list is a few KB; a longer answer is not a list. */
const LIST_LIMIT = 64 * 1024

/** Runs wrangler without a command shell (no quoting to go wrong) and returns its JSON answer. */
function wranglerJson<T>(...args: string[]): T {
  const bin = join(dirname(createRequire(join(apiRoot, 'package.json')).resolve('wrangler/package.json')), 'bin', 'wrangler.js')
  const out = execFileSync(process.execPath, [bin, ...args, '--config', CONFIG, '--json'], { cwd: apiRoot, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] })
  return JSON.parse(out.slice(out.search(/[[{]/))) as T
}

const git = (...args: string[]) => execFileSync('git', args, { cwd: apiRoot, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] })

/** Reads a tool's public list. Only over https, without following a redirect to another place. */
async function fetchList(origin: string): Promise<ToolList> {
  let address: URL
  try {
    address = new URL('/tool-calls.json', origin)
  } catch {
    return { state: 'unreadable', why: 'its address is not valid' }
  }
  if (address.protocol !== 'https:') return { state: 'unreadable', why: 'its address is not https' }
  let why = ''
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const response = await fetch(address, { headers: { accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(10_000) })
      if (response.status === 404) return { state: 'none' }
      if (!response.ok) {
        why = `HTTP ${response.status}`
        continue
      }
      const bytes = new Uint8Array(await response.arrayBuffer())
      return bytes.length > LIST_LIMIT ? { state: 'none' } : readToolList(new TextDecoder().decode(bytes))
    } catch (error) {
      why = plainText(error instanceof Error ? error.message : String(error))
    }
  }
  return { state: 'unreadable', why }
}

/** Reads a tool's health answer (API patch 149: the kit it was built with). Only over https, no redirect, 4096 bytes. */
async function fetchHealth(origin: string): Promise<ToolHealthRead> {
  let address: URL
  try {
    address = new URL('/health-check', origin)
  } catch {
    return { state: 'unreadable', why: 'its address is not valid' }
  }
  if (address.protocol !== 'https:') return { state: 'unreadable', why: 'its address is not https' }
  let why = ''
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const response = await fetch(address, { headers: { accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(10_000) })
      if (!response.ok) {
        why = `HTTP ${response.status}`
        continue
      }
      const bytes = new Uint8Array(await response.arrayBuffer())
      return bytes.length > 4096 ? { state: 'read', toolKit: null } : readToolHealth(new TextDecoder().decode(bytes))
    } catch (error) {
      why = plainText(error instanceof Error ? error.message : String(error))
    }
  }
  return { state: 'unreadable', why }
}

/** The whole check. Returns the exit code. */
async function main(): Promise<number> {
  const problems: string[] = []

  // The API about to be deployed: the code in this folder, which must match its committed record.
  const next = currentToolCalls()
  const recorded = committedToolCalls()
  if (!recorded || toolCallsText(recorded) !== toolCallsText(next)) problems.push('apps/api/openapi/tool-calls.json does not match the code in this folder. Run pnpm openapi, then pnpm tool-calls.')
  const nextCommit = git('log', '-1', '--format=%h').trim()

  // The live API: its version, its commit, and that commit's record.
  const deployment = wranglerJson<{ versions?: { version_id: string; percentage: number }[] }>('deployments', 'status')
  const liveId = deployment.versions?.find((version) => version.percentage === 100)?.version_id
  let live: ToolCalls | null = null
  let liveHash: string | null = null
  if (!liveId) problems.push('Cloudflare does not say that one API version serves every request.')
  else {
    const found = liveCommit(wranglerJson<WorkerVersion[]>('versions', 'list'), liveId)
    if ('problem' in found) problems.push(`What is live could not be compared: ${found.problem}.`)
    else {
      liveHash = found.commit
      try {
        live = JSON.parse(git('show', `${found.commit}:apps/api/openapi/tool-calls.json`)) as ToolCalls
      } catch {
        problems.push(`The live API's commit ${found.commit} is not in this folder's git history, or has no record of calls. Fetch or pull first.`)
      }
    }
  }

  // The live database: structure and the tools, no client data.
  const [log, schema, tools, requests] = wranglerJson<{ results: Record<string, any>[] }[]>(
    'd1', 'execute', 'krhomebase', '--remote', '--command',
    [
      'SELECT id, file_name FROM kr_schema_migration;',
      'SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL;',
      'SELECT id, label, origin, status, local_only, sandbox_only FROM workspace_tool ORDER BY menu_order, label;',
      "SELECT DISTINCT tool_id, method, path FROM workspace_tool_audit WHERE method IN ('GET', 'POST', 'PUT', 'PATCH', 'DELETE') AND path NOT LIKE '/v1/tools/registrations/%';",
    ].join(' '),
  ).map((answer) => answer.results)
  if (!log || !schema || !tools || !requests) throw new Error('The database did not answer every question.')

  const waiting = waitingMigrations(readdirSync(migrationFolder), log as { id: string; file_name: string }[])
  const liveObjects = (schema as unknown as SchemaObject[]).filter((object) => !/^(_cf_|sqlite_)/.test(object.name))
  const tried = waiting.length ? tryMigrations(liveObjects, waiting.map((file) => ({ file, sql: readFileSync(join(migrationFolder, file), 'utf8') }))) : { findings: [], problems: [] }
  problems.push(...tried.problems)

  // The tools that are on.
  const keys = [...new Set([...Object.keys(live?.calls ?? {}), ...Object.keys(next.calls)])]
  const skipped: string[] = []
  const registered: RegisteredTool[] = []
  for (const tool of tools) {
    const label = plainText(String(tool.label))
    if (tool.status !== 'active') skipped.push(`${label} (turned off)`)
    else if (tool.local_only) skipped.push(`${label} (runs on a developer's computer; that developer keeps it up to date)`)
    else if (tool.sandbox_only) skipped.push(`${label} (sandbox only: it does not use the live API)`)
    else {
      const used = requests.filter((row) => row.tool_id === tool.id).map((row) => callOfRequest(keys, row.method, row.path)).filter((call) => call !== null)
      registered.push({ label, list: await fetchList(String(tool.origin)), used: [...new Set(used)].sort(), health: await fetchHealth(String(tool.origin)) })
    }
  }

  // Without the live record, the numbers cannot be compared; the migrations still can.
  const currentKit = (JSON.parse(readFileSync(join(apiRoot, '..', '..', 'packages', 'tool-sdk', 'package.json'), 'utf8')) as { version: string }).version
  const answers = judgeTools({ live: live ?? next, next, tools: registered, tables: tried.findings, currentKit })
  for (const line of reportLines({ liveCommit: liveHash, nextCommit, answers, problems, skipped, waiting })) console.log(line)
  return EXIT_CODES[verdictOf(answers, problems)]
}

try {
  // Not process.exit: on Windows that can end the process before a tool's connection is closed.
  process.exitCode = await main()
} catch (error) {
  const said = error as { stderr?: string; stdout?: string; message?: string }
  console.error(`[CHECK_TOOLS:136] The check itself failed: ${plainText(said.message ?? String(error))}\n${String(said.stderr || said.stdout || '').slice(-600)}`)
  process.exitCode = 1
}
