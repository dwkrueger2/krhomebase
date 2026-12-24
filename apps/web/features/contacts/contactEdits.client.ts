// file: apps/web/features/contacts/contactEdits.client.ts
/**
 * The contact screens' write calls and the one-contact read, from the browser (plan stages 1d-3 and 1d-4). They go
 * to `/api/v1/...` on this site, which forwards them to the API Worker; replies are checked against the shared
 * contracts. Replaces the old `fetchKRModuleApi('/krhomebase/api/kr-api-v1/...')` calls.
 *
 * Failures throw `ContactApiError` with the API's error code, so a screen can react to a code (for example
 * `CONTACT_CONFLICT`) and show the sentence in `message`.
 *
 * Web patch 586 (FB-0019): the contact photo calls (`uploadContactPhoto`, `cropContactPhoto`, `removeContactPhoto`).
 * Web patch 673 (API patch 116): a client account's people (`fetchClientAccount`, `saveClientAccount`, `createJointAccount`).
 *
 * Dec 24, 2026 (docs/28, API patch 154): the links without a type, and giving one its type.
 */

import {
  ClientAccountData,
  type ClientAccountBody,
  ClientLookupData,
  ClientReleaseData,
  ClientReleasePreflightData,
  type ClientReleaseBody,
  ClientStatusData,
  ContactCreateData,
  ContactDetailData,
  ContactNotesData,
  ContactPhotoSavedData,
  ContactRemovalData,
  ContactRemovalPreflightData,
  ContactResolutionData,
  ContactResolutionPreflightData,
  ContactUpdateData,
  ErrorEnvelope,
  LinkTypeData,
  NextClientNumberData,
  UntypedLinksData,
  successEnvelope,
  type ClientStatusBody,
  type ContactCreateBody,
  type ContactNotesBody,
  type ContactRemovalBody,
  type ContactResolutionBody,
  type ContactUpdateBody,
  type JointAccountCreateBody,
  type LinkTypeBody,
  type UntypedLink,
} from '@krhomebase/contracts'
import { z } from 'zod'
import { contactFromApiRow } from './contactsStore.client'
import { pendingMembersBody, type AccountMemberDraft } from './clientAccountDraft'
import type { KRContactRecord } from './types'

/** A refused or failed call, with the API's error code. */
export class ContactApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
    /** The API's `error.details`: for `VALIDATION_FAILED`, the fields refused (FB-0015; read by `contactSaveProblems.ts`). */
    readonly details?: unknown,
  ) {
    super(message)
  }
}

/** Sentences for codes a person may meet. Unknown codes show the API's own message. */
const ERROR_SENTENCES: Record<string, string> = {
  CONTACTS_UNAVAILABLE: 'Contacts are not available right now.',
  CONTACT_PHOTOS_UNAVAILABLE: 'Photos are not available right now.',
  VALIDATION_CONTACT_PHOTO_TOO_LARGE: 'The photo is larger than 5 MB.',
  VALIDATION_CONTACT_PHOTO_TYPE_UNSUPPORTED: 'Use a JPEG, PNG or WebP image.',
  PERMISSION_REQUIRED: 'Your role does not allow this change.',
  FORBIDDEN: 'Your role does not allow this change.',
  MAINTENANCE_LOCKED: 'KR Homebase is in maintenance. Saving is paused.',
  UNAUTHENTICATED: 'Your session has ended. Sign in again.',
  CONTACT_CONFLICT: 'Another person changed this contact. The latest data was loaded; review it before saving again.',
  VALIDATION_FAILED: 'Some fields are not in the expected form.',
  CLIENT_ACCOUNT_CONFLICT: 'Someone else changed this account since it was opened. Close and open it again.',
  CLIENT_MEMBER_DECEASED: 'A person who has died cannot receive bills.',
  CLIENT_ACCOUNT_NOT_A_PERSON: "Only a person's own account can become a joint account.",
}

async function call<T>(path: string, schema: z.ZodType<T>, init?: { method: string; body?: unknown }): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method: init?.method ?? 'GET',
    cache: 'no-store',
    headers: init?.body === undefined ? undefined : { 'content-type': 'application/json' },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  })
  const body: unknown = await response.json().catch(() => null)
  const parsed = successEnvelope(schema).safeParse(body)
  if (response.ok && parsed.success) return parsed.data.data as T
  const error = ErrorEnvelope.safeParse(body)
  if (error.success) throw new ContactApiError(error.data.error.code, ERROR_SENTENCES[error.data.error.code] ?? error.data.error.message, response.status, error.data.error.details)
  throw new ContactApiError('HTTP_ERROR', `The request failed (HTTP ${response.status}).`, response.status)
}

// ---- capabilities

const Capabilities = z.object({ canCreate: z.boolean(), canUpdate: z.boolean(), canMaintain: z.boolean() })
export type ContactCapabilities = z.infer<typeof Capabilities>

let capabilitiesPromise: Promise<ContactCapabilities> | null = null

/** What the signed-in person may do: Add contact, the pencil, the Danger Zone. Asked once per page load. */
export function fetchContactCapabilities(): Promise<ContactCapabilities> {
  capabilitiesPromise ??= call('/v1/contact-capabilities', Capabilities).catch((error: unknown) => {
    capabilitiesPromise = null
    throw error
  })
  return capabilitiesPromise
}

// ---- contacts

/** One contact with the full SSN and date of birth (for the editor). Not cached anywhere. */
export async function fetchContactDetail(contactId: string): Promise<KRContactRecord> {
  const data = await call(`/v1/contacts/${encodeURIComponent(contactId)}`, ContactDetailData)
  const row = data.contacts[0]
  if (!row) throw new ContactApiError('CONTACT_NOT_FOUND', 'No such contact.', 404)
  return { ...contactFromApiRow(row as unknown as Record<string, unknown>, 0), detailsLoaded: true }
}

export function createContact(body: ContactCreateBody) {
  return call('/v1/contacts', ContactCreateData, { method: 'POST', body })
}

/** Saves the edit card. The reply carries the contact as saved (with SSN and date of birth). */
export async function updateContact(contactId: string, body: ContactUpdateBody) {
  const data = await call(`/v1/contacts/${encodeURIComponent(contactId)}`, ContactUpdateData, { method: 'PATCH', body })
  return { ...data, contact: data.contact ? { ...contactFromApiRow(data.contact as unknown as Record<string, unknown>, 0), detailsLoaded: true } : null }
}

/**
 * Saves the contact's notes alone (web patch 696, API patch 130; B005: the Detail tab's inline notes). The reply's
 * contact is the list form (no SSN or date of birth), ready for the data store.
 */
export async function saveContactNotes(contactId: string, body: ContactNotesBody) {
  const data = await call(`/v1/contacts/${encodeURIComponent(contactId)}/notes`, ContactNotesData, { method: 'PATCH', body })
  return { ...data, contact: data.contact ? contactFromApiRow(data.contact as unknown as Record<string, unknown>, 0) : null }
}

// ---- a client account's people (web patch 673; API patch 116, repository patch 137)

/** The account with its open members (joint account people, an estate's Executor, those who receive bills). */
export function fetchClientAccount(clientId: string) {
  return call(`/v1/clients/${encodeURIComponent(clientId)}/account`, ClientAccountData)
}

/** Saves the whole member list (and the name; `makeJoint` turns a person's account into a joint account). */
export function saveClientAccount(clientId: string, body: ClientAccountBody) {
  return call(`/v1/clients/${encodeURIComponent(clientId)}/account`, ClientAccountData, { method: 'PUT', body })
}

/**
 * Gives a client account made in this save the people chosen before it existed (web patch 676): reads the account
 * (its `updatedAt`), then saves the whole list. Nothing when nobody was chosen. Throws the API's refusal.
 */
export async function savePendingMembers(clientId: string, members: readonly AccountMemberDraft[]): Promise<ClientAccountData | null> {
  if (!members.length) return null
  const account = await fetchClientAccount(clientId)
  const body = pendingMembersBody(account, members)
  return body ? saveClientAccount(clientId, body) : account
}

/** Opens a new joint account for two or more people already saved, with its General Matter. */
export function createJointAccount(body: JointAccountCreateBody) {
  return call('/v1/clients/joint', ClientAccountData, { method: 'POST', body })
}

// ---- photos (FB-0019, web patch 586; API patch 58)

/** Sends a new photo with its circle; the answer is the current photo. */
export async function uploadContactPhoto(contactId: string, image: Blob, fields: { width: number; height: number; cropX: number; cropY: number; cropSize: number }, filename = 'photo') {
  const form = new FormData()
  form.set('file', image, filename)
  for (const [key, value] of Object.entries(fields)) form.set(key, String(value))
  const response = await fetch(`/api/v1/contacts/${encodeURIComponent(contactId)}/photo`, { method: 'PUT', cache: 'no-store', body: form })
  const body: unknown = await response.json().catch(() => null)
  const parsed = successEnvelope(ContactPhotoSavedData).safeParse(body)
  if (response.ok && parsed.success) return parsed.data.data
  const error = ErrorEnvelope.safeParse(body)
  if (error.success) throw new ContactApiError(error.data.error.code, ERROR_SENTENCES[error.data.error.code] ?? error.data.error.message, response.status, error.data.error.details)
  throw new ContactApiError('HTTP_ERROR', `The photo was not saved (HTTP ${response.status}).`, response.status)
}

/** Moves or sizes the circle of the current photo. */
export function cropContactPhoto(contactId: string, circle: { cropX: number; cropY: number; cropSize: number }) {
  return call(`/v1/contacts/${encodeURIComponent(contactId)}/photo`, ContactPhotoSavedData, { method: 'PATCH', body: circle })
}

/** Removes the current photo (the initials show again). */
export function removeContactPhoto(contactId: string) {
  return call(`/v1/contacts/${encodeURIComponent(contactId)}/photo`, ContactPhotoSavedData, { method: 'DELETE' })
}

// ---- client accounts

/** The links still saved only as "Related contact" (docs/28, API patch 154). */
export function fetchUntypedLinks() {
  return call('/v1/contact-links/untyped', UntypedLinksData)
}

/** Gives one of them its type; both cards change. */
export function saveLinkType(table: UntypedLink['table'], linkId: string, body: LinkTypeBody) {
  return call(`/v1/contact-links/${table}/${encodeURIComponent(linkId)}`, LinkTypeData, { method: 'PATCH', body })
}

export function lookupClientNumber(clientNumber: string) {
  return call(`/v1/clients?${new URLSearchParams({ clientNumber }).toString()}`, ClientLookupData)
}

export function suggestClientNumber() {
  return call('/v1/clients/next-number', NextClientNumberData)
}

export function setClientStatus(body: ClientStatusBody) {
  return call('/v1/clients/status', ClientStatusData, { method: 'PATCH', body })
}

// ---- contact maintenance (super admin)

export function resolutionPreflight(body: ContactResolutionBody) {
  return call('/v1/contact-maintenance/resolution-preflight', ContactResolutionPreflightData, { method: 'POST', body })
}

export function resolveDuplicate(operation: 'merge' | 'copy_and_inactivate', body: ContactResolutionBody) {
  return call(`/v1/contact-maintenance/${operation === 'merge' ? 'merge' : 'copy-and-inactivate'}`, ContactResolutionData, { method: 'POST', body })
}

export function removalPreflight(body: ContactRemovalBody) {
  return call('/v1/contact-maintenance/removal-preflight', ContactRemovalPreflightData, { method: 'POST', body })
}

export function removeContact(operation: 'delete' | 'inactivate', body: ContactRemovalBody) {
  return call(`/v1/contact-maintenance/${operation}`, ContactRemovalData, { method: 'POST', body })
}

/** FB-0028: what ties the contact's client account to work (writes nothing). */
export function clientReleasePreflight(body: ClientReleaseBody) {
  return call('/v1/contact-maintenance/client-release-preflight', ClientReleasePreflightData, { method: 'POST', body })
}

/** FB-0028: removes a client account with no history, freeing its number (`confirmationPhrase`: `RELEASE <number>`). */
export function releaseClientAccount(body: ClientReleaseBody) {
  return call('/v1/contact-maintenance/client-release', ClientReleaseData, { method: 'POST', body })
}
