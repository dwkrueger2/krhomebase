// file: apps/web/features/changes/api.client.ts
/**
 * The browser's one call about other people's changes (web patch 676; API patch 119): `GET /api/v1/changes?since=`.
 * Shapes in `packages/contracts/src/changes.ts`. A failure answers null; the feed simply asks again later.
 */

import { ChangesData, successEnvelope } from '@krhomebase/contracts'

/** Asks what changed since `since` (left out: only the server's `now`), or null when the API did not answer. */
export async function fetchChanges(since: string | null): Promise<ChangesData | null> {
  try {
    const query = since ? `?${new URLSearchParams({ since }).toString()}` : ''
    const response = await fetch(`/api/v1/changes${query}`, { cache: 'no-store' })
    if (!response.ok) return null
    const parsed = successEnvelope(ChangesData).safeParse(await response.json().catch(() => null))
    return parsed.success ? parsed.data.data : null
  } catch {
    return null
  }
}
