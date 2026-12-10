'use client'
// file: apps/web/features/contacts/components/ContactEditDialog.client.tsx
/**
 * The contact editor in its dialog (plan stage 1d-3): loads the full contact, shows `ContactEditPasteForm`, checks and
 * suggests client numbers, and saves. Ported from the editing half of the old `ContactDetailController.client.tsx`;
 * the rules and wording are unchanged.
 *
 *  - Opening loads the contact with its full SSN and date of birth (`GET /v1/contacts/{id}`); nothing of that is
 *    cached. Save stays off until it has loaded and something changed.
 *  - Client number: a changed number is checked 250 ms after typing stops ("available", or "assigned to …"); a new
 *    client with no number gets the next free number suggested.
 *  - Save: the contact fields first (`PATCH /v1/contacts/{id}`, with the revision the editor opened), then, when the
 *    client box or number changed, the client account (`PATCH /v1/clients/status`). A "Saving..." dialog shows
 *    meanwhile and "Contact saved." for a moment after.
 *  - Someone else saved first (`CONTACT_CONFLICT`): the latest contact is loaded and the person is told to review.
 *  - Changing one's own login email asks first, then signs the person out (their sessions were ended).
 *  - Closing with no changes: click outside, Escape or Close. With changes, each of these first asks "Discard
 *    changes?" (the requester, Nov 13, 2026; outside clicks used to be ignored and Close lost the changes).
 *  - A related contact's pop-out button opens its editor in a pop-out browser window (the requester, Nov 13, 2026),
 *    as the frame's pop-out does: this dialog drawn `inline` there, with no border, backdrop or width limit. The
 *    window closes with this screen.
 *  - "Click outside closes" counts only presses on the backdrop's own elements: React passes events from content
 *    drawn into the body (the related contact's hover card) up to this handler, which closed the editor.
 *
 * Changed: the old controller checked the client save by reading the account back; the API now answers with the
 * saved account from the same batch, so that extra read is gone. The saved contact goes into the data store without
 * its SSN and date of birth.
 *
 * Changed Nov 17, 2026 (FB-0015, the requester): a refused save names its fields. The body is checked against the
 * API's contract before it is sent (`contactSaveProblems`), and a `VALIDATION_FAILED` reply is read by field
 * (`problemsFromApiDetails`); the card marks each field in red with its sentence, and the line under the card says
 * "Check the fields marked in red." with each field's reason. A field's mark clears when the person changes it. A state stored as a full
 * name ("Texas", from the seeded contacts) is shown and saved as its code (`stateForEditor`): before this every save
 * of such a contact was refused, whatever field was changed.
 *
 * Changed Dec 5, 2026 (web patch 657; the requester, Dec 4 and Dec 5, 2026):
 *  - **Default office** of a client (`ContactOfficeField`): saved after the contact and the client account.
 *  - **Leaving** with unsaved work asks "Leave without saving?" (Leave, Stay), and Log out asks too
 *    (`useReportUnsavedChanges`).
 *
 * Changed Dec 5, 2026 (web patch 659; the requester, Dec 5, 2026: "return the legacy editor as the main form"):
 *  - `ContactEditCard` (Legacy) is again the only editor in the deployed app. The Paste & fill design, with the paste,
 *    Read with AI, the people in the text and its tour, moved to `apps/test/client-editor-dialog`, where it is being
 *    worked on (`apps/test/README.md`).
 *  - **Development only:** under `pnpm dev` a **Test design** switch beside Close draws that design over the same draft
 *    (`ContactEditPreview`, kept in this browser as `kr.contactEditor.preview`). The import sits behind
 *    `process.env.NODE_ENV === 'development'`, so `pnpm build` and every deploy leave it and `apps/test` out.
 *
 * Changed Dec 6, 2026 (web patch 665; the requester: "I think this concludes the contact editor design. Remove Legacy
 * editor"): the Paste & fill design is the only contact editor. It moved into `features/contacts`
 * (`ContactEditPasteForm`, `ContactEditPasteCard`); the Legacy card (`ContactEditCard`), the **Test design** switch and
 * the lazy `apps/test` import are gone. The dialog sets no width of its own: the editor is as wide as its columns.
 *
 * Changed Dec 7, 2026 (web patch 676; the requester: "I would like the People Button for the Create/Edit dialogs ...
 * the load on ContactDetailEditDialog was a bit slow"):
 *  - **People** in the client side opens Account people (`ClientAccountPeopleDialog`) for the contact's client account.
 *    For a contact being made a client in this save, the dialog opens on the account to be made (`pendingAccount`):
 *    the people chosen are kept here, count as unsaved work, and are saved after the client account
 *    (`savePendingMembers`). A refusal there is told; the contact stays saved. Not offered in a pop-out window.
 *  - **One load:** the dialog shows "Loading contact details…" from its first draw (`loadedId`), so the form is drawn
 *    once, after the read, instead of once before it and again after (which asked for the AI switch and the billing
 *    record twice). The client's billing record (the Default office) is read beside the contact, not after it.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import U6ConfirmationDialog from '@/components/dialogs/U6ConfirmationDialog.client'
import PopOutBrowserWindow, { openPopoutBrowserWindow } from '@/components/shell/PopOutBrowserWindow.client'
import { forcedLeave } from '@/components/shell/forcedLeave'
import SaveDialog from '@/components/ui/SaveDialog.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { L } from '@/lib/KRUtilities'
import { useClientOfficeChoice } from './ContactOfficeField.client'
import { ContactApiError, fetchContactDetail, savePendingMembers, setClientStatus, updateContact } from '../contactEdits.client'
import { pendingAccount, type AccountMemberDraft } from '../clientAccountDraft'
import ClientAccountPeopleDialog from './ClientAccountPeopleDialog.client'
import { normalizePhoneNumber, validateEmailAddress, validateRequiredText } from '../contactValidators'
import { contactSaveProblems, problemsFromApiDetails, problemSummary, stateForEditor, type ContactFieldProblems } from '../contactSaveProblems'
import { CONTACT_ADDRESS_TYPES, CONTACT_PHONE_KINDS, websiteAddress, type ContactAddressType, type ContactPhoneKind, type ContactUpdateBody } from '@krhomebase/contracts'
import { shownPhoneKind } from '../contactEditPaste'
import type { KRContactDraft, KRContactRecord } from '../types'
import { useOptionalDataStore } from '../DataStoreProvider.client'
import { getIndividualDisplayName } from './ContactEditParts.client'
import ContactEditPasteForm from './ContactEditPasteForm.client'
import { normalizeClientNumberForLookup, useClientNumberCheck } from './useClientNumberCheck.client'
import { editableRelatedEntityIds } from './ContactEditRelatedEntities.client'
import { emailsProblem } from '../newContactDraft'

const LAYOUT_STYLES = {
  backdrop: 'py-[10px] px-(--kr-theme-padding-2-6) fixed inset-0 z-[1000] overflow-y-auto',
  /** Drawn in a pop-out window (`inline`): the window is the dialog's whole page, with no border or width limit. */
  backdropInline: 'min-h-dvh',
  dialogInline: 'relative w-full',
  viewport: 'flex min-h-full items-center justify-center',
  /** The editor sets its own width, wider while a side column shows (web patch 661; the only editor since web patch 665). */
  dialog: 'p-(--kr-theme-padding-2-6) relative w-fit max-w-[calc(100vw-12px)] max-h-[calc(100vh-20px)] max-[640px]:max-h-screen overflow-y-auto',
  status: 'm-0 p-[8px]',
} as const

/** The old `ContactDetailEditDialog.module.css`, as Tailwind classes reading the theme tokens. */
const STYLES = {
  backdrop: 'bg-[color-mix(in_srgb,var(--kr-theme-brand-secondary)_68%,transparent)]',
  backdropInline: 'bg-(--kr-theme-card-surface)',
  dialogInline: 'bg-(--kr-theme-card-surface) font-(family-name:--kr-theme-font-body) text-(color:--kr-theme-text)',
  dialog:
    'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) font-(family-name:--kr-theme-font-body) text-(color:--kr-theme-text) shadow-[0_16px_42px_rgba(0,30,58,0.28)]',
  status: 'text-[12px] text-(color:--kr-theme-text-muted)',
} as const

/** Stored dates as the `YYYY-MM-DD` an HTML date field needs (unchanged). */
function dateInputValue(value: string | null | undefined): string {
  const raw = value?.trim() ?? ''
  if (!raw) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw
  const match = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!match) return ''
  const [, month, day, year] = match
  return `${year}-${month!.padStart(2, '0')}-${day!.padStart(2, '0')}`
}

/** The editor's working copy of a contact. A state is shown as its two-letter code (FB-0015, `stateForEditor`). */
export function draftFromContact(contact: KRContactRecord): KRContactDraft {
  return {
    displayName: contact.kind === 'individual' ? getIndividualDisplayName(contact) : contact.displayName,
    entitySubtype: contact.entitySubtype ?? '',
    partnershipType: contact.partnershipType ?? '',
    managementStructure: contact.managementStructure ?? '',
    ein: contact.ein ?? '',
    stateOfFormation: stateForEditor(contact.stateOfFormation),
    formationDate: dateInputValue(contact.formationDate),
    entityStatus: contact.entityStatus ?? '',
    sosFileNumber: contact.sosFileNumber ?? '',
    stateTaxpayerNumber: contact.stateTaxpayerNumber ?? '',
    xtNumber: contact.xtNumber ?? '',
    registeredAgentName: contact.registeredAgentName ?? '',
    pointOfContactId: contact.pointOfContact?.id ?? null,
    registeredAgentId: contact.registeredAgent?.id ?? null,
    boiStatus: contact.boiStatus ?? '',
    boiConfirmationNumber: contact.boiConfirmationNumber ?? '',
    titlePrefix: contact.titlePrefix ?? '',
    firstName: contact.firstName ?? '',
    middleName: contact.middleName ?? '',
    lastName: contact.lastName ?? '',
    suffix: contact.suffix ?? '',
    preferredName: contact.preferredName ?? '',
    dob: dateInputValue(contact.dob),
    dateOfDeath: dateInputValue(contact.dateOfDeath),
    ssn: contact.ssn ?? '',
    isAttorney: contact.isAttorney,
    email: contact.email ?? '',
    // Web patch 695 (API patch 129): the second email.
    emailSecondary: contact.emailSecondary ?? '',
    phone: contact.phone ?? '',
    phoneSecondary: contact.phoneSecondary ?? '',
    // Web patch 666 (API patch 110): empty when the saved label does not say; the card shows Office or Cell then.
    phoneKind: contact.phoneKind ?? '',
    phoneSecondaryKind: contact.phoneSecondaryKind ?? '',
    fax: contact.fax ?? '',
    website: contact.website ?? '',
    addressLine1: contact.addressLine1,
    addressLine2: contact.addressLine2,
    city: contact.city,
    state: stateForEditor(contact.state),
    postalCode: contact.postalCode,
    otherAddresses: (contact.otherAddresses ?? []).map((address) => ({ ...address, state: stateForEditor(address.state), addressType: address.addressType ?? '' })),
    // Web patch 694 (API patch 128): the phones after the first two.
    otherPhones: (contact.otherPhones ?? []).map((phone) => ({ ...phone, phoneKind: phone.phoneKind ?? '' })),
    // Web patch 695 (API patch 129): the emails after the first two.
    otherEmails: (contact.otherEmails ?? []).map((email) => ({ ...email })),
    addressType: contact.addressType ?? '',
    notes: contact.notes ?? '',
    isClient: contact.isClient,
    clientNumber: contact.clientNumber ?? '',
    relatedContactIds: contact.relatedContacts.map((related) => related.id),
    // Web patch 693: a person's businesses linked as Related contact.
    ...(contact.kind === 'individual' ? { relatedEntityIds: editableRelatedEntityIds(contact) } : {}),
  }
}

/** True when two id lists hold the same ids, in any order (web patch 693). */
function sameIds(left: readonly string[], right: readonly string[]): boolean {
  return [...left].sort().join(',') === [...right].sort().join(',')
}

/** True when two lists of extra addresses hold the same values in the same order (web patch 661). */
export function otherAddressesMatch(left: KRContactDraft['otherAddresses'], right: KRContactDraft['otherAddresses']): boolean {
  const key = (list: KRContactDraft['otherAddresses']) => JSON.stringify((list ?? []).map((address) => [address.id ?? '', address.addressLine1.trim(), address.addressLine2.trim(), address.city.trim(), address.state.trim().toUpperCase(), address.postalCode.trim(), address.addressType ?? '']))
  return key(left) === key(right)
}

/** True when two lists of extra phones hold the same numbers and kinds in the same order (web patch 694). */
export function otherPhonesMatch(left: KRContactDraft['otherPhones'], right: KRContactDraft['otherPhones']): boolean {
  const key = (list: KRContactDraft['otherPhones']) => JSON.stringify((list ?? []).map((phone) => [phone.id ?? '', phone.phone.trim(), phone.phoneKind ?? '']))
  return key(left) === key(right)
}

/** True when two lists of extra emails hold the same addresses in the same order, case ignored (web patch 695). */
export function otherEmailsMatch(left: KRContactDraft['otherEmails'], right: KRContactDraft['otherEmails']): boolean {
  const key = (list: KRContactDraft['otherEmails']) => JSON.stringify((list ?? []).map((email) => [email.id ?? '', email.email.trim().toLowerCase()]))
  return key(left) === key(right)
}

/** True when two drafts hold the same values (the Save button stays off until they differ). */
export function draftsMatch(left: KRContactDraft, right: KRContactDraft): boolean {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]) as Set<keyof KRContactDraft>
  for (const key of keys) {
    if (key === 'relatedContactIds' || key === 'relatedEntityIds') {
      if (JSON.stringify(left[key] ?? []) !== JSON.stringify(right[key] ?? [])) return false
      continue
    }
    // Web patch 661: the addresses after the primary one, by their values in order.
    if (key === 'otherAddresses') {
      if (!otherAddressesMatch(left.otherAddresses, right.otherAddresses)) return false
      continue
    }
    // Web patch 694: the phones after the first two, by their values in order.
    if (key === 'otherPhones') {
      if (!otherPhonesMatch(left.otherPhones, right.otherPhones)) return false
      continue
    }
    // Web patch 695: the emails after the first two, by their addresses in order.
    if (key === 'otherEmails') {
      if (!otherEmailsMatch(left.otherEmails, right.otherEmails)) return false
      continue
    }
    // How a removal applies (FB-0023) matters only with a removal, which relatedContactIds already shows.
    if (key === 'relatedContactsRemovedHereOnly') continue
    // Web patch 666: a phone kind by the kind shown, so the default by place equals a label that never said one.
    if (key === 'phoneKind' || key === 'phoneSecondaryKind') {
      const field = key === 'phoneKind' ? 'phone' : 'phoneSecondary'
      if (shownPhoneKind(field, left[key]) !== shownPhoneKind(field, right[key])) return false
      continue
    }
    const a = left[key] ?? ''
    const b = right[key] ?? ''
    if (a !== b) return false
  }
  return true
}

/** A draft's phone kind as the API takes it, or undefined (web patch 666). */
function phoneKindOf(value: string): ContactPhoneKind | undefined {
  return (CONTACT_PHONE_KINDS as readonly string[]).includes(value) ? (value as ContactPhoneKind) : undefined
}

/** A draft's address type as the API takes it, or null (web patch 666). */
function addressTypeOf(value: string | undefined): ContactAddressType | null {
  return value && (CONTACT_ADDRESS_TYPES as readonly string[]).includes(value) ? (value as ContactAddressType) : null
}

/**
 * The phone kinds and the address type to send (web patch 666, API patch 110): each only when it differs from the saved
 * one, so a label that never said a kind is left as it is.
 */
export function kindChanges(draft: KRContactDraft, saved: KRContactDraft): Pick<ContactUpdateBody, 'phoneKind' | 'phoneSecondaryKind' | 'addressType'> {
  const changes: Pick<ContactUpdateBody, 'phoneKind' | 'phoneSecondaryKind' | 'addressType'> = {}
  const phone = shownPhoneKind('phone', draft.phoneKind)
  if (phone !== shownPhoneKind('phone', saved.phoneKind)) changes.phoneKind = phoneKindOf(phone)
  const secondary = shownPhoneKind('phoneSecondary', draft.phoneSecondaryKind)
  if (secondary !== shownPhoneKind('phoneSecondary', saved.phoneSecondaryKind)) changes.phoneSecondaryKind = phoneKindOf(secondary)
  if ((draft.addressType ?? '') !== (saved.addressType ?? '')) changes.addressType = addressTypeOf(draft.addressType)
  return changes
}

export interface ContactEditDialogProps {
  /** The contact as the list knows it. The editor loads the full record itself. */
  contact: KRContactRecord
  open: boolean
  onClose: () => void
  /** Called with the saved contact (with SSN and date of birth; the caller strips them before caching). */
  onSaved: (contact: KRContactRecord) => void | Promise<void>
  /** Draws in place instead of over the page: the dialog is the whole of a pop-out window. */
  inline?: boolean
}

/** A related contact's editor in its own pop-out window. */
interface RelatedContactWindow {
  contactId: string
  popup: Window
}

export default function ContactEditDialog({ contact: listContact, inline = false, open, onClose, onSaved }: ContactEditDialogProps) {
  const dataStore = useOptionalDataStore()
  const [discardOpen, setDiscardOpen] = useState(false)
  const [relatedWindow, setRelatedWindow] = useState<RelatedContactWindow | null>(null)
  const [contact, setContact] = useState<KRContactRecord>(listContact)
  const [draft, setDraft] = useState<KRContactDraft>(() => draftFromContact(listContact))
  // Web patch 676: the contact whose details were read in this opening; until then the form is not drawn.
  const [loadedId, setLoadedId] = useState<string | null>(null)
  const detailsLoading = open && loadedId !== listContact.id
  // Web patch 676: Account people, and the people kept for an account this save will make.
  const [peopleOpen, setPeopleOpen] = useState(false)
  const [pendingMembers, setPendingMembers] = useState<AccountMemberDraft[]>([])
  const [savingContact, setSavingContact] = useState(false)
  const [savePhase, setSavePhase] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState('')
  /** The fields a save was refused for, each with its sentence (FB-0015). */
  const [fieldProblems, setFieldProblems] = useState<ContactFieldProblems>({})
  const [emailConfirmOpen, setEmailConfirmOpen] = useState(false)
  const dialogRef = useRef<HTMLElement>(null)
  // Read beside the contact (web patch 676): the list's account first, then the account as read or saved.
  const officeClientId = contact.id === listContact.id && contact.detailsLoaded === true ? contact.clientId : listContact.clientId
  const office = useClientOfficeChoice(officeClientId, open)

  const unchanged = draftsMatch(draft, draftFromContact(contact))
  // The client number: the next free one suggested for a new client, and a changed one checked (web patch 669: shared
  // with the create editor, `useClientNumberCheck`).
  const { availability, changed: clientNumberChanged, check: checkClientNumberAvailability, suggestionLoading } = useClientNumberCheck({
    open,
    ready: !detailsLoading,
    isClient: Boolean(draft.isClient),
    clientNumber: draft.clientNumber,
    savedClientNumber: contact.clientNumber,
    clientId: contact.clientId,
    onSuggested: (suggested) => setDraft((current) => (current.clientNumber?.trim() ? current : { ...current, clientNumber: suggested })),
  })
  const isSelf = Boolean(contact.isCurrentUser)
  const loginEmailChanged = Boolean(contact.linkedUserId && draft.email.trim().toLowerCase() !== (contact.email ?? '').trim().toLowerCase())
  // Something to save: the draft or the office.
  const nothingToSave = unchanged && !office.changed && pendingMembers.length === 0
  const unsavedWork = !nothingToSave
  useReportUnsavedChanges('contact-edit-dialog', open && unsavedWork)

  /** Close, outside click or Escape: with unsaved work, ask first ("Leave without saving?"). */
  const requestClose = useCallback((): void => {
    if (savingContact) return
    if (!unsavedWork) onClose()
    else setDiscardOpen(true)
  }, [onClose, savingContact, unsavedWork])

  /** A change from the card: the changed fields lose their red mark. */
  function changeDraft(next: KRContactDraft): void {
    // People kept for a new account go when Is Client is cleared (web patch 676).
    if (!next.isClient && pendingMembers.length) setPendingMembers([])
    setFieldProblems((current) => {
      const before = draft as unknown as Record<string, unknown>
      const after = next as unknown as Record<string, unknown>
      const kept = Object.fromEntries(Object.entries(current).filter(([field]) => after[field] === before[field])) as ContactFieldProblems
      return Object.keys(kept).length === Object.keys(current).length ? current : kept
    })
    setDraft(next)
  }

  // Escape asks to close, as the other dialogs do.
  useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !discardOpen && !emailConfirmOpen && !peopleOpen) requestClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [discardOpen, emailConfirmOpen, open, peopleOpen, requestClose])

  /**
   * Opens a related contact in a pop-out window. The window is opened here, in the click, or the browser blocks it.
   * A second request replaces the first window.
   */
  function openRelatedWindow(contactId: string): void {
    if (!dataStore?.contacts.some((candidate) => candidate.id === contactId)) {
      L(`[CONTACT_EDIT:205] related contact not in the list contactId=${contactId}`)
      return
    }
    if (relatedWindow && !relatedWindow.popup.closed) {
      setRelatedWindow({ ...relatedWindow, contactId })
      relatedWindow.popup.focus()
      return
    }
    const popup = openPopoutBrowserWindow(0)
    if (popup) setRelatedWindow({ contactId, popup })
  }

  // The related contact's window closes with this screen (only then: switching View to Edit keeps the window).
  const relatedPopupRef = useRef<Window | null>(null)
  relatedPopupRef.current = relatedWindow?.popup ?? null
  useEffect(() => {
    return () => {
      const popup = relatedPopupRef.current
      if (popup && !popup.closed) popup.close()
    }
  }, [])

  /** A contact saved in the related window goes into the data store without its SSN and date of birth. */
  async function keepRelatedSaved(saved: KRContactRecord): Promise<void> {
    await dataStore?.upsertContact({ ...saved, ssn: null, dob: null, detailsLoaded: false })
  }

  const relatedContact = relatedWindow ? (dataStore?.contacts.find((candidate) => candidate.id === relatedWindow.contactId) ?? null) : null
  let relatedWindowContent: ReactNode = null
  if (relatedWindow && relatedContact) {
    relatedWindowContent = (
      <PopOutBrowserWindow popupWindow={relatedWindow.popup} title={`Edit ${relatedContact.displayName}`} onClose={() => setRelatedWindow(null)}>
        <ContactEditDialog key={relatedContact.id} inline open contact={relatedContact} onClose={() => relatedWindow.popup.close()} onSaved={keepRelatedSaved} />
      </PopOutBrowserWindow>
    )
  }

  // Opening: load the full contact (with SSN, date of birth and related contacts).
  useEffect(() => {
    if (!open) {
      // Closed: the next opening reads again (web patch 676).
      setLoadedId(null)
      setPeopleOpen(false)
      setPendingMembers([])
      return
    }
    let cancelled = false
    setError('')
    setFieldProblems({})
    const startedAt = performance.now()
    fetchContactDetail(listContact.id)
      .then((loaded) => {
        if (cancelled) return
        L(`[CONTACT_EDIT:150] Edit Details loaded in ${Math.round(performance.now() - startedAt)} ms contactId=${listContact.id}`)
        setContact(loaded)
        setDraft(draftFromContact(loaded))
      })
      .catch(() => {
        if (!cancelled) setError('Contact details could not be loaded. Close and reopen Edit Details to retry.')
      })
      .finally(() => {
        if (!cancelled) setLoadedId(listContact.id)
      })
    return () => {
      cancelled = true
    }
  }, [listContact.id, open])

  async function reloadAfterConflict(): Promise<void> {
    try {
      const latest = await fetchContactDetail(contact.id)
      setContact(latest)
      setDraft(draftFromContact(latest))
      setFieldProblems({})
    } catch {
      // Keep the conflict message when the reload also fails.
    }
  }

  /** Saves a changed Default office; a refusal is told, and the editor stays open. */
  async function saveOffice(): Promise<boolean> {
    if (!office.changed) return true
    try {
      await office.save()
      return true
    } catch (caught) {
      L(`[CONTACT_EDIT:470] office not saved contactId=${contact.id}`)
      setError(`The Default office was not saved: ${caught instanceof Error ? caught.message : 'Billing could not be reached.'}`)
      return false
    }
  }

  async function save(confirmLoginEmailChange = false): Promise<void> {
    if (savingContact || detailsLoading) return
    if (contact.detailsLoaded !== true) return setError('Load the complete contact before saving.')
    if (unchanged) {
      // Only the office changed (web patch 657).
      if (!office.changed) return
      setSavingContact(true)
      setSavePhase('saving')
      setError('')
      const saved = await saveOffice()
      if (saved) {
        setSavePhase('saved')
        await new Promise<void>((resolve) => window.setTimeout(resolve, 650))
      }
      setSavingContact(false)
      setSavePhase('idle')
      if (saved) onClose()
      return
    }
    if (loginEmailChanged && contact.canEditLoginEmail !== true) return setError('Only Super Admin or this user can change the login email.')
    if (isSelf && loginEmailChanged && (draft.isClient !== contact.isClient || clientNumberChanged)) return setError('Save client account changes before changing your login email.')
    if (isSelf && loginEmailChanged && !confirmLoginEmailChange) return setEmailConfirmOpen(true)

    const displayName = contact.kind === 'individual' ? getIndividualDisplayName(draft) : draft.displayName.trim()
    const name = validateRequiredText(displayName, 'Display name')
    if (!name.ok) {
      setFieldProblems(contact.kind === 'individual' ? { firstName: 'Enter a first name, a last name or a preferred name.' } : { displayName: 'Enter the name.' })
      return setError(name.message ?? 'Display name is required.')
    }
    const email = validateEmailAddress(draft.email)
    if (!email.ok) {
      setFieldProblems({ email: email.message ?? 'Email is invalid.' })
      return setError(email.message ?? 'Email is invalid.')
    }
    // Web patch 695 (B001): every email after the first is checked the same way and may not repeat one above it.
    const emailSecondary = validateEmailAddress(draft.emailSecondary ?? '')
    const emailListProblem = emailsProblem(draft)
    if (emailListProblem) {
      if (emailListProblem.field === 'emailSecondary') setFieldProblems({ emailSecondary: emailListProblem.message })
      return setError(emailListProblem.message)
    }
    const phone = normalizePhoneNumber(draft.phone)
    if (!phone.ok) return setError(phone.message ?? 'Phone is invalid.')
    const phoneSecondary = normalizePhoneNumber(draft.phoneSecondary ?? '')
    if (!phoneSecondary.ok) return setError(`Additional phone: ${phoneSecondary.message ?? 'Phone is invalid.'}`)
    const fax = normalizePhoneNumber(draft.fax ?? '')
    if (!fax.ok) return setError(`Fax: ${fax.message ?? 'Phone is invalid.'}`)
    // Web patch 694: each further phone is checked the same way, and sent as the API writes it.
    const morePhones = (draft.otherPhones ?? []).map((entry) => ({ entry, checked: normalizePhoneNumber(entry.phone) }))
    const badPhone = morePhones.findIndex(({ checked }) => !checked.ok)
    if (badPhone >= 0) return setError(`Phone ${badPhone + 3}: ${morePhones[badPhone]!.checked.message ?? 'Phone is invalid.'}`)
    const website = websiteAddress(draft.website)
    if (website === null) {
      setFieldProblems({ website: 'Use a web address, for example example.com.' })
      return setError('Website: use a web address, for example example.com.')
    }
    const rawClientNumber = draft.clientNumber?.trim() ?? ''
    const clientNumber = rawClientNumber ? normalizeClientNumberForLookup(rawClientNumber) : null
    if (draft.isClient && rawClientNumber && !clientNumber) return setError('Client Number must be a positive whole number.')
    if (draft.isClient && availability.state === 'checking') return setError('Checking client number availability. Try Save contact again in a moment.')
    if (draft.isClient && availability.state === 'assigned' && availability.number === clientNumber) {
      return setError(`Client Number ${clientNumber} is already assigned to ${availability.assignedTo ?? 'another contact'}.`)
    }

    const text = (value: string | undefined | null) => value?.trim() || null
    const body: ContactUpdateBody = {
      kind: contact.kind,
      expectedUpdatedAt: contact.updatedAt,
      confirmLoginEmailChange,
      displayName,
      entitySubtype: text(draft.entitySubtype),
      partnershipType: text(draft.partnershipType),
      managementStructure: text(draft.managementStructure),
      ein: text(draft.ein),
      stateOfFormation: text(stateForEditor(draft.stateOfFormation))?.toUpperCase() ?? null,
      formationDate: text(draft.formationDate),
      entityStatus: text(draft.entityStatus),
      sosFileNumber: text(draft.sosFileNumber),
      stateTaxpayerNumber: text(draft.stateTaxpayerNumber),
      xtNumber: text(draft.xtNumber),
      registeredAgentName: text(draft.registeredAgentName),
      boiStatus: text(draft.boiStatus),
      boiConfirmationNumber: text(draft.boiConfirmationNumber),
      pointOfContactId: draft.pointOfContactId ?? null,
      registeredAgentId: draft.registeredAgentId ?? null,
      relatedContactIds: draft.relatedContactIds ?? [],
      // FB-0023: people removed from this list only (never someone still on the list).
      relatedContactsRemovedHereOnly: (draft.relatedContactsRemovedHereOnly ?? []).filter((id) => !(draft.relatedContactIds ?? []).includes(id)),
      // Web patch 693 (API patch 127): a person's businesses, sent only when the list changed, so an older API and an
      // unchanged list never touch them.
      ...(contact.kind === 'individual' && draft.relatedEntityIds && !sameIds(draft.relatedEntityIds, editableRelatedEntityIds(contact)) ? { relatedEntityIds: draft.relatedEntityIds } : {}),
      titlePrefix: text(draft.titlePrefix),
      firstName: text(draft.firstName),
      middleName: text(draft.middleName),
      lastName: text(draft.lastName),
      suffix: text(draft.suffix),
      preferredName: text(draft.preferredName),
      dob: text(draft.dob),
      // Web patch 673 (API patch 116): a person's date of death; empty clears it.
      ...(contact.kind === 'entity' ? {} : { dateOfDeath: text(draft.dateOfDeath) }),
      ssn: text(draft.ssn),
      isAttorney: draft.isAttorney ?? false,
      email: email.value || null,
      // Web patch 695: sent only when it changed, so an editor that never showed it leaves it alone.
      ...((draft.emailSecondary ?? '').trim().toLowerCase() === (contact.emailSecondary ?? '').trim().toLowerCase() ? {} : { emailSecondary: emailSecondary.value || null }),
      phone: phone.value || null,
      phoneSecondary: phoneSecondary.value || null,
      ...kindChanges(draft, draftFromContact(contact)),
      fax: fax.value || null,
      website: website || null,
      addressLine1: text(draft.addressLine1),
      addressLine2: text(draft.addressLine2),
      city: text(draft.city),
      state: text(stateForEditor(draft.state))?.toUpperCase() ?? null,
      postalCode: text(draft.postalCode),
      // Web patch 661 (API patch 108): sent only when they changed, so a save from the Legacy design leaves them alone.
      ...(otherAddressesMatch(draft.otherAddresses, draftFromContact(contact).otherAddresses)
        ? {}
        : { otherAddresses: (draft.otherAddresses ?? []).map((address) => ({ ...(address.id ? { id: address.id } : {}), addressLine1: text(address.addressLine1), addressLine2: text(address.addressLine2), city: text(address.city), state: text(stateForEditor(address.state))?.toUpperCase() ?? null, postalCode: text(address.postalCode), addressType: addressTypeOf(address.addressType) })) }),
      // Web patch 694 (API patch 128): sent only when they changed.
      ...(otherPhonesMatch(draft.otherPhones, draftFromContact(contact).otherPhones)
        ? {}
        : { otherPhones: morePhones.map(({ entry, checked }) => ({ ...(entry.id ? { id: entry.id } : {}), phone: checked.value || null, phoneKind: phoneKindOf(entry.phoneKind ?? '') ?? null })) }),
      // Web patch 695 (API patch 129): the emails after the first two, sent only when they changed; an emptied one ends.
      ...(otherEmailsMatch(draft.otherEmails, draftFromContact(contact).otherEmails)
        ? {}
        : { otherEmails: (draft.otherEmails ?? []).map((entry) => ({ ...(entry.id ? { id: entry.id } : {}), email: validateEmailAddress(entry.email).value || null })) }),
      notes: text(draft.notes),
    }
    // FB-0015: the fields the API would refuse are named before anything is sent.
    const problems = contactSaveProblems(body)
    if (Object.keys(problems).length) {
      L(`[CONTACT_EDIT:395] Save stopped: fields not in the expected form contactId=${contact.id} fields=${Object.keys(problems).join(',')}`)
      setFieldProblems(problems)
      return setError('')
    }

    setSavingContact(true)
    setSavePhase('saving')
    setError('')
    setFieldProblems({})
    try {
      L(`[CONTACT_EDIT:251] Contact PATCH start contactId=${contact.id} kind=${contact.kind}`)
      const saved = await updateContact(contact.id, body)
      if (saved.requiresLogin) {
        // Every session of this account was ended with the save; sign in again with the new email. A forced leave
        // (web patch 566): the session is gone, so no "Leave site?" warning may keep the page.
        setEmailConfirmOpen(false)
        forcedLeave.leave('/login', 'session_ended')
        return
      }
      let savedContact = saved.contact ?? contact

      const clientStatusChanged = draft.isClient !== contact.isClient
      const numberChanged = Boolean(draft.isClient && clientNumber && clientNumber !== contact.clientNumber)
      if (clientStatusChanged || numberChanged) {
        const account = await setClientStatus({
          contactId: contact.id,
          kind: contact.kind,
          displayName,
          isClient: draft.isClient ?? false,
          clientId: contact.clientId,
          clientNumber: clientNumber || undefined,
        })
        // Read the contact back so the card shows the account as saved (and the new revision).
        savedContact = await fetchContactDetail(contact.id).catch(() => ({
          ...savedContact,
          isClient: account.status === 'active',
          clientId: account.clientId,
          clientNumber: account.clientNumber,
          clientStatus: account.status,
        }))
      }
      setContact(savedContact)
      setDraft(draftFromContact(savedContact))
      await onSaved(savedContact)
      // Web patch 676: the people chosen before the account existed, now that it does.
      if (pendingMembers.length && savedContact.clientId) {
        try {
          await savePendingMembers(savedContact.clientId, pendingMembers)
          setPendingMembers([])
          void dataStore?.refresh()
        } catch (caught) {
          L(`[CONTACT_EDIT:560] account people not saved contactId=${contact.id} client=${savedContact.clientId}`)
          setError(`The contact was saved, but the account people were not: ${caught instanceof Error ? caught.message : 'the account could not be saved.'} Open People to try again.`)
          return
        }
      }
      // FB-0023: a related contact added or removed also changes the other person's list; read the changes since the
      // last sync so their card shows it too (the API marks both people changed).
      const relatedBefore = contact.relatedContacts.map((related) => related.id).sort().join(',')
      const entitiesChanged = contact.kind === 'individual' && Boolean(draft.relatedEntityIds) && !sameIds(draft.relatedEntityIds ?? [], editableRelatedEntityIds(contact))
      if (entitiesChanged || relatedBefore !== [...(draft.relatedContactIds ?? [])].sort().join(',')) void dataStore?.refresh()
      // The Default office last (web patch 657): the contact is saved even when the office is refused.
      if (!(await saveOffice())) return
      setSavePhase('saved')
      await new Promise<void>((resolve) => window.setTimeout(resolve, 650))
      onClose()
    } catch (caught) {
      const code = caught instanceof ContactApiError ? caught.code : ''
      L(`[CONTACT_EDIT:336] Save contact failed contactId=${contact.id} code=${code || 'unknown'}`)
      if (code === 'CONTACT_CONFLICT') {
        await reloadAfterConflict()
        setError('Another user changed this contact. The latest server data was refreshed; review it before saving again.')
      } else if (code === 'VALIDATION_FAILED' && caught instanceof ContactApiError) {
        // FB-0015: mark the fields the API named; its general sentence only when it named none the card knows.
        const refused = problemsFromApiDetails(caught.details)
        setFieldProblems(refused)
        setError(Object.keys(refused).length ? '' : caught.message)
      } else if (code === 'VALIDATION_CLIENT_NUMBER_ALREADY_ASSIGNED') {
        setError(`Client Number ${clientNumber ?? rawClientNumber} is already assigned. The contact fields were saved, but the client account was not changed.`)
      } else {
        setError(caught instanceof Error ? caught.message : 'CONTACT_SAVE_FAILED')
      }
    } finally {
      setSavingContact(false)
      setSavePhase('idle')
    }
  }

  if (!open || typeof document === 'undefined') return relatedWindowContent

  const cardProps = {
    clientNumberAssignedTo: availability.assignedTo,
    clientNumberAvailability: availability.state,
    clientNumberAvailabilityNumber: availability.number,
    clientNumberChanged,
    clientNumberSuggestionLoading: suggestionLoading,
    contact,
    draft,
    errorMessage: error || problemSummary(fieldProblems),
    fieldProblems,
    onCheckClientNumberAvailability: checkClientNumberAvailability,
    onClose: requestClose,
    onDraftChange: changeDraft,
    onEditRelatedContact: openRelatedWindow,
    onSave: () => void save(),
    plain: inline,
    savingContact,
    // Web patch 676: People, for a client (not in a pop-out window, where the dialog could not be drawn).
    ...(inline || !draft.isClient || contact.detailsLoaded !== true
      ? {}
      : {
          onOpenPeople: () => setPeopleOpen(true),
          peopleCount: contact.clientId ? undefined : pendingMembers.length,
          peopleTitle: contact.clientId ? 'Account people: who belongs to this client account (saved at once in its own window)' : 'Account people for the client account this save makes (saved with the contact)',
        }),
  }

  const dialog = (
        <div
          className={inline ? `${LAYOUT_STYLES.backdropInline} ${STYLES.backdropInline}` : `${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`}
          data-kr-theme-scope="krhomebase"
          role="presentation"
          onMouseDown={(event) => {
            if (savingContact || inline) return
            const target = event.target
            // Only a press on the backdrop's own page elements; a press in a portal (the hover card) is not outside.
            if (!(target instanceof Node) || !event.currentTarget.contains(target)) return
            if (!dialogRef.current?.contains(target)) requestClose()
          }}
        >
          <div className={LAYOUT_STYLES.viewport}>
            <section
              aria-busy={savingContact}
              aria-label={`Edit contact ${contact.displayName}`}
              aria-modal="true"
              className={inline ? `${LAYOUT_STYLES.dialogInline} ${STYLES.dialogInline}` : `${LAYOUT_STYLES.dialog} ${STYLES.dialog}`}
              data-kr-id="ContactDetailEditDialog"
              ref={dialogRef}
              role="dialog"
            >
              {detailsLoading ? (
                <p className={`${LAYOUT_STYLES.status} ${STYLES.status}`} role="status">
                  Loading contact details…
                </p>
              ) : (
                <ContactEditPasteForm {...cardProps} canSave={contact.detailsLoaded === true} dirty={!nothingToSave} office={office} />
              )}
              <SaveDialog contained label={savePhase === 'saved' ? 'Contact saved' : 'Saving contact'} message={savePhase === 'saved' ? 'Contact saved.' : 'Saving contact...'} open={savingContact} />
            </section>
          </div>
        </div>
  )

  return (
    <>
      {inline ? dialog : createPortal(dialog, document.body)}
      {relatedWindowContent}
      {peopleOpen ? (
        contact.clientId ? (
          <ClientAccountPeopleDialog clientId={contact.clientId} onClose={() => setPeopleOpen(false)} onSaved={() => void dataStore?.refresh()} />
        ) : (
          <ClientAccountPeopleDialog
            pending={pendingAccount(contact.kind === 'entity' ? 'entity' : 'individual', contact.kind === 'individual' ? getIndividualDisplayName(draft) : draft.displayName, pendingMembers, contact.id)}
            onClose={() => setPeopleOpen(false)}
            onKeep={setPendingMembers}
          />
        )
      ) : null}
      {discardOpen
        ? createPortal(
            <div data-kr-theme-scope="krhomebase">
              <U6ConfirmationDialog
                cancelLabel="Stay"
                confirmLabel="Leave"
                description="This contact has changes that are not saved. Leave the editor and lose them?"
                open
                title="Leave without saving?"
                onCancel={() => setDiscardOpen(false)}
                onConfirm={() => {
                  setDiscardOpen(false)
                  setDraft(draftFromContact(contact))
                  setFieldProblems({})
                  setPendingMembers([])
                  office.setValue(office.record?.client.officeId ?? '')
                  onClose()
                }}
              />
            </div>,
            inline ? (dialogRef.current?.ownerDocument.body ?? document.body) : document.body,
          )
        : null}
      {emailConfirmOpen
        ? createPortal(
            <div data-kr-theme-scope="krhomebase">
            <U6ConfirmationDialog
              busy={savingContact}
              confirmLabel="Save email and log out"
              description="You are about to save your email. This will change your login email and you will be logged out and forced to log back in."
              error={error}
              open={emailConfirmOpen}
              title="Change your login email?"
              onCancel={() => {
                if (!savingContact) setEmailConfirmOpen(false)
              }}
              onConfirm={() => void save(true)}
            />
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
