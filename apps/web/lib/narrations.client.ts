'use client'
// file: apps/web/lib/narrations.client.ts
/**
 * The spoken guides' player's two calls to the API (web patch 702, API patch 136), in `lib` because the player
 * (`components/narration/useNarration.client.ts`) serves every feature that reads a guide aloud (AI keys, the billing
 * Help tab) and a component may not call the API itself. Moved here from `features/ai-connector/api.client.ts`.
 * Shapes from `packages/contracts/src/narrations.ts`. Firm IT → Spoken guides has its own call
 * (`features/narrations/api.client.ts`).
 */

import { ErrorEnvelope, NarrationData, successEnvelope, type NarrationId } from '@krhomebase/contracts'
import { L } from '@/lib/KRUtilities'

/** A guide whose recording could not be read; the player then reads with a browser voice. */
export class NarrationApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'NarrationApiError'
  }
}

/** A spoken guide's current version and its recording, or null while not recorded (`GET /v1/narrations/{id}`). */
export async function fetchNarration(narrationId: NarrationId): Promise<NarrationData> {
  let response: Response
  try {
    response = await fetch(`/api/v1/narrations/${narrationId}`, { credentials: 'same-origin', cache: 'no-store' })
  } catch {
    throw new NarrationApiError('NETWORK_ERROR', 'KR Homebase could not be reached.')
  }
  const reply: unknown = await response.json().catch(() => null)
  const parsed = successEnvelope(NarrationData).safeParse(reply)
  if (response.ok && parsed.success) return parsed.data.data
  const refusal = ErrorEnvelope.safeParse(reply)
  const code = refusal.success ? refusal.data.error.code : 'UNEXPECTED_REPLY'
  L(`[NARRATIONS_PLAYER:37] refused id=${narrationId} status=${response.status} code=${code}`)
  throw new NarrationApiError(code, 'The recorded guide could not be checked.')
}

/**
 * The recording's MP3 as a blob, so the player can seek in it without asking the server for parts.
 *
 * @throws NarrationApiError when the file cannot be read.
 */
export async function fetchNarrationAudio(narrationId: NarrationId, version: string): Promise<Blob> {
  const response = await fetch(`/api/v1/narrations/${narrationId}/audio?version=${encodeURIComponent(version)}`, { credentials: 'same-origin' })
  if (!response.ok) {
    L(`[NARRATIONS_PLAYER:51] audio_failed id=${narrationId} status=${response.status}`)
    throw new NarrationApiError('NARRATION_NOT_RECORDED', 'The recorded guide could not be read.')
  }
  return response.blob()
}
