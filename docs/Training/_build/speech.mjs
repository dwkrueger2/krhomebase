// file: docs/Training/_build/speech.mjs
/**
 * The recorded voice of the training slides. Each text is recorded once and kept in `dist/training-audio/<voice>/`
 * (git-ignored), named by its words and voice, so only changed words are recorded again.
 *
 * Two voices:
 *  - `firm`: the voice of the spoken guides in KR Homebase (OpenAI, `packages/contracts/src/narrations/billing.ts`).
 *    Recorded only with `--voice firm`, which the requester runs: it sends the words to OpenAI and costs a little.
 *  - `windows`: a voice installed in Windows. Free, and nothing leaves the computer.
 *
 * The OpenAI key is read from the file named by --key-file, else KR_OPENAI_TTS_KEY_FILE (the shell, else that one line of the root
 * `.env`), as `apps/api/scripts/record-narrations.ts` does. It is sent only to api.openai.com and never printed.
 *
 * Needs `ffmpeg` and `ffprobe` on the path.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, '..', '..', '..')
const CACHE = join(REPO, 'dist', 'training-audio')
const FIRM = {
  model: 'gpt-4o-mini-tts',
  voice: 'coral',
  vibe: 'Warm, friendly and unhurried, like an experienced colleague teaching a new team member. Clear and plain, not salesy. A short natural pause after each sentence, and a slightly longer one after a question.',
}
const WINDOWS_VOICE = 'Microsoft Zira Desktop'

/* ------------------------------------------------------------------ From written words to spoken words */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** Written words of a test as they should be read aloud. Narration lines are written to be spoken and need less of it. */
export function spoken(text) {
  return text
    .replace(/\*\*|`/g, '')
    .replace(/\[([^\]]+)\]/g, '$1, as a tag,')
    .replace(/@@/g, 'two at signs').replace(/##/g, 'two number signs').replace(/\$\$/g, 'two dollar signs').replace(/%%/g, 'two percent signs')
    .replace(/\+\+/g, 'two plus signs').replace(/\+ Work/g, 'plus Work')
    .replace(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/g, (_, month, day, year) => `${MONTHS[month - 1]} ${Number(day)}${year ? `, ${year}` : ''}`)
    .replace(/\b(\d{1,2})(?: ?)pm\b/g, '$1 P M').replace(/:00 P M/g, ' P M').replace(/(\d+):00 pm\b/g, '$1 P M')
    .replace(/\b8a or 8p\b/g, 'eight A, or eight P').replace(/type 8:00 and\b/g, "type eight o'clock and")
    .replace(/\b304\.0\b/g, '3 0 4 dot zero').replace(/(^|[\s(])\.0\b/g, '$1dot zero').replace(/(^|[\s(])\.1\b/g, '$1dot one')
    .replace(/(\d) h\b/g, '$1 hours')
    .replace(/\bw\//g, 'with').replace(/\bWIP\b/g, 'W I P').replace(/\bKR Homebase\b/g, 'K R Homebase').replace(/\bPTO\b/g, 'P T O')
    .replace(/\bFFS\b/g, 'F F S').replace(/\bOH\b/g, 'O H').replace(/\bRH\b/g, 'R H').replace(/\bEP\b/g, 'E P').replace(/\bP(\d)\b/g, 'P $1')
    .replace(/ - /g, ', ').replace(/ \/ /g, ' or ').replace(/"/g, '')
    .replace(/\s+/g, ' ').trim()
}

/* ------------------------------------------------------------------ Recording */

const run = (tool, args) => execFileSync(tool, args, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 }).toString()

function place(voice, text) {
  const name = voice === 'firm' ? [FIRM.model, FIRM.voice, FIRM.vibe] : [WINDOWS_VOICE]
  return join(CACHE, voice, `${createHash('sha256').update([...name, text].join('\n')).digest('hex').slice(0, 20)}.mp3`)
}

/** One level and one format for every recording: small files, all equally loud. */
function finish(from, to) {
  run('ffmpeg', ['-y', '-v', 'error', '-i', from, '-af', 'loudnorm=I=-17:TP=-2:LRA=11', '-ac', '1', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '32k', '-map_metadata', '-1', to])
}

function recordWithWindows(texts) {
  const folder = join(CACHE, 'windows')
  mkdirSync(folder, { recursive: true })
  const items = texts.map((text) => ({ text, file: place('windows', text).replace(/mp3$/, 'wav') }))
  const list = join(folder, 'list.json')
  writeFileSync(list, JSON.stringify(items))
  run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(HERE, 'windows-voice.ps1'), '-List', list, '-Voice', WINDOWS_VOICE])
  for (const item of items) {
    finish(item.file, item.file.replace(/wav$/, 'mp3'))
    rmSync(item.file)
  }
  rmSync(list)
}

function openAiKey() {
  let file = process.env.KR_OPENAI_TTS_KEY_FILE
  const env = join(REPO, '.env')
  if (!file && existsSync(env)) file = /^\s*KR_OPENAI_TTS_KEY_FILE\s*=\s*(.*)$/m.exec(readFileSync(env, 'utf8'))?.[1].trim().replace(/^["']|["']$/g, '')
  if (!file) throw new Error('No OpenAI key file is named. Name it with --key-file <path>, or KR_OPENAI_TTS_KEY_FILE in the root .env.')
  if (!existsSync(file)) throw new Error('The OpenAI key file was not found.')
  const key = readFileSync(file, 'utf8').trim()
  if (!/^sk-[A-Za-z0-9_-]{20,}$/.test(key)) throw new Error('The OpenAI key file does not hold one key starting with "sk-".')
  return key
}

async function recordWithFirmVoice(texts) {
  const key = openAiKey()
  mkdirSync(join(CACHE, 'firm'), { recursive: true })
  let done = 0
  const waiting = [...texts]
  const worker = async () => {
    for (let text = waiting.shift(); text; text = waiting.shift()) {
      const reply = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: FIRM.model, voice: FIRM.voice, input: text, instructions: FIRM.vibe, response_format: 'mp3' }),
      })
      if (!reply.ok) throw new Error(`OpenAI answered ${reply.status}: ${(await reply.text()).slice(0, 300)}`)
      const to = place('firm', text)
      const raw = to.replace(/mp3$/, 'raw.mp3')
      writeFileSync(raw, new Uint8Array(await reply.arrayBuffer()))
      finish(raw, to)
      rmSync(raw)
      done += 1
      if (done % 10 === 0 || done === texts.length) console.log(`  recorded ${done} of ${texts.length}`)
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()])
}

/**
 * The recordings of a module's texts, all in one voice: Map of text -> { file, seconds }.
 * `wanted` is `firm`, `windows` or `auto` (the firm's voice when every text already has it, else the Windows voice).
 */
export async function recordings(texts, wanted) {
  const unique = [...new Set(texts)]
  const missing = (voice) => unique.filter((text) => !existsSync(place(voice, text)))
  const voice = wanted === 'auto' ? (missing('firm').length ? 'windows' : 'firm') : wanted
  const waiting = missing(voice)
  if (waiting.length) await (voice === 'firm' ? recordWithFirmVoice(waiting) : recordWithWindows(waiting))
  const found = new Map()
  for (const text of unique) {
    const file = place(voice, text)
    const seconds = Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]))
    if (!(seconds > 0)) throw new Error(`The recording of "${text.slice(0, 40)}..." is empty`)
    found.set(text, { file, seconds })
  }
  return { voice, found }
}
