// file: apps/api/scripts/check-dependents.ts
/**
 * `pnpm deploy:check-dependents` (repository patch 178): which Workers built from the API or the tool kit
 * (`IT_DEPENDENTS`) are behind this folder, and the command that deploys each. Run by `scripts/Deploy-Krhomebase.ps1`
 * after the API goes live, and on its own at any time. Reads each Worker's public health route and this folder's git
 * history; writes nothing and calls no Cloudflare API. Rules: `dependents.ts`.
 *
 * Exit code: 0 all current, 10 something to deploy, 20 not sure, anything else the check failed.
 */

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { IT_DEPENDENTS, IT_WORKERS } from '@krhomebase/contracts'
import { plainText } from './deployToolCheck.ts'
import { dependentsExitCode, dependentsReport, judgeDependent, type ChangedSince, type DependentHealth } from './dependents.ts'

const apiRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = join(apiRoot, '..', '..')
const git = (...args: string[]) => execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] })
const versionOf = (file: string) => JSON.parse(readFileSync(join(repoRoot, file), 'utf8')) as { version: string; patchNum: string }

/** Reads a health route: https only, no redirect, 16 KB at most, two tries. */
async function readHealth(address: string | null): Promise<DependentHealth> {
  if (!address) return { state: 'none' }
  if (!address.startsWith('https://')) return { state: 'unreadable', why: 'its address is not https' }
  let why = ''
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const response = await fetch(address, { headers: { accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(10_000) })
      if (!response.ok) {
        why = `HTTP ${response.status}`
        continue
      }
      const bytes = new Uint8Array(await response.arrayBuffer())
      if (bytes.length > 16_384) return { state: 'unreadable', why: 'its answer is larger than 16 KB' }
      return { state: 'read', body: JSON.parse(new TextDecoder().decode(bytes)) }
    } catch (error) {
      why = plainText(error instanceof Error ? error.message : String(error))
    }
  }
  return { state: 'unreadable', why }
}

/** The files of `watch` changed (committed or not) since the oldest commit whose API track is patch `patchNum`. */
function changedSince(patchNum: string, watch: readonly string[]): ChangedSince {
  try {
    const first = git('log', '--reverse', '--format=%h', '-G', `"patchNum": "${patchNum}"`, '--', 'apps/api/package.json').split('\n')[0]?.trim()
    if (!first) return { state: 'unknown', why: `no commit in this folder made API patch ${patchNum}` }
    const files = git('diff', '--name-only', first, '--', ...watch).split('\n').map((line) => line.trim()).filter(Boolean)
    return { state: 'known', files }
  } catch (error) {
    return { state: 'unknown', why: plainText(error instanceof Error ? error.message : String(error)) }
  }
}

async function main(): Promise<number> {
  const api = versionOf('apps/api/package.json')
  const toolKit = versionOf('packages/tool-sdk/package.json').version
  const answers = []
  for (const dependent of IT_DEPENDENTS) {
    const worker = IT_WORKERS.find((entry) => entry.name === dependent.worker)
    // The IT Overview reaches the GPT Worker through a binding; only public health routes are read here.
    const address = worker?.versionSource === 'health-route' ? worker.healthUrl : null
    answers.push(judgeDependent({ dependent, health: await readHealth(address), api, toolKit, changedSince }))
  }
  for (const line of dependentsReport(answers, `API ${api.version} p${api.patchNum}, tool kit ${toolKit}`)) console.log(line)
  return dependentsExitCode(answers)
}

try {
  // Not process.exit: on Windows that can end the process before a connection is closed.
  process.exitCode = await main()
} catch (error) {
  console.error(`The check failed: ${plainText(error instanceof Error ? error.message : String(error))}`)
  process.exitCode = 1
}
