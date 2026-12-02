// file: apps/web/features/billing-note/billingNoteText.ts
/** Small texts and choices the AI billing note's screens share. */

import type { WorkstreamActivity } from '@krhomebase/contracts'

/** "2.4 s" from milliseconds. */
export const secondsText = (ms: number): string => `${(ms / 1000).toFixed(1)} s`

/**
 * Whether a WorkStream entry offers the billing note (web patch 615; the requester: "we have to determine when that
 * billing note is relevant"):
 *  - `hidden`: a billing document KR Homebase sent (an invoice, a statement), or a saved entry with no note;
 *  - `off`: a note being written that is still empty;
 *  - `on`: there is a note to work from.
 */
export function billingNoteOffer(activity: Pick<WorkstreamActivity, 'documentRecordId'> | null, editing: boolean, noteText: string): 'hidden' | 'off' | 'on' {
  if (activity?.documentRecordId) return 'hidden'
  if (noteText.trim()) return 'on'
  return editing ? 'off' : 'hidden'
}

/** How long a request took; `modelMs` is null when the model did not answer. */
export interface ResponseTime {
  totalMs: number
  modelMs: number | null
}

/** "7.4 s (model 6.9 s)", or "Failed after 31.0 s". */
export function responseTimeText(time: ResponseTime): string {
  return time.modelMs === null ? `Failed after ${secondsText(time.totalMs)}` : `${secondsText(time.totalMs)} (model ${secondsText(time.modelMs)})`
}
