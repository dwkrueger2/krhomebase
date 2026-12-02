// file: apps/web/features/billing-note/billingNoteText.ts
/** Small texts the AI billing note's screens share. */

/** "2.4 s" from milliseconds. */
export const secondsText = (ms: number): string => `${(ms / 1000).toFixed(1)} s`

/** How long a request took; `modelMs` is null when the model did not answer. */
export interface ResponseTime {
  totalMs: number
  modelMs: number | null
}

/** "7.4 s (model 6.9 s)", or "Failed after 31.0 s". */
export function responseTimeText(time: ResponseTime): string {
  return time.modelMs === null ? `Failed after ${secondsText(time.totalMs)}` : `${secondsText(time.totalMs)} (model ${secondsText(time.modelMs)})`
}
