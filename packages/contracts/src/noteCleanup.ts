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
 *
 * Stage V3b (API patch 123; the requester, Dec 8, 2026, decision 4 of the plan):
 *  - A mention also carries a short `hint` (its role in the note) and up to three `variants` (other spellings), so the
 *    browser can match it against the contact list, leads and staff it already holds. The list is never sent.
 *  - The answer may hold up to three `tasks` the note implies (what, who as said, when as said, why); KR Homebase, not the
 *    model, chooses the person and the date (stage V3d). A task may name a token; a number or address it holds must be
 *    the note's.
 *  - The instructions have two parts: part 1 is built in and fixes the JSON; part 2 is the firm's own Markdown file
 *    (`instructions`, uploaded by a super admin), added after part 1 and unable to change the shape, because every
 *    check still runs.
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

/** Longest role hint of a mention (characters). */
export const NOTE_CLEANUP_MENTION_HINT_MAX_CHARS = 60
/** Most other spellings of a mention. */
export const NOTE_CLEANUP_MAX_VARIANTS = 3
/** Longest other spelling (characters). */
export const NOTE_CLEANUP_VARIANT_MAX_CHARS = 40
/** Most task suggestions in one answer. */
export const NOTE_CLEANUP_MAX_TASKS = 3
/** Longest task title (characters). */
export const NOTE_CLEANUP_TASK_WHAT_MAX_CHARS = 120
/** Longest staff name or deadline phrase in a task (characters). */
export const NOTE_CLEANUP_TASK_PHRASE_MAX_CHARS = 60
/** Longest "why" of a task (characters). */
export const NOTE_CLEANUP_TASK_WHY_MAX_CHARS = 200
/** Largest firm instructions file (characters): it is sent with every tidy, so it stays short. */
export const NOTE_CLEANUP_INSTRUCTIONS_MAX_CHARS = 12_000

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
  hourlyLimit: z.number().int().min(1).max(1000).describe('Most notes one person may have tidied in an hour.'),
})
export type NoteCleanupSettings = z.infer<typeof NoteCleanupSettings>
export const DEFAULT_NOTE_CLEANUP_SETTINGS: NoteCleanupSettings = { enabled: true, hourlyLimit: 300 }

/** The firm's instructions file (part 2) as stored; never anything else from the bucket. */
export const NoteCleanupInstructions = z.object({
  exists: z.boolean().describe('False until a super admin uploads the file; the built-in instructions alone are sent then.'),
  markdown: z.string().describe("The firm's instructions, Markdown."),
  updatedAt: z.string().nullable().describe('When the file was last uploaded (ISO time).'),
  updatedByName: z.string().nullable().describe('Who uploaded it last.'),
})
export type NoteCleanupInstructions = z.infer<typeof NoteCleanupInstructions>

export const NoteCleanupSettingsData = z.object({
  settings: NoteCleanupSettings,
  instructions: NoteCleanupInstructions,
  canEdit: z.boolean().describe('True for a super admin, who may change the settings and upload the instructions.'),
})
export type NoteCleanupSettingsData = z.infer<typeof NoteCleanupSettingsData>

export const NoteCleanupUpdateBody = z
  .object({
    settings: NoteCleanupSettings.optional().describe('The new settings; left out, they stay.'),
    instructionsMarkdown: z.string().min(1).max(NOTE_CLEANUP_INSTRUCTIONS_MAX_CHARS).optional().describe("The firm's new instructions file (Markdown); left out, it stays. The earlier copy is kept in the history folder."),
  })
  .strict()
  .refine((body) => body.settings !== undefined || body.instructionsMarkdown !== undefined, { message: 'Send the settings, the instructions, or both.' })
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
  kind: z.enum(NOTE_CLEANUP_MENTION_KINDS).describe('What the model takes it to be (a hint for ordering matches only).'),
  hint: z.string().max(NOTE_CLEANUP_MENTION_HINT_MAX_CHARS).describe('Its role in the note in a few words ("caller about the funding"), or empty.'),
  variants: z.array(z.string().min(1).max(NOTE_CLEANUP_VARIANT_MAX_CHARS)).max(NOTE_CLEANUP_MAX_VARIANTS).describe('Other spellings to try ("Robert Smith" for "Bob Smith").'),
})
export type NoteCleanupMention = z.infer<typeof NoteCleanupMention>

/** A task the note implies (stage V3d). KR Homebase chooses the person and the date from `who` and `when`. */
export const NoteCleanupTask = z.object({
  what: z.string().min(1).max(NOTE_CLEANUP_TASK_WHAT_MAX_CHARS).describe('A short task title; it may hold a token of the note.'),
  who: z.string().max(NOTE_CLEANUP_TASK_PHRASE_MAX_CHARS).describe('The staff member named to do it, as written, or empty.'),
  when: z.string().max(NOTE_CLEANUP_TASK_PHRASE_MAX_CHARS).describe('The deadline as written ("by Friday"), or empty.'),
  why: z.string().max(NOTE_CLEANUP_TASK_WHY_MAX_CHARS).describe('The words of the tidied note it comes from.'),
})
export type NoteCleanupTask = z.infer<typeof NoteCleanupTask>

export const NoteCleanupData = z.object({
  note: z.string().describe('The tidied note, plain text with the same tokens, each once.'),
  mentions: z.array(NoteCleanupMention).max(NOTE_CLEANUP_MAX_MENTIONS).describe('Names or numbers that could be tagged; the person decides.'),
  tasks: z.array(NoteCleanupTask).max(NOTE_CLEANUP_MAX_TASKS).describe('Tasks the note implies; shown as suggestions, never added by themselves.'),
  firmInstructions: z.boolean().describe("Whether the firm's instructions file (part 2) was sent."),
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
 * Why a task suggestion may not be shown, or null when it may: a token the note does not have, or a number or address
 * the note did not have, in its title, person, deadline or reason.
 */
export function noteCleanupTaskProblem(sent: string, task: Pick<NoteCleanupTask, 'what' | 'who' | 'when' | 'why'>): string | null {
  const words = `${task.what} ${task.who} ${task.when} ${task.why}`
  const tokens = new Set(noteCleanupTokens(sent))
  if (noteCleanupTokens(words).some((n) => !tokens.has(n))) return 'The task named a tag the note does not have.'
  const digits = new Set(digitRuns(sent))
  if (digitRuns(words).some((run) => !digits.has(run))) return 'The task had a number the note did not have.'
  const known = new Set(addresses(sent))
  if (addresses(words).some((address) => !known.has(address))) return 'The task had an email or web address the note did not have.'
  return null
}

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

/**
 * The made-up note the super admin's Tidy test starts with (API patch 134; GPT Performance Reports); it may be edited.
 * Dictation style, with a misheard word, a name to tag, a task and a deadline: what Tidy is for. Nobody real.
 */
export const NOTE_CLEANUP_TEST_SAMPLE_NOTE = [
  'called jordan sample this morning about the trust funding um he says the deed to the lake house is still with the title company',
  'he wants us to check with riley at sample title and get the recorded copy by friday',
  'also he asked if his daughter can be the successor trustee instead of his brother so we should re draft the amendment',
].join(' ')
