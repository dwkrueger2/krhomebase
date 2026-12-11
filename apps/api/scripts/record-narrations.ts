// file: apps/api/scripts/record-narrations.ts
/**
 * `pnpm narrations:record`: records the spoken guides with OpenAI's speech model and stores them in R2 (API patch
 * 136, web patch 702; the requester, Dec 11, 2026: a separate routine, so the voices are not built "every single time
 * something changes"). The requester runs it; it is never run by a deploy or a build.
 *
 * For each guide in `NARRATIONS` (`packages/contracts/src/narrations/`) whose current version is not recorded:
 *   1. asks OpenAI (`POST /v1/audio/speech`) to read each step, with the guide's model, voice and vibe;
 *   2. joins the steps into one MP3 and notes the second each starts (`narrationAudio.ts`);
 *   3. writes `<version>.mp3` and `<version>.json` to `dist/narrations/<id>/` (git-ignored);
 *   4. uploads both to R2 `krhomebase-media-dev` at `narrations/<id>/` with wrangler (`--remote`), the MP3 first,
 *      so the API never finds the facts file without its sound.
 *
 * Options: `--only <id>` one guide; `--force` record again even when current; `--no-upload` write the files and
 * print the upload commands instead; `--key-file <path>` the OpenAI key file.
 *
 * The key: the file named by `--key-file`, else by `KR_OPENAI_TTS_KEY_FILE` (the shell, else the root `.env`). The
 * file holds the key alone. It is read here and sent only to api.openai.com; it is never printed, logged or stored.
 * Without one the script stops before calling anyone. Each guide costs a few cents.
 */

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NARRATIONS, narrationKey, narrationVersion, type NarrationRecording, type NarrationScript } from '@krhomebase/contracts'
import { joinMp3 } from './narrationAudio.ts'

const apiRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = join(apiRoot, '..', '..')
const BUCKET = 'krhomebase-media-dev'
const CONFIG = 'kr-api-wrangler.jsonc'
const SPEECH_URL = 'https://api.openai.com/v1/audio/speech'

const args = process.argv.slice(2)
const flag = (name: string) => args.includes(name)
const option = (name: string) => {
  const at = args.indexOf(name)
  return at >= 0 ? (args[at + 1] ?? null) : null
}

/** The value of one name in the root `.env` (only that line is read), or null. */
function fromRootEnv(name: string): string | null {
  const file = join(repoRoot, '.env')
  if (!existsSync(file)) return null
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(new RegExp(`^\\s*${name}\\s*=\\s*(.*)\\s*$`))
    if (match) return match[1]!.replace(/^["']|["']$/g, '').trim() || null
  }
  return null
}

/** The OpenAI key, read from its file. Stops the script with a plain sentence when it cannot. */
function readKey(): string {
  const path = option('--key-file') ?? process.env.KR_OPENAI_TTS_KEY_FILE ?? fromRootEnv('KR_OPENAI_TTS_KEY_FILE')
  if (!path) stop('No OpenAI key file. Name it with --key-file <path>, or KR_OPENAI_TTS_KEY_FILE in the root .env.')
  if (!existsSync(path)) stop('The OpenAI key file named was not found.')
  const key = readFileSync(path, 'utf8').trim()
  if (!/^sk-[A-Za-z0-9_-]{20,}$/.test(key)) stop('The OpenAI key file does not hold one key starting with "sk-".')
  return key
}

function stop(message: string): never {
  console.error(`[NARRATIONS_RECORD:66] ${message}`)
  process.exit(1)
}

/** True when this version's facts file is already in R2 (read with wrangler; a failed read counts as not there). */
function recordedInR2(script: NarrationScript, version: string): boolean {
  const folder = join(repoRoot, 'dist', 'narrations', script.id)
  mkdirSync(folder, { recursive: true })
  const out = join(folder, `${version}.check.json`)
  try {
    wrangler('r2', 'object', 'get', `${BUCKET}/${narrationKey(script.id, version, 'json')}`, '--file', out, '--remote')
    return existsSync(out)
  } catch {
    return false
  }
}

/** Runs wrangler without a command shell; its output is shown only when it fails. */
function wrangler(...wranglerArgs: string[]): void {
  const bin = join(dirname(createRequire(join(apiRoot, 'package.json')).resolve('wrangler/package.json')), 'bin', 'wrangler.js')
  execFileSync(process.execPath, [bin, ...wranglerArgs, '--config', CONFIG], { cwd: apiRoot, stdio: ['ignore', 'pipe', 'pipe'] })
}

/** One step read aloud by OpenAI, as MP3 bytes. */
async function speak(key: string, script: NarrationScript, text: string): Promise<Uint8Array> {
  const reply = await fetch(SPEECH_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: script.model, voice: script.voice, input: text, instructions: script.vibe, response_format: 'mp3' }),
  })
  if (!reply.ok) {
    // OpenAI's error words never hold the key; only the first part is shown.
    const words = (await reply.text()).slice(0, 300)
    throw new Error(`OpenAI answered ${reply.status}: ${words}`)
  }
  return new Uint8Array(await reply.arrayBuffer())
}

async function record(key: string, script: NarrationScript, version: string, upload: boolean): Promise<void> {
  const parts: Uint8Array[] = []
  for (const [index, step] of script.steps.entries()) {
    console.log(`[NARRATIONS_RECORD:107] ${script.id} step ${index + 1} of ${script.steps.length}: ${step.title}`)
    parts.push(await speak(key, script, step.say))
  }
  const joined = joinMp3(parts)
  const facts: NarrationRecording = {
    narrationId: script.id,
    version,
    model: script.model,
    voice: script.voice,
    seconds: joined.seconds,
    starts: joined.starts,
    bytes: joined.bytes.byteLength,
    recordedAt: new Date().toISOString(),
  }
  const folder = join(repoRoot, 'dist', 'narrations', script.id)
  mkdirSync(folder, { recursive: true })
  const mp3 = join(folder, `${version}.mp3`)
  const json = join(folder, `${version}.json`)
  writeFileSync(mp3, joined.bytes)
  writeFileSync(json, `${JSON.stringify(facts, null, 2)}\n`)
  console.log(`[NARRATIONS_RECORD:126] ${script.id} ${version}: ${facts.seconds} seconds, ${Math.round(facts.bytes / 1024)} KB, steps start at ${facts.starts.join(', ')}`)
  console.log(`  ${mp3}`)

  const puts = [
    ['r2', 'object', 'put', `${BUCKET}/${narrationKey(script.id, version, 'mp3')}`, '--file', mp3, '--content-type', 'audio/mpeg', '--remote'],
    ['r2', 'object', 'put', `${BUCKET}/${narrationKey(script.id, version, 'json')}`, '--file', json, '--content-type', 'application/json', '--remote'],
  ]
  if (!upload) {
    console.log('  Not uploaded (--no-upload). To upload, from apps/api:')
    for (const put of puts) console.log(`  pnpm exec wrangler ${put.map((part) => (part.includes(' ') ? `"${part}"` : part)).join(' ')} --config ${CONFIG}`)
    return
  }
  for (const put of puts) wrangler(...put)
  console.log(`[NARRATIONS_RECORD:139] ${script.id} uploaded to ${BUCKET}/narrations/${script.id}/`)
}

async function main(): Promise<void> {
  const only = option('--only')
  const scripts = NARRATIONS.filter((script) => !only || script.id === only)
  if (scripts.length === 0) stop(`No spoken guide is named "${only}". Guides: ${NARRATIONS.map((script) => script.id).join(', ')}.`)
  const upload = !flag('--no-upload')
  const waiting = scripts.filter((script) => flag('--force') || !upload || !recordedInR2(script, narrationVersion(script)))
  for (const script of scripts) {
    if (!waiting.includes(script)) console.log(`[NARRATIONS_RECORD:149] ${script.id} ${narrationVersion(script)} is already recorded. (--force records it again.)`)
  }
  if (waiting.length === 0) return
  const key = readKey()
  for (const script of waiting) await record(key, script, narrationVersion(script), upload)
}

main().catch((error: unknown) => stop(error instanceof Error ? error.message : String(error)))
