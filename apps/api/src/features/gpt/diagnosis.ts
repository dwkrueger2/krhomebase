// file: apps/api/src/features/gpt/diagnosis.ts
/**
 * Explains a failed model request to a super admin (API patch 75; the requester, Dec 2, 2026: enough detail to tell a
 * code problem from a setup problem). Used by the readiness check and the billing note test; never for other staff,
 * because the provider's own words may repeat part of what was sent.
 *
 * Pure: it reads the GPT Worker's code, the provider's words (when the Worker passed them) and the model id. Wording it
 * does not recognize is called unclear rather than guessed.
 */

import type { GptDiagnosis } from '@krhomebase/contracts'
import { GptWorkerCommandError, GptWorkerUnavailableError } from '../../platform/gptWorkerClient.ts'

/** What was tried. */
export interface GptAttempt {
  /** Connection type: `gemini`, `openai` or `cloudflare-ai-gateway`. */
  provider: string
  model: string
  /** The fixed readiness sentence, or null. */
  sent: string | null
}

type Finding = Pick<GptDiagnosis, 'kind' | 'summary' | 'nextStep'>

const GATEWAY_PAGE = 'Firm Settings \u2192 GPT Model Gateway'
const finding = (kind: Finding['kind'], summary: string, nextStep: string): Finding => ({ kind, summary, nextStep })

/** A gateway model id without its provider (`gpt-6.2-sol` instead of `openai/gpt-6.2-sol`). */
export const missingModelPrefix = (attempt: GptAttempt): boolean => attempt.provider === 'cloudflare-ai-gateway' && !attempt.model.includes('/')

const badModel = (attempt: GptAttempt): Finding =>
  missingModelPrefix(attempt)
    ? finding('configuration', `The model id "${attempt.model}" has no provider in front of it, and Cloudflare needs one.`, `Use the pencil beside Model to enter the full id from Cloudflare's model page (for example openai/${attempt.model}), then Save Settings.`)
    : finding('configuration', `The provider does not know the model "${attempt.model}".`, 'Check the spelling against the provider\u2019s model page, correct it with the pencil beside Model, then Save Settings.')

/** Reads the provider's own words; null when they match nothing known. */
function fromWords(words: string, attempt: GptAttempt): Finding | null {
  if (/no such model|unknown model|invalid model|model[^.]{0,60}(not found|does not exist|not supported|not available)|\b(5007|7003)\b/i.test(words)) return badModel(attempt)
  if (/gateway[^.]{0,60}(not found|does not exist|invalid)|invalid gateway/i.test(words)) return finding('configuration', 'Cloudflare does not know this Gateway ID.', `Check Gateway ID on ${GATEWAY_PAGE} against Cloudflare (AI \u2192 AI Gateway).`)
  if (/credit|billing|balance|payment|insufficient.?quota/i.test(words)) return finding('configuration', 'The provider account has a billing or credit problem.', 'Check billing with the provider, or Unified Billing on the Cloudflare gateway.')
  if (/api.?key|unauthori[sz]ed|authenticat|forbidden|permission/i.test(words)) return finding('configuration', 'The key is missing or was not accepted.', attempt.provider === 'cloudflare-ai-gateway' ? 'Check the provider key or Unified Billing on the Cloudflare gateway, or save a key on this connection.' : 'Save the key again on this connection.')
  if (/rate.?limit|too many requests|quota|capacity|overloaded|\b(3040|3036)\b/i.test(words)) return finding('provider', 'The provider is busy or a usage limit was reached.', 'Wait a minute and try again. If it repeats, check the limits with the provider.')
  if (/required propert|unsupported parameter|unknown parameter|unrecognized|schema|invalid (request|input|argument|type)|type mismatch|must (be|have)/i.test(words)) return finding('code', 'The provider did not accept the form of the request KR Homebase sent.', 'Send this result (Copy JSON response) to a developer.')
  return null
}

function fromCode(code: string, attempt: GptAttempt): Finding | null {
  if (code === 'CONFIG_MISSING_GPT_LLM_CREDENTIAL') return finding('configuration', 'No key is saved for this model under this key name.', `Save the key on ${GATEWAY_PAGE}, and check that the key name matches.`)
  if (code.startsWith('CREDENTIAL_')) return finding('configuration', 'The saved key could not be opened.', 'Save the key again on this connection.')
  if (code === 'CONFIG_MISSING_GPT_GATEWAY_ID') return finding('configuration', 'This connection has no Gateway ID.', 'Enter Gateway ID, then Save Settings.')
  if (code === 'CONFIG_MISSING_GPT_CLOUDFLARE_GATEWAY_URL') return finding('configuration', 'A key is saved, but the gateway address cannot be built.', 'Enter the Cloudflare account ID and Gateway ID, then Save Settings.')
  if (code.startsWith('CONFIG_') || code.startsWith('AUTH_')) return finding('configuration', 'The GPT Worker is missing a setting or secret.', 'Ask a developer to check the GPT Worker\u2019s settings and deploy it again.')
  if (code === 'GPT_WORKER_TIMEOUT') return finding('provider', 'The model took too long to answer.', 'Try again, or lower the Thinking level.')
  if (code.startsWith('GPT_WORKER_UNREACHABLE') || code.startsWith('GPT_WORKER_HTTP') || code.startsWith('GPT_WORKER_NON_JSON')) return finding('configuration', 'KR Homebase could not reach its GPT Worker.', 'Ask a developer to check that the GPT Worker is deployed and its binding is on.')
  if (code === 'VALIDATION_PURPOSE_NOT_ALLOWED') return finding('configuration', 'The deployed GPT Worker is older than this KR Homebase and does not know this use of the AI model yet.', 'Deploy krhomebase-gpt-models-worker, then try again.')
  if (code.startsWith('VALIDATION_') || code.startsWith('GENERATE_') || code === 'GPT_PROVIDER_REQUEST_FAILED') return finding('code', 'KR Homebase\u2019s own code refused or failed the request.', 'Send this result (Copy JSON response) to a developer.')
  const http = /^PROVIDER_HTTP_(\d{3})$/.exec(code)?.[1]
  if (http === '401' || http === '403') return finding('configuration', 'The provider did not accept the key.', 'Save the key again, and check its permissions with the provider.')
  if (http === '402') return finding('configuration', 'The provider account has a billing problem.', 'Check billing with the provider.')
  if (http === '404') return badModel(attempt)
  if (http === '429') return finding('provider', 'The provider is busy or a usage limit was reached.', 'Wait a minute and try again. If it repeats, check the limits with the provider.')
  if (http?.startsWith('5')) return finding('provider', 'The provider failed on its side.', 'Try again in a few minutes.')
  if (http === '400') return finding('code', 'The provider did not accept the form of the request.', 'Send this result (Copy JSON response) to a developer.')
  if (code === 'PROVIDER_INVALID_JSON_RESPONSE') return finding('provider', 'The provider\u2019s answer could not be read.', 'Try again. If it repeats, send this result to a developer.')
  return null
}

/** The diagnosis of a failed request, or null for an error that did not come from the GPT Worker. */
export function diagnoseGptFailure(error: unknown, attempt: GptAttempt): GptDiagnosis | null {
  const code = error instanceof GptWorkerCommandError ? error.code : error instanceof GptWorkerUnavailableError ? error.reason : null
  if (!code) return null
  const words = error instanceof GptWorkerCommandError ? error.detail : null
  // A binding failure alone says nothing, so a missing prefix comes first, then the provider's words, then the code.
  const found =
    (code === 'PROVIDER_AI_BINDING_FAILED' && missingModelPrefix(attempt) ? badModel(attempt) : null) ??
    (words ? fromWords(words, attempt) : null) ??
    fromCode(code, attempt) ??
    finding('unclear', 'The request failed, and the reason is not one KR Homebase recognizes.', words ? 'Read the provider\u2019s words, or send this result (Copy JSON response) to a developer.' : 'Deploy the latest GPT Worker to see the provider\u2019s words, then try again.')
  return { ...found, code, providerMessage: words, provider: attempt.provider, model: attempt.model, sent: attempt.sent }
}
