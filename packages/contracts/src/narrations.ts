// file: packages/contracts/src/narrations.ts
/**
 * Spoken guides (narrations): help read aloud by a recorded AI voice (web patch 702, API patch 136; the requester,
 * Dec 11, 2026: "a table of this is the speech setting or this is the dialogue package that we're going to have read,
 * and then it's going to be matched up to something in the R2, and then it could be just played ... all in one place").
 *
 * - **The words** of every guide are one file each in `src/narrations/` (its `README.md` says how to add one), listed in
 *   `NARRATIONS`. The screens draw their steps from the same file, so the words exist once.
 * - **The version** (`narrationVersion`) is worked out from the words, the model, the voice and the vibe. Nobody types
 *   it. A changed word gives a new version, so the old recording is no longer used; the screen reads with the
 *   browser's voice until the guide is recorded again.
 * - **The recording** is made by `pnpm narrations:record` (`apps/api/scripts/record-narrations.ts`, run by the
 *   requester with their OpenAI key file): one MP3 a version, with the second each step starts, in R2
 *   `krhomebase-media-dev` at `narrationKey(id, version, 'mp3' | 'json')`.
 * - **The API** answers a guide's recording for its current version (`GET /v1/narrations/{narrationId}` and `.../audio`,
 *   staff) and every guide's state for Firm Settings → Firm IT → Spoken guides (`GET /v1/narrations`, super admin).
 *
 * OpenAI's rules ask that listeners are told the voice is AI-generated: every screen that plays a recording says so.
 */

import { z } from 'zod'
import { AI_KEYS_NARRATION } from './narrations/aiKeys.ts'
import { BILLING_ENTRY_TYPES_NARRATION, BILLING_FLAT_FEES_NARRATION, BILLING_TIME_ENTRY_NARRATION, BILLING_WORKFLOW_NARRATION } from './narrations/billing.ts'

export { AI_KEYS_NARRATION, BILLING_ENTRY_TYPES_NARRATION, BILLING_FLAT_FEES_NARRATION, BILLING_TIME_ENTRY_NARRATION, BILLING_WORKFLOW_NARRATION }

/** One step of a guide: a card on screen and the words read for it. */
export interface NarrationStep {
  /** Stable id within the guide (the screen keys its drawings by it). */
  id: string
  /** The card's title. */
  title: string
  /** The card's words. */
  body: string
  /** The words read aloud. */
  say: string
}

/** One spoken guide: where it is used, how it is voiced, and its steps. */
export interface NarrationScript {
  id: NarrationId
  title: string
  /** Where the guide is shown, in the menu's words. */
  usedIn: string
  /** The OpenAI speech model. */
  model: string
  /** The OpenAI voice (openai.fm lets you hear each). */
  voice: string
  /** How the voice should speak (OpenAI's "instructions"; openai.fm calls it the vibe). */
  vibe: string
  steps: readonly NarrationStep[]
}

/** Every guide's id. A new guide adds its id here and its file to `NARRATIONS`. */
export const NARRATION_IDS = ['ai-keys', 'billing-workflow', 'billing-entry-types', 'billing-flat-fees', 'billing-time-entry'] as const
export const NarrationId = z.enum(NARRATION_IDS).describe('A spoken guide (ai-keys, billing-workflow, billing-entry-types, billing-flat-fees, billing-time-entry).')
export type NarrationId = z.infer<typeof NarrationId>

/** Every spoken guide, in the order Spoken guides lists them. */
export const NARRATIONS: readonly NarrationScript[] = [AI_KEYS_NARRATION, BILLING_WORKFLOW_NARRATION, BILLING_ENTRY_TYPES_NARRATION, BILLING_FLAT_FEES_NARRATION, BILLING_TIME_ENTRY_NARRATION]

/** The guide with this id, or null. */
export function findNarration(id: string): NarrationScript | null {
  return NARRATIONS.find((script) => script.id === id) ?? null
}

/** The R2 bucket key of a recording (`mp3`) or of its facts (`json`). */
export function narrationKey(id: NarrationId, version: string, ext: 'mp3' | 'json'): string {
  return `narrations/${id}/${version}.${ext}`
}

/** The most bytes a recording may have (a three-minute MP3 is about 3 MB). */
export const NARRATION_AUDIO_MAX_BYTES = 12 * 1024 * 1024

/**
 * The guide's version: eight hexadecimal digits (FNV-1a) of its model, voice, vibe and spoken words. The cards' own
 * words (`title`, `body`) are not read aloud, so changing them keeps the recording.
 */
export function narrationVersion(script: Pick<NarrationScript, 'model' | 'voice' | 'vibe' | 'steps'>): string {
  const text = JSON.stringify([script.model, script.voice, script.vibe, script.steps.map((step) => step.say)])
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}

/** How many words a guide reads. */
export function narrationWords(script: Pick<NarrationScript, 'steps'>): number {
  return script.steps.reduce((sum, step) => sum + step.say.split(/\s+/).filter(Boolean).length, 0)
}

export const NarrationVersion = z.string().regex(/^[0-9a-f]{8}$/).describe("A guide's version: eight hexadecimal digits worked out from its words and voice.")

/** The facts stored beside a recording (`narrationKey(..., 'json')`), written by `pnpm narrations:record`. */
export const NarrationRecording = z.object({
  narrationId: NarrationId,
  version: NarrationVersion,
  model: z.string().describe('The OpenAI speech model that read it.'),
  voice: z.string().describe('The OpenAI voice that read it.'),
  seconds: z.number().positive().describe('The length of the recording, in seconds.'),
  starts: z.array(z.number().min(0)).min(1).describe('The second each step starts at, in step order.'),
  bytes: z.number().int().positive().max(NARRATION_AUDIO_MAX_BYTES).describe('The size of the MP3 file.'),
  recordedAt: z.string().describe('When it was recorded (ISO time).'),
})
export type NarrationRecording = z.infer<typeof NarrationRecording>

export const NarrationParams = z.object({ narrationId: NarrationId })
export type NarrationParams = z.infer<typeof NarrationParams>

export const NarrationAudioQuery = z.object({ version: NarrationVersion })
export type NarrationAudioQuery = z.infer<typeof NarrationAudioQuery>

/** One guide's recording for its current version (`GET /v1/narrations/{narrationId}`). */
export const NarrationData = z.object({
  narrationId: NarrationId,
  version: NarrationVersion.describe('The current version of its words and voice.'),
  recording: NarrationRecording.nullable().describe('The recording of this version, or null while it is not recorded.'),
})
export type NarrationData = z.infer<typeof NarrationData>

export const NARRATION_STATES = ['current', 'outdated', 'missing'] as const

/** One guide on Spoken guides (`GET /v1/narrations`). */
export const NarrationSummary = z.object({
  narrationId: NarrationId,
  title: z.string().describe("The guide's title."),
  usedIn: z.string().describe('Where it is shown.'),
  model: z.string().describe('The OpenAI speech model.'),
  voice: z.string().describe('The OpenAI voice.'),
  steps: z.number().int().min(1).describe('How many steps it has.'),
  words: z.number().int().min(0).describe('How many words it reads.'),
  version: NarrationVersion.describe('The current version.'),
  state: z.enum(NARRATION_STATES).describe('current: recorded; outdated: an older version is recorded (words or voice changed); missing: never recorded.'),
  recording: NarrationRecording.nullable().describe('The recording of the current version, or null.'),
  lastRecordedAt: z.string().nullable().describe('When any version was last recorded (ISO time), or null.'),
})
export type NarrationSummary = z.infer<typeof NarrationSummary>

export const NarrationListData = z.object({
  narrations: z.array(NarrationSummary).describe('Every spoken guide.'),
})
export type NarrationListData = z.infer<typeof NarrationListData>

/** The command that records every guide not recorded yet (shown on Spoken guides). */
export const NARRATION_RECORD_COMMAND = 'pnpm narrations:record'
