// file: apps/api/scripts/check-active-sessions.ts
/**
 * Says who is signed in to KR Homebase now (the requester, Dec 4, 2026; repository patch 117).
 * `scripts/Deploy-Krhomebase.ps1` runs it before a warn deploy (`pnpm deploy:hotDelay3`): with nobody signed in the
 * deploy goes live at once, without the countdown. The rules are in `activeSessions.ts`.
 *
 *   pnpm exec tsx scripts/check-active-sessions.ts [--me you@firm.com[,other@firm.com]]
 *
 * `--me` (or the environment variable KR_DEPLOY_ME) leaves the deploying person's own sign-in out of the count.
 * Reads only: one SELECT on the live `krhomebase` (`kr_session`, `user`, `individual`, `user_preference`), never a token.
 * Ends with 0 (nobody), 10 (someone is signed in) or 20 (the sessions could not be read).
 *
 * `--list` (root script `pnpm list:signins`, repository patch 156; the requester, Dec 10, 2026: "give me a pnpm
 * command list:signins"): only lists who is signed in, under the heading "== Who is signed in ==". KR_DEPLOY_ME is not
 * used (only `--me`), so nobody is left out, and it ends with 0, or 1 when the sessions could not be read.
 */

import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SESSION_EXIT_CODES, activeSessionsSql, signedInPeople, signedInReport, type SessionRow } from './activeSessions.ts'

const apiRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const CONFIG = 'kr-api-wrangler.jsonc'

/** Runs wrangler without a command shell (no quoting to go wrong) and returns its JSON answer. */
function wranglerJson<T>(...args: string[]): T {
  const bin = join(dirname(createRequire(join(apiRoot, 'package.json')).resolve('wrangler/package.json')), 'bin', 'wrangler.js')
  const out = execFileSync(process.execPath, [bin, ...args, '--config', CONFIG, '--json'], { cwd: apiRoot, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] })
  return JSON.parse(out.slice(out.search(/[[{]/))) as T
}

/** The emails of `--me a,b` and, unless only listing, KR_DEPLOY_ME. */
function ignoredEmails(argv: readonly string[], listing: boolean): string[] {
  const index = argv.indexOf('--me')
  const given = index >= 0 ? (argv[index + 1] ?? '') : ''
  return [given, listing ? '' : (process.env.KR_DEPLOY_ME ?? '')].flatMap((text) => text.split(',')).map((email) => email.trim()).filter(Boolean)
}

function main(): number {
  const now = new Date()
  const argv = process.argv.slice(2)
  const listing = argv.includes('--list')
  const ignored = ignoredEmails(argv, listing)
  if (listing) console.log('== Who is signed in ==')
  let rows: SessionRow[]
  try {
    const answer = wranglerJson<Array<{ results?: SessionRow[] }>>('d1', 'execute', 'krhomebase', '--remote', '--command', activeSessionsSql(now))
    rows = answer[0]?.results ?? []
  } catch (error) {
    console.log(`Could not read who is signed in: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`)
    return listing ? 1 : SESSION_EXIT_CODES.unsure
  }
  const people = signedInPeople(rows, now, ignored)
  for (const line of signedInReport(people, ignored)) console.log(line)
  if (listing) return 0
  return people.length ? SESSION_EXIT_CODES.someone : SESSION_EXIT_CODES.nobody
}

process.exit(main())
