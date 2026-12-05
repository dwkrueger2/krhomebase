'use client'
// file: apps/web/features/contacts/components/ContactEditDialog.client.tsx
/**
 * The contact editor in its dialog (plan stage 1d-3): loads the full contact, shows `ContactEditCard`, checks and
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
 *  - **Two designs:** **Paste & fill** (`ContactEditPasteCard`, the default) and **Legacy** (`ContactEditCard`), switched in
 *    the title row and kept in this browser (`localStorage` `kr.contactEditor.design`). Both edit the one draft here.
 *  - **Paste:** the patterns read pasted text at once; **Read with AI** sends it only when pressed (Stop, Save or closing
 *    ignores a late answer). A read value replaces the saved one and is marked, with a revert per field and Revert all
 *    (`contactEditPaste.ts`). The reading named most like this contact fills it (`readingForContact`).
 *  - **People in the text:** the AI's other contacts (four at most) are steps behind `‹ 1 of 3 ›`; each is the New
 *    contact form, starting as Non-client, and **Create and relate** (or Use) adds it to Related contacts in the draft.
 *  - **Default office** of a client (`ContactOfficeField`): saved after the contact and the client account.
 *  - **Leaving** with unsaved work asks "Leave without saving?" (Leave, Stay), and Log out asks too
 *    (`useReportUnsavedChanges`); pasted text alone counts as unsaved work.
 *  - **Help tour** of the Paste & fill design (`trainer/contactEditorTour.tsx`), from its tour flag; it opens by itself
 *    the first time.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import U6ConfirmationDialog from '@/components/dialogs/U6ConfirmationDialog.client'
import { useDevViewAccess } from '@/components/dev-view/devViewAccess'
import PopOutBrowserWindow, { openPopoutBrowserWindow } from '@/components/shell/PopOutBrowserWindow.client'
import { forcedLeave } from '@/components/shell/forcedLeave'
import { useShellNavigation } from '@/components/shell/shellNavigation'
import TrainerHelpButton from '@/components/trainer/TrainerHelpButton.client'
import { useTrainerTour } from '@/components/trainer/useTrainerTour.client'
import SaveDialog from '@/components/ui/SaveDialog.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { ContactReadingApiError, readTextWithAi, useContactReadingOn } from '@/features/contact-reading/api.client'
import { L } from '@/lib/KRUtilities'
import { markedFields, pasteIntoDraft, pasteWords, revertAll, revertField, valuesFromText, type PasteDraftField, type PasteMarks } from '../contactEditPaste'
import { buildContactFuzzyIndexes } from '../contactSearchIndex'
import { joinDuplicates } from '../duplicateMatches.client'
import { findPossibleDuplicates, newContactDirty, readingWords, withField, type NewContactForm } from '../newContactForm'
import { nextOpenStep, otherSteps, readingForContact, type NewContactStep } from '../newContactSteps'
import { useNewContactSave } from '../useNewContactSave.client'
import { CONTACT_EDITOR_TOUR_ID } from '../trainer/contactEditorTour'
import ContactEditPasteCard, { CONTACT_EDIT_DESIGN_KEY, ContactEditDesignSwitch, type ContactEditDesign } from './ContactEditPasteCard.client'
import ContactOfficeField, { useClientOfficeChoice } from './ContactOfficeField.client'
import NewContactBox from './NewContactBox.client'
import NewContactStepper from './NewContactStepper.client'
import { ContactApiError, fetchContactDetail, lookupClientNumber, setClientStatus, suggestClientNumber, updateContact } from '../contactEdits.client'
import { normalizePhoneNumber, validateEmailAddress, validateRequiredText } from '../contactValidators'
import { contactSaveProblems, problemsFromApiDetails, problemSummary, stateForEditor, type ContactFieldProblems } from '../contactSaveProblems'
import { websiteAddress, type ContactUpdateBody } from '@krhomebase/contracts'
import type { KRContactDraft, KRContactRecord } from '../types'
import { useOptionalDataStore } from '../DataStoreProvider.client'
import ContactEditCard, { getIndividualDisplayName } from './ContactEditCard.client'

type ClientNumberAvailabilityState = {
  state: 'idle' | 'checking' | 'available' | 'assigned' | 'invalid'
  number?: string
  assignedTo?: string | null
}

const LAYOUT_STYLES = {
  backdrop: 'py-[10px] px-(--kr-theme-padding-2-6) fixed inset-0 z-[1000] overflow-y-auto',
  /** Drawn in a pop-out window (`inline`): the window is the dialog's whole page, with no border or width limit. */
  backdropInline: 'min-h-dvh',
  dialogInline: 'relative w-full',
  viewport: 'flex min-h-full items-center justify-center',
  dialog: 'p-(--kr-theme-padding-2-6) relative w-full max-h-[calc(100vh-20px)] max-[640px]:max-h-screen max-w-[760px] overflow-y-auto',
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

/** A positive whole number with at least three digits, for lookups (unchanged). */
function normalizeClientNumberForLookup(value: string): string | null {
  const digits = value.trim()
  if (!/^\d+$/.test(digits)) return null
  const significant = digits.replace(/^0+/, '')
  if (!significant) return null
  return significant.padStart(3, '0')
}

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
    ssn: contact.ssn ?? '',
    isAttorney: contact.isAttorney,
    email: contact.email ?? '',
    phone: contact.phone ?? '',
    phoneSecondary: contact.phoneSecondary ?? '',
    fax: contact.fax ?? '',
    website: contact.website ?? '',
    addressLine1: contact.addressLine1,
    addressLine2: contact.addressLine2,
    city: contact.city,
    state: stateForEditor(contact.state),
    postalCode: contact.postalCode,
    notes: contact.notes ?? '',
    isClient: contact.isClient,
    clientNumber: contact.clientNumber ?? '',
    relatedContactIds: contact.relatedContacts.map((related) => related.id),
  }
}

/** True when two drafts hold the same values (the Save button stays off until they differ). */
export function draftsMatch(left: KRContactDraft, right: KRContactDraft): boolean {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]) as Set<keyof KRContactDraft>
  for (const key of keys) {
    if (key === 'relatedContactIds') {
      if (JSON.stringify(left.relatedContactIds ?? []) !== JSON.stringify(right.relatedContactIds ?? [])) return false
      continue
    }
    // How a removal applies (FB-0023) matters only with a removal, which relatedContactIds already shows.
    if (key === 'relatedContactsRemovedHereOnly') continue
    const a = left[key] ?? ''
    const b = right[key] ?? ''
    if (a !== b) return false
  }
  return true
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

/** Another person in the pasted text: the id of the contact made or chosen for them. */
type PersonStep = NewContactStep<{ contactId: string; label: string; created: boolean }>

/** The design this browser last used; Paste & fill by default. */
function savedDesign(): ContactEditDesign {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(CONTACT_EDIT_DESIGN_KEY) === 'legacy' ? 'legacy' : 'paste'
  } catch {
    return 'paste'
  }
}

const NO_CONTACTS: readonly KRContactRecord[] = []

export default function ContactEditDialog({ contact: listContact, inline = false, open, onClose, onSaved }: ContactEditDialogProps) {
  const dataStore = useOptionalDataStore()
  const [discardOpen, setDiscardOpen] = useState(false)
  const [relatedWindow, setRelatedWindow] = useState<RelatedContactWindow | null>(null)
  const [contact, setContact] = useState<KRContactRecord>(listContact)
  const [draft, setDraft] = useState<KRContactDraft>(() => draftFromContact(listContact))
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [savingContact, setSavingContact] = useState(false)
  const [savePhase, setSavePhase] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [availability, setAvailability] = useState<ClientNumberAvailabilityState>({ state: 'idle' })
  const [suggestionLoading, setSuggestionLoading] = useState(false)
  const [error, setError] = useState('')
  /** The fields a save was refused for, each with its sentence (FB-0015). */
  const [fieldProblems, setFieldProblems] = useState<ContactFieldProblems>({})
  const [emailConfirmOpen, setEmailConfirmOpen] = useState(false)
  const dialogRef = useRef<HTMLElement>(null)
  const availabilityRequestRef = useRef(0)
  // Web patch 657: the design, the paste and its marks, Read with AI, the other people in the text, and the office.
  const [design, setDesign] = useState<ContactEditDesign>(savedDesign)
  const [pasteText, setPasteText] = useState('')
  const [pasteStatus, setPasteStatus] = useState('')
  const [marks, setMarks] = useState<PasteMarks>({})
  const patternReadRef = useRef('')
  const aiReadRef = useRef(false)
  const aiOn = useContactReadingOn()
  const readingRef = useRef<AbortController | null>(null)
  const [aiReading, setAiReading] = useState(false)
  const [aiStatus, setAiStatus] = useState('')
  const [people, setPeople] = useState<readonly PersonStep[]>([])
  const peopleRef = useRef(people)
  peopleRef.current = people
  // 0: this contact; 1 and on: the other people.
  const [personAt, setPersonAt] = useState(0)
  const personSaver = useNewContactSave('CONTACT_EDIT_PEOPLE')
  const office = useClientOfficeChoice(contact.clientId, open && !detailsLoading && contact.detailsLoaded === true)
  const [tourHost, setTourHost] = useState<HTMLElement | null>(null)
  const { openSection } = useShellNavigation()
  const draftRef = useRef(draft)
  draftRef.current = draft

  const unchanged = draftsMatch(draft, draftFromContact(contact))
  const clientNumberChanged = (draft.clientNumber?.trim() ?? '') !== (contact.clientNumber?.trim() ?? '')
  const isSelf = Boolean(contact.isCurrentUser)
  const loginEmailChanged = Boolean(contact.linkedUserId && draft.email.trim().toLowerCase() !== (contact.email ?? '').trim().toLowerCase())
  // Something to save: the draft or the office. Unsaved work also counts pasted text and another person's form.
  const nothingToSave = unchanged && !office.changed
  const unsavedWork = !nothingToSave || Boolean(pasteText.trim()) || people.some((step) => !step.result && newContactDirty(step.form, step.start))
  useReportUnsavedChanges('contact-edit-dialog', open && unsavedWork)

  const tour = useTrainerTour({
    tourId: CONTACT_EDITOR_TOUR_ID,
    host: design === 'paste' ? tourHost : null,
    cover: 'host',
    isDeveloper: useDevViewAccess(),
    loaded: open && !detailsLoading,
    ready: !unsavedWork,
    onOpenSettings: () => openSection('user-settings', 'user-settings'),
  })

  /** Ends the wait for the AI; a late answer is ignored. */
  const stopAi = useCallback((): void => {
    readingRef.current?.abort()
    readingRef.current = null
    setAiReading(false)
  }, [])
  useEffect(() => () => readingRef.current?.abort(), [])

  /** The paste, its marks and the other people are put away (after a save, a leave, or a reload). */
  const clearPaste = useCallback((): void => {
    stopAi()
    setPasteText('')
    setPasteStatus('')
    setAiStatus('')
    setMarks({})
    setPeople([])
    setPersonAt(0)
    patternReadRef.current = ''
    aiReadRef.current = false
  }, [stopAi])

  /** Close, outside click or Escape: with unsaved work, ask first ("Leave without saving?"). */
  const requestClose = useCallback((): void => {
    if (savingContact) return
    if (!unsavedWork) {
      stopAi()
      onClose()
    } else setDiscardOpen(true)
  }, [onClose, savingContact, stopAi, unsavedWork])

  /** The other design; the choice is kept in this browser. */
  function chooseDesign(next: ContactEditDesign): void {
    setDesign(next)
    try {
      window.localStorage.setItem(CONTACT_EDIT_DESIGN_KEY, next)
    } catch {
      // A browser that keeps nothing still switches for this visit.
    }
  }

  /** The paste box changed. `read`: it was pasted, dropped or left, so the patterns read it once. */
  function takePasteText(text: string, read: boolean): void {
    if (text !== pasteText) {
      setPasteText(text)
      setAiStatus('')
      if (read) aiReadRef.current = false
    }
    if (!read || !text.trim() || aiReadRef.current || text === patternReadRef.current) return
    patternReadRef.current = text
    const { values, unsure } = valuesFromText(text)
    const pasted = pasteIntoDraft(draft, contact.kind, values, unsure, marks)
    setMarks(pasted.marks)
    if (pasted.changed.length) changeDraft(pasted.draft)
    setPasteStatus(pasteWords(pasted.changed.length))
    L(`[CONTACT_EDIT:330] paste read contactId=${contact.id} changed=${pasted.changed.length}`)
  }

  /** Sends the pasted text to the firm's AI model; the reading named like this contact fills it, the rest are steps. */
  async function readWithAi(): Promise<void> {
    if (readingRef.current || savingContact || !pasteText.trim()) return
    const mine = new AbortController()
    readingRef.current = mine
    setAiReading(true)
    setAiStatus('')
    L(`[CONTACT_EDIT:343] read with AI contactId=${contact.id} characters=${pasteText.length}`)
    try {
      const reading = await readTextWithAi(pasteText.trim(), mine.signal)
      if (readingRef.current !== mine) return
      const now = draftRef.current
      const picked = readingForContact(reading, { kind: contact.kind, firstName: now.firstName ?? '', lastName: now.lastName ?? '', legalName: now.displayName ?? '' })
      // Every AI value is shown as one to check.
      const values = picked.self.fields
      const pasted = pasteIntoDraft(now, contact.kind, values, Object.keys(values), marks)
      setMarks(pasted.marks)
      if (pasted.changed.length) changeDraft(pasted.draft)
      const made = peopleRef.current.filter((step) => step.result)
      const others = otherSteps<PersonStep['result'] & object>(picked.others, 4 - made.length)
      setPeople([...made, ...others])
      setPersonAt(0)
      aiReadRef.current = true
      setAiStatus(`${readingWords(pasted.changed.length, reading.dropped.length)}${others.length ? ` ${others.length} more ${others.length === 1 ? 'contact' : 'contacts'} in the text: use the arrows.` : ''}`)
      L(`[CONTACT_EDIT:361] AI read contactId=${contact.id} changed=${pasted.changed.length} others=${others.length} tokens=${reading.totalTokens}`)
    } catch (failure) {
      if (readingRef.current !== mine) return
      L(`[CONTACT_EDIT:364] AI not read code=${failure instanceof ContactReadingApiError ? failure.code : 'unknown'}`)
      setAiStatus(failure instanceof Error ? failure.message : 'Read with AI did not complete.')
    } finally {
      if (readingRef.current === mine) {
        readingRef.current = null
        setAiReading(false)
      }
    }
  }

  /** One marked field back as it was saved. */
  function revertOne(field: PasteDraftField): void {
    const back = revertField(draft, marks, field)
    setMarks(back.marks)
    changeDraft(back.draft)
  }

  /** Every marked field back as it was saved. */
  function revertEvery(): void {
    changeDraft(revertAll(draft, marks))
    setMarks({})
    setPasteStatus('')
  }

  /** A change from the card: the changed fields lose their red mark. */
  function changeDraft(next: KRContactDraft): void {
    setFieldProblems((current) => {
      const before = draft as unknown as Record<string, unknown>
      const after = next as unknown as Record<string, unknown>
      const kept = Object.fromEntries(Object.entries(current).filter(([field]) => after[field] === before[field])) as ContactFieldProblems
      return Object.keys(kept).length === Object.keys(current).length ? current : kept
    })
    setDraft(next)
  }

  // The other people in the text: the step on screen, its matches, and its save (web patch 657).
  const contacts = dataStore?.contacts ?? NO_CONTACTS
  const indexes = useMemo(() => buildContactFuzzyIndexes(contacts), [contacts])
  const personStep = personAt > 0 ? (people[personAt - 1] ?? null) : null
  const personFound = useMemo(() => (personStep && !personStep.result ? findPossibleDuplicates(personStep.form, contacts, indexes) : { exact: [], similar: [] }), [contacts, indexes, personStep])
  const personExact = useMemo(() => joinDuplicates(personFound.exact, personSaver.apiMatches).filter((match) => match.contact.id !== contact.id), [contact.id, personFound.exact, personSaver.apiMatches])

  /** The person on screen changed. */
  function changePerson(form: NewContactForm): void {
    const at = personAt - 1
    setPeople((list) => list.map((step, index) => (index === at ? { ...step, form } : step)))
    personSaver.clear()
  }

  /** The person on screen is made or chosen: they join Related contacts in the draft, and the next open one shows. */
  function personDone(contactId: string, label: string, created: boolean): void {
    const at = personAt - 1
    const list = peopleRef.current.map((step, index) => (index === at ? { ...step, result: { contactId, label, created } } : step))
    setPeople(list)
    const related = draftRef.current.relatedContactIds ?? []
    if (contactId !== contact.id && !related.includes(contactId)) changeDraft({ ...draftRef.current, relatedContactIds: [...related, contactId] })
    const open = nextOpenStep(list, at)
    setPersonAt(open === null ? 0 : open + 1)
    L(`[CONTACT_EDIT:405] person in the text ${created ? 'created' : 'chosen'} contactId=${contact.id} related=${contactId}`)
  }

  async function createPerson(): Promise<void> {
    if (!personStep || personSaver.savingRef.current) return
    const saved = await personSaver.save(personStep.form, personExact)
    if (!saved) return
    if (saved.kind === 'lead') personDone(saved.lead.individualId, saved.contact?.displayName ?? saved.lead.displayName, true)
    else personDone(saved.saved.contactId, saved.saved.displayName, true)
  }

  const peopleSteps = [{ relation: 'this contact', done: false }, ...people.map((step) => ({ relation: step.relation, done: Boolean(step.result) }))]
  const peopleView: ReactNode = people.length ? (
    <>
      <NewContactStepper current={personAt} disabled={personSaver.busy || aiReading || savingContact} steps={peopleSteps} tone="page" onStep={(index) => {
        setPersonAt(index)
        personSaver.clear()
      }} />
      {personStep ? (
        <NewContactBox
          aiOn={false}
          aiReading={false}
          aiStatus=""
          busy={personSaver.busy || savingContact}
          createLabel="Create and relate"
          dirty={newContactDirty(personStep.form, personStep.start)}
          doneText={personStep.result ? `${personStep.result.created ? 'Created' : 'Chosen'}: ${personStep.result.label}. Added to Related contacts; saved with Save Changes.` : undefined}
          error={personSaver.error}
          exact={personExact}
          form={personStep.form}
          onCancel={() => setPersonAt(0)}
          onChecked={(fields) => changePerson({ ...personStep.form, guessed: personStep.form.guessed.filter((name) => !fields.includes(name)) })}
          onClientKind={(clientKind) => changePerson({ ...personStep.form, clientKind, typeChosen: true })}
          onCreate={() => void createPerson()}
          onField={(field, value) => changePerson(withField(personStep.form, field, value))}
          onPasteText={() => undefined}
          onReadWithAi={() => undefined}
          onStopAi={() => undefined}
          onType={(type) => changePerson({ ...personStep.form, type, typeChosen: true, clientKind: type === 'business' ? 'entity' : type === 'client' ? (personStep.form.type === 'business' ? 'entity' : personStep.form.clientKind) : 'individual' })}
          onUse={(chosen) => personDone(chosen.id, chosen.displayName, false)}
          pasteFound={null}
          pasteText=""
          showPaste={false}
          similar={personFound.similar.filter((match) => match.contact.id !== contact.id)}
          title="Person in the text"
          tone="page"
        />
      ) : null}
    </>
  ) : null

  // Escape asks to close, as the other dialogs do.
  useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !discardOpen && !emailConfirmOpen) requestClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [discardOpen, emailConfirmOpen, open, requestClose])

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
    if (!open) return
    let cancelled = false
    setError('')
    setFieldProblems({})
    setAvailability({ state: 'idle' })
    setDetailsLoading(true)
    const startedAt = performance.now()
    fetchContactDetail(listContact.id)
      .then((loaded) => {
        if (cancelled) return
        L(`[CONTACT_EDIT:150] Edit Details loaded in ${Math.round(performance.now() - startedAt)} ms contactId=${listContact.id}`)
        setContact(loaded)
        setDraft(draftFromContact(loaded))
        clearPaste()
      })
      .catch(() => {
        if (!cancelled) setError('Contact details could not be loaded. Close and reopen Edit Details to retry.')
      })
      .finally(() => {
        if (!cancelled) setDetailsLoading(false)
      })
    return () => {
      cancelled = true
    }
    // clearPaste is stable; the load runs once per contact.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listContact.id, open])

  const checkClientNumberAvailability = useCallback(async (): Promise<void> => {
    const rawNumber = draft.clientNumber?.trim() ?? ''
    const normalized = normalizeClientNumberForLookup(rawNumber)
    if (!draft.isClient || !rawNumber) return setAvailability({ state: 'idle' })
    if (!normalized) return setAvailability({ state: 'invalid', number: rawNumber })
    const sequence = availabilityRequestRef.current + 1
    availabilityRequestRef.current = sequence
    setAvailability({ state: 'checking', number: normalized })
    try {
      const data = await lookupClientNumber(normalized)
      if (sequence !== availabilityRequestRef.current) return
      const match = data.clients[0]
      if (!match || match.id === contact.clientId) setAvailability({ state: 'available', number: normalized })
      else setAvailability({ state: 'assigned', number: normalized, assignedTo: match.displayName })
    } catch {
      if (sequence === availabilityRequestRef.current) setAvailability({ state: 'idle', number: normalized })
    }
  }, [contact.clientId, draft.clientNumber, draft.isClient])

  // A changed client number is checked 250 ms after typing stops.
  useEffect(() => {
    if (!open || detailsLoading || !clientNumberChanged || !draft.isClient || !draft.clientNumber?.trim()) {
      setAvailability({ state: 'idle' })
      return
    }
    const timer = window.setTimeout(() => void checkClientNumberAvailability(), 250)
    return () => window.clearTimeout(timer)
  }, [checkClientNumberAvailability, clientNumberChanged, detailsLoading, draft.clientNumber, draft.isClient, open])

  // A new client with no number gets the next free one suggested.
  useEffect(() => {
    if (!open || detailsLoading || !draft.isClient || draft.clientNumber?.trim() || contact.clientNumber) {
      setSuggestionLoading(false)
      return
    }
    let cancelled = false
    setSuggestionLoading(true)
    suggestClientNumber()
      .then((data) => {
        if (cancelled) return
        setDraft((current) => (current.clientNumber?.trim() ? current : { ...current, clientNumber: data.suggestedClientNumber }))
        setAvailability({ state: 'available', number: data.suggestedClientNumber })
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setSuggestionLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [contact.clientNumber, detailsLoading, draft.clientNumber, draft.isClient, open])

  async function reloadAfterConflict(): Promise<void> {
    try {
      const latest = await fetchContactDetail(contact.id)
      setContact(latest)
      setDraft(draftFromContact(latest))
      setFieldProblems({})
      clearPaste()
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
    stopAi()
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
      if (saved) {
        clearPaste()
        onClose()
      }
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
    const phone = normalizePhoneNumber(draft.phone)
    if (!phone.ok) return setError(phone.message ?? 'Phone is invalid.')
    const phoneSecondary = normalizePhoneNumber(draft.phoneSecondary ?? '')
    if (!phoneSecondary.ok) return setError(`Additional phone: ${phoneSecondary.message ?? 'Phone is invalid.'}`)
    const fax = normalizePhoneNumber(draft.fax ?? '')
    if (!fax.ok) return setError(`Fax: ${fax.message ?? 'Phone is invalid.'}`)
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
      titlePrefix: text(draft.titlePrefix),
      firstName: text(draft.firstName),
      middleName: text(draft.middleName),
      lastName: text(draft.lastName),
      suffix: text(draft.suffix),
      preferredName: text(draft.preferredName),
      dob: text(draft.dob),
      ssn: text(draft.ssn),
      isAttorney: draft.isAttorney ?? false,
      email: email.value || null,
      phone: phone.value || null,
      phoneSecondary: phoneSecondary.value || null,
      fax: fax.value || null,
      website: website || null,
      addressLine1: text(draft.addressLine1),
      addressLine2: text(draft.addressLine2),
      city: text(draft.city),
      state: text(stateForEditor(draft.state))?.toUpperCase() ?? null,
      postalCode: text(draft.postalCode),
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
      setMarks({})
      await onSaved(savedContact)
      // FB-0023: a related contact added or removed also changes the other person's list; read the changes since the
      // last sync so their card shows it too (the API marks both people changed).
      const relatedBefore = contact.relatedContacts.map((related) => related.id).sort().join(',')
      if (relatedBefore !== [...(draft.relatedContactIds ?? [])].sort().join(',')) void dataStore?.refresh()
      // The Default office last (web patch 657): the contact is saved even when the office is refused.
      if (!(await saveOffice())) return
      clearPaste()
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

  // The design switch and the tour flag (web patch 657), and the Default office row, for both designs.
  const headerControls = (
    <>
      <ContactEditDesignSwitch design={design} disabled={savingContact} onChange={chooseDesign} />
      {design === 'paste' && tour.available ? <TrainerHelpButton name={tour.name} onStart={tour.start} /> : null}
    </>
  )
  const officeField = <ContactOfficeField choice={office} disabled={savingContact} />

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
              ref={(element) => {
                dialogRef.current = element
                setTourHost(element)
              }}
              role="dialog"
            >
              {detailsLoading ? (
                <p className={`${LAYOUT_STYLES.status} ${STYLES.status}`} role="status">
                  Loading contact details…
                </p>
              ) : design === 'paste' ? (
                <ContactEditPasteCard
                  aiOn={aiOn}
                  aiReading={aiReading}
                  aiStatus={aiStatus}
                  canSave={!detailsLoading && contact.detailsLoaded === true}
                  clientNumberAssignedTo={availability.assignedTo}
                  clientNumberAvailability={availability.state}
                  clientNumberAvailabilityNumber={availability.number}
                  clientNumberChanged={clientNumberChanged}
                  clientNumberSuggestionLoading={suggestionLoading}
                  contact={contact}
                  dirty={!nothingToSave}
                  draft={draft}
                  errorMessage={error || problemSummary(fieldProblems)}
                  fieldProblems={fieldProblems}
                  headerControls={headerControls}
                  marks={marks}
                  officeField={officeField}
                  onCheckClientNumberAvailability={checkClientNumberAvailability}
                  onClose={requestClose}
                  onDraftChange={changeDraft}
                  onEditRelatedContact={openRelatedWindow}
                  onPasteText={takePasteText}
                  onReadWithAi={() => void readWithAi()}
                  onRevert={revertOne}
                  onRevertAll={revertEvery}
                  onSave={() => void save()}
                  onStopAi={stopAi}
                  pasteStatus={pasteStatus}
                  pasteText={pasteText}
                  people={peopleView}
                  plain={inline}
                  savingContact={savingContact}
                />
              ) : (
                <ContactEditCard
                  clientNumberAssignedTo={availability.assignedTo}
                  clientNumberAvailability={availability.state}
                  clientNumberAvailabilityNumber={availability.number}
                  clientNumberChanged={clientNumberChanged}
                  clientNumberSuggestionLoading={suggestionLoading}
                  contact={contact}
                  draft={draft}
                  errorMessage={error || problemSummary(fieldProblems)}
                  fieldProblems={fieldProblems}
                  open
                  savingContact={savingContact}
                  saveState={savingContact ? 'Saving' : detailsLoading || contact.detailsLoaded !== true || nothingToSave ? 'Disabled' : 'Can Save'}
                  headerControls={headerControls}
                  officeField={officeField}
                  onCheckClientNumberAvailability={checkClientNumberAvailability}
                  onClose={requestClose}
                  onDraftChange={changeDraft}
                  onEditRelatedContact={openRelatedWindow}
                  plain={inline}
                  onSave={() => void save()}
                />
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
      {/* The open help tour of the Paste & fill design (web patch 657) */}
      {tour.overlay}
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
                  clearPaste()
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
