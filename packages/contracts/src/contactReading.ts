// file: packages/contracts/src/contactReading.ts
/**
 * Read with AI (stage 2 of `++`; the requester's plan, approved Dec 2, 2026; API patch 87): the firm's AI model reads the
 * text a person pasted into the New contact box and answers the contact's fields.
 *
 *   GET  /v1/firm/contact-reading        the firm's settings (every staff role)
 *   PUT  /v1/firm/contact-reading        change them (super admin)
 *   POST /v1/contacts/read-text          read one pasted text (people who may add contacts)
 *   POST /v1/firm/contact-reading/test   try it on a chosen model with a made-up sample (super admin)
 *
 * Decisions (the requester, Dec 2, 2026):
 *  - Only the pasted text is sent, and only when the person presses the button. No client records and no WorkStream note.
 *  - The text and the answer are never saved or logged. The usage row holds the model, tokens and cost.
 *  - A value that is not in the text is dropped (`apps/api/src/features/contact-reading/grounding.ts`), so a made-up email
 *    or phone never reaches the form. Nothing is created here: the person checks the fields and presses Create.
 *  - The instructions are built in; there is no file to upload.
 */

import { z } from 'zod'
import { GptChatMessage } from './gpt.ts'

/** Longest pasted text (characters), the same as the box takes. */
export const CONTACT_READING_TEXT_MAX_CHARS = 5000
/** Longest notes the model may suggest (characters). */
export const CONTACT_READING_NOTES_MAX_CHARS = 1000

/** The kinds of business the model may answer, as KR Homebase stores them. */
export const CONTACT_READING_BUSINESS_KINDS = ['llc', 'corporation', 'partnership', 'trust', 'estate', 'nonprofit', 'government', 'sole_prop'] as const

/**
 * What a phone number is, from the label beside it in the text ("o", "ofc", "office"; "c", "cell", "mobile"; "h",
 * "home"; API patch 109, the requester, Dec 6, 2026). A fax number has its own field.
 */
export const CONTACT_READING_PHONE_KINDS = ['office', 'cell', 'home', 'other'] as const
export type ContactReadingPhoneKind = (typeof CONTACT_READING_PHONE_KINDS)[number]

/** The firm's settings (lookup row `lk_kr_contact_reading`). */
export const ContactReadingSettings = z.object({
  enabled: z.boolean().describe('Whether people may use Read with AI.'),
  hourlyLimit: z.number().int().min(1).max(1000).describe('Most texts one person may have read in an hour.'),
})
export type ContactReadingSettings = z.infer<typeof ContactReadingSettings>
export const DEFAULT_CONTACT_READING_SETTINGS: ContactReadingSettings = { enabled: true, hourlyLimit: 300 }

export const ContactReadingSettingsData = z.object({
  settings: ContactReadingSettings,
  canEdit: z.boolean().describe('True for a super admin, who may change the settings.'),
})
export type ContactReadingSettingsData = z.infer<typeof ContactReadingSettingsData>

export const ContactReadingUpdateBody = z.object({ settings: ContactReadingSettings }).strict()
export type ContactReadingUpdateBody = z.infer<typeof ContactReadingUpdateBody>

const readText = z.string().trim().min(1).max(CONTACT_READING_TEXT_MAX_CHARS)

export const ContactReadingBody = z.object({ text: readText.describe('The pasted text. Never saved or logged.') }).strict()
export type ContactReadingBody = z.infer<typeof ContactReadingBody>

const field = (words: string) => z.string().optional().describe(words)

/** The fields found; one the text does not give is left out. */
export const ContactReadingFields = z.object({
  firstName: field('First name.'),
  middleName: field('Middle name.'),
  lastName: field('Last name.'),
  suffix: field('Suffix, for example Jr.'),
  legalName: field('Business name.'),
  entitySubtype: z.enum(CONTACT_READING_BUSINESS_KINDS).optional().describe('Kind of business.'),
  email: field('Email address, lower-case.'),
  phone: field('Phone, (555) 010-0000: an office, work or main number first.'),
  phoneKind: z.enum(CONTACT_READING_PHONE_KINDS).optional().describe('What the phone is, from its label in the text (API patch 109).'),
  phoneSecondary: field('Second phone: a cell number when there is one.'),
  phoneSecondaryKind: z.enum(CONTACT_READING_PHONE_KINDS).optional().describe('What the second phone is (API patch 109).'),
  fax: field('Fax number, (555) 010-0000 (API patch 109).'),
  website: field('Web address with https://.'),
  addressLine1: field('Street.'),
  addressLine2: field('Suite or unit.'),
  city: field('City.'),
  state: field('Two-letter state.'),
  postalCode: field('ZIP.'),
  notes: field('Other useful details from the text.'),
})
export type ContactReadingFields = z.infer<typeof ContactReadingFields>
export type ContactReadingField = keyof ContactReadingFields

/**
 * Other people and businesses in the same text (API patch 105; the requester, Dec 4, 2026: "Often we have 2 clients or
 * contact information in the pasted info"; limit it to 5 discoverable contacts): the main contact and at most four more.
 */
export const CONTACT_READING_MAX_OTHERS = 4
/** Longest relation words ("wife", "co-trustee") kept for another contact. */
export const CONTACT_READING_RELATION_MAX_CHARS = 60

const readingKind = z.enum(['individual', 'entity']).nullable().describe('A person or a business; null when the text does not say.')
const readingDropped = z.array(z.string()).describe('Names of fields whose answer was not in the text, so it was left out.')

/** Another contact in the text, checked against it as the main one is. */
export const ContactReadingOther = z.object({
  kind: readingKind,
  fields: ContactReadingFields,
  dropped: readingDropped,
  relation: z.string().max(CONTACT_READING_RELATION_MAX_CHARS).describe('How the text links them to the main contact ("wife", "his company"); "" when it does not say.'),
})
export type ContactReadingOther = z.infer<typeof ContactReadingOther>

/** One reading, after the values that are not in the text were dropped. */
export const ContactReading = z.object({
  kind: readingKind,
  fields: ContactReadingFields,
  dropped: readingDropped,
  others: z
    .array(ContactReadingOther)
    .max(CONTACT_READING_MAX_OTHERS)
    .optional()
    .describe('Other people or businesses the text gives details for, at most four, each with a name (API patch 105). Left out by an older API.'),
})
export type ContactReading = z.infer<typeof ContactReading>

const ReadingModel = z.object({ gptCode: z.string().nullable().describe('The GPT code of the model used.'), name: z.string().describe('Its name.') }).describe('The model that answered.')

export const ContactReadingData = ContactReading.extend({
  model: ReadingModel,
  totalTokens: z.number().int().min(0).describe('Tokens used.'),
  totalCost: z.number().min(0).describe("Cost in dollars, from the model's saved rates."),
  modelMs: z.number().int().min(0).describe('Milliseconds the model took.'),
})
export type ContactReadingData = z.infer<typeof ContactReadingData>

/** The made-up text a test starts with; the super admin may change it. */
export const CONTACT_READING_TEST_SAMPLE = [
  'thx so much, talk soon!',
  '',
  'Jordan Q. Sample | Office Mgr',
  'Sample & Sons Electric, LLC',
  '4120 Made Up Ln, Ste 210 - Frisco Texas 75034',
  'o 972.555.0142  c 214.555.0187  fax 972.555.0199',
  'jordan.sample [at] sampleelectric.example  /  www.sampleelectric.example',
  'Ask for Riley at the front desk. Closed Fridays.',
].join('\n')

export const ContactReadingTestBody = z
  .object({
    gptCode: z.string().regex(/^[A-Z0-9]{7}$/).nullable().describe('The GPT code of the model to test, or null for the firm default.'),
    text: readText.describe('The text to send (the sample, as edited).'),
  })
  .strict()
export type ContactReadingTestBody = z.infer<typeof ContactReadingTestBody>

/** What a test answers: the reading, the reply as written, what was sent, and how long it took. */
export const ContactReadingTestData = z.object({
  reading: ContactReading.nullable().describe('The reply as read, or null when it could not be read.'),
  replyText: z.string().describe("The model's reply exactly as written."),
  model: ReadingModel,
  route: z.string().describe('How the request went: direct, gateway-endpoint, ai-binding or ai-binding-gateway.'),
  messages: z.array(GptChatMessage).describe('The messages sent to the model.'),
  inputTokens: z.number().int().min(0).describe('Tokens read.'),
  outputTokens: z.number().int().min(0).describe('Tokens written.'),
  totalTokens: z.number().int().min(0).describe('Tokens used.'),
  totalCost: z.number().min(0).describe("Cost in dollars, from the model's saved rates."),
  modelMs: z.number().int().min(0).describe('Milliseconds the model took, as the GPT Worker measured it.'),
  elapsedMs: z.number().int().min(0).describe('Milliseconds the whole test took in the API.'),
})
export type ContactReadingTestData = z.infer<typeof ContactReadingTestData>
