// file: apps/api/src/features/narrations/rules.ts
/**
 * Spoken guides (narrations; API patch 136, web patch 702; the requester, Dec 11, 2026): which recording belongs to a
 * guide's current words, read from R2 `krhomebase-media-dev` (binding `DOCUMENTS`).
 *
 * A recording is two objects, written by `pnpm narrations:record` (`scripts/record-narrations.ts`):
 * `narrations/<id>/<version>.mp3` and `narrations/<id>/<version>.json` (`NarrationRecording`). The version is
 * worked out from the guide's words in `@krhomebase/contracts` (`narrationVersion`), so a recording of older words is
 * never served: the screen reads with the browser's voice until the guide is recorded again.
 *
 * Nothing here writes. A facts file that does not parse, or names another guide or version, counts as not recorded.
 */

import {
  NARRATIONS,
  NarrationRecording,
  narrationKey,
  narrationVersion,
  narrationWords,
  type NarrationData,
  type NarrationId,
  type NarrationScript,
  type NarrationSummary,
} from '@krhomebase/contracts'

/** The bucket calls used (a subset of `R2Bucket`, so a test can pass a stand-in). */
export interface NarrationBucket {
  get(key: string): Promise<{ text(): Promise<string>; body: ReadableStream; size: number } | null>
  list(options: { prefix: string; limit?: number }): Promise<{ objects: { key: string; uploaded: Date }[] }>
}

/** The recording stored for this version of a guide, or null. Throws only when the bucket cannot be read. */
export async function readRecording(bucket: NarrationBucket, id: NarrationId, version: string): Promise<NarrationRecording | null> {
  const object = await bucket.get(narrationKey(id, version, 'json'))
  if (!object) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(await object.text())
  } catch {
    return null
  }
  const recording = NarrationRecording.safeParse(parsed)
  if (!recording.success || recording.data.narrationId !== id || recording.data.version !== version) return null
  return recording.data
}

/** One guide's current version and its recording (`GET /v1/narrations/{narrationId}`). */
export async function narrationData(bucket: NarrationBucket, script: NarrationScript): Promise<NarrationData> {
  const version = narrationVersion(script)
  return { narrationId: script.id, version, recording: await readRecording(bucket, script.id, version) }
}

/** Every guide's state for Firm Settings → Firm IT → Spoken guides (`GET /v1/narrations`). */
export async function narrationSummaries(bucket: NarrationBucket): Promise<NarrationSummary[]> {
  return Promise.all(
    NARRATIONS.map(async (script) => {
      const version = narrationVersion(script)
      const [recording, listed] = await Promise.all([
        readRecording(bucket, script.id, version),
        bucket.list({ prefix: `narrations/${script.id}/`, limit: 1000 }),
      ])
      const facts = listed.objects.filter((object) => object.key.endsWith('.json'))
      const last = facts.reduce<Date | null>((latest, object) => (!latest || object.uploaded > latest ? object.uploaded : latest), null)
      const state: NarrationSummary['state'] = recording ? 'current' : facts.length > 0 ? 'outdated' : 'missing'
      return {
        narrationId: script.id,
        title: script.title,
        usedIn: script.usedIn,
        model: script.model,
        voice: script.voice,
        steps: script.steps.length,
        words: narrationWords(script),
        version,
        state,
        recording,
        lastRecordedAt: last ? last.toISOString() : null,
      }
    }),
  )
}
