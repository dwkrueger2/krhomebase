// file: apps/web/features/gpt/gptDiagnosis.ts
/**
 * Words for a failed model request (web patch 612; the requester, Dec 2, 2026): the API's diagnosis, shown to a super
 * admin under Check GPT Readiness and in the billing note test. No rules here: the API decides what went wrong
 * (`apps/api/src/features/gpt/diagnosis.ts`).
 */

import { GptDiagnosis } from '@krhomebase/contracts'

/** The diagnosis with the request id, so the API's log can be matched. */
export type GptProblem = GptDiagnosis & { requestId: string | null }

const KIND_LABELS: Record<GptDiagnosis['kind'], string> = {
  configuration: 'Setup problem',
  provider: 'AI provider problem',
  code: 'KR Homebase code problem',
  unclear: 'Cause not clear',
}

/** "Setup problem", and the like. */
export const diagnosisLabel = (kind: GptDiagnosis['kind']): string => KIND_LABELS[kind]

/** The diagnosis in an error's `details`, or null when it has none. */
export function readDiagnosis(details: unknown): GptDiagnosis | null {
  const found = GptDiagnosis.safeParse((details as { diagnosis?: unknown } | null | undefined)?.diagnosis)
  return found.success ? found.data : null
}

/** The lines under the label: what went wrong, what to do, the provider's words, and the code. */
export function diagnosisLines(problem: GptProblem): string[] {
  return [
    problem.summary,
    `What to do: ${problem.nextStep}`,
    problem.providerMessage ? `The provider said: "${problem.providerMessage}"` : 'The provider gave no message.',
    [problem.provider, problem.model, problem.code, problem.requestId ? `request ${problem.requestId}` : ''].filter(Boolean).join(' · '),
  ]
}
