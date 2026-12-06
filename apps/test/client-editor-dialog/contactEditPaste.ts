// file: apps/test/client-editor-dialog/contactEditPaste.ts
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
 */

import type { ContactReading } from '@krhomebase/contracts'
import { readContactText } from '@/features/contacts/contactPaste'
import type { KRContactDraft, KRContactKind } from '@/features/contacts/types'

/** The draft fields a paste may change. A business name is the draft's `displayName`. */
export type PasteDraftField = 'firstName' | 'middleName' | 'lastName' | 'suffix' | 'displayName' | 'entitySubtype' | 'email' | 'phone' | 'phoneSecondary' | 'fax' | 'website' | 'addressLine1' | 'addressLine2' | 'city' | 'state' | 'postalCode' | 'notes'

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
  const key = (value: string) => (field === 'phone' || field === 'phoneSecondary' ? value.replace(/\D/g, '').slice(-10) : value.trim().toLowerCase())
  return key(left) === key(right)
}

/** The fields the patterns read from the text, and the ones they only guessed. */
export function valuesFromText(text: string): { values: PastedValues; unsure: string[] } {
  const found = readContactText(text)
  return { values: { ...found.fields }, unsure: [...found.guessed] }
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
