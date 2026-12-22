// file: packages/contracts/src/practice.ts
/**
 * Practice accounts (plan `docs/19_Practice_Accounts_Plan.md`; the requester, Dec 7 and Dec 9, 2026: "we always know
 * that it's a practice client and it's automatically excluded from like financial reports ... it only allows
 * presentation to the sandbox ... I want to just make sure that users really can't screw up things by using the
 * Santa Claus account").
 *
 * A practice account is an ordinary client account marked `client.is_practice = 1` (migration 155), owned by one staff
 * member (`client.practice_owner_user_id`), or by nobody: Santa Clause (client 304) is for everyone (migration 166).
 * Everyone may open and use every practice account, also an AI key (API patch 140). Everything works on it as on a real client; only these rules differ, and
 * the API enforces each one:
 *
 *   - Emails go only to staff sign-in emails (`practiceRefusedAddresses`; 422 `PRACTICE_RECIPIENT_NOT_ALLOWED`), with
 *     `[PRACTICE]` at the front of the subject (`practiceSubject`).
 *   - Money is the Stripe sandbox only (422 `PRACTICE_LIVE_NOT_ALLOWED` for live).
 *   - Its documents carry {@link PRACTICE_DOCUMENT_LINE}; its invoices are numbered `P1`, `P2`, ...
 *   - New practice accounts take client numbers 901 to 999; the next real client number ignores them.
 *   - Cross-client financial figures and the WorkStream firm feed leave practice accounts out unless asked.
 *   - Only a super admin sets or clears the mark, and never clears it on an account with history.
 *
 * Routes:
 *   PUT  /v1/clients/{clientId}/practice        set or clear the mark and the owner (super admin)
 *   POST /v1/users/{userId}/practice-account    make a practice account for a user (super admin)
 */

import { z } from 'zod'

/** The first client number a new practice account takes (the requester, Dec 9, 2026: "Reserved 901 to 999"). */
export const PRACTICE_CLIENT_NUMBER_FIRST = 901
/** The last client number a practice account may take. */
export const PRACTICE_CLIENT_NUMBER_LAST = 999
/** A practice account's invoices are numbered `P1`, `P2`, ... (decision 4), so real invoice numbers have no gaps. */
export const PRACTICE_INVOICE_PREFIX = 'P'
/** Put before the subject of every email of a practice account. */
export const PRACTICE_SUBJECT_TAG = '[PRACTICE]'
/** The line every document of a practice account carries at the top (decision 8). */
export const PRACTICE_DOCUMENT_LINE = 'Practice account — not a real bill. No money is owed.'
/** The notice of the Email dialog and the Billing band (the requester: "it has to be pretty prominent"). */
export const PRACTICE_EMAIL_NOTICE = 'You are working on a practice account. Nothing here is sent to a client.'
/** The last name of every practice person (the requester: "Dasher Davis Clause"). */
export const PRACTICE_LAST_NAME = 'Clause'

/**
 * The reindeer first names, in the order a new practice account is offered one (the requester, Dec 9, 2026: "I like
 * the idea of playing on the Reindeer names"). Missus was given to Brynn by migration 155; Santa (client 304) is for everyone.
 */
export const PRACTICE_FIRST_NAMES = ['Rudolph', 'Dasher', 'Dancer', 'Prancer', 'Vixen', 'Comet', 'Cupid', 'Donner', 'Blitzen', 'Olive', 'Sparkle', 'Jingle', 'Twinkle', 'Tinsel', 'Snowflake'] as const

/** True for a client number in the practice block (901 to 999). */
export function isPracticeClientNumber(value: string | null | undefined): boolean {
  const digits = (value ?? '').trim()
  if (!/^\d+$/.test(digits)) return false
  const number = Number(digits)
  return number >= PRACTICE_CLIENT_NUMBER_FIRST && number <= PRACTICE_CLIENT_NUMBER_LAST
}

/** The lowest free practice client number, or null when 901 to 999 are all taken. */
export function nextPracticeClientNumber(taken: readonly string[]): string | null {
  const used = new Set(taken.map((value) => Number(value.trim())).filter((value) => Number.isFinite(value)))
  for (let number = PRACTICE_CLIENT_NUMBER_FIRST; number <= PRACTICE_CLIENT_NUMBER_LAST; number += 1) {
    if (!used.has(number)) return String(number)
  }
  return null
}

/** The next practice invoice number: `P` and one more than the highest `P` number already used (`P1` first). */
export function nextPracticeInvoiceNumber(existing: readonly string[]): string {
  let highest = 0
  for (const value of existing) {
    const found = /^P(\d+)$/i.exec(value.trim())
    if (found) highest = Math.max(highest, Number(found[1]))
  }
  return `${PRACTICE_INVOICE_PREFIX}${highest + 1}`
}

/** The subject with `[PRACTICE]` in front, once. */
export function practiceSubject(subject: string): string {
  const trimmed = subject.trim()
  return trimmed.startsWith(PRACTICE_SUBJECT_TAG) ? trimmed : `${PRACTICE_SUBJECT_TAG} ${trimmed}`
}

/**
 * The addresses of one email that a practice account may not send to: every address (To and Cc, any case) that is not
 * one of `allowed` (the staff users' sign-in emails). Empty: the email may go.
 */
export function practiceRefusedAddresses(addresses: readonly string[], allowed: readonly string[]): string[] {
  const permitted = new Set(allowed.map((value) => value.trim().toLowerCase()).filter(Boolean))
  return Array.from(new Set(addresses.map((value) => value.trim().toLowerCase()).filter((value) => value && !permitted.has(value))))
}

/**
 * The name offered for a user's practice account: a reindeer first name not yet used by another practice person, the
 * user's own first name as the middle name, and Clause (the requester: "Switch the first name with the middle name. So
 * Dasher Clause is 'Dasher Davis Clause'").
 */
export function practiceNameFor(userFirstName: string | null | undefined, takenFirstNames: readonly string[]): { firstName: string; middleName: string | null; lastName: string } {
  const taken = new Set(takenFirstNames.map((value) => value.trim().toLowerCase()))
  const firstName = PRACTICE_FIRST_NAMES.find((name) => !taken.has(name.toLowerCase())) ?? `Elf${taken.size + 1}`
  const middle = (userFirstName ?? '').trim()
  return { firstName, middleName: middle || null, lastName: PRACTICE_LAST_NAME }
}

/** The display name of a practice person (`Dasher Davis Clause`). */
export function practiceDisplayName(name: { firstName: string; middleName: string | null; lastName: string }): string {
  return [name.firstName, name.middleName, name.lastName].filter(Boolean).join(' ')
}

/** One staff address a practice account's email may go to. */
export const PracticeStaffAddress = z.object({
  email: z.string().describe("A staff user's sign-in email."),
  label: z.string().describe('Whose it is (`<staff code> - <name>`).'),
  userId: z.string().describe('The user id.'),
  isViewer: z.boolean().optional().describe('The signed-in person: the dialog starts with this address (Send to me). Left out by an older API.'),
})
export type PracticeStaffAddress = z.infer<typeof PracticeStaffAddress>

/** What a send dialog of a practice account needs: the only addresses the API accepts. */
export const PracticeRecipients = z.object({
  staff: z.array(PracticeStaffAddress).describe("Every active staff user's sign-in email, by name; the signed-in person's is the default (Send to me)."),
  notice: z.string().describe('The notice the dialog shows (PRACTICE_EMAIL_NOTICE).'),
})
export type PracticeRecipients = z.infer<typeof PracticeRecipients>

/** A user's practice account, as the Users list and the Employee card show it. */
export const PracticeAccountSummary = z.object({
  clientId: z.string().describe('The practice client account id.'),
  clientNumber: z.string().describe('Its client number (304 for Santa Clause, 901 and on for the rest).'),
  displayName: z.string().describe("The practice account's name (Rudolph Daniel Clause)."),
})
export type PracticeAccountSummary = z.infer<typeof PracticeAccountSummary>

/** Path of the mark route. */
export const ClientPracticeParams = z.object({ clientId: z.string().min(1).max(80).describe('The client account id.') })
export type ClientPracticeParams = z.infer<typeof ClientPracticeParams>

/** Sets or clears the practice mark of a client account (super admin). */
export const ClientPracticeBody = z
  .object({
    isPractice: z.boolean().describe('True marks the account as practice; false clears the mark. Changing it either way is refused while the account has invoices, payments, register rows or time entries.'),
    ownerUserId: z.string().min(1).max(80).nullable().default(null).describe('The staff member the practice account belongs to; null, nobody.'),
  })
  .strict()
export type ClientPracticeBody = z.infer<typeof ClientPracticeBody>

/** The mark after a save. */
export const ClientPracticeData = z.object({
  clientId: z.string().describe('The client account id.'),
  clientNumber: z.string().describe('Its client number.'),
  isPractice: z.boolean().describe('The account is a practice account.'),
  ownerUserId: z.string().nullable().describe('The staff member it belongs to, or null.'),
})
export type ClientPracticeData = z.infer<typeof ClientPracticeData>

/** Path of the make-a-practice-account route. */
export const UserPracticeAccountParams = z.object({ userId: z.string().min(1).max(80).describe('The user the practice account is for.') })
export type UserPracticeAccountParams = z.infer<typeof UserPracticeAccountParams>

/** Makes a practice account for a user; every field may be left out to take the suggestion. */
export const UserPracticeAccountBody = z
  .object({
    firstName: z.string().trim().min(1).max(60).optional().describe('The practice first name; left out, the next free reindeer name.'),
  })
  .strict()
export type UserPracticeAccountBody = z.infer<typeof UserPracticeAccountBody>

/** The practice account that was made. */
export const UserPracticeAccountData = PracticeAccountSummary.extend({
  userId: z.string().describe('The user it belongs to.'),
  contactId: z.string().describe('The practice person (individual) id.'),
})
export type UserPracticeAccountData = z.infer<typeof UserPracticeAccountData>

/** Error codes of practice accounts, for the routes' lists. */
export const PRACTICE_ERROR_CODES = {
  recipient: 'PRACTICE_RECIPIENT_NOT_ALLOWED',
  live: 'PRACTICE_LIVE_NOT_ALLOWED',
  history: 'PRACTICE_HAS_HISTORY',
  owner: 'PRACTICE_OWNER_NOT_FOUND',
  exists: 'PRACTICE_ACCOUNT_EXISTS',
  numbers: 'PRACTICE_NUMBERS_FULL',
  client: 'PRACTICE_CLIENT_NOT_FOUND',
  unavailable: 'PRACTICE_UNAVAILABLE',
} as const
