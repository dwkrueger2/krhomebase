// file: packages/contracts/src/billingNote.ts
/**
 * The AI billing note (the requester's plan, approved Dec 1, 2026): from a WorkStream note, the firm's AI model
 * suggests a billing entry's description (and hours and category when the firm's instructions allow it), and warns when
 * one of the client's past entries sounds the same. The person checks it and creates the entry in the billing area's
 * own time entry dialog, or copies the text.
 *
 *   GET  /v1/firm/billing-note-ai                       the firm's settings and GPT instructions (every staff role)
 *   PUT  /v1/firm/billing-note-ai                       change them (super admin; the instructions are a Markdown file)
 *   POST /v1/workstream/billing-note-suggestion         ask the model for one suggestion (every staff role)
 *   POST /v1/firm/billing-note-ai/test                  test the instructions on a chosen model (super admin)
 *
 * The requester's decisions (Dec 1, 2026):
 *  - Past billing is the client's entries by anyone. The firm's instructions tell the model to look for entries that
 *    sound the same; the reply lists them ("the entry on <date> sounds similar; please review") and never stops the
 *    person from adding the entry.
 *  - The model suggests hours only when the firm's instructions give guidance; otherwise `hours` is null.
 *  - Every staff role may ask. Creating the entry still needs the billing write roles (the billing area's own rule).
 *  - The instructions are Markdown kept in R2 (`firm-settings/ai-instructions/billing-note.md`); only a super admin
 *    uploads them, from Firm Settings → Billing Rates. No names are removed from what is sent (the firm's agreements
 *    with the provider cover it).
 */

import { z } from 'zod'
import { GptChatMessage } from './gpt.ts'
import { BillingNoteContextChoice } from './preferences.ts'
import { WorkstreamSubgroup } from './workstream.ts'

/**
 * The time entry dialog's activity categories, in order (FB-0007; moved here from `apps/web/features/billing/
 * timeEntryChoices.ts` so the billing note offers the model the same list). The dialog adds "Type your own".
 */
export const TIME_ENTRY_ACTIVITY_CATEGORIES = ['EP Work', 'Review', 'Drafting', 'Client communication', 'Accounting', 'Administration', 'General'] as const

/**
 * What a short category stands for, for a person's tip and the model's list (API patch 141, web patch 709; the requester,
 * Dec 21, 2026: "EP work for estate planning work", near the top of the list).
 */
export const TIME_ENTRY_ACTIVITY_CATEGORY_MEANINGS: Partial<Record<(typeof TIME_ENTRY_ACTIVITY_CATEGORIES)[number], string>> = {
  'EP Work': 'estate planning work',
}

/** The categories as the model reads them: "EP Work (estate planning work), Review, ...". */
export function activityCategoriesForModel(): string {
  return TIME_ENTRY_ACTIVITY_CATEGORIES.map((item) => {
    const meaning = TIME_ENTRY_ACTIVITY_CATEGORY_MEANINGS[item]
    return meaning ? `${item} (${meaning})` : item
  }).join(', ')
}

/** Largest instructions file (characters): it goes in one message with the built-in frame, and the GPT Worker takes 60,000 a message. */
export const BILLING_NOTE_INSTRUCTIONS_MAX_CHARS = 50_000
/** Longest note text a suggestion takes (characters). */
export const BILLING_NOTE_TEXT_MAX_CHARS = 20_000

/** The firm's settings for the billing note (lookup row `lk_kr_billing_note_ai`). */
export const BillingNoteAiSettings = z.object({
  enabled: z.boolean().describe('Whether staff may ask for billing note suggestions.'),
  pastEntries: z.number().int().min(0).max(50).describe("How many of the client's latest time entries are sent when Past billing is on."),
  hourlyLimit: z.number().int().min(1).max(1000).describe('Most suggestions one person may ask for in an hour.'),
})
export type BillingNoteAiSettings = z.infer<typeof BillingNoteAiSettings>
export const DEFAULT_BILLING_NOTE_AI_SETTINGS: BillingNoteAiSettings = { enabled: true, pastEntries: 20, hourlyLimit: 300 }

/** The GPT instructions file as stored (never anything else from the bucket). */
export const BillingNoteInstructions = z.object({
  exists: z.boolean().describe('False until a super admin uploads the file; the built-in frame alone is used then.'),
  markdown: z.string().describe('The instructions, Markdown.'),
  updatedAt: z.string().nullable().describe('When the file was last uploaded (ISO time).'),
  updatedByName: z.string().nullable().describe('Who uploaded it last.'),
})
export type BillingNoteInstructions = z.infer<typeof BillingNoteInstructions>

export const BillingNoteAiData = z.object({
  settings: BillingNoteAiSettings,
  instructions: BillingNoteInstructions,
  canEdit: z.boolean().describe('True for a super admin, who may change the settings and upload the instructions.'),
})
export type BillingNoteAiData = z.infer<typeof BillingNoteAiData>

export const BillingNoteAiUpdateBody = z
  .object({
    settings: BillingNoteAiSettings.optional().describe('The new settings; left out, they stay.'),
    instructionsMarkdown: z.string().min(1).max(BILLING_NOTE_INSTRUCTIONS_MAX_CHARS).optional().describe('The new instructions file (Markdown); left out, it stays. The earlier copy is kept in the history folder.'),
  })
  .strict()
  .refine((body) => body.settings !== undefined || body.instructionsMarkdown !== undefined, { message: 'Send the settings, the instructions, or both.' })
export type BillingNoteAiUpdateBody = z.infer<typeof BillingNoteAiUpdateBody>

export const BillingNoteSuggestionBody = z
  .object({
    clientId: z.string().trim().min(1).max(80).describe('The client account the work was for.'),
    matterId: z.string().trim().min(1).max(80).nullable().optional().describe("The matter chosen in the composer, or null (the client's General Matter)."),
    noteText: z.string().trim().min(1).max(BILLING_NOTE_TEXT_MAX_CHARS).describe('The WorkStream note, as plain text. Always sent.'),
    workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('The date of the work (YYYY-MM-DD).'),
    types: z.array(WorkstreamSubgroup).max(7).optional().describe('The activity types chosen for the note.'),
    context: BillingNoteContextChoice,
  })
  .strict()
export type BillingNoteSuggestionBody = z.infer<typeof BillingNoteSuggestionBody>

/** A past entry the model thinks sounds like this one. */
export const BillingNoteSimilarEntry = z.object({
  date: z.string().describe('The past entry\'s date, as the model gave it.'),
  matterNumber: z.string().nullable().describe('Its matter number, when given.'),
  reason: z.string().describe('Why it sounds similar, in a few words.'),
})
export type BillingNoteSimilarEntry = z.infer<typeof BillingNoteSimilarEntry>

/** The model's answer, read from its JSON. */
export const BillingNoteSuggestion = z.object({
  description: z.string().describe('The suggested billing description.'),
  hours: z.number().min(0).max(24).nullable().describe("Suggested hours (to 0.1), or null when the firm's instructions give no guidance."),
  activityCategory: z.string().nullable().describe('Suggested activity category, or null.'),
  similarEntries: z.array(BillingNoteSimilarEntry).describe('Past entries that sound similar; a warning only.'),
})
export type BillingNoteSuggestion = z.infer<typeof BillingNoteSuggestion>

export const BillingNoteSuggestionData = BillingNoteSuggestion.extend({
  model: z
    .object({ gptCode: z.string().nullable().describe('The GPT code of the model used.'), name: z.string().describe('Its name, for example "Cloudflare AI Gateway · @cf/meta/llama-3.3-70b-instruct-fp8-fast".') })
    .describe('The model that answered.'),
  sent: z
    .object({
      pastEntries: z.number().int().min(0).describe('Past time entries sent.'),
      workstreamNotes: z.number().int().min(0).describe('Past WorkStream notes sent.'),
      instructions: z.boolean().describe('Whether the firm\'s instructions file was sent.'),
    })
    .describe('What was sent besides the note.'),
  totalTokens: z.number().int().min(0).describe('Tokens used.'),
  totalCost: z.number().min(0).describe('Cost in dollars, from the model\'s saved rates.'),
  modelMs: z.number().int().min(0).describe('How long the model took, in milliseconds (API patch 75).'),
})
export type BillingNoteSuggestionData = z.infer<typeof BillingNoteSuggestionData>

/** Rounds hours to 0.1, or null for a value that is not a sensible number of hours. */
function hoursOrNull(value: unknown): number | null {
  const number = typeof value === 'string' ? Number(value) : value
  if (typeof number !== 'number' || !Number.isFinite(number) || number <= 0 || number > 24) return null
  return Math.round(number * 10) / 10
}

const textOf = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '')

/**
 * Reads the model's reply: a JSON object (alone, in a ```json block, or with words around it). Returns null when no
 * description can be found. Hours are rounded to 0.1; a category off the list is kept as the model wrote it.
 */
export function parseBillingNoteReply(text: string): BillingNoteSuggestion | null {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  let raw: unknown
  try {
    raw = JSON.parse(text.slice(start, end + 1))
  } catch {
    return null
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const reply = raw as Record<string, unknown>
  const description = textOf(reply.description, 4000)
  if (!description) return null
  const category = textOf(reply.activityCategory, 120)
  const known = TIME_ENTRY_ACTIVITY_CATEGORIES.find((item) => item.toLowerCase() === category.toLowerCase())
  const similar = Array.isArray(reply.similarEntries) ? reply.similarEntries : []
  return {
    description,
    hours: hoursOrNull(reply.hours),
    activityCategory: known ?? (category || null),
    similarEntries: similar
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object' && !Array.isArray(item))
      .map((item) => ({ date: textOf(item.date, 40), matterNumber: textOf(item.matterNumber, 40) || null, reason: textOf(item.reason, 300) }))
      .filter((item) => item.date || item.reason)
      .slice(0, 5),
  }
}

/**
 * The test on Firm Settings → Billing Rates (the requester, Dec 1, 2026: "a test button ... a pop up with a canned
 * response that can be edited, select the available models, send the message and wait for response"). The note a test
 * starts with; the super admin may change it before sending.
 */
export const BILLING_NOTE_TEST_SAMPLE_NOTE = [
  'Phone call with the client about the trust funding. Went over which accounts still need new beneficiary forms',
  '(two IRAs and the brokerage account) and explained the deed for the lake house. Client will send the account',
  'statements by Friday. Then drafted a follow-up email listing the documents we still need. About 40 minutes in all.',
].join(' ')

/**
 * Sample past time entries a test may send (made up; no client's records), so the similar-entry warning can be tried.
 * The second sounds like the sample note on purpose.
 */
export const BILLING_NOTE_TEST_PAST_ENTRIES = [
  { date: '2026-11-18', matterNumber: '999.1', hours: 0.5, category: 'Drafting', description: 'Draft revocable trust agreement and pour-over will per client instructions.' },
  { date: '2026-11-24', matterNumber: '999.1', hours: 0.7, category: 'Client communication', description: 'Telephone conference with client regarding trust funding; review of beneficiary designations for retirement accounts.' },
  { date: '2026-11-26', matterNumber: '999.0', hours: 0.2, category: 'Administration', description: 'Scan and file signed engagement letter.' },
] as const

/** A test of the billing note: a chosen model and an editable note, with no client's records. */
export const BillingNoteTestBody = z
  .object({
    gptCode: z.string().regex(/^[A-Z0-9]{7}$/).nullable().describe('The GPT code of the model to test, or null for the firm default.'),
    noteText: z.string().trim().min(1).max(BILLING_NOTE_TEXT_MAX_CHARS).describe('The note to send (the sample note, as edited).'),
    workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('The date of the work (YYYY-MM-DD).'),
    samplePastEntries: z.boolean().describe('Send the made-up sample past entries, so the similar-entry warning can be tried.'),
  })
  .strict()
export type BillingNoteTestBody = z.infer<typeof BillingNoteTestBody>

/** What a test answers: the reply as read and as written, what was sent, and how long it took. */
export const BillingNoteTestData = z.object({
  suggestion: BillingNoteSuggestion.nullable().describe('The reply read as a suggestion, or null when it could not be read.'),
  replyText: z.string().describe("The model's reply exactly as written."),
  model: z.object({ gptCode: z.string().describe('The GPT code of the model used.'), name: z.string().describe('Its name.') }).describe('The model that answered.'),
  route: z.string().describe('How the request went: direct, gateway-endpoint, ai-binding or ai-binding-gateway.'),
  sent: z
    .object({
      pastEntries: z.number().int().min(0).describe('Sample past entries sent.'),
      instructions: z.boolean().describe("Whether the firm's instructions file was sent."),
    })
    .describe('What was sent besides the note.'),
  messages: z.array(GptChatMessage).describe('The messages sent to the model (system, then user).'),
  inputTokens: z.number().int().min(0).describe('Tokens read.'),
  outputTokens: z.number().int().min(0).describe('Tokens written (with thinking, for a model that reports it so).'),
  totalTokens: z.number().int().min(0).describe('Tokens used.'),
  totalCost: z.number().min(0).describe("Cost in dollars, from the model's saved rates."),
  modelMs: z.number().int().min(0).describe('Milliseconds the model took, as the GPT Worker measured it.'),
  elapsedMs: z.number().int().min(0).describe('Milliseconds the whole test took in the API.'),
})
export type BillingNoteTestData = z.infer<typeof BillingNoteTestData>
