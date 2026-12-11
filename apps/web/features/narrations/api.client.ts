'use client'
// file: apps/web/features/narrations/api.client.ts
/**
 * Spoken guides' calls for Firm Settings → Firm IT → Spoken guides (web patch 702, API patch 136; shapes in
 * `packages/contracts/src/narrations.ts`). The player's own calls are in `features/ai-connector/api.client.ts`.
 */

import { ErrorEnvelope, NarrationListData, successEnvelope, type NarrationId } from '@krhomebase/contracts'
import { L } from '@/lib/KRUtilities'

/** A refused or failed call, with a plain sentence. */
export class NarrationsApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'NarrationsApiError'
  }
}

const ERROR_SENTENCES: Record<string, string> = {
  UNAUTHENTICATED: 'Your session has ended. Sign in again.',
  FORBIDDEN: 'Only a super admin may see the spoken guides.',
  NARRATIONS_UNAVAILABLE: 'The recordings cannot be read right now.',
}

/** Every spoken guide with its state (`GET /v1/narrations`, super admin). */
export async function fetchNarrations(): Promise<NarrationListData> {
  let response: Response
  try {
    response = await fetch('/api/v1/narrations', { credentials: 'same-origin', cache: 'no-store' })
  } catch {
    L('[NARRATIONS_API:33] no reply')
    throw new NarrationsApiError('NETWORK_ERROR', 'KR Homebase could not be reached. Check the connection and try again.')
  }
  const reply: unknown = await response.json().catch(() => null)
  const parsed = successEnvelope(NarrationListData).safeParse(reply)
  if (response.ok && parsed.success) return parsed.data.data
  const refusal = ErrorEnvelope.safeParse(reply)
  const code = refusal.success ? refusal.data.error.code : 'UNEXPECTED_REPLY'
  L(`[NARRATIONS_API:41] refused status=${response.status} code=${code}`)
  throw new NarrationsApiError(code, ERROR_SENTENCES[code] ?? 'The spoken guides could not be read.')
}

/** The address of a recording's MP3, for the page's player. */
export function narrationAudioAddress(narrationId: NarrationId, version: string): string {
  return `/api/v1/narrations/${narrationId}/audio?version=${encodeURIComponent(version)}`
}
