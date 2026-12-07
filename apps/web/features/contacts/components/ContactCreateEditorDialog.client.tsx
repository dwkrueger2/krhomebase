'use client'
// file: apps/web/features/contacts/components/ContactCreateEditorDialog.client.tsx
/**
 * The contact editor for a new contact (web patch 667; docs/17 stage 3, "The contact editor can create"; the requester,
 * Dec 6, 2026: "Yes build Stage 2 and 3"). The same form as editing (`ContactEditPasteForm` with `ContactEditPasteCard`:
 * the paste, Read with AI, the people in the text, every field), opened empty:
 *
 *  - **Type first:** Non-client (chosen at first), Lead, Business, Client; a client is a person or a business. The
 *    **Is Client** box follows the type and the type follows the box (`newContactTypeForClientBox`). The header names
 *    the type ("New Lead", `newContactTitle`).
 *  - **Create:** the draft is checked (`newContactDraftProblem`), then the one duplicate question
 *    (`newContactWarnings`): likely duplicates are shown two to a row (`DuplicateGrid`) with **Oops - Don't Create**
 *    and **Yes - Create**. Then one save, `POST /v1/contacts` (`newContactCreateBody`), which makes the lead in the
 *    same save for the Lead type. A refusal naming contacts the browser did not know asks the question again with them.
 *  - **Notes** of a Lead are the lead's inquiry words (as the New contact box and Create Lead keep them), and the API
 *    writes "See Lead L012" on the new person's notes, drawn as a link (web patch 669, API patch 113; the requester,
 *    Dec 6, 2026: a lead has notes of its own, and dragging them onto the person "would be a problem"). Every other
 *    type keeps them as the contact's notes.
 *  - **Client number** (web patch 669): a Client gets the next free number in the box, checked as it is changed
 *    (`useClientNumberCheck`, shared with the editor); a number taken or not a whole number stops Create.
 *  - **Not yet:** the Default office (set after the contact is created, in the editor or in Billing).
 *  - **Who opens it (web patch 668, docs/17 stage 4; the requester, Dec 6, 2026: "Start stage 4"):** Contacts → Add
 *    contact and the top bar's Create new → Client or contact (Non-client), Create new → Lead and Leads → Add Lead
 *    (Lead). It replaced `ContactCreateDialog` and Create Lead's form for a new person.
 *  - **Use this one** (web patch 668): with `onUseExisting`, each likely duplicate in the question has a button that
 *    uses that contact instead (the caller opens it, or makes the lead for that person), as the older forms offered.
 *  - Leaving with unsaved work asks "Leave without saving?" (Leave, Stay), and Log out asks too.
 *  - **People** (web patch 676; the requester, Dec 7, 2026: "the People Button for the Create/Edit dialogs"): for a
 *    Client, Account people opens on the account Create will make (`pendingAccount`); an estate or a trust lists its
 *    Executor or Trustee there. The people are kept here (unsaved work) and saved right after the contact
 *    (`savePendingMembers`); a refusal there is told and the editor is emptied, so nothing is created twice: the
 *    people are added from the saved contact's own People.
 *  - **A lead for a person already saved** (web patch 679; the requester, Dec 7, 2026: the editor "does not allow to
 *    pick Lead from existing contact"): with the Lead type and `onUseExisting`, the Type row has a search for people
 *    already saved, clients too (`ExistingPersonPicker`). Choosing one asks "Leave without saving?" when the form holds
 *    work, then closes and hands the person to the caller as Use this person does.
 *  - **Lighter opening** (web patch 676): the duplicate check's search index is built when Create is pressed, not on
 *    every opening and every contact list change.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import U6ConfirmationDialog from '@/components/dialogs/U6ConfirmationDialog.client'
import SaveDialog from '@/components/ui/SaveDialog.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { L } from '@/lib/KRUtilities'
import type { ContactCreateData } from '@krhomebase/contracts'
import type { ClientOfficeChoice } from './ContactOfficeField.client'
import { getIndividualDisplayName } from './ContactEditParts.client'
import ContactEditPasteForm, { DuplicateGrid } from './ContactEditPasteForm.client'
import { draftsMatch } from './ContactEditDialog.client'
import { clientNumberProblem, useClientNumberCheck } from './useClientNumberCheck.client'
import { ContactApiError, createContact, fetchContactDetail, savePendingMembers } from '../contactEdits.client'
import { pendingAccount, type AccountMemberDraft } from '../clientAccountDraft'
import ClientAccountPeopleDialog from './ClientAccountPeopleDialog.client'
import ExistingPersonPicker from './ExistingPersonPicker.client'
import { buildContactFuzzyIndexes } from '../contactSearchIndex'
import { useOptionalDataStore } from '../DataStoreProvider.client'
import { refusedDuplicates } from '../duplicateMatches.client'
import { emptyNewContactDraft, newContactCreateBody, newContactDraftProblem, newContactKind, newContactRecord, newContactTitle, newContactTypeForClientBox, newContactWarnings } from '../newContactDraft'
import { NEW_CONTACT_TYPES, type NewContactType, type PossibleDuplicate } from '../newContactForm'
import type { DuplicateWarning } from '../personDuplicates'
import type { KRContactDraft, KRContactKind, KRContactRecord } from '../types'

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  backdrop: 'py-[10px] px-(--kr-theme-padding-2-6) fixed inset-0 z-[1000] overflow-y-auto',
  viewport: 'flex min-h-full items-center justify-center',
  dialog: 'p-(--kr-theme-padding-2-6) relative w-fit max-w-[calc(100vw-12px)] max-h-[calc(100vh-20px)] max-[640px]:max-h-screen overflow-y-auto',
  // The type row: its label in the editor's label column, the lists beside it
  typeRow: 'mb-[4px] gap-x-[3px] grid grid-cols-[92px_minmax(0,1fr)] items-start',
  typeLists: 'gap-[6px] flex min-w-0 items-start',
  typeList: 'min-h-[24px] px-[4px] w-[132px]',
} as const

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  backdrop: 'bg-[color-mix(in_srgb,var(--kr-theme-brand-secondary)_68%,transparent)]',
  dialog:
    'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) font-(family-name:--kr-theme-font-body) text-(color:--kr-theme-text) shadow-[0_16px_42px_rgba(0,30,58,0.28)]',
  typeLabel: 'text-[11px] font-[780] leading-[24px] text-(color:--kr-theme-text-muted)',
  typeList:
    'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active) disabled:cursor-not-allowed disabled:opacity-60',
} as const

/** The office is not offered while a contact is new (see the file comment): the row stays hidden. */
const NO_OFFICE: ClientOfficeChoice = { record: null, value: '', setValue: () => undefined, changed: false, save: async () => undefined }

const NO_CONTACTS: readonly KRContactRecord[] = []

export interface ContactCreateEditorDialogProps {
  open: boolean
  onClose: () => void
  /** Called with the new contact as saved (with SSN and date of birth; the caller strips them before caching). */
  onCreated: (contact: KRContactRecord, saved: ContactCreateData) => void | Promise<void>
  /** The type the editor opens on; Non-client when left out. */
  initialType?: NewContactType
  /** A likely duplicate the person chose to use instead (the type chosen when they did); the dialog closes first. */
  onUseExisting?: (contact: KRContactRecord, type: NewContactType) => void
  /** The words of that button: "Use this person" for a lead, "Open" otherwise (left out). */
  useLabel?: (type: NewContactType) => string
}

/** See the file comment. */
export default function ContactCreateEditorDialog({ initialType = 'person', onClose, onCreated, onUseExisting, open, useLabel }: ContactCreateEditorDialogProps) {
  const dataStore = useOptionalDataStore()
  const contacts = dataStore?.contacts ?? NO_CONTACTS
  const [type, setType] = useState<NewContactType>(initialType)
  const [clientKind, setClientKind] = useState<KRContactKind>('individual')
  const [draft, setDraft] = useState<KRContactDraft>(() => ({ ...emptyNewContactDraft(), isClient: initialType === 'client' }))
  const [saving, setSaving] = useState(false)
  const [savePhase, setSavePhase] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState('')
  const [discardOpen, setDiscardOpen] = useState(false)
  // A saved person chosen in the Lead search while the form holds work: used once Leave is pressed (web patch 679).
  const [pendingPerson, setPendingPerson] = useState<KRContactRecord | null>(null)
  // The duplicate question is open with these warnings; `seen` are the contacts the person was shown.
  const [ask, setAsk] = useState<{ warnings: readonly DuplicateWarning[]; seen: readonly string[] } | null>(null)
  // Contacts the API named when it refused a save, which the browser's list may not have.
  const [apiMatches, setApiMatches] = useState<readonly PossibleDuplicate[]>([])
  const dialogRef = useRef<HTMLElement>(null)
  // Web patch 676: Account people for the account Create makes, and the people kept for it.
  const [peopleOpen, setPeopleOpen] = useState(false)
  const [pendingMembers, setPendingMembers] = useState<AccountMemberDraft[]>([])

  const kind = newContactKind(type, clientKind)
  const record = useMemo(() => newContactRecord(kind), [kind])
  // The suggested client number alone is not unsaved work.
  const dirty = !draftsMatch({ ...draft, clientNumber: '' }, { ...emptyNewContactDraft(), isClient: draft.isClient }) || pendingMembers.length > 0
  useReportUnsavedChanges('contact-create-editor', open && dirty)
  const clientNumber = useClientNumberCheck({
    open,
    ready: true,
    isClient: type === 'client',
    clientNumber: draft.clientNumber,
    savedClientNumber: null,
    clientId: null,
    onSuggested: (suggested) => setDraft((current) => (current.clientNumber?.trim() ? current : { ...current, clientNumber: suggested })),
  })

  /** Back to an empty Non-client (or the type it opens on), for the next time it opens. */
  const reset = useCallback((): void => {
    setType(initialType)
    setClientKind('individual')
    setDraft({ ...emptyNewContactDraft(), isClient: initialType === 'client' })
    setError('')
    setAsk(null)
    setApiMatches([])
    setPeopleOpen(false)
    setPendingMembers([])
  }, [initialType])

  // Each opening starts empty, on the type asked for (a screen may keep the dialog drawn between openings).
  useEffect(() => {
    if (open) reset()
  }, [open, reset])

  const close = useCallback((): void => {
    reset()
    onClose()
  }, [onClose, reset])

  /** Close, outside click or Escape: with unsaved work, ask first. */
  const requestClose = useCallback((): void => {
    if (saving) return
    if (dirty) setDiscardOpen(true)
    else close()
  }, [close, dirty, saving])

  useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !discardOpen && !ask && !peopleOpen) requestClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ask, discardOpen, open, peopleOpen, requestClose])

  /** A person chosen in the Lead search: handed to the caller, after "Leave without saving?" when there is work. */
  function chooseExistingPerson(person: KRContactRecord): void {
    if (!onUseExisting || saving) return
    L(`[CONTACT_CREATE_EDITOR:existing] lead for saved person contactId=${person.id} dirty=${dirty}`)
    if (dirty) {
      setPendingPerson(person)
      setDiscardOpen(true)
      return
    }
    close()
    onUseExisting(person, 'lead')
  }

  /** A type chosen from the list: the Is Client box follows it. */
  function chooseType(next: NewContactType): void {
    setType(next)
    setDraft((current) => ({ ...current, isClient: next === 'client' }))
    if (next !== 'client') setPendingMembers([])
    setError('')
  }

  /** A change from the form: a ticked or cleared Is Client box changes the type. */
  function changeDraft(next: KRContactDraft): void {
    if ((next.isClient ?? false) !== (draft.isClient ?? false)) setType(newContactTypeForClientBox(type, kind, next.isClient ?? false))
    if (!next.isClient) setPendingMembers([])
    setDraft(next)
    setError('')
  }

  /** Create: check the draft, ask about likely duplicates, then save. */
  function requestCreate(): void {
    if (saving) return
    const problem = newContactDraftProblem(draft, kind)
    if (problem) return setError(problem)
    const numberProblem = clientNumberProblem(type === 'client', draft.clientNumber ?? '', clientNumber.availability)
    if (numberProblem) return setError(numberProblem)
    if (!contacts.length) return setError('The contact list is still loading. Try Create again in a moment.')
    // Built here, when asked (web patch 676), not on every opening.
    const indexes = buildContactFuzzyIndexes(contacts)
    const { found, warnings } = newContactWarnings(draft, kind, contacts, indexes, apiMatches)
    const seen = [...new Set([...found.exact, ...found.similar].map((match) => match.contact.id))]
    if (warnings.length) {
      L(`[CONTACT_CREATE_EDITOR:139] duplicate question type=${type} warnings=${warnings.length}`)
      return setAsk({ warnings, seen })
    }
    void create(seen)
  }

  /** The one save (`POST /v1/contacts`), then the contact as saved for the caller. */
  async function create(approvedContactIds: readonly string[]): Promise<void> {
    setAsk(null)
    setSaving(true)
    setSavePhase('saving')
    setError('')
    const body = newContactCreateBody(draft, { type, kind, approvedContactIds, ...(type === 'lead' ? { lead: { source: 'manual', status: 'new', urgency: 'normal' }, notesTo: 'lead' as const } : {}) })
    try {
      L(`[CONTACT_CREATE_EDITOR:152] create start type=${type} kind=${kind}`)
      const saved = await createContact(body)
      L(`[CONTACT_CREATE_EDITOR:154] created contactId=${saved.contactId} client=${saved.clientNumber ?? 'none'} lead=${saved.lcid ?? 'none'}`)
      const created = await fetchContactDetail(saved.contactId).catch(() => ({ ...newContactRecord(kind), id: saved.contactId, displayName: saved.displayName, detailsLoaded: false }))
      await onCreated(created, saved)
      // Web patch 676: the account's people, now that the account exists. The contact stands if this is refused.
      if (pendingMembers.length && saved.clientId) {
        try {
          await savePendingMembers(saved.clientId, pendingMembers)
          void dataStore?.refresh()
        } catch (caught) {
          L(`[CONTACT_CREATE_EDITOR:200] account people not saved client=${saved.clientId}`)
          setError(`${saved.displayName} was created as client ${saved.clientNumber ?? ''}, but the account people were not saved: ${caught instanceof Error ? caught.message : 'the account could not be saved.'} Open the contact and press People to add them.`)
          setPendingMembers([])
          setDraft({ ...emptyNewContactDraft(), isClient: false })
          return
        }
      }
      setSavePhase('saved')
      await new Promise<void>((resolve) => window.setTimeout(resolve, 650))
      close()
    } catch (caught) {
      const refused = await refusedDuplicates(caught, contacts)
      if (refused) {
        L(`[CONTACT_CREATE_EDITOR:163] refused as a possible duplicate matches=${refused.length}`)
        setApiMatches(refused)
        setError(refused.length ? 'Not created: this may already be in KR Homebase. Press Create to see the matches.' : 'Not created: the same contact may already exist. Refresh the contacts and try again.')
      } else {
        const code = caught instanceof ContactApiError ? caught.code : 'unknown'
        L(`[CONTACT_CREATE_EDITOR:168] create failed code=${code}`)
        setError(caught instanceof Error ? caught.message : 'The contact was not created.')
      }
    } finally {
      setSaving(false)
      setSavePhase('idle')
    }
  }

  if (!open || typeof document === 'undefined') return null

  const newName = kind === 'individual' ? getIndividualDisplayName(draft) : draft.displayName.trim()
  const typeControl = (
    <div className={LAYOUT_STYLES.typeRow} data-kr-element="contact-create-type-row">
      <span className={STYLES.typeLabel}>Type</span>
      <span className={LAYOUT_STYLES.typeLists}>
        <select aria-label="Type of contact" className={`${LAYOUT_STYLES.typeList} ${STYLES.typeList}`} data-kr-element="contact-create-type" disabled={saving} title={NEW_CONTACT_TYPES.find((option) => option.value === type)?.title} value={type} onChange={(event) => chooseType(event.target.value as NewContactType)}>
          {NEW_CONTACT_TYPES.map((option) => <option key={option.value} title={option.title} value={option.value}>{option.label}</option>)}
        </select>
        {type === 'client' ? (
          <select aria-label="Client is a person or a business" className={`${LAYOUT_STYLES.typeList} ${STYLES.typeList}`} data-kr-element="contact-create-client-kind" disabled={saving} value={clientKind} onChange={(event) => setClientKind(event.target.value as KRContactKind)}>
            <option value="individual">Person</option>
            <option value="entity">Business</option>
          </select>
        ) : null}
        {type === 'lead' && onUseExisting ? <ExistingPersonPicker contacts={contacts} disabled={saving} onChoose={chooseExistingPerson} /> : null}
      </span>
    </div>
  )

  const dialog = (
    <div
      className={`${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`}
      data-kr-theme-scope="krhomebase"
      role="presentation"
      onMouseDown={(event) => {
        if (saving) return
        const target = event.target
        // Only a press on the backdrop's own page elements; a press in a portal (a hover card) is not outside.
        if (!(target instanceof Node) || !event.currentTarget.contains(target)) return
        if (!dialogRef.current?.contains(target)) requestClose()
      }}
    >
      <div className={LAYOUT_STYLES.viewport}>
        {/* The editor's own marker, so its help tour finds it; the create marker says which mode */}
        <section aria-busy={saving} aria-label="New contact" aria-modal="true" className={`${LAYOUT_STYLES.dialog} ${STYLES.dialog}`} data-kr-element="contact-create-editor" data-kr-id="ContactDetailEditDialog" ref={dialogRef} role="dialog">
          <ContactEditPasteForm
            canSave={!saving}
            clientNumberAssignedTo={clientNumber.availability.assignedTo}
            clientNumberAvailability={clientNumber.availability.state}
            clientNumberAvailabilityNumber={clientNumber.availability.number}
            clientNumberChanged={clientNumber.changed}
            clientNumberSuggestionLoading={clientNumber.suggestionLoading}
            contact={record}
            dirty={dirty}
            draft={draft}
            errorMessage={error}
            office={NO_OFFICE}
            saveLabel="Create"
            savingContact={saving}
            title={newContactTitle(type, kind, draft)}
            typeControl={typeControl}
            onCheckClientNumberAvailability={clientNumber.check}
            onClose={requestClose}
            onOpenPeople={type === 'client' ? () => setPeopleOpen(true) : undefined}
            peopleCount={pendingMembers.length}
            peopleTitle="Account people for the client account Create makes (an estate's Executor, a trust's Trustee; saved with the contact)"
            onDraftChange={changeDraft}
            onSave={requestCreate}
          />
          <SaveDialog contained label={savePhase === 'saved' ? 'Contact created' : 'Creating contact'} message={savePhase === 'saved' ? 'Contact created.' : 'Creating contact...'} open={saving} />
        </section>
      </div>
    </div>
  )

  return (
    <>
      {createPortal(dialog, document.body)}
      {peopleOpen ? (
        <ClientAccountPeopleDialog pending={pendingAccount(kind === 'entity' ? 'entity' : 'individual', newName, pendingMembers)} onClose={() => setPeopleOpen(false)} onKeep={setPendingMembers} />
      ) : null}
      {ask
        ? createPortal(
            <div data-kr-theme-scope="krhomebase">
              <U6ConfirmationDialog
                cancelLabel="Oops - Don't Create"
                confirmLabel="Yes - Create"
                description="Warning: this appears to be a duplicate of a contact already saved:"
                open
                title={`Create ${newName || 'this contact'}?`}
                onCancel={() => setAsk(null)}
                onConfirm={() => void create(ask.seen)}
              >
                <DuplicateGrid
                  onUse={
                    onUseExisting
                      ? (existing) => {
                          L(`[CONTACT_CREATE_EDITOR:265] use existing type=${type} contactId=${existing.id}`)
                          const chosenType = type
                          close()
                          onUseExisting(existing, chosenType)
                        }
                      : undefined
                  }
                  useLabel={useLabel?.(type) ?? 'Open'}
                  warnings={ask.warnings}
                />
              </U6ConfirmationDialog>
            </div>,
            document.body,
          )
        : null}
      {discardOpen
        ? createPortal(
            <div data-kr-theme-scope="krhomebase">
              <U6ConfirmationDialog
                cancelLabel="Stay"
                confirmLabel="Leave"
                description={pendingPerson ? `This new contact is not saved. Leave it and make the lead for ${pendingPerson.displayName} instead?` : 'This new contact is not saved. Leave the editor and lose it?'}
                open
                title="Leave without saving?"
                onCancel={() => {
                  setDiscardOpen(false)
                  setPendingPerson(null)
                }}
                onConfirm={() => {
                  const person = pendingPerson
                  setDiscardOpen(false)
                  setPendingPerson(null)
                  close()
                  if (person) onUseExisting?.(person, 'lead')
                }}
              />
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
