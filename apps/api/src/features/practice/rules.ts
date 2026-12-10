// file: apps/api/src/features/practice/rules.ts
/**
 * Practice accounts (plan `docs/19_Practice_Accounts_Plan.md`, sections 4.1, 4.8 and 7.1; the requester, Dec 9, 2026:
 * "Super admin only", "one for each user", "the Reindeer names"; migration 155 first). Super admin only; closed to
 * outside tools (decision 9 lets tools use a practice account like any client, never set the mark).
 *
 * Marking (`setClientPractice`):
 *   1. The account must exist (404 `PRACTICE_CLIENT_NOT_FOUND`).
 *   2. The mark changes either way only while the account has no billing history: time entries, invoices, payments
 *      or register rows (409 `PRACTICE_HAS_HISTORY`, the counts in `details`). Real money never leaves the reports by
 *      a click, and a practice account's sandbox payments never become real ones. The owner may change at any time.
 *   3. The owner must be an active user (422 `PRACTICE_OWNER_NOT_FOUND`) who owns no other practice account (409
 *      `PRACTICE_ACCOUNT_EXISTS`). Clearing the mark clears the owner.
 *   4. One batch: the client row and its `audit_log` row (resource `clients`, `PRACTICE`).
 *
 * A user's practice account (`createPracticeAccount`; the requester: "We will have to wire this in to the create user
 * and suggest a practice account"):
 *   1. The user must be active (422 `PRACTICE_OWNER_NOT_FOUND`) and own none yet (409 `PRACTICE_ACCOUNT_EXISTS`).
 *   2. The name: the first name sent, else the next reindeer name no practice person has (`practiceNameFor`); the
 *      user's own first name (preferred name first) as the middle name; Clause.
 *   3. The number: the lowest free number from 901 to 999 (409 `PRACTICE_NUMBERS_FULL`).
 *   4. One batch, as `POST /v1/contacts` with a client account makes one: the person (a new ICID), the client account
 *      (marked practice, the owner set), its General Matter `<number>.0` with the primary-client party, and the audit
 *      row. A taken ICID or number is chosen again (six tries).
 */

import {
  nextPracticeClientNumber,
  practiceDisplayName,
  practiceNameFor,
  PRACTICE_LAST_NAME,
  type ClientPracticeBody,
  type ClientPracticeData,
  type UserPracticeAccountBody,
  type UserPracticeAccountData,
} from '@krhomebase/contracts'
import type { ContactEditQueries } from '../contact-edits/queries.ts'
import { generatePublicCode, type Actor } from '../contact-edits/rules.ts'
import type { PracticeQueries } from './queries.ts'

/** A refusal: code, HTTP status, a plain sentence. */
export class PracticeError extends Error {
  constructor(
    readonly code: string,
    readonly status: 404 | 409 | 422,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'PracticeError'
  }
}

/** How many tries a new practice account gets when its ICID or number is taken at the same moment. */
const CREATE_ATTEMPTS = 6

/** The owner must be an active user who owns no other practice account. */
async function checkOwner(q: PracticeQueries, ownerUserId: string, clientId: string | null): Promise<void> {
  const user = await q.user(ownerUserId)
  if (!user || Number(user.is_active) !== 1) throw new PracticeError('PRACTICE_OWNER_NOT_FOUND', 422, 'The practice account must belong to an active user.')
  const owned = await q.ownedBy(ownerUserId)
  if (owned && owned.id !== clientId) {
    throw new PracticeError('PRACTICE_ACCOUNT_EXISTS', 409, `That user already has a practice account (${owned.client_number} ${owned.display_name}).`, { clientId: owned.id, clientNumber: owned.client_number })
  }
}

/** Sets or clears a client account's practice mark and owner (super admin). */
export async function setClientPractice(q: PracticeQueries, clientId: string, body: ClientPracticeBody, actor: Actor, now: string): Promise<ClientPracticeData> {
  const client = await q.client(clientId)
  if (!client) throw new PracticeError('PRACTICE_CLIENT_NOT_FOUND', 404, 'No such client account.')
  const wasPractice = Number(client.is_practice ?? 0) === 1
  const ownerUserId = body.isPractice ? body.ownerUserId : null
  if (wasPractice !== body.isPractice) {
    const history = await q.history(clientId)
    const counts = { timeEntries: Number(history.time_entries), invoices: Number(history.invoices), payments: Number(history.payments), registerRows: Number(history.ledger_entries) }
    if (Object.values(counts).some((count) => count > 0)) {
      throw new PracticeError(
        'PRACTICE_HAS_HISTORY',
        409,
        body.isPractice ? 'This account has billing history, so it cannot become a practice account.' : 'This practice account has billing history, so it stays a practice account.',
        counts,
      )
    }
  }
  if (ownerUserId) await checkOwner(q, ownerUserId, clientId)
  await q.run([
    q.setPractice(clientId, body.isPractice, ownerUserId, now),
    q.audit({
      requestId: actor.requestId,
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      resource: 'clients',
      action: 'PRACTICE',
      targetTable: 'client',
      targetId: clientId,
      clientId,
      newJson: { isPractice: body.isPractice, ownerUserId, was: { isPractice: wasPractice, ownerUserId: client.practice_owner_user_id } },
    }),
  ])
  return { clientId, clientNumber: client.client_number, isPractice: body.isPractice, ownerUserId }
}

/** True when a batch failed on a taken ICID or client number (the caller chooses again). */
function isRetryableClash(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /individual\.icid|individual_icid|client\.client_number|client_client_number|matter\.matter_number|matter_matter_number/.test(message)
}

/** Makes a user's practice account with its General Matter (super admin). */
export async function createPracticeAccount(q: PracticeQueries, edits: ContactEditQueries, userId: string, body: UserPracticeAccountBody, actor: Actor, now: string): Promise<UserPracticeAccountData> {
  await checkOwner(q, userId, null)
  const user = (await q.user(userId))!
  const userFirstName = user.preferred_name?.trim() || user.first_name?.trim() || null
  const suggested = practiceNameFor(userFirstName, await q.practiceFirstNames())
  const name = { firstName: body.firstName?.trim() || suggested.firstName, middleName: suggested.middleName, lastName: PRACTICE_LAST_NAME }
  const displayName = practiceDisplayName(name)
  for (let attempt = 1; ; attempt += 1) {
    const clientNumber = nextPracticeClientNumber(await q.allClientNumbers())
    if (!clientNumber) throw new PracticeError('PRACTICE_NUMBERS_FULL', 409, 'Client numbers 901 to 999 are all taken, so no practice account can be made.')
    const contactId = `ind_${crypto.randomUUID()}`
    const clientId = `cli_${crypto.randomUUID()}`
    const matterId = `mat_${crypto.randomUUID()}`
    try {
      await q.run([
        edits.insertIndividual({
          id: contactId,
          icid: generatePublicCode(),
          firstName: name.firstName,
          middleName: name.middleName,
          lastName: name.lastName,
          suffix: null,
          preferredName: null,
          isAttorney: 0,
          notes: `Practice account of ${user.email}. Not a real client.`,
          titlePrefix: null,
          dob: null,
          ssn: null,
          ssnLast4: null,
          now,
        }),
        edits.insertClient({ id: clientId, clientNumber, clientType: 'individual', contactId, displayName, prospectStatus: 'engaged', createdByUserId: actor.userId, now }),
        q.setPractice(clientId, true, userId, now),
        edits.insertGeneralMatter(matterId, clientNumber, actor.userId, now),
        edits.insertPrimaryClientParty(`mpa_${crypto.randomUUID()}`, matterId, clientId, now),
        q.audit({
          requestId: actor.requestId,
          actorUserId: actor.userId,
          actorEmail: actor.email,
          actorRole: actor.role,
          resource: 'clients',
          action: 'PRACTICE_CREATE',
          targetTable: 'client',
          targetId: clientId,
          clientId,
          newJson: { clientNumber, ownerUserId: userId, contactId, generalMatterNumber: `${clientNumber}.0` },
        }),
      ])
      return { clientId, clientNumber, displayName, userId, contactId }
    } catch (error) {
      if (attempt < CREATE_ATTEMPTS && isRetryableClash(error)) continue
      if (isRetryableClash(error) || /ux_client_practice_owner|client\.practice_owner_user_id/.test(error instanceof Error ? error.message : String(error))) {
        throw new PracticeError('PRACTICE_ACCOUNT_EXISTS', 409, 'A practice account was just made for that user, or its number was taken. Read the list again.')
      }
      throw error
    }
  }
}
