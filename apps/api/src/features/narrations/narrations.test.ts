// file: apps/api/src/features/narrations/narrations.test.ts
/**
 * Spoken guides (API patch 136): which recording is served, who may read, and the Spoken guides list, against an
 * in-memory R2 stand-in. Run: `pnpm --dir apps/api exec vitest run src/features/narrations/narrations.test.ts`.
 */

import { findNarration, narrationKey, narrationVersion, type NarrationRecording } from '@krhomebase/contracts'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'

const app = createApp()
const script = findNarration('ai-keys')!
const version = narrationVersion(script)

/** An R2 bucket in memory with the calls the narrations read. */
function fakeBucket() {
  const objects = new Map<string, { bytes: Uint8Array; uploaded: Date }>()
  return {
    objects,
    put(key: string, value: string | Uint8Array, uploaded = new Date('2026-12-11T08:00:00Z')) {
      objects.set(key, { bytes: typeof value === 'string' ? new TextEncoder().encode(value) : value, uploaded })
    },
    async get(key: string) {
      const found = objects.get(key)
      if (!found) return null
      return { size: found.bytes.byteLength, body: new Blob([found.bytes]).stream(), text: async () => new TextDecoder().decode(found.bytes) }
    },
    async list({ prefix }: { prefix: string }) {
      return { objects: [...objects.entries()].filter(([key]) => key.startsWith(prefix)).map(([key, value]) => ({ key, uploaded: value.uploaded })) }
    },
  }
}
let bucket: ReturnType<typeof fakeBucket>

const recording = (overrides: Partial<NarrationRecording> = {}): NarrationRecording => ({
  narrationId: 'ai-keys',
  version,
  model: script.model,
  voice: script.voice,
  seconds: 121.5,
  starts: [0, 24.1, 50.2, 71.9, 96.4],
  bytes: 4,
  recordedAt: '2026-12-11T08:00:00.000Z',
  ...overrides,
})

const call = (path: string, role = 'staff', withBucket = true) =>
  app.request(path, { headers: { ...SIGNED_IN_HEADERS } }, signedInEnv(role, withBucket ? { DOCUMENTS: bucket } : {}))

/** The reply's JSON, loosely typed for the checks. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const body = async (reply: Response): Promise<any> => reply.json()

beforeEach(() => {
  bucket = fakeBucket()
  clearSessionCache()
})

describe('a guide and its recording', () => {
  it('answers the current version with no recording until one is stored', async () => {
    const reply = await call('/v1/narrations/ai-keys')
    expect(reply.status).toBe(200)
    expect((await body(reply)).data).toEqual({ narrationId: 'ai-keys', version, recording: null })
  })

  it('answers the recording of the current version, and ignores a facts file that names another version', async () => {
    bucket.put(narrationKey('ai-keys', version, 'json'), JSON.stringify(recording()))
    expect((await body((await call('/v1/narrations/ai-keys')))).data.recording.starts).toHaveLength(5)
    bucket.put(narrationKey('ai-keys', version, 'json'), JSON.stringify(recording({ version: '00000000' })))
    expect((await body((await call('/v1/narrations/ai-keys')))).data.recording).toBeNull()
    bucket.put(narrationKey('ai-keys', version, 'json'), 'not json')
    expect((await body((await call('/v1/narrations/ai-keys')))).data.recording).toBeNull()
  })

  it('serves the MP3 of the current version only', async () => {
    bucket.put(narrationKey('ai-keys', version, 'mp3'), new Uint8Array([0xff, 0xfb, 0x90, 0x00]))
    const audio = await call(`/v1/narrations/ai-keys/audio?version=${version}`)
    expect(audio.status).toBe(200)
    expect(audio.headers.get('content-type')).toBe('audio/mpeg')
    expect(new Uint8Array(await audio.arrayBuffer())).toEqual(new Uint8Array([0xff, 0xfb, 0x90, 0x00]))

    bucket.put(narrationKey('ai-keys', '0000abcd', 'mp3'), new Uint8Array([1]))
    const stale = await call('/v1/narrations/ai-keys/audio?version=0000abcd')
    expect(stale.status).toBe(404)
    expect((await body(stale)).error.code).toBe('NARRATION_NOT_RECORDED')
  })

  it('answers 404 for a current version with no file, 503 without the bucket, 422 for an unknown guide', async () => {
    expect((await call(`/v1/narrations/ai-keys/audio?version=${version}`)).status).toBe(404)
    const missing = await call('/v1/narrations/ai-keys', 'staff', false)
    expect(missing.status).toBe(503)
    expect((await body(missing)).error.code).toBe('NARRATIONS_UNAVAILABLE')
    expect((await call('/v1/narrations/nope')).status).toBe(422)
  })

  it('is closed to a client login', async () => {
    expect((await call('/v1/narrations/ai-keys', 'client')).status).toBe(403)
  })
})

describe('Spoken guides', () => {
  it('lists each guide as missing, outdated or current, for a super admin only', async () => {
    expect((await call('/v1/narrations')).status).toBe(403)
    clearSessionCache()

    const first = (await body((await call('/v1/narrations', 'super_admin')))).data.narrations[0]
    expect(first).toMatchObject({ narrationId: 'ai-keys', state: 'missing', steps: 5, voice: script.voice, recording: null, lastRecordedAt: null })
    expect(first.words).toBeGreaterThan(200)

    bucket.put(narrationKey('ai-keys', '0000abcd', 'json'), JSON.stringify(recording({ version: '0000abcd' })), new Date('2026-12-01T00:00:00Z'))
    expect((await body((await call('/v1/narrations', 'super_admin')))).data.narrations[0]).toMatchObject({ state: 'outdated', lastRecordedAt: '2026-12-01T00:00:00.000Z' })

    bucket.put(narrationKey('ai-keys', version, 'json'), JSON.stringify(recording()))
    expect((await body((await call('/v1/narrations', 'super_admin')))).data.narrations[0]).toMatchObject({ state: 'current', lastRecordedAt: '2026-12-11T08:00:00.000Z' })
  })
})
