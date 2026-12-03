#!/usr/bin/env node
// file: packages/tool-sdk/bin/krh-tool-calls.mjs
/**
 * Compares the calls a tool uses with a release of the kit (kit 1.4.0). Runs on your computer (Node 20 or later).
 *
 *   pnpm exec krh-tool-calls public/tool-calls.json
 *   pnpm exec krh-tool-calls https://my-tool.example.com/tool-calls.json
 *   pnpm exec krh-tool-calls public/tool-calls.json --against ../krhomebase-sdk-1.5.0/api-reference/tool-calls.json
 *
 * Without --against it compares with the kit that is installed. It only reads. Ends with 0 when every call is up to
 * date, 1 when something must be fixed, 2 when it could not compare.
 */

import { readFileSync } from 'node:fs'
import { compareToolCallList } from '../dist/calls.js'

const USAGE = 'Use: krh-tool-calls <your tool-calls.json: a file or an https address> [--against <a release\'s api-reference/tool-calls.json>]'

/** Reads JSON from a file or an address. */
async function readJson(place) {
  if (!/^https?:\/\//.test(String(place))) return JSON.parse(readFileSync(place, 'utf8').replace(/^\uFEFF/, ''))
  const response = await fetch(place, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(10_000) })
  if (!response.ok) throw new Error(`answered HTTP ${response.status}`)
  return response.json()
}

/** Reads one of the two documents, or ends with 2 and a plain sentence. */
async function read(place, what, check) {
  try {
    const value = await readJson(place)
    if (!value || typeof value !== 'object' || Array.isArray(value) || !check(value)) throw new Error('it does not have the right shape')
    return value
  } catch (error) {
    console.error(`Could not read ${what} (${place}): ${error instanceof Error ? error.message : error}`)
    process.exit(2)
  }
}

const args = process.argv.slice(2)
const at = args.indexOf('--against')
const against = at === -1 ? null : args[at + 1]
const rest = at === -1 ? args : [...args.slice(0, at), ...args.slice(at + 2)]
if (rest.length !== 1 || rest[0].startsWith('-') || (at !== -1 && !against)) {
  console.error(USAGE)
  process.exit(2)
}

const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const mine = await read(rest[0], 'your list', (value) => isRecord(value.calls) && Object.values(value.calls).every((number) => Number.isInteger(number) && number >= 1))
const release = await read(against ?? new URL('../tool-calls.json', import.meta.url), 'the release\'s list', (value) => typeof value.kit === 'string' && isRecord(value.calls) && Object.values(value.calls).every((call) => Number.isInteger(call?.number)) && Array.isArray(value.changes))

const answers = compareToolCallList(mine.calls, release)
const wrong = answers.filter((answer) => answer.state !== 'same')
console.log(`Your tool: ${answers.length} call(s), built with kit ${mine.kit ?? 'not given'}. Compared with kit ${release.kit}.`)
for (const answer of wrong) {
  if (answer.state === 'changed') console.log(`\nFIX     ${answer.call}: your number ${answer.listed}, now ${answer.current}`)
  if (answer.state === 'closed') console.log(`\nCLOSED  ${answer.call}: no longer open to tools`)
  if (answer.state === 'unknown') console.log(`\nUNKNOWN ${answer.call}: kit ${release.kit} has no such call. Check the name, or use a newer kit.`)
  if (answer.state === 'older-kit') console.log(`\nOLDER   ${answer.call}: your number ${answer.listed} is newer than kit ${release.kit} (${answer.current}). Use a newer kit.`)
  for (const what of answer.what) console.log(`        - ${what}`)
}
console.log(wrong.length ? `\n${wrong.length} of ${answers.length} call(s) need attention.` : 'Every call is up to date.')
// Not process.exit: on Windows that can end the process before the address's connection is closed.
process.exitCode = wrong.length ? 1 : 0
