// file: packages/contracts/src/contactDuplicates.ts
/**
 * Is this new contact already in KR Homebase? (New contact from a WorkStream note, stage 1; the requester, Dec 2, 2026.)
 *
 * The rule is here so the browser (which looks for matches while the person types) and the API (which checks again at
 * the save, when the browser's list may be out of date) compare in exactly the same way:
 *  - the same email address, ignoring upper and lower case;
 *  - the same phone number, comparing digits only (a leading 1 and an extension do not matter);
 *  - the same name, ignoring case, accents, spaces and punctuation ("Acme, L.L.C." is "ACME LLC").
 * Similar names ("Jon Smith", "John Smith") are the browser's work: they are shown as choices and never refused here.
 *
 * `POST /v1/contacts` and `POST /v1/leads` check only when the request carries `duplicateCheck`; callers that leave it
 * out (Data Import, outside tools) work as before. A refusal is 409 `CONTACT_POSSIBLE_DUPLICATE`.
 */

import { z } from 'zod'

/** Why two contacts look like the same one. */
export const ContactDuplicateReason = z.enum(['email', 'phone', 'name']).describe('What is the same: the email address, the phone number or the name.')
export type ContactDuplicateReason = z.infer<typeof ContactDuplicateReason>

/** Asks for the check. Present: check. Left out: no check, as before. */
export const ContactDuplicateCheck = z
  .object({
    approvedContactIds: z
      .array(z.string().trim().min(1).max(80))
      .max(50)
      .describe('Contacts the person has seen and says are someone else ("Create anyway"). Empty on the first try. Any other match still refuses the save.'),
  })
  .strict()
  .describe('Refuse the save when a contact with the same email, phone or name exists (409 CONTACT_POSSIBLE_DUPLICATE). Left out: no check.')
export type ContactDuplicateCheck = z.infer<typeof ContactDuplicateCheck>

/** One contact that looks the same. Only its id and the reasons: never its details, because tools may call the route. */
export const ContactDuplicateMatch = z.object({
  contactId: z.string().describe('The existing contact.'),
  reasons: z.array(ContactDuplicateReason).min(1).describe('What is the same.'),
})
export type ContactDuplicateMatch = z.infer<typeof ContactDuplicateMatch>

/** `error.details` of 409 `CONTACT_POSSIBLE_DUPLICATE`. */
export const ContactDuplicateDetails = z.object({ matches: z.array(ContactDuplicateMatch).min(1).describe('The contacts not yet approved, best match first.') })
export type ContactDuplicateDetails = z.infer<typeof ContactDuplicateDetails>

/** The error code of a refused save. */
export const CONTACT_POSSIBLE_DUPLICATE = 'CONTACT_POSSIBLE_DUPLICATE'

type MaybeText = string | null | undefined

/** An email as compared: trimmed and lower-case; empty text when there is none. */
export function contactEmailKey(value: MaybeText): string {
  return (value ?? '').trim().toLowerCase()
}

/** A phone as compared: its ten digits (a leading 1 and an extension dropped); a shorter number is too little to compare and gives empty text. */
export function contactPhoneKey(value: MaybeText): string {
  const digits = (value ?? '').replace(/\D/g, '')
  const local = digits.length > 10 && digits.startsWith('1') ? digits.slice(1) : digits
  return local.length >= 10 ? local.slice(0, 10) : ''
}

/** A name as compared: accents removed, "&" read as "and", then letters and digits only, lower-case. */
export function contactNameKey(value: MaybeText): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
}

/** The parts of a contact the check reads. A list field may hold several values. */
export interface ContactDuplicateSubject {
  kind: 'individual' | 'entity'
  firstName?: MaybeText
  lastName?: MaybeText
  preferredName?: MaybeText
  legalName?: MaybeText
  emails?: readonly MaybeText[]
  phones?: readonly MaybeText[]
}

/** The names one contact goes by, as compared. A one-word preferred name ("Bo") is a nickname, not a name to match on. */
function nameKeys(subject: ContactDuplicateSubject): string[] {
  const names =
    subject.kind === 'entity'
      ? [subject.legalName]
      : [`${subject.firstName ?? ''} ${subject.lastName ?? ''}`, /\s/.test((subject.preferredName ?? '').trim()) ? subject.preferredName : '']
  return names.map(contactNameKey).filter(Boolean)
}

/**
 * What is the same between two contacts (empty: nothing). Email and phone are compared between people and businesses
 * alike; names only between two people or two businesses.
 */
export function contactDuplicateReasons(a: ContactDuplicateSubject, b: ContactDuplicateSubject): ContactDuplicateReason[] {
  const shares = (left: readonly string[], right: readonly string[]) => left.some((value) => value && right.includes(value))
  const reasons: ContactDuplicateReason[] = []
  if (shares((a.emails ?? []).map(contactEmailKey), (b.emails ?? []).map(contactEmailKey))) reasons.push('email')
  if (shares((a.phones ?? []).map(contactPhoneKey), (b.phones ?? []).map(contactPhoneKey))) reasons.push('phone')
  if (a.kind === b.kind && shares(nameKeys(a), nameKeys(b))) reasons.push('name')
  return reasons
}
