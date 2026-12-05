// file: apps/web/features/contacts/newContactSteps.ts
/**
 * Several contacts in one paste (web patch 657; the requester, Dec 4 and Dec 5, 2026: "Often we have 2 clients or contact
 * information in the pasted info"; "limit it to 5 discoverable contacts"). Pure functions.
 *
 * Read with AI may answer the main contact and up to four others (`ContactReading.others`, API patch 105). Each becomes
 * a step the person moves through with `‹ 2 of 3 ›`:
 *  - **The New contact box** (`WorkstreamNewContact`): step 1 is the box's own form; every other step is a fresh form
 *    filled from its reading. Each starts as **Non-client** (or Business), never Client: making a client account is the
 *    person's own choice.
 *  - **The contact editor** (`ContactEditDialog`): the reading whose name is nearest the contact being edited fills the
 *    editor (`readingForContact`); the others are steps whose Create adds a related contact.
 */

import type { ContactReading, ContactReadingOther } from '@krhomebase/contracts'
import { newContactForm, withReading, type NewContactField, type NewContactForm } from './newContactForm'

/** The most contacts one paste may give: the main one and four others. */
export const MAX_DISCOVERED_CONTACTS = 5

/** One person or business in the text. `result` is what Create or Use gave; null while open. */
export interface NewContactStep<Result> {
  /** Where the form started (for "is it changed"). */
  start: NewContactForm
  form: NewContactForm
  /** The fields the AI filled, for the Check marks' count. */
  filled: readonly NewContactField[]
  /** The text's words for how they are linked ("wife"); '' for the main contact. */
  relation: string
  result: Result | null
}

/** A step for the main form. */
export function mainStep<Result>(form: NewContactForm, start: NewContactForm = form): NewContactStep<Result> {
  return { start, form, filled: [], relation: '', result: null }
}

/**
 * A step for each other contact in a reading, at most four, each a new form that starts as Non-client or Business.
 *
 * @param others - The reading's other contacts.
 * @param room - How many steps there may still be (the box already holds `MAX_DISCOVERED_CONTACTS - room`).
 */
export function otherSteps<Result>(others: readonly ContactReadingOther[] | undefined, room = MAX_DISCOVERED_CONTACTS - 1): NewContactStep<Result>[] {
  return (others ?? []).slice(0, Math.max(0, room)).map((other) => {
    const start = newContactForm()
    const read = withReading(start, other)
    return { start, form: read.form, filled: read.filled, relation: other.relation, result: null }
  })
}

/** "2 of 3 · wife", or "1 of 3" for the main contact. */
export function stepLabel(index: number, count: number, relation = ''): string {
  return `${index + 1} of ${count}${relation ? ` · ${relation}` : ''}`
}

/** The next step still open after `index`, else the first open one before it, else null. */
export function nextOpenStep<Result>(steps: readonly NewContactStep<Result>[], index: number): number | null {
  const order = [...steps.keys()].filter((at) => at > index).concat([...steps.keys()].filter((at) => at < index))
  return order.find((at) => !steps[at]!.result) ?? null
}

/** The results in step order (the chips go into the note in this order). */
export function stepResults<Result>(steps: readonly NewContactStep<Result>[]): Result[] {
  return steps.flatMap((step) => (step.result ? [step.result] : []))
}

/** Words of a name, lower-case, without accents. */
const nameWords = (value: string): string[] =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? []

/** The contact being edited, as far as names go. */
export interface EditedName {
  kind: 'individual' | 'entity'
  firstName: string
  lastName: string
  legalName: string
}

/** How near a reading's name is to the edited contact: the share of the contact's name words it has. */
function nameScore(reading: Pick<ContactReading, 'fields' | 'kind'>, contact: EditedName): number {
  const wanted = nameWords(contact.kind === 'entity' ? contact.legalName : `${contact.firstName} ${contact.lastName}`)
  if (!wanted.length) return 0
  const given = new Set(nameWords(reading.kind === 'entity' ? (reading.fields.legalName ?? '') : `${reading.fields.firstName ?? ''} ${reading.fields.lastName ?? ''}`))
  const kindBonus = reading.kind === (contact.kind === 'entity' ? 'entity' : 'individual') ? 0.01 : 0
  return wanted.filter((word) => given.has(word)).length / wanted.length + kindBonus
}

/**
 * Which reading is the contact being edited: the one whose name is nearest; the main reading when none is nearer. The
 * main reading then becomes one of the others (relation "").
 */
export function readingForContact(reading: Pick<ContactReading, 'fields' | 'kind' | 'dropped' | 'others'>, contact: EditedName): { self: Pick<ContactReading, 'fields' | 'kind'>; others: ContactReadingOther[] } {
  const others = reading.others ?? []
  const mainScore = nameScore(reading, contact)
  let best = -1
  let bestScore = mainScore
  others.forEach((other, at) => {
    const score = nameScore(other, contact)
    if (score > bestScore) {
      best = at
      bestScore = score
    }
  })
  if (best < 0) return { self: reading, others: [...others] }
  const main: ContactReadingOther = { kind: reading.kind, fields: reading.fields, dropped: reading.dropped, relation: '' }
  return { self: others[best]!, others: [main, ...others.filter((_other, at) => at !== best)] }
}
