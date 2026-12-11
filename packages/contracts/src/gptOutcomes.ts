// file: packages/contracts/src/gptOutcomes.ts
/**
 * How each AI request ended, and the reply each feature expects (repository patch 158, API patch 134, web patch 700;
 * plan `docs/23_GPT_Failure_Tracking_Plan.md`; the requester, Dec 10, 2026: "have it identify that request as whether
 * or not there is a schema that is expected to match a certain format").
 *
 *   GET  /v1/gpt/outcomes                    the last 1 to 7 days per model, and the newest failures (super admin)
 *   GET  /v1/gpt/outcomes/{requestId}        one failed request kept 7 days: the reply, what was sent, the schema
 *                                            and what did not match (super admin)
 *
 * The GPT models Worker (`workers/gpt-workers/gpt-models-worker.ts`) does the work: the API sends the expected reply
 * with each GENERATE request (`GPT_EXPECTED_REPLIES`), the Worker asks the provider for structured output with it,
 * checks the reply, tries once more when it is not usable, writes the outcome on the usage row and keeps a failed
 * reply with its messages for 7 days. The API reports its own refusals back (`REPORT_OUTCOME`).
 *
 * The schemas are the subset of JSON Schema the Worker checks: `type`, `properties`, `required`, `items`, `enum`,
 * `maxItems`, `maxLength`. Only what the API's readers need is `required` (Tidy's `note`, the billing note's
 * `description`); the readers correct the rest (a mention kind off the list reads as person), so a mismatch there is
 * recorded but is not a failure. Keep each schema in step with its reader and its prompt's JSON line.
 */

import { z } from 'zod'
import { CONTACT_READING_MAX_OTHERS, CONTACT_READING_PHONE_KINDS } from './contactReading.ts'
import { GptChatMessage, type GptGeneratePurpose } from './gpt.ts'
import {
  NOTE_CLEANUP_TEXT_MAX_CHARS,
  NoteCleanupMention,
  NoteCleanupTask,
  NOTE_CLEANUP_MAX_MENTIONS,
  NOTE_CLEANUP_MAX_TASKS,
  NOTE_CLEANUP_MAX_VARIANTS,
  NOTE_CLEANUP_MENTION_KINDS,
} from './noteCleanup.ts'

/** How a request ended. `success` keeps the usage row's old word. Keep equal to `GPT_OUTCOMES` in the GPT Worker. */
export const GPT_OUTCOMES = ['success', 'cut_off', 'empty', 'not_json', 'schema_mismatch', 'refused', 'provider_error', 'timeout'] as const
export const GptOutcome = z.enum(GPT_OUTCOMES).describe('How the request ended.')
export type GptOutcome = z.infer<typeof GptOutcome>

/** Each outcome in a few words, for the report. */
export const GPT_OUTCOME_LABELS: Record<GptOutcome, string> = {
  success: 'Answered',
  cut_off: 'Cut off at the output limit',
  empty: 'No text',
  not_json: 'Not JSON',
  schema_mismatch: 'Schema mismatch',
  refused: 'Refused by KR Homebase',
  provider_error: 'Provider error',
  timeout: 'Timed out',
}

/** What a super admin can do about each failed outcome (shown under the failure). */
export const GPT_OUTCOME_ADVICE: Record<Exclude<GptOutcome, 'success'>, string> = {
  cut_off: 'The model reached its output limit before it finished. Raise Max output tokens, or lower the Thinking level, on the GPT Model Gateway.',
  empty: 'The model sent no text. A thinking model may have spent its whole output limit thinking: lower its Thinking level or raise Max output tokens.',
  not_json: 'The model answered in words instead of the JSON asked for. Structured output may be off for this model; a stronger model usually follows the format.',
  schema_mismatch: 'The JSON lacked a field KR Homebase needs, or held the wrong kind of value. The colored lines show where.',
  refused: "KR Homebase's own checks refused the answer (for example a tidied note that lost a name or added a number). The reason is shown with it.",
  provider_error: 'The provider refused the request. The code (and the provider\'s words) say why: often a key, a quota or a model name.',
  timeout: 'The model did not answer before KR Homebase stopped waiting. Try a faster model, or a lower Thinking level.',
}

/** True for an outcome that is a failure. */
export function isGptFailure(outcome: string): boolean {
  return outcome !== 'success'
}

/** Failed replies are kept this many days (the requester: "long enough that the developers can get warned"). */
export const GPT_FAILED_REPLY_KEEP_DAYS = 7

/** A JSON Schema, as sent to the Worker and the provider. */
export type GptJsonSchema = { [key: string]: unknown }

/** The reply a feature expects: a short name (OpenAI's rule: letters, digits, `_` and `-`) and its schema. */
export interface GptExpectedReply {
  name: string
  schema: GptJsonSchema
}

const text = { type: 'string' } as const

/** Tidy with AI (`readNoteCleanupReply` in the API; the prompt's JSON line in `NOTE_CLEANUP_FRAME`). */
export const NOTE_CLEANUP_REPLY_SCHEMA: GptExpectedReply = {
  name: 'note_cleanup',
  schema: {
    type: 'object',
    properties: {
      note: text,
      mentions: {
        type: 'array',
        maxItems: NOTE_CLEANUP_MAX_MENTIONS,
        items: {
          type: 'object',
          properties: {
            text,
            kind: { type: 'string', enum: [...NOTE_CLEANUP_MENTION_KINDS] },
            hint: text,
            variants: { type: 'array', maxItems: NOTE_CLEANUP_MAX_VARIANTS, items: text },
          },
          required: ['text', 'kind'],
        },
      },
      tasks: {
        type: 'array',
        maxItems: NOTE_CLEANUP_MAX_TASKS,
        items: { type: 'object', properties: { what: text, who: text, when: text, why: text }, required: ['what'] },
      },
    },
    required: ['note'],
  },
}

/** The AI billing note (`parseBillingNoteReply`; the prompt's JSON line in `BILLING_NOTE_FRAME`). */
export const BILLING_NOTE_REPLY_SCHEMA: GptExpectedReply = {
  name: 'billing_note',
  schema: {
    type: 'object',
    properties: {
      description: text,
      hours: { type: ['number', 'null'] },
      activityCategory: { type: ['string', 'null'] },
      similarEntries: {
        type: 'array',
        maxItems: 5,
        items: { type: 'object', properties: { date: text, matterNumber: { type: ['string', 'null'] }, reason: text } },
      },
    },
    required: ['description'],
  },
}

/** The fields of one contact in a Read with AI answer (all optional: `readContactReply` keeps what is grounded). */
const contactFields = {
  kind: text,
  firstName: text,
  middleName: text,
  lastName: text,
  suffix: text,
  legalName: text,
  entitySubtype: text,
  email: text,
  phone: text,
  phoneKind: { type: 'string', enum: [...CONTACT_READING_PHONE_KINDS, ''] },
  phoneSecondary: text,
  phoneSecondaryKind: { type: 'string', enum: [...CONTACT_READING_PHONE_KINDS, ''] },
  fax: text,
  website: text,
  addressLine1: text,
  addressLine2: text,
  city: text,
  state: text,
  postalCode: text,
  notes: text,
} as const

/** Read with AI (`readContactReply`; the prompt's JSON line in `CONTACT_READING_FRAME`). Any JSON object can be read. */
export const CONTACT_READING_REPLY_SCHEMA: GptExpectedReply = {
  name: 'contact_reading',
  schema: {
    type: 'object',
    properties: {
      ...contactFields,
      others: { type: 'array', maxItems: CONTACT_READING_MAX_OTHERS, items: { type: 'object', properties: { relation: text, ...contactFields } } },
    },
  },
}

/** The expected reply of each purpose. */
export const GPT_EXPECTED_REPLIES: Record<GptGeneratePurpose, GptExpectedReply> = {
  'workstream-note-cleanup': NOTE_CLEANUP_REPLY_SCHEMA,
  'billing-note-suggestion': BILLING_NOTE_REPLY_SCHEMA,
  'contact-text-reading': CONTACT_READING_REPLY_SCHEMA,
}

/** Each purpose in a few words, for the report. */
export const GPT_PURPOSE_LABELS: Record<GptGeneratePurpose, string> = {
  'workstream-note-cleanup': 'Tidy with AI',
  'billing-note-suggestion': 'AI billing note',
  'contact-text-reading': 'Read with AI',
}

/** One way a reply differs from its schema; `fatal` ones made it unusable. */
export const GptSchemaMismatch = z.object({
  path: z.string().describe('Where, for example $.mentions[2].kind.'),
  problem: z.enum(['missing', 'type', 'enum', 'too_many', 'too_long']).describe('What is wrong.'),
  expected: z.string().describe('What the schema asks for.'),
  found: z.string().describe('What the reply had (a short picture, never more than 40 characters).'),
  fatal: z.boolean().describe('True when KR Homebase could not use the reply because of it.'),
})
export type GptSchemaMismatch = z.infer<typeof GptSchemaMismatch>

/** One try of a request. */
export const GptAttempt = z.object({
  outcome: GptOutcome,
  finishReason: z.string().nullable().describe("Why the provider stopped, in its own words (STOP, MAX_TOKENS, length), when it said."),
  outputTokens: z.number().int().min(0).describe('Tokens written.'),
  thoughtsTokens: z.number().int().min(0).describe('Tokens a thinking model spent thinking, when the provider reports them apart.'),
  maxOutputTokens: z.number().int().min(0).describe('The output limit of this try.'),
  replyChars: z.number().int().min(0).describe('Characters of the reply.'),
  structured: z.enum(['on', 'off', 'refused']).describe('Whether the provider was asked for structured output, or refused it.'),
  latencyMs: z.number().min(0).describe('Milliseconds this try took.'),
  code: z.string().optional().describe('The provider failure code, for provider_error and timeout.'),
})
export type GptAttempt = z.infer<typeof GptAttempt>

/** The facts the usage row keeps about a request (never its text). */
export const GptOutcomeDetail = z.object({
  attempts: z.array(GptAttempt).describe('Each try, in order (at most three: a structured-output refusal and one retry).'),
  schema: z.string().optional().describe('The expected reply checked against, by name.'),
  replyChars: z.number().int().min(0).optional().describe('Characters of the last reply.'),
  startsWithBrace: z.boolean().optional().describe('Whether the last reply began with {.'),
  codeFence: z.boolean().optional().describe('Whether the last reply was wrapped in a ``` block.'),
  mismatches: z.array(GptSchemaMismatch).optional().describe('What did not match (at most 20).'),
  refusal: z.object({ code: z.string().describe('The stable code.'), reason: z.string().nullable().describe('Why, in words.') }).optional().describe("KR Homebase's own refusal of a readable reply."),
})
export type GptOutcomeDetail = z.infer<typeof GptOutcomeDetail>

/** The report's days (1 to 7) and, optionally, one model by its GPT code. */
export const GptOutcomesQuery = z.object({
  days: z.coerce.number().int().min(1).max(GPT_FAILED_REPLY_KEEP_DAYS).default(GPT_FAILED_REPLY_KEEP_DAYS).describe('How many days back, 1 to 7.'),
  gptCode: z.string().regex(/^[A-Z0-9]{7}$/).optional().describe('One model only, by its GPT code.'),
})
export type GptOutcomesQuery = z.infer<typeof GptOutcomesQuery>

/** One model's line in the report. */
export const GptOutcomeModel = z.object({
  gptCode: z.string().nullable().describe("The model's GPT code, or null for a connection since deleted."),
  name: z.string().describe('The model, as the gateway names it.'),
  connectionId: z.string().nullable().describe('The connection id.'),
  requests: z.number().int().min(0).describe('Requests in the period.'),
  failures: z.number().int().min(0).describe('Requests that did not end in success.'),
  byOutcome: z.record(z.string(), z.number().int().min(0)).describe('Requests by outcome.'),
  failedTokens: z.number().int().min(0).describe('Tokens spent on failed requests.'),
  failedCost: z.number().min(0).describe('Dollars spent on failed requests, from the saved rates.'),
  totalCost: z.number().min(0).describe('Dollars spent in all.'),
  lastFailureAt: z.string().nullable().describe('When the latest failure was.'),
})
export type GptOutcomeModel = z.infer<typeof GptOutcomeModel>

/** One failed request in the report. */
export const GptOutcomeFailure = z.object({
  requestId: z.string().describe('The request id (opens the kept reply).'),
  requestedAt: z.string().describe('When it was asked.'),
  purpose: z.string().describe('What it was for (workstream-note-cleanup, billing-note-suggestion, contact-text-reading).'),
  modelName: z.string().describe('The model id.'),
  gptCode: z.string().nullable().describe("The model's GPT code, when the connection still exists."),
  outcome: GptOutcome,
  detail: GptOutcomeDetail.nullable().describe('The facts kept on the usage row (null on rows written before GPT006).'),
  totalTokens: z.number().int().min(0).describe('Tokens used (both tries).'),
  totalCost: z.number().min(0).describe('Dollars spent.'),
  requestedByEmail: z.string().nullable().describe('Who asked.'),
  kept: z.boolean().describe('Whether the reply and messages are still kept (7 days).'),
})
export type GptOutcomeFailure = z.infer<typeof GptOutcomeFailure>

export const GptOutcomesData = z.object({
  days: z.number().int().min(1).max(GPT_FAILED_REPLY_KEEP_DAYS).describe('How many days back.'),
  since: z.string().describe('The start of the period.'),
  keepDays: z.number().int().min(1).describe('How long failed replies are kept.'),
  models: z.array(GptOutcomeModel).describe('Each model that was asked in the period, most failures first.'),
  failures: z.array(GptOutcomeFailure).describe('The newest failures (at most 100).'),
})
export type GptOutcomesData = z.infer<typeof GptOutcomesData>

export const GptFailedRequestParams = z.object({
  requestId: z.string().min(1).max(128).describe('The request id from the report.'),
})
export type GptFailedRequestParams = z.infer<typeof GptFailedRequestParams>

/** One kept failed request: the reply, what was sent, the schema and what did not match. */
export const GptFailedRequest = z.object({
  requestId: z.string().describe('The request id.'),
  purpose: z.string().describe('What it was for.'),
  modelName: z.string().describe('The model id.'),
  gptCode: z.string().nullable().describe("The model's GPT code, when the connection still exists."),
  outcome: GptOutcome,
  replyText: z.string().describe('The reply exactly as written (at most 20,000 characters kept).'),
  sent: z.array(z.object({ role: z.enum(['system', 'user', 'assistant']).describe('Who the message is from.'), content: z.string().describe('Its text.') })).describe('The messages sent (at most 60,000 characters kept).'),
  schema: z.object({ name: z.string().describe('Its name.'), schema: z.record(z.string(), z.unknown()).describe('The JSON Schema.') }).nullable().describe('The expected reply, or null.'),
  mismatches: z.array(GptSchemaMismatch).describe('What did not match.'),
  refusal: z.object({ code: z.string().describe('The stable code.'), reason: z.string().nullable().optional().describe('Why, in words.') }).nullable().describe("The provider's failure, or KR Homebase's refusal."),
  createdAt: z.string().describe('When it was kept.'),
  expiresAt: z.string().describe('When it is deleted.'),
})
export type GptFailedRequest = z.infer<typeof GptFailedRequest>

export const GptFailedRequestData = z.object({
  request: GptFailedRequest.nullable().describe('The kept request, or null when it was not kept or is older than 7 days.'),
})
export type GptFailedRequestData = z.infer<typeof GptFailedRequestData>

/**
 * The sentence a person sees when a reply could not be used (API patch 134), by the Worker's outcome: a cut-off reply
 * says so, instead of "did not answer in the expected form". `hasText` is whether the reply held any text.
 */
export function gptUnusableReplyMessage(outcome: GptOutcome, hasText: boolean): string {
  if (outcome === 'cut_off') return 'The AI model reached its output limit before it finished. Try again, or ask a super admin to raise its Max output tokens on the GPT Model Gateway.'
  if (!hasText || outcome === 'empty') return 'The AI model returned no text (a thinking model may have used its whole output limit). Try again, or choose another model.'
  return 'The AI model did not answer in the expected form. Try again, or choose another model.'
}

/** The super admin's Tidy test (API patch 134): a model, or null for the firm default, and the note to tidy. */
export const NoteCleanupTestBody = z
  .object({
    gptCode: z.string().regex(/^[A-Z0-9]{7}$/).nullable().describe('The GPT code of the model to test, or null for the firm default.'),
    text: z.string().trim().min(1).max(NOTE_CLEANUP_TEXT_MAX_CHARS).describe('The note to send (the sample, as edited). Plain text; tokens such as ⟦1⟧ may be typed.'),
  })
  .strict()
export type NoteCleanupTestBody = z.infer<typeof NoteCleanupTestBody>

/** What a Tidy test answers: the result as read and checked, the reply as written, the outcome, and what was sent. */
export const NoteCleanupTestData = z.object({
  result: z
    .object({
      note: z.string().describe('The tidied note.'),
      mentions: z.array(NoteCleanupMention).describe('Names or numbers that could be tagged.'),
      tasks: z.array(NoteCleanupTask).describe('Tasks the note implies.'),
    })
    .nullable()
    .describe('The reply as read, or null when it could not be read.'),
  problem: z.string().nullable().describe("Why Tidy's own check would refuse the tidied note (a token lost, a number made up), or null."),
  replyText: z.string().describe("The model's reply exactly as written."),
  outcome: GptOutcome,
  finishReason: z.string().nullable().describe('Why the provider stopped, when it said.'),
  mismatches: z.array(GptSchemaMismatch).describe('What did not match the expected reply.'),
  model: z.object({ gptCode: z.string().nullable().describe('The GPT code of the model used.'), name: z.string().describe('Its name.') }).describe('The model that answered.'),
  route: z.string().describe('How the request went: direct, gateway-endpoint, ai-binding or ai-binding-gateway.'),
  messages: z.array(GptChatMessage).describe('The messages sent to the model.'),
  inputTokens: z.number().int().min(0).describe('Tokens read.'),
  outputTokens: z.number().int().min(0).describe('Tokens written.'),
  totalTokens: z.number().int().min(0).describe('Tokens used.'),
  totalCost: z.number().min(0).describe("Cost in dollars, from the model's saved rates."),
  modelMs: z.number().int().min(0).describe('Milliseconds the model took, as the GPT Worker measured it.'),
  elapsedMs: z.number().int().min(0).describe('Milliseconds the whole test took in the API.'),
})
export type NoteCleanupTestData = z.infer<typeof NoteCleanupTestData>
