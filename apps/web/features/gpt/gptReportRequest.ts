// file: apps/web/features/gpt/gptReportRequest.ts
/**
 * Which model GPT Performance Reports should show when it opens (web patch 700): the model editors' Report button
 * names a model here and opens the page; the page takes the name once. Held in memory for this page only, so the
 * address keeps the one page parameter (`?firmSettingsSection=gpt-performance`).
 */

let pending: string | null = null
const listeners = new Set<() => void>()

/** Asks GPT Performance Reports to show one model, by its GPT code. */
export function requestGptReport(gptCode: string): void {
  pending = gptCode
  for (const listener of listeners) listener()
}

/** The model asked for, once: the request is cleared when taken. */
export function takeGptReportRequest(): string | null {
  const code = pending
  pending = null
  return code
}

/** Calls `listener` whenever a model is asked for; returns the way to stop. */
export function subscribeGptReportRequest(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
