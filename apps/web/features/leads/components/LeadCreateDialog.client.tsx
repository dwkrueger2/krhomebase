'use client'
// file: apps/web/features/leads/components/LeadCreateDialog.client.tsx
/**
 * Lead creation dialog using the Add Contact layout for Individual-backed Leads.
 *
 * Ported from the old `hb-components/KR-Leads/LeadCreateDialog.client.tsx`. Unchanged: the Add Contact layout and
 * texts (eyebrow, title, help, notice), the empty Entity and Client Account placeholders, the Display name rule
 * (Preferred name, else First, Middle and Last), the field checks (display, first and last name required, email and
 * phone format), the backdrop closes only a clean dialog, the matches below the actions, and the `data-kr-*` markers.
 *
 * Changed:
 *  - One call, `createLead` (`POST /v1/leads`): an existing person is sent as `individualId`, a new one as `person`
 *    (first, middle, last and preferred name, email, phone). "Notes / company context" is sent as `inquirySummary`
 *    (the old dialog sent it twice, as `notes` and `inquirySummary`); source Manual, status New, urgency Normal.
 *  - The parent gets the API's `{ lead, created }`; `created: false` means the person already had a lead, which the
 *    panel opens.
 *  - The dialog's look is the Add Contact class map written here (the old file borrowed the contacts CSS module);
 *    `sm:` became `md:`; the close × is `KRHomebaseIcons.Close`; saving shows `RainbowBusySpinner`, "Creating...".
 *  - For an existing Individual the name, email and phone fields are shown but not editable: the API uses the
 *    person's record (`individualId`) and ignores typed values (the old dialog let them be typed and dropped them).
 *    Email and Phone share one row (Save height before width).
 *  - Dec 2, 2026 (web patch 635, the requester): the duplicate check is New contact's (`findDuplicatesOf`): every contact,
 *    not only people with a lead. A match with a lead offers Open existing; any other person offers Use this person,
 *    which makes the lead for them. The API checks again at the save. Closing a changed form asks "Leave without
 *    saving?", and the create button is orange while it is changed.
 *  - The portal carries `data-kr-theme-scope="krhomebase"` so the theme tokens apply outside the frame.
 */

import { createPortal } from 'react-dom'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Lead, LeadCreateBody, LeadSavedData } from '@krhomebase/contracts'
import KRHomebaseIcon, { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import U6ConfirmationDialog from '@/components/dialogs/U6ConfirmationDialog.client'
import { useWorkspaceLeaveGuard } from '@/components/shell/workspaceLeave.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import { buildContactFuzzyIndexes } from '@/features/contacts/contactSearchIndex'
import { joinDuplicates, refusedDuplicates, refusedDuplicateWords } from '@/features/contacts/duplicateMatches.client'
import { duplicateMatchWords, findDuplicatesOf, type PossibleDuplicate } from '@/features/contacts/newContactForm'
import { emptyNewContactDraft, leadPersonOf, newContactCreateBody } from '@/features/contacts/newContactDraft'
import { normalizePhoneNumber, validateEmailAddress, validateRequiredText } from '@/features/contacts/contactValidators'
import type { KRContactRecord } from '@/features/contacts/types'
import { L } from '@/lib/KRUtilities'
import { createLead as requestCreateLead } from '../api.client'
import type { KRLeadContact } from '../leadRows'

interface LeadCreateDraft {
  firstName: string
  middleName: string
  lastName: string
  preferredName: string
  email: string
  phone: string
  notes: string
}

const FIELD =
  'rounded-[2px] border border-(--kr-theme-line) bg-[color-mix(in_srgb,var(--kr-theme-muted-surface)_72%,var(--kr-theme-card-surface))] font-[inherit] text-[13px] leading-[1.2] text-(color:--kr-theme-text) shadow-[inset_0_1px_2px_rgba(0,30,58,0.08)] focus:border-(--kr-theme-brand-primary-active) focus:outline-2 focus:outline-offset-0 focus:outline-[color-mix(in_srgb,var(--kr-theme-brand-primary-active)_18%,transparent)]'
const BUTTON = 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) font-[inherit] text-[13px] text-(color:--kr-theme-text) disabled:cursor-wait disabled:opacity-65'
const BUTTON_HOVER =
  'hover:border-(--kr-theme-brand-primary) hover:bg-(--kr-theme-brand-primary) hover:text-(color:--kr-theme-text-inverse) focus-visible:border-(--kr-theme-brand-primary) focus-visible:bg-(--kr-theme-brand-primary) focus-visible:text-(color:--kr-theme-text-inverse)'

/** Colors, borders and type of the dialog: the Add Contact dialog's treatments (old `ContactCreateDialog.module.css`). */
const STYLES = {
  backdrop: 'bg-[color-mix(in_srgb,var(--kr-theme-brand-secondary)_68%,transparent)]',
  dialog: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) font-(family-name:--kr-theme-font-body) text-(color:--kr-theme-text) shadow-[0_16px_42px_rgba(0,30,58,0.28)]',
  header: 'border-b border-(--kr-theme-line) bg-(--kr-theme-muted-surface)',
  eyebrow: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  title: 'm-0 text-[14.5px] text-(color:--kr-theme-text)',
  subtitle: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  fieldLabel: 'text-[11px] font-bold text-(color:--kr-theme-text-muted)',
  input: FIELD,
  textarea: FIELD,
  helpText: 'm-0 text-[13px] text-(color:--kr-theme-text-muted)',
  notice: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  dirtyButton: `${BUTTON} border-(--kr-theme-orange) bg-(--kr-theme-orange) text-white`,
  exactSection: 'rounded-[2px] border border-(--kr-theme-warning) bg-(--kr-theme-card-surface)',
  matchSection: 'rounded-[2px] border border-(--kr-theme-line) bg-[color-mix(in_srgb,var(--kr-theme-muted-surface)_64%,var(--kr-theme-card-surface))]',
  matchRow: 'border-t border-(--kr-theme-line) first:border-t-0',
  matchName: 'text-[13px] text-(color:--kr-theme-text)',
  matchHeading: 'text-[13px] text-(color:--kr-theme-text)',
  matchMeta: 'text-[11px] text-(color:--kr-theme-text-muted)',
  matchButton: `${BUTTON} bg-(--kr-theme-card-surface) ${BUTTON_HOVER}`,
  footer: 'border-t border-(--kr-theme-line)',
  secondaryButton: `${BUTTON} bg-(--kr-theme-muted-surface) ${BUTTON_HOVER}`,
  primaryButton: `${BUTTON} border-(--kr-theme-brand-primary) bg-(--kr-theme-brand-primary) text-(color:--kr-theme-text-inverse) hover:border-(--kr-theme-brand-primary-active) hover:bg-(--kr-theme-brand-primary-active) focus-visible:bg-(--kr-theme-brand-primary-active)`,
  closeIcon: 'size-[12px]',
  error: 'm-0 text-[13px] text-(color:--kr-theme-danger)',
  infoIcon: 'h-[14px] w-[14px] shrink-0 text-(color:--kr-theme-text-muted)',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

const LAYOUT_STYLES = {
  /** The leave question is over the dialog. */
  leaveLayer: 'relative z-[1110]',
  chosenLine: 'gap-[6px] flex items-center justify-between',
  backdrop: 'p-(--kr-theme-padding-2-6) fixed inset-0 z-[1100] overflow-y-auto',
  viewport: 'flex min-h-full items-start justify-center',
  dialog: 'p-[8px] w-full max-h-[calc(100vh-4px)] max-w-[820px] overflow-y-auto',
  header: 'px-[6px] py-[4px] gap-[4px] flex items-start justify-between',
  headerCopy: 'min-w-0',
  body: 'pt-[6px] gap-[4px] flex flex-col',
  controls: 'gap-[4px] grid grid-cols-1 md:grid-cols-2',
  controlGroup: 'gap-[4px] flex flex-col',
  fieldLabelWithInfo: 'gap-[3px] flex items-center',
  fields: 'gap-[4px] flex flex-col',
  field: 'gap-[3px] grid grid-cols-1 items-center md:grid-cols-[112px_minmax(0,1fr)]',
  fieldFull: 'gap-[3px] grid grid-cols-1 items-start md:grid-cols-[112px_minmax(0,1fr)]',
  input: 'px-[6px] py-[2px] min-h-[24px] w-full',
  textarea: 'px-[6px] py-[2px] min-h-[48px] w-full',
  identityGrid: 'gap-[4px] grid grid-cols-1 md:grid-cols-2',
  matchSection: 'p-[2px] gap-[4px] flex flex-col',
  matchHeader: 'gap-[4px] flex items-baseline justify-between',
  matchRow: 'py-[2px] gap-[4px] flex items-center justify-between',
  matchCopy: 'min-w-0',
  matchName: 'truncate font-semibold',
  matchMeta: 'truncate',
  matchButton: 'px-[6px] py-[2px] min-h-[24px] shrink-0',
  footer: 'pt-[4px] gap-[4px] flex flex-wrap items-center justify-end',
  closeButton: 'p-0 size-[24px] inline-flex items-center justify-center',
  secondaryButton: 'px-[6px] py-[2px] min-h-[24px]',
  primaryButton: 'px-[6px] py-[2px] min-h-[24px]',
} as const

export interface LeadCreateDialogProps {
  open: boolean
  /** An existing Individual to make a lead of; null for a new person. */
  contact: KRContactRecord | null
  /** The directory's lead rows: a match who already has a lead opens it. */
  potentialLeads?: readonly KRLeadContact[]
  onClose: () => void
  /** Called with the API's reply after a successful create (`created: false` when the person already had a lead). */
  onCreated: (saved: LeadSavedData) => void | Promise<void>
  onSelectExistingLead?: (lead: Lead) => void
}

const NO_CONTACTS: readonly KRContactRecord[] = []
const NO_MATCHES: readonly PossibleDuplicate[] = []

function draftFromContact(contact: KRContactRecord | null): LeadCreateDraft {
  const parts = contact?.displayName.trim().split(/\s+/).filter(Boolean) ?? []
  return {
    firstName: contact?.firstName ?? parts[0] ?? '',
    middleName: contact?.middleName ?? '',
    lastName: contact?.lastName ?? (parts.length > 1 ? parts[parts.length - 1] ?? '' : ''),
    preferredName: contact?.preferredName ?? '',
    email: contact?.email ?? '',
    phone: contact?.phone ?? '',
    notes: '',
  }
}

function draftsMatch(left: LeadCreateDraft, right: LeadCreateDraft): boolean {
  return (Object.keys(left) as Array<keyof LeadCreateDraft>).every((key) => left[key] === right[key])
}

export function displayNameFromDraft(draft: Pick<LeadCreateDraft, 'preferredName' | 'firstName' | 'middleName' | 'lastName'>): string {
  return draft.preferredName.trim() || [draft.firstName, draft.middleName, draft.lastName].map((value) => value.trim()).filter(Boolean).join(' ')
}

/**
 * The `POST /v1/leads` body for the dialog: `individualId` for an existing person, otherwise `person`.
 *
 * @param contact - The existing Individual, or null.
 * @param draft - The checked fields (email lower-cased, phone formatted).
 * @param approvedContactIds - The matches the person saw (new people only).
 * @returns The create body (blank optional fields left out).
 */
export function leadCreateBody(contact: Pick<KRContactRecord, 'id'> | null, draft: LeadCreateDraft, approvedContactIds: string[] = []): LeadCreateBody {
  const optional = (value: string) => value.trim() || undefined
  // A new person goes through the one new-contact body (web patch 667, docs/17 stage 2), as the contact editor's does.
  const person = () => {
    const fields = { ...emptyNewContactDraft(), firstName: draft.firstName, middleName: draft.middleName, lastName: draft.lastName, preferredName: draft.preferredName, email: draft.email, phone: draft.phone }
    return leadPersonOf(newContactCreateBody(fields, { type: 'lead', kind: 'individual', approvedContactIds, notesTo: 'lead' }))
  }
  return {
    ...(contact ? { individualId: contact.id } : { person: person() }),
    inquirySummary: optional(draft.notes),
    source: 'manual',
    status: 'new',
    urgency: 'normal',
  }
}

/**
 * Renders an Individual-only Lead creation dialog with the Add Contact visual contract.
 *
 * The dialog owns its draft, saving state and error. It checks the fields, sends one create request, and hands the
 * reply to `onCreated`; the panel puts the lead in the list and opens it. Nothing is drawn while `open` is false.
 */
export default function LeadCreateDialog({ contact: givenContact, onClose, onCreated, onSelectExistingLead, open, potentialLeads = [] }: LeadCreateDialogProps) {
  // A person chosen from the matches ("Use this person").
  const [chosen, setChosen] = useState<KRContactRecord | null>(null)
  const contact = givenContact ?? chosen
  const [draft, setDraft] = useState<LeadCreateDraft>(() => draftFromContact(givenContact))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const dialogRef = useRef<HTMLElement>(null)
  // The baseline is taken again each time the dialog opens, so a reopened dialog starts clean.
  const baseline = useMemo(() => draftFromContact(givenContact), [givenContact, open])
  const dirty = !draftsMatch(draft, baseline)

  const store = useOptionalDataStore()
  const contacts = store?.contacts ?? NO_CONTACTS
  // Matches the API found at the save that the browser's list did not have.
  const [apiMatches, setApiMatches] = useState<readonly PossibleDuplicate[]>(NO_MATCHES)
  const [leaving, setLeaving] = useState<(() => void) | null>(null)
  // True once leaving was agreed to or the save is done: the move that follows is not asked about again.
  const mayLeaveRef = useRef(false)
  // The check runs only for a new person, and only while the dialog is open.
  const checking = open && !contact
  const indexes = useMemo(() => (checking ? buildContactFuzzyIndexes(contacts) : null), [checking, contacts])
  const found = useMemo(() => {
    if (!indexes) return { exact: [], similar: [] }
    return findDuplicatesOf({ kind: 'individual', firstName: draft.firstName, middleName: draft.middleName, lastName: draft.lastName, preferredName: draft.preferredName, legalName: '', email: draft.email, phone: draft.phone, early: true }, contacts, indexes)
  }, [contacts, draft.email, draft.firstName, draft.lastName, draft.middleName, draft.phone, draft.preferredName, indexes])
  const exact = useMemo(() => (checking ? joinDuplicates(found.exact, apiMatches) : []), [apiMatches, checking, found.exact])
  const leadByContactId = useMemo(() => new Map(potentialLeads.flatMap((row) => (row.recordKind === 'lead' && row.lead && row.contact ? [[row.contact.id, row.lead] as const] : []))), [potentialLeads])

  const unsaved = open && dirty
  useReportUnsavedChanges('lead-create-dialog', unsaved)
  useWorkspaceLeaveGuard(unsaved, (proceed) => {
    if (mayLeaveRef.current) proceed()
    else setLeaving(() => proceed)
  })

  /** Runs `then` now, or after "Leave without saving?". */
  function leave(then: () => void): void {
    if (saving) return
    if (dirty) setLeaving(() => then)
    else then()
  }

  /** Makes the lead for a person already here, or (null) goes back to a new person. The notes stay. */
  function choose(person: KRContactRecord | null): void {
    setChosen(person)
    setDraft((current) => ({ ...draftFromContact(person), notes: current.notes }))
    setError('')
    setApiMatches(NO_MATCHES)
  }

  useEffect(() => {
    if (!open) return
    setChosen(null)
    setDraft(draftFromContact(givenContact))
    setSaving(false)
    setError('')
    setApiMatches(NO_MATCHES)
    setLeaving(null)
    mayLeaveRef.current = false
  }, [givenContact, open])

  useEffect(() => {
    if (!open) return
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key !== 'Escape') return
      if (leaving) setLeaving(null)
      else leave(onClose)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [dirty, leaving, onClose, open, saving])

  function updateDraft<K extends keyof LeadCreateDraft>(key: K, value: LeadCreateDraft[K]): void {
    setDraft((current) => ({ ...current, [key]: value }))
    setError('')
    setApiMatches(NO_MATCHES)
  }

  async function createLead(): Promise<void> {
    if (saving) return
    const displayName = validateRequiredText(displayNameFromDraft(draft), 'Display name')
    if (!displayName.ok) return setError(displayName.message ?? 'Display name is required.')
    const firstName = validateRequiredText(draft.firstName, 'First name')
    if (!firstName.ok) return setError(firstName.message ?? 'First name is required.')
    const lastName = validateRequiredText(draft.lastName, 'Last name')
    if (!lastName.ok) return setError(lastName.message ?? 'Last name is required.')
    const email = validateEmailAddress(draft.email)
    if (!email.ok) return setError(email.message ?? 'Email is invalid.')
    const phone = normalizePhoneNumber(draft.phone)
    if (!phone.ok) return setError(phone.message ?? 'Phone is invalid.')
    setSaving(true)
    setError('')
    try {
      L(`[LEAD_CREATE:196] create start existing=${contact ? 'yes' : 'no'}`)
      const saved = await requestCreateLead(leadCreateBody(contact, { ...draft, firstName: firstName.value, lastName: lastName.value, email: email.value, phone: phone.value }, exact.map((match) => match.contact.id)))
      L(`[LEAD_CREATE:198] create done leadId=${saved.lead.id} created=${saved.created}`)
      mayLeaveRef.current = true
      await onCreated(saved)
      onClose()
    } catch (caughtError) {
      L(`[LEAD_CREATE:202] create failed error=${caughtError instanceof Error ? caughtError.message : 'unknown'}`)
      const matches = await refusedDuplicates(caughtError, contacts)
      if (matches) {
        setApiMatches(matches)
        void store?.refresh()
        setError(refusedDuplicateWords(matches.length))
      } else setError(caughtError instanceof Error ? caughtError.message : 'Could not create the Lead.')
    } finally {
      setSaving(false)
    }
  }

  /** One list of contacts that may be the same one. A business cannot be a lead, so it has no button. */
  function matchSection(title: string, hint: string, matches: readonly PossibleDuplicate[], strong: boolean) {
    return (
      <section aria-label={title} className={`${LAYOUT_STYLES.matchSection} ${strong ? STYLES.exactSection : STYLES.matchSection}`} data-kr-element={strong ? 'lead-create-exact-matches' : 'lead-create-similar-matches'}>
        <div className={LAYOUT_STYLES.matchHeader}>
          <strong className={STYLES.matchHeading}>{title}</strong>
          <span className={STYLES.matchMeta}>{hint}</span>
        </div>
        {matches.map((match) => {
          const lead = leadByContactId.get(match.contact.id)
          return (
            <div className={`${LAYOUT_STYLES.matchRow} ${STYLES.matchRow}`} key={match.contact.id}>
              <div className={LAYOUT_STYLES.matchCopy}>
                <div className={`${LAYOUT_STYLES.matchName} ${STYLES.matchName}`}>{match.contact.displayName}</div>
                <div className={`${LAYOUT_STYLES.matchMeta} ${STYLES.matchMeta}`}>{[lead ? `Lead ${lead.lcid ?? ''}`.trim() : '', duplicateMatchWords(match)].filter(Boolean).join(' · ')}</div>
              </div>
              {lead ? (
                <button className={`${LAYOUT_STYLES.matchButton} ${STYLES.matchButton}`} disabled={saving} type="button" onClick={() => leave(() => onSelectExistingLead?.(lead))}>Open existing</button>
              ) : match.contact.kind === 'individual' ? (
                <button className={`${LAYOUT_STYLES.matchButton} ${STYLES.matchButton}`} disabled={saving} title={`Make the lead for ${match.contact.displayName}`} type="button" onClick={() => choose(match.contact)}>Use this person</button>
              ) : null}
            </div>
          )
        })}
      </section>
    )
  }

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div
      className={`${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`}
      data-kr-theme-scope="krhomebase"
      role="presentation"
      onMouseDown={(event) => {
        if (saving) return
        const target = event.target
        if (dirty && target instanceof Node && dialogRef.current?.contains(target)) return
        if (!dirty && target instanceof Node && !dialogRef.current?.contains(target)) onClose()
      }}
    >
      <div className={LAYOUT_STYLES.viewport}>
        <section aria-describedby="lead-create-dialog-help" aria-labelledby="lead-create-dialog-title" aria-modal="true" aria-busy={saving} className={`${LAYOUT_STYLES.dialog} ${STYLES.dialog}`} data-kr-id="LeadCreateDialog" ref={dialogRef} role="dialog">
          {/* Lead dialog header: identifies the Individual-only Lead workflow. */}
          <header className={`${LAYOUT_STYLES.header} ${STYLES.header}`}>
            <div className={LAYOUT_STYLES.headerCopy}>
              <p className={STYLES.eyebrow}>Leads</p>
              <h2 className={STYLES.title} id="lead-create-dialog-title">Create Lead</h2>
              <p className={STYLES.subtitle}>Basic Information about the Individual.</p>
            </div>
            <button aria-label="Close Create Lead dialog" className={`${LAYOUT_STYLES.closeButton} ${STYLES.secondaryButton}`} disabled={saving} onClick={() => leave(onClose)} title="Close" type="button"><KRHomebaseIcons.Close className={STYLES.closeIcon} /></button>
          </header>

          <form className={LAYOUT_STYLES.body} onSubmit={(event) => { event.preventDefault(); void createLead() }}>
            {/* Lead dialog guidance: preserves the Add Contact form rhythm. */}
            <p className={STYLES.helpText} id="lead-create-dialog-help">Create an Individual contact record and its operational Lead record. Company context belongs in Notes.</p>

            {/* Reserved Add Contact controls: Entity and Client Account Create stay empty for the Individual-only Lead workflow. */}
            <div className={LAYOUT_STYLES.controls} data-kr-element="lead-create-controls-row">
              <div className={LAYOUT_STYLES.controlGroup} data-kr-element="lead-create-entity-placeholder" />
              <div className={LAYOUT_STYLES.controlGroup} data-kr-element="lead-create-client-account-placeholder" />
            </div>

            {/* A person chosen from the matches: the lead is theirs */}
            {chosen ? (
              <div className={LAYOUT_STYLES.chosenLine} data-kr-element="lead-create-chosen-row">
                <span className={STYLES.fieldLabel}>The lead is for {chosen.displayName}, already in KR Homebase.</span>
                <button className={`${LAYOUT_STYLES.secondaryButton} ${STYLES.secondaryButton}`} disabled={saving} type="button" onClick={() => choose(null)}>Someone else</button>
              </div>
            ) : null}

            {/* Lead identity fields: the same Individual fields used by Add Contact. */}
            <div className={LAYOUT_STYLES.fields} data-kr-element="lead-create-fields">
              <label className={LAYOUT_STYLES.field} data-kr-element="lead-create-display-name-row">
                <span className={`${LAYOUT_STYLES.fieldLabelWithInfo} ${STYLES.fieldLabel}`}>
                  Display name
                  <span title="Display name uses Preferred name when provided; otherwise it uses First name plus Last name.">
                    <KRHomebaseIcon className={STYLES.infoIcon} name="info" title="Display name calculation rules" />
                  </span>
                </span>
                <output className={`${LAYOUT_STYLES.input} ${STYLES.input} block`} data-kr-element="lead-create-display-name-value">{displayNameFromDraft(draft) || '(not set)'}</output>
              </label>
              <div className={LAYOUT_STYLES.identityGrid} data-kr-element="lead-create-identity-row">
                <label className={LAYOUT_STYLES.field}><span className={STYLES.fieldLabel}>First name</span><input autoFocus={!contact} className={`${LAYOUT_STYLES.input} ${STYLES.input}`} disabled={Boolean(contact)} value={draft.firstName} onChange={(event) => updateDraft('firstName', event.target.value)} /></label>
                <label className={LAYOUT_STYLES.field}><span className={STYLES.fieldLabel}>Last name</span><input className={`${LAYOUT_STYLES.input} ${STYLES.input}`} disabled={Boolean(contact)} value={draft.lastName} onChange={(event) => updateDraft('lastName', event.target.value)} /></label>
                <label className={LAYOUT_STYLES.field}><span className={STYLES.fieldLabel}>Middle name</span><input className={`${LAYOUT_STYLES.input} ${STYLES.input}`} disabled={Boolean(contact)} value={draft.middleName} onChange={(event) => updateDraft('middleName', event.target.value)} /></label>
                <label className={LAYOUT_STYLES.field}><span className={STYLES.fieldLabel}>Preferred name</span><input className={`${LAYOUT_STYLES.input} ${STYLES.input}`} disabled={Boolean(contact)} value={draft.preferredName} onChange={(event) => updateDraft('preferredName', event.target.value)} /></label>
              </div>
              <div className={LAYOUT_STYLES.identityGrid} data-kr-element="lead-create-contact-methods-row">
                <label className={LAYOUT_STYLES.field}><span className={STYLES.fieldLabel}>Email</span><input className={`${LAYOUT_STYLES.input} ${STYLES.input}`} disabled={Boolean(contact)} type="email" value={draft.email} onChange={(event) => updateDraft('email', event.target.value)} /></label>
                <label className={LAYOUT_STYLES.field}><span className={STYLES.fieldLabel}>Phone</span><input className={`${LAYOUT_STYLES.input} ${STYLES.input}`} disabled={Boolean(contact)} value={draft.phone} onChange={(event) => updateDraft('phone', event.target.value)} /></label>
              </div>
              <label className={LAYOUT_STYLES.fieldFull} data-kr-element="lead-create-notes-row"><span className={STYLES.fieldLabel}>Notes / company context</span><textarea className={`${LAYOUT_STYLES.textarea} ${STYLES.textarea}`} value={draft.notes} onChange={(event) => updateDraft('notes', event.target.value)} /></label>
            </div>

            <p className={STYLES.notice}>After creation, use Edit Contact to add the address, additional identity details, and other contact methods.</p>

            {/* Lead form actions: the primary action follows the same Add Contact placement. */}
            <footer className={`${LAYOUT_STYLES.footer} ${STYLES.footer}`}>
              {saving ? <RainbowBusySpinner busy label="Creating..." size={14} /> : null}
              <button className={`${LAYOUT_STYLES.secondaryButton} ${STYLES.secondaryButton}`} disabled={saving} type="button" onClick={() => leave(onClose)}>Cancel</button>
              <button className={`${LAYOUT_STYLES.primaryButton} ${dirty ? STYLES.dirtyButton : STYLES.primaryButton}`} disabled={saving} type="submit">{saving ? 'Creating...' : exact.length ? 'Create Lead Anyway' : 'Create Lead'}</button>
            </footer>

            {/* Existing contacts: the same email, phone or name first, then similar names; they grow downward */}
            {exact.length ? matchSection('Already in KR Homebase?', 'The same email, phone or name.', exact, true) : null}
            {found.similar.length ? matchSection('Similar names', 'Review before creating a duplicate.', found.similar, false) : null}

            {error ? <p className={STYLES.error} role="alert">{error}</p> : null}
          </form>
        </section>
      </div>
      {/* Leave without saving? */}
      {leaving ? (
        <div className={LAYOUT_STYLES.leaveLayer} onMouseDown={(event) => event.stopPropagation()}>
          <U6ConfirmationDialog
            cancelLabel="Stay"
            confirmLabel="Leave"
            description="The new lead is not saved."
            onCancel={() => setLeaving(null)}
            onConfirm={() => {
              const go = leaving
              mayLeaveRef.current = true
              setLeaving(null)
              onClose()
              go()
            }}
            open
            title="Leave without saving?"
          />
        </div>
      ) : null}
    </div>,
    document.body,
  )
}
