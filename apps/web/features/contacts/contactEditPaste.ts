// file: apps/web/features/contacts/contactEditPaste.ts
/**
 * Paste into a saved contact (web patch 657; the requester, Dec 5, 2026: "paste into save contacts data but alter the
 * fields so that they are bright blue or orange and have a "revert" button next to each changed field ... a global revert
 * all on near the top"). Pure functions for the contact editor's Paste & fill design (`ContactEditPasteCard`).
 *
 *  - A pasted or AI-read value **replaces** what the field holds. Each changed field keeps the value it had before the
 *    first paste (`PasteMarks`), so it can be put back alone or with every other one ("Revert all").
 *  - **Blue** (`filled`): the field was empty. **Orange** (`replaced`): it held another value. A value the patterns only
 *    guessed is `unsure` (drawn dashed: check it).
 *  - Notes are added under the notes already there, never in their place.
 *  - A person's text gives no business name, and a business's no person's name: those fields of the other kind are left
 *    out. The pasted text is never saved or logged.
 *  - **Phones (web patch 663; the requester, Dec 6, 2026):** the label beside a number says what it is ("o", "ofc", "c",
 *    "cell", "f", "fx"; `features/contacts/contactPaste.ts`, and the AI reading's `phoneKind`); the fax fills the fax
 *    number, and the card shows each number in a phone row of its kind (`ContactEditPasteCard`).
 */

import type { ContactReading } from '@krhomebase/contracts'
import { readContactText, type ContactPhoneKind } from '@/features/contacts/contactPaste'
import type { KRContactDraft, KRContactKind, KRContactRecord } from '@/features/contacts/types'

/** The kinds of business, in the editor's Entity type list (`entity.entity_subtype`). */
export const ENTITY_SUBTYPE_OPTIONS = [['llc', 'LLC'], ['corporation', 'Corporation'], ['partnership', 'Partnership'], ['trust', 'Trust'], ['estate', 'Estate'], ['nonprofit', 'Nonprofit'], ['government', 'Government'], ['sole_prop', 'Sole proprietorship'], ['unknown', 'Unknown']] as const

/**
 * What kind of contact the editor holds, for its header (web patch 667; the requester, Dec 6, 2026: "the header row would
 * do well to state the type of contact we are dealing with ... Lead, Non-Client, Client, Entity (Say "Entity - [Entity
 * Type]"). From the draft, so it follows a change before it is saved:
 *  - a business: "Entity - LLC" (its type's words), with "(Client)" when it holds an open client account;
 *  - a person with an open client account (or the box ticked): "Client";
 *  - a person with a lead not yet converted (`leadLcid`, read with the contact): "Lead";
 *  - anyone else: "Non-Client".
 * A closed client account counts as no account. An account whose proposal is out reads "Proposal Sent" (docs/28).
 */
export function contactTypeLabel(contact: Pick<KRContactRecord, 'kind' | 'isClient' | 'clientStatus' | 'leadLcid' | 'clientStage'>, draft: Pick<KRContactDraft, 'entitySubtype' | 'isClient'>): string {
  const openAccount = contact.isClient && contact.clientStatus !== 'inactive'
  const client = draft.isClient ?? openAccount
  if (contact.kind === 'entity') {
    const subtype = draft.entitySubtype || 'unknown'
    const words = ENTITY_SUBTYPE_OPTIONS.find(([value]) => value === subtype)?.[1] ?? subtype
    return `Entity - ${words}${client ? ` (${contact.clientStage === 'proposal_sent' ? 'Proposal Sent' : 'Client'})` : ''}`
  }
  if (client) return contact.clientStage === 'proposal_sent' ? 'Proposal Sent' : 'Client'
  return contact.leadLcid ? 'Lead' : 'Non-Client'
}

/** The draft fields a paste may change. A business name is the draft's `displayName`. */
export type PasteDraftField = 'firstName' | 'middleName' | 'lastName' | 'suffix' | 'displayName' | 'entitySubtype' | 'email' | 'emailSecondary' | 'phone' | 'phoneSecondary' | 'fax' | 'website' | 'addressLine1' | 'addressLine2' | 'city' | 'state' | 'postalCode' | 'notes'

/** What a changed field held before the first paste, and whether the new value is only a guess. */
export interface PasteMark {
  before: string
  unsure: boolean
}
export type PasteMarks = Partial<Record<PasteDraftField, PasteMark>>

/** How a field looks: `filled` was empty (blue), `replaced` held another value (orange). */
export type PasteTone = 'filled' | 'replaced'

/** The values a paste or a reading gives, by the names of `ContactReadingFields`. */
export type PastedValues = Partial<Record<keyof ContactReading['fields'], string>>

const PERSON_ONLY: ReadonlySet<string> = new Set(['firstName', 'middleName', 'lastName', 'suffix'])
const BUSINESS_ONLY: ReadonlySet<string> = new Set(['legalName', 'entitySubtype'])

/** A value of the draft as text. */
export function draftText(draft: KRContactDraft, field: PasteDraftField): string {
  const value = draft[field as keyof KRContactDraft]
  return typeof value === 'string' ? value : ''
}

/** The same phone whatever its punctuation; other fields by their letters. */
function sameValue(field: PasteDraftField, left: string, right: string): boolean {
  const key = (value: string) => (field === 'phone' || field === 'phoneSecondary' || field === 'fax' ? value.replace(/\D/g, '').slice(-10) : value.trim().toLowerCase())
  return key(left) === key(right)
}

/** What the phone numbers a paste or a reading filled are, by draft field (web patch 663). */
export type PastedPhoneKinds = Partial<Record<'phone' | 'phoneSecondary', ContactPhoneKind>>

/** The kind each phone number is shown as when its label does not say (web patch 666): Office, then Cell. */
export const PHONE_DEFAULT_KIND = { phone: 'office', phoneSecondary: 'cell' } as const

/**
 * The kind a phone number shows: the draft's own, else its default by place (web patch 666, API patch 110). Two drafts
 * that show the same kind hold the same kind, so a label that never said one is not changed by opening and saving.
 *
 * @param field - `phone` or `phoneSecondary`.
 * @param kind - The draft's kind; empty when the saved label does not say.
 * @returns The kind shown.
 */
export function shownPhoneKind(field: 'phone' | 'phoneSecondary', kind: string | null | undefined): string {
  return kind || PHONE_DEFAULT_KIND[field]
}

/**
 * The kind an address shows: the draft's own, else Home for a person and Office (`business`) for a business (web patch
 * 670; the requester, Dec 6, 2026: no empty "Kind", "Home" for individuals and "Office" for entities). An address
 * whose saved link never said a kind shows the default; a new contact's address is saved with it.
 *
 * @param contactKind - A person or a business.
 * @param addressType - The draft's kind; empty when never said.
 * @returns The kind shown.
 */
export function shownAddressType(contactKind: KRContactKind, addressType: string | null | undefined): string {
  return addressType || (contactKind === 'entity' ? 'business' : 'home')
}

const KIND_WORDS: Readonly<Record<ContactPhoneKind, string>> = { office: 'office', cell: 'cell', home: 'home', fax: 'fax', other: 'other' }

/**
 * The fields the patterns read from the text, the ones they only guessed, and what each phone is (web patch 663): the fax
 * goes to the fax number, and numbers past the two phones and the fax go under Notes ("Other number: ... (home)"),
 * because the contact holds no more numbers yet.
 */
export function valuesFromText(text: string): { values: PastedValues; unsure: string[]; kinds: PastedPhoneKinds } {
  const found = readContactText(text)
  const values: PastedValues = { ...found.fields }
  if (found.fax) values.fax = found.fax
  if (found.extraPhones?.length) values.notes = found.extraPhones.map((item) => `Other number: ${item.phone}${item.kind ? ` (${KIND_WORDS[item.kind]})` : ''}`).join('\n')
  return { values, unsure: [...found.guessed], kinds: { ...found.phoneKinds } }
}

/** A reading's values without the phone kinds, and the kinds apart (web patch 663; API patch 109). */
export function splitReadingKinds(fields: ContactReading['fields']): { values: PastedValues; kinds: PastedPhoneKinds } {
  const { phoneKind, phoneSecondaryKind, ...rest } = fields
  const kinds: PastedPhoneKinds = {}
  if (phoneKind) kinds.phone = phoneKind
  if (phoneSecondaryKind) kinds.phoneSecondary = phoneSecondaryKind
  return { values: rest as PastedValues, kinds }
}

/**
 * Puts pasted values into the draft (see the file comment).
 *
 * @param draft - The draft now.
 * @param kind - The contact's kind: a person's draft takes no business name, and the other way round.
 * @param values - The values found.
 * @param unsure - The names of the values that are only guesses.
 * @param marks - The marks so far (each keeps its first `before`).
 * @returns The new draft, the new marks, and the draft fields that changed.
 */
export function pasteIntoDraft(draft: KRContactDraft, kind: KRContactKind, values: PastedValues, unsure: readonly string[], marks: PasteMarks): { draft: KRContactDraft; marks: PasteMarks; changed: PasteDraftField[] } {
  const next = { ...draft } as Record<string, unknown>
  const nextMarks: PasteMarks = { ...marks }
  const changed: PasteDraftField[] = []
  for (const [name, given] of Object.entries(values) as Array<[string, string | undefined]>) {
    const value = given?.trim() ?? ''
    if (!value || (kind === 'entity' ? PERSON_ONLY.has(name) : BUSINESS_ONLY.has(name))) continue
    if (name === 'entitySubtype' && value === 'unknown') continue
    const field = (name === 'legalName' ? 'displayName' : name) as PasteDraftField
    const now = typeof next[field] === 'string' ? (next[field] as string) : ''
    let put = value
    if (field === 'notes' && now.trim()) {
      if (now.includes(value)) continue
      put = `${now.trimEnd()}\n${value}`
    } else if (sameValue(field, now, value)) continue
    next[field] = put
    nextMarks[field] = { before: marks[field]?.before ?? now, unsure: unsure.includes(name) }
    changed.push(field)
  }
  return { draft: next as unknown as KRContactDraft, marks: nextMarks, changed }
}

/** How a field looks now, or null when it holds what it held before the paste (typed back, or never changed). */
export function pasteTone(draft: KRContactDraft, marks: PasteMarks, field: PasteDraftField): PasteTone | null {
  const mark = marks[field]
  if (!mark || draftText(draft, field) === mark.before) return null
  return mark.before.trim() ? 'replaced' : 'filled'
}

/** The fields that still show a paste mark. */
export function markedFields(draft: KRContactDraft, marks: PasteMarks): PasteDraftField[] {
  return (Object.keys(marks) as PasteDraftField[]).filter((field) => pasteTone(draft, marks, field) !== null)
}

/** One field back to what it held before the paste. */
export function revertField(draft: KRContactDraft, marks: PasteMarks, field: PasteDraftField): { draft: KRContactDraft; marks: PasteMarks } {
  const mark = marks[field]
  if (!mark) return { draft, marks }
  const rest = { ...marks }
  delete rest[field]
  return { draft: { ...draft, [field]: mark.before }, marks: rest }
}

/** Every marked field back to what it held before the paste. */
export function revertAll(draft: KRContactDraft, marks: PasteMarks): KRContactDraft {
  let next = draft
  for (const field of Object.keys(marks) as PasteDraftField[]) next = { ...next, [field]: marks[field]!.before }
  return next
}

/**
 * What **Revert all** took back, so **Re-apply** can put it in again (web patch 660; the requester, Dec 5, 2026: "the
 * text in the paste field is still there. Maybe we can switch this to Re Apply").
 */
export interface PasteUndo {
  marks: PasteMarks
  values: Partial<Record<PasteDraftField, string>>
}

/**
 * Every marked field back to what it held before the paste, remembering the pasted values.
 *
 * @returns The draft as saved and what was taken back (null when nothing was marked).
 */
export function undoAll(draft: KRContactDraft, marks: PasteMarks): { draft: KRContactDraft; undone: PasteUndo | null } {
  const fields = markedFields(draft, marks)
  if (!fields.length) return { draft, undone: null }
  const values: Partial<Record<PasteDraftField, string>> = {}
  const kept: PasteMarks = {}
  for (const field of fields) {
    values[field] = draftText(draft, field)
    kept[field] = marks[field]
  }
  return { draft: revertAll(draft, marks), undone: { marks: kept, values } }
}

/** Puts back what Revert all took, with its marks. */
export function reapplyAll(draft: KRContactDraft, undone: PasteUndo): { draft: KRContactDraft; marks: PasteMarks } {
  return { draft: { ...draft, ...undone.values }, marks: { ...undone.marks } }
}

/** What the paste did, in one line. */
export function pasteWords(changed: number): string {
  return changed ? `Changed ${changed} ${changed === 1 ? 'field' : 'fields'}: blue was empty, orange replaced a value. Not saved until Save Changes.` : 'Nothing new could be read from it.'
}
