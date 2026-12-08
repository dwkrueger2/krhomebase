// file: packages/contracts/src/noteCleanup.ts
/**
 * Tidy with AI (voice notes stage V3, `docs/20_Voice_Notes_Plan.md`; the requester, Dec 8, 2026: "Work on the AI tidy
 * design. Keep the toggle but add a tidy button."; API patch 122): the firm's AI model tidies one note on a press of the
 * wand in the note editor.
 *
 *   GET  /v1/firm/note-cleanup        the firm's settings (every staff role)
 *   PUT  /v1/firm/note-cleanup        change them (super admin)
 *   POST /v1/workstream/note-cleanup  tidy one note (staff roles)
 *
 * Decisions (the requester, Dec 7 and Dec 8, 2026):
 *  - Only the note is sent, and only when the person presses Tidy. Every chip and link in it is a numbered token
 *    (`⟦1⟧`) made in the browser, so no client name or address is sent and the model cannot change or drop one. No list
 *    of possible chips and no client record is sent (light context).
 *  - The answer is JSON: the tidied note with every token in place, and the names or numbers that are not chips yet
 *    (`mentions`). It is checked against the note in the API (`noteCleanupProblem`) and shown to the person first;
 *    nothing changes until they press Accept.
 *  - The note and the answer are never saved or logged. The usage and audit rows hold the model, characters and tokens.
 */

import { z } from 'zod'

/** Longest note sent (characters, tokens included), the same as Read with AI takes. */
export const NOTE_CLEANUP_TEXT_MAX_CHARS = 5000
/** Fewest words a note needs before Tidy is offered. */
export const NOTE_CLEANUP_MIN_WORDS = 4
/** Most names the answer may list. */
export const NOTE_CLEANUP_MAX_MENTIONS = 8
/** Longest text of one mention (characters). */
export const NOTE_CLEANUP_MENTION_MAX_CHARS = 80

/** What a mention may be, in the tag words people know. */
export const NOTE_CLEANUP_MENTION_KINDS = ['client', 'matter', 'person', 'lead', 'business'] as const
export type NoteCleanupMentionKind = (typeof NOTE_CLEANUP_MENTION_KINDS)[number]

/** The token that stands for the n-th chip or link: `⟦1⟧`. */
export const noteCleanupToken = (n: number): string => `⟦${n}⟧`
/** Finds every token in a text (global; make a new one per use with `new RegExp`). */
export const NOTE_CLEANUP_TOKEN_PATTERN = '⟦(\\d{1,3})⟧'

/** The numbers of the tokens in a text, in order, repeats kept. */
export function noteCleanupTokens(text: string): number[] {
  return [...text.matchAll(new RegExp(NOTE_CLEANUP_TOKEN_PATTERN, 'g'))].map((match) => Number(match[1]))
}

/** Words in a text, tokens counted as one word each. */
export function noteCleanupWordCount(text: string): number {
  return text.split(/\s+/).filter((word) => /[\p{L}\p{N}⟦]/u.test(word)).length
}

/** The firm's settings (lookup row `lk_kr_note_cleanup`). */
export const NoteCleanupSettings = z.object({
  enabled: z.boolean().describe('Whether people may use Tidy with AI.'),
  hourlyLimit: z.number().int().min(1).max(300).describe('Most notes one person may have tidied in an hour.'),
})
export type NoteCleanupSettings = z.infer<typeof NoteCleanupSettings>
export const DEFAULT_NOTE_CLEANUP_SETTINGS: NoteCleanupSettings = { enabled: true, hourlyLimit: 60 }

export const NoteCleanupSettingsData = z.object({
  settings: NoteCleanupSettings,
  canEdit: z.boolean().describe('True for a super admin, who may change the settings.'),
})
export type NoteCleanupSettingsData = z.infer<typeof NoteCleanupSettingsData>

export const NoteCleanupUpdateBody = z.object({ settings: NoteCleanupSettings }).strict()
export type NoteCleanupUpdateBody = z.infer<typeof NoteCleanupUpdateBody>

export const NoteCleanupBody = z
  .object({
    text: z
      .string()
      .trim()
      .min(1)
      .max(NOTE_CLEANUP_TEXT_MAX_CHARS)
      .describe('The note as plain text, one line per line, each chip and link replaced by its token (⟦1⟧, ⟦2⟧ ...). Never saved or logged.'),
  })
  .strict()
export type NoteCleanupBody = z.infer<typeof NoteCleanupBody>

/** A name or number in the note that is not a chip yet. */
export const NoteCleanupMention = z.object({
  text: z.string().min(1).max(NOTE_CLEANUP_MENTION_MAX_CHARS).describe('The words as they are in the tidied note.'),
  kind: z.enum(NOTE_CLEANUP_MENTION_KINDS).describe('What the model takes it to be.'),
})
export type NoteCleanupMention = z.infer<typeof NoteCleanupMention>

export const NoteCleanupData = z.object({
  note: z.string().describe('The tidied note, plain text with the same tokens, each once.'),
  mentions: z.array(NoteCleanupMention).max(NOTE_CLEANUP_MAX_MENTIONS).describe('Names or numbers that could be tagged; the person decides.'),
  model: z.object({ gptCode: z.string().nullable().describe('The GPT code of the model used.'), name: z.string().describe('Its name.') }).describe('The model that answered.'),
  totalTokens: z.number().int().min(0).describe('Tokens used.'),
  totalCost: z.number().min(0).describe("Cost in dollars, from the model's saved rates."),
  modelMs: z.number().int().min(0).describe('Milliseconds the model took.'),
})
export type NoteCleanupData = z.infer<typeof NoteCleanupData>

/** Every run of digits in a text, tokens left out. */
const digitRuns = (text: string): string[] => text.replace(new RegExp(NOTE_CLEANUP_TOKEN_PATTERN, 'g'), ' ').match(/\d+/g) ?? []
/** Email addresses and web addresses, lower-case. */
const addresses = (text: string): string[] => (text.match(/[^\s@]+@[^\s@]+\.[a-z]{2,}|(?:https?:\/\/|www\.)[^\s]+/gi) ?? []).map((found) => found.toLowerCase().replace(/[.,;:!?)]+$/, ''))

/**
 * Why a tidied note may not be shown, or null when it may (the API's check, shared so the rule has one home):
 *  - every token of the note exactly once, and no other token;
 *  - no run of digits the note did not have (a made-up date, amount, phone or number);
 *  - no email or web address the note did not have;
 *  - between 40% of the note's words and 130% plus five.
 */
export function noteCleanupProblem(sent: string, tidied: string): string | null {
  if (!tidied.trim()) return 'The answer was empty.'
  const want = [...noteCleanupTokens(sent)].sort((a, b) => a - b)
  const got = [...noteCleanupTokens(tidied)].sort((a, b) => a - b)
  if (want.join(',') !== got.join(',')) return 'The answer lost, repeated or added a tag or link.'
  const digits = new Set(digitRuns(sent))
  if (digitRuns(tidied).some((run) => !digits.has(run))) return 'The answer had a number the note did not have.'
  const known = new Set(addresses(sent))
  if (addresses(tidied).some((address) => !known.has(address))) return 'The answer had an email or web address the note did not have.'
  const before = noteCleanupWordCount(sent)
  const after = noteCleanupWordCount(tidied)
  if (after < Math.floor(before * 0.4) || after > Math.ceil(before * 1.3) + 5) return 'The answer was much shorter or longer than the note.'
  return null
}
