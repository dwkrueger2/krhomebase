// file: apps/api/src/features/narrations/routes.ts
/**
 * Spoken guides (narrations; API patch 136, web patch 702; the requester, Dec 11, 2026). The words live in
 * `@krhomebase/contracts` (`src/narrations/`); the recordings in R2 `krhomebase-media-dev` (binding `DOCUMENTS`),
 * written by `pnpm narrations:record`. Rules: `rules.ts`.
 *
 *   GET /v1/narrations/{narrationId}                  the current version and its recording (staff)
 *   GET /v1/narrations/{narrationId}/audio?version=   the MP3 of that version (staff); 404 when it is not the current one
 *   GET /v1/narrations                                every guide's state, for Firm IT → Spoken guides (super admin)
 *
 * Nothing is written. Outside tools: closed (no `toolAccess`).
 */

import { ErrorEnvelope, findNarration, NarrationAudioQuery, NarrationData, NarrationListData, NarrationParams, narrationKey, narrationVersion, successEnvelope } from '@krhomebase/contracts'
import type { OpenAPIHono } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { z } from 'zod'
import { defineRoute } from '../../platform/defineRoute.ts'
import { failure } from '../../platform/envelope.ts'
import { logLine } from '../../platform/log.ts'
import type { AppEnv } from '../../platform/types.ts'
import { WORKSTREAM_ROLES } from '../workstream/rules.ts'
import { narrationData, narrationSummaries, type NarrationBucket } from './rules.ts'

const STAFF = { roles: [...WORKSTREAM_ROLES] }
const SUPER_ADMIN = { roles: ['super_admin'] } as const
const json = <T,>(schema: T) => ({ 'application/json': { schema } })
const errorBody = (description: string) => ({ description, content: json(ErrorEnvelope) })

const narrationRoute = defineRoute({
  method: 'get',
  path: '/v1/narrations/{narrationId}',
  feature: 'narrations',
  summary: "A spoken guide's current version and the recording of it, or null while that version is not recorded.",
  access: STAFF,
  errors: ['NARRATIONS_UNAVAILABLE'],
  sideEffects: ['Reads R2 DOCUMENTS'],
  request: { params: NarrationParams },
  responses: {
    200: { description: 'The version and its recording.', content: json(successEnvelope(NarrationData)) },
    503: errorBody('The recordings cannot be read right now (NARRATIONS_UNAVAILABLE).'),
  },
})

const narrationAudioRoute = defineRoute({
  method: 'get',
  path: '/v1/narrations/{narrationId}/audio',
  feature: 'narrations',
  summary: "The MP3 recording of a spoken guide's current version. An older version is not served.",
  access: STAFF,
  errors: ['NARRATION_NOT_RECORDED', 'NARRATIONS_UNAVAILABLE'],
  sideEffects: ['Reads R2 DOCUMENTS'],
  request: { params: NarrationParams, query: NarrationAudioQuery },
  responses: {
    200: { description: 'The MP3 file.', content: { 'audio/mpeg': { schema: z.string().describe('The MP3 file bytes.') } } },
    404: errorBody('That version is not the current one, or is not recorded (NARRATION_NOT_RECORDED).'),
    503: errorBody('The recordings cannot be read right now (NARRATIONS_UNAVAILABLE).'),
  },
})

const narrationListRoute = defineRoute({
  method: 'get',
  path: '/v1/narrations',
  feature: 'narrations',
  summary: 'Every spoken guide with its current version and whether it is recorded, words changed since, or never recorded.',
  access: SUPER_ADMIN,
  errors: ['NARRATIONS_UNAVAILABLE'],
  sideEffects: ['Reads R2 DOCUMENTS'],
  responses: {
    200: { description: 'The spoken guides.', content: json(successEnvelope(NarrationListData)) },
    503: errorBody('The recordings cannot be read right now (NARRATIONS_UNAVAILABLE).'),
  },
})

const unavailable = (c: Context<AppEnv>) => failure(c, 503, 'NARRATIONS_UNAVAILABLE', 'The spoken guides cannot be read right now.')
const bucketOf = (c: Context<AppEnv>) => (c.env.DOCUMENTS as unknown as NarrationBucket | undefined) ?? null

/** Registers the spoken guide routes. */
export function registerNarrations(app: OpenAPIHono<AppEnv>) {
  app.openapi(narrationRoute, async (c) => {
    const { narrationId } = c.req.valid('param')
    const bucket = bucketOf(c)
    if (!bucket) return unavailable(c)
    try {
      const data = await narrationData(bucket, findNarration(narrationId)!)
      c.header('Cache-Control', 'no-store, private')
      return c.json({ ok: true as const, data, requestId: c.get('requestId') }, 200)
    } catch (error) {
      logLine('NARRATIONS:88 read_failed', c.get('requestId'), { narrationId, reason: error instanceof Error ? error.message.slice(0, 80) : 'unknown' })
      return unavailable(c)
    }
  })

  app.openapi(narrationAudioRoute, async (c) => {
    const { narrationId } = c.req.valid('param')
    const { version } = c.req.valid('query')
    const bucket = bucketOf(c)
    if (!bucket) return unavailable(c)
    // Only the current words are played: an old file would read words the screen no longer shows.
    if (version !== narrationVersion(findNarration(narrationId)!)) {
      return failure(c, 404, 'NARRATION_NOT_RECORDED', 'That recording is not the current one.')
    }
    let audio: Awaited<ReturnType<NarrationBucket['get']>>
    try {
      audio = await bucket.get(narrationKey(narrationId, version, 'mp3'))
    } catch (error) {
      logLine('NARRATIONS:106 audio_failed', c.get('requestId'), { narrationId, reason: error instanceof Error ? error.message.slice(0, 80) : 'unknown' })
      return unavailable(c)
    }
    if (!audio) return failure(c, 404, 'NARRATION_NOT_RECORDED', 'This guide is not recorded yet.')
    // The version is in the address and its words never change, so the browser may keep it.
    c.header('Cache-Control', 'private, max-age=31536000, immutable')
    c.header('Content-Type', 'audio/mpeg')
    c.header('Content-Length', String(audio.size))
    return new Response(audio.body, { status: 200, headers: c.res.headers })
  })

  app.openapi(narrationListRoute, async (c) => {
    const bucket = bucketOf(c)
    if (!bucket) return unavailable(c)
    try {
      const narrations = await narrationSummaries(bucket)
      c.header('Cache-Control', 'no-store, private')
      return c.json({ ok: true as const, data: { narrations }, requestId: c.get('requestId') }, 200)
    } catch (error) {
      logLine('NARRATIONS:124 list_failed', c.get('requestId'), { reason: error instanceof Error ? error.message.slice(0, 80) : 'unknown' })
      return unavailable(c)
    }
  })
}
