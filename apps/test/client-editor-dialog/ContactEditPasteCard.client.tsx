'use client'
// file: apps/test/client-editor-dialog/ContactEditPasteCard.client.tsx
/**
 * The contact editor's **Paste & fill** design (web patch 657; the requester, Dec 4 and Dec 5, 2026), drawn by
 * `ContactEditPreview` while it is worked on in `apps/test` (development only, web patch 659). It edits the one draft
 * `ContactEditDialog` holds; this card only draws.
 *
 *  - **Paste:** text pasted into the top box is read at once by the patterns; **Read with AI** only when pressed. A read
 *    value replaces the saved one: **blue** where the field was empty, **orange** where it replaced a value, dashed where
 *    it is only a guess. Each changed field has a small revert button; **Revert all** sits by the paste box.
 *  - **People in the text** (`people`, from `ContactEditPreview`): the `‹ 1 of 3 ›` arrows and the other person's form.
 *  - **Every field of the Legacy design** is here (`contactEditDesigns.test.tsx` compares them).
 *
 * Step 1 of the critique plan (web patch 659; the requester, Dec 5, 2026: "The form still takes up a lot of vertical
 * space"): the card fits 1280 by 720 for a person.
 *  - **Save Changes** sits in the header beside Close, so it is always in view; Signal Orange while there is something to
 *    save, its place kept (`invisible`) while there is not (Unsaved Changes Standard).
 *  - **One label column** (88px) for the whole card, 24px fields and 4px between rows (Density Contract). Short fields in
 *    pairs: Preferred name with Date of birth, SSN with Attorney, the client account with its Default office.
 *  - The Legacy parts that kept their own sizes are drawn here instead: the person's extra fields, the client account
 *    (one row: the Client box, its number and what the check found) and a business's type, people and compliance.
 *  - A business's **registration and compliance** fold behind one line that sums them up (EIN, status, state, SOS
 *    number); the fields stay drawn while folded, and a refused field opens the fold.
 *  - Notes are 2 rows; the header has no note line.
 *  - Placeholder text reads the muted text color, since some boxes (the parts of a name) have no other visible name.
 */

import { useState, type ChangeEvent, type ReactNode } from 'react'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import type { ContactFieldProblems } from '@/features/contacts/contactSaveProblems'
import { formatTaxId } from '@/features/contacts/taxIdFormat'
import type { KRContactDraft, KRContactRecord } from '@/features/contacts/types'
import { ClientEditCardCurrentMatters, ClientEditCardRelatedContacts, getIndividualDisplayName, type ClientNumberAvailability } from '@/features/contacts/components/ContactEditCard.client'
import ContactOfficeField, { type ClientOfficeChoice } from '@/features/contacts/components/ContactOfficeField.client'
import { contactFieldMark, ContactFieldMarksContext } from '@/features/contacts/components/contactFieldMarks.client'
import IndividualSearch from '@/features/contacts/components/IndividualSearch.client'
import { markedFields, pasteTone, type PasteDraftField, type PasteMarks } from './contactEditPaste'

/** Prefix values of a person's name (the Legacy design's list). */
const TITLE_PREFIX_OPTIONS = ['', 'Mr.', 'Mrs.', 'Ms.', 'Dr.', 'Judge']

// The business lists of `EntityEditSections` (not exported there; they move with this design into apps/web).
const ENTITY_SUBTYPE_OPTIONS = [['llc', 'LLC'], ['corporation', 'Corporation'], ['partnership', 'Partnership'], ['trust', 'Trust'], ['estate', 'Estate'], ['nonprofit', 'Nonprofit'], ['government', 'Government'], ['sole_prop', 'Sole proprietorship'], ['unknown', 'Unknown']] as const
const PARTNERSHIP_OPTIONS = [['', '(none)'], ['lp', 'LP'], ['llp', 'LLP'], ['gp', 'GP'], ['lllp', 'LLLP']] as const
const MANAGEMENT_OPTIONS = [['', '(none)'], ['member_managed', 'Member managed'], ['manager_managed', 'Manager managed'], ['board_managed', 'Board managed'], ['unknown', 'Unknown']] as const
const ENTITY_STATUS_OPTIONS = [['active', 'Active'], ['inactive', 'Inactive'], ['pending', 'Pending'], ['dissolved', 'Dissolved'], ['forfeited', 'Forfeited'], ['reinstated', 'Reinstated']] as const
const BOI_OPTIONS = [['unknown', 'Unknown'], ['filed', 'Filed'], ['not_required', 'Not required'], ['pending', 'Pending'], ['exempt', 'Exempt']] as const

/** The compliance fields a refused save may name; any of them opens the fold. */
const COMPLIANCE_FIELDS = ['ein', 'stateOfFormation', 'entityStatus', 'formationDate', 'partnershipType', 'managementStructure', 'sosFileNumber', 'stateTaxpayerNumber', 'boiStatus', 'boiConfirmationNumber'] as const

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  label: 'text-[11px] font-[780] leading-[1.15] text-(color:--kr-theme-text-muted)',
  input: 'h-[24px] w-full min-w-0 rounded-[2px] border border-(--kr-theme-line) bg-[color-mix(in_srgb,var(--kr-theme-muted-surface)_72%,var(--kr-theme-card-surface))] px-[5px] text-[12px] text-(color:--kr-theme-text) outline-none placeholder:text-(color:--kr-theme-text-muted) focus:border-(--kr-theme-brand-primary-active) disabled:cursor-not-allowed disabled:opacity-60',
  textarea: 'w-full min-w-0 resize-y rounded-[2px] border border-(--kr-theme-line) bg-[color-mix(in_srgb,var(--kr-theme-muted-surface)_72%,var(--kr-theme-card-surface))] px-[5px] py-[3px] text-[12px] leading-[1.35] text-(color:--kr-theme-text) outline-none placeholder:text-(color:--kr-theme-text-muted) focus:border-(--kr-theme-brand-primary-active) disabled:cursor-not-allowed disabled:opacity-60',
  // A paste filled an empty field: bright blue. A paste replaced a value: bright orange. A guess: dashed.
  filled: 'border-2! border-(--kr-theme-accent2)! bg-[color-mix(in_srgb,var(--kr-theme-accent2)_10%,var(--kr-theme-card-surface))]!',
  replaced: 'border-2! border-(--kr-theme-orange)! bg-[color-mix(in_srgb,var(--kr-theme-orange)_10%,var(--kr-theme-card-surface))]!',
  unsure: 'border-dashed!',
  revert: 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-(color:--kr-theme-text-muted) hover:border-(--kr-theme-brand-primary) hover:text-(color:--kr-theme-text) disabled:cursor-not-allowed disabled:opacity-50',
  smallButton: 'cursor-pointer rounded-[2px] border border-(--kr-theme-brand-primary-active) bg-transparent text-[11px] font-bold text-(color:--kr-theme-text) hover:enabled:bg-(--kr-theme-brand-primary) hover:enabled:text-(color:--kr-theme-text-inverse) disabled:cursor-not-allowed disabled:opacity-50',
  revertAll: 'cursor-pointer rounded-[2px] border border-(--kr-theme-orange) bg-transparent text-[11px] font-bold text-(color:--kr-theme-text) hover:enabled:bg-(--kr-theme-orange) hover:enabled:text-white disabled:cursor-not-allowed disabled:opacity-50',
  status: 'm-0 text-[11px] leading-[1.3] text-(color:--kr-theme-text-muted)',
  section: 'border-t border-(--kr-theme-line)',
  notice: 'rounded-[2px] border border-(--kr-theme-warning) bg-(--kr-theme-muted-surface) text-[12px] text-(color:--kr-theme-text)',
  error: 'm-0 text-[11px] leading-[1.35] text-(color:--kr-theme-danger)',
  close: 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-transparent text-[12px] font-extrabold text-(color:--kr-theme-text) hover:enabled:border-(--kr-theme-brand-primary) hover:enabled:bg-(--kr-theme-brand-primary) hover:enabled:text-(color:--kr-theme-text-inverse) disabled:cursor-not-allowed disabled:opacity-[0.56]',
  save: 'cursor-pointer rounded-[2px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[12px] font-extrabold text-white disabled:cursor-wait disabled:opacity-70',
  check: 'text-[12px] font-bold text-(color:--kr-theme-text)',
  checkBox: 'size-[14px] accent-(--kr-theme-brand-primary)',
  // What the client number check found
  found: 'text-[11px] font-bold text-(color:--kr-theme-text-muted)',
  foundGood: 'text-[11px] font-bold text-(color:--kr-theme-success)',
  foundBad: 'text-[11px] font-bold text-(color:--kr-theme-danger)',
  person: 'truncate text-[12px] text-(color:--kr-theme-text)',
  personNone: 'truncate text-[12px] italic text-(color:--kr-theme-text-muted)',
  fold: 'cursor-pointer rounded-[2px] border-0 bg-transparent text-[11px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted) hover:text-(color:--kr-theme-text)',
  foldSummary: 'truncate text-[12px] text-(color:--kr-theme-text)',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  body: 'gap-[6px] p-[var(--kr-theme-padding-2-6,2px_6px)] grid',
  notice: 'px-[6px] py-[3px] gap-x-[6px] flex flex-wrap items-baseline',
  paste: 'gap-[3px] grid',
  pasteRow: 'gap-x-[6px] grid grid-cols-[88px_minmax(0,1fr)] items-start',
  pasteLine: 'gap-[6px] flex min-h-[20px] flex-wrap items-center justify-between',
  pasteButtons: 'gap-[4px] flex shrink-0 items-center',
  aiLine: 'gap-[4px] flex min-h-[15px] items-center',
  smallButton: 'h-[22px] px-[8px]',
  // One label column for the whole card: one pair a row on a phone, two from tablet up.
  pairs: 'gap-x-[6px] gap-y-[4px] grid grid-cols-[88px_minmax(0,1fr)] items-center md:grid-cols-[88px_minmax(0,1fr)_88px_minmax(0,1fr)]',
  wide: 'md:col-span-3',
  nameRow: 'gap-[3px] grid grid-cols-2 items-center md:grid-cols-[64px_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1fr)_52px]',
  cityRow: 'gap-[3px] grid grid-cols-[minmax(0,1fr)_48px_84px] items-center',
  field: 'gap-[2px] flex min-w-0 items-center',
  revert: 'size-[18px] p-0 grid shrink-0 place-items-center',
  revertIcon: 'size-[11px]',
  section: 'pt-[4px] gap-[4px] grid min-w-0',
  check: 'gap-[5px] flex min-w-0 items-center',
  client: 'gap-[6px] flex min-w-0 flex-wrap items-center',
  // The number's box is narrow; the field's own width class fills it.
  clientNumber: 'w-[72px] shrink-0',
  checkButton: 'h-[22px] px-[6px]',
  foundIcon: 'size-[12px]',
  pickPerson: 'gap-[3px] grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center',
  foldRow: 'gap-[6px] flex min-w-0 items-center',
  foldButton: 'h-[22px] px-0 gap-[4px] flex shrink-0 items-center',
  foldIcon: 'size-[12px]',
  // Under Notes: matters beside related contacts, as in the Legacy design.
  related: 'pt-[4px] gap-x-[10px] gap-y-[4px] grid min-w-0 grid-cols-1 items-start md:grid-cols-[minmax(150px,0.7fr)_minmax(0,1.6fr)]',
  button: 'h-[26px] px-[10px]',
  // The save button keeps its place while hidden, so nothing moves when it appears.
  hidden: 'invisible',
  headerControls: 'gap-[6px] flex items-center',
  // The office row's label and select become two cells of the pairs grid.
  officeCells: 'contents',
} as const

/** What the card needs from the dialog (also what `ContactEditPreview` takes). */
export interface ContactEditPasteCardBaseProps {
  contact: KRContactRecord
  draft: KRContactDraft
  onDraftChange: (draft: KRContactDraft) => void
  savingContact?: boolean
  /** The draft differs from the saved contact (or the office changed): Save Changes shows. */
  dirty: boolean
  /** Save may be pressed (the contact is loaded and nothing is saving). */
  canSave: boolean
  onSave: () => void
  onClose: () => void
  errorMessage?: string
  fieldProblems?: ContactFieldProblems
  /** Beside Close: the switch back to Legacy (development only). */
  headerControls?: ReactNode
  onEditRelatedContact?: (contactId: string) => void
  plain?: boolean
  // The client account, as in the Legacy design
  clientNumberAvailability?: ClientNumberAvailability
  clientNumberAvailabilityNumber?: string | null
  clientNumberAssignedTo?: string | null
  clientNumberSuggestionLoading?: boolean
  clientNumberChanged?: boolean
  onCheckClientNumberAvailability?: () => void | Promise<void>
}

export interface ContactEditPasteCardProps extends ContactEditPasteCardBaseProps {
  /** A client's Default office; the row shows only when Billing gives offices. */
  office?: ClientOfficeChoice
  // The paste
  marks: PasteMarks
  onRevert: (field: PasteDraftField) => void
  onRevertAll: () => void
  pasteText: string
  /** What the last paste did; '' before the first. */
  pasteStatus: string
  onPasteText: (text: string, read: boolean) => void
  aiOn: boolean
  aiReading: boolean
  aiStatus: string
  onReadWithAi: () => void
  onStopAi: () => void
  /** The `‹ 1 of 3 ›` arrows and the other person's form, when the text names several. */
  people?: ReactNode
}

const NO_FIELD_PROBLEMS: ContactFieldProblems = {}

/** The words of one option list for a value ('' when not found). */
function optionWords(options: ReadonlyArray<readonly [string, string]>, value: string | null | undefined): string {
  return options.find(([key]) => key === (value ?? ''))?.[1] ?? ''
}

/** See the file comment. */
export default function ContactEditPasteCard(props: ContactEditPasteCardProps) {
  const { contact, draft, onDraftChange, savingContact = false, dirty, canSave, onSave, onClose, errorMessage = '', fieldProblems = NO_FIELD_PROBLEMS, headerControls = null, office, onEditRelatedContact, plain = false, marks, onRevert, onRevertAll, pasteText, pasteStatus, onPasteText, aiOn, aiReading, aiStatus, onReadWithAi, onStopAi, people = null } = props
  const person = contact.kind === 'individual'
  const busy = savingContact || aiReading
  const marked = markedFields(draft, marks)
  const [complianceOpen, setComplianceOpen] = useState(false)
  const complianceRefused = COMPLIANCE_FIELDS.some((field) => Boolean(fieldProblems[field as keyof ContactFieldProblems]))
  const showCompliance = complianceOpen || complianceRefused
  const showOffice = Boolean(office?.record && (office.record.offices?.length ?? 0) > 0)

  /** The small revert button of a marked field. */
  const revert = (field: PasteDraftField): ReactNode => {
    if (!pasteTone(draft, marks, field)) return null
    const before = marks[field]?.before ?? ''
    return (
      <button aria-label={`Revert ${field}`} className={`${LAYOUT_STYLES.revert} ${STYLES.revert}`} data-kr-action="contact-edit-revert-field" disabled={busy} title={`Revert to ${before ? `"${before}"` : 'empty'}`} type="button" onClick={() => onRevert(field)}>
        <KRHomebaseIcon className={LAYOUT_STYLES.revertIcon} name="undo" />
      </button>
    )
  }

  /** The classes a field's paste mark and refusal mark add. */
  const markClasses = (field: PasteDraftField): string => {
    const tone = pasteTone(draft, marks, field)
    const problem = contactFieldMark(fieldProblems, field as keyof ContactFieldProblems)
    return [tone === 'filled' ? STYLES.filled : tone === 'replaced' ? STYLES.replaced : '', tone && marks[field]?.unsure ? STYLES.unsure : '', problem.input].filter(Boolean).join(' ')
  }

  /** One text field with its marks and revert button. */
  const input = (field: PasteDraftField, label: string, limit = 200, type = 'text', after?: (value: string) => KRContactDraft): ReactNode => {
    const problem = contactFieldMark(fieldProblems, field as keyof ContactFieldProblems)
    const tone = pasteTone(draft, marks, field)
    const words = tone ? `${label}: ${tone === 'filled' ? 'filled from the paste' : 'changed by the paste'}${marks[field]?.unsure ? ' (a guess: check it)' : ''}.` : label
    return (
      <span className={LAYOUT_STYLES.field}>
        <input
          aria-label={label}
          autoComplete="off"
          className={`${STYLES.input} ${markClasses(field)}`}
          data-kr-element={`contact-edit-paste-${field}`}
          disabled={busy}
          maxLength={limit}
          placeholder={label}
          title={problem.props.title ?? words}
          type={type}
          value={(draft[field as keyof KRContactDraft] as string | undefined) ?? ''}
          {...(problem.props['aria-invalid'] ? { 'aria-invalid': true } : {})}
          onChange={(event) => onDraftChange(after ? after(event.target.value) : { ...draft, [field]: event.target.value })}
        />
        {revert(field)}
      </span>
    )
  }

  /** A plain field (no paste marks): a business's compliance and a person's other details. */
  const plainInput = (field: keyof KRContactDraft & keyof ContactFieldProblems, label: string, options: { type?: string; onBlur?: () => void; upper?: number } = {}): ReactNode => {
    const problem = contactFieldMark(fieldProblems, field)
    return (
      <input
        {...problem.props}
        aria-label={label}
        autoComplete="off"
        className={`${STYLES.input} ${problem.input}`}
        data-kr-element={`contact-edit-paste-${field}`}
        disabled={busy}
        type={options.type ?? 'text'}
        value={(draft[field] as string | undefined) ?? ''}
        onBlur={options.onBlur}
        onChange={(event) => onDraftChange({ ...draft, [field]: options.upper ? event.target.value.toUpperCase().slice(0, options.upper) : event.target.value })}
      />
    )
  }

  /** A select of one option list. */
  const select = (field: keyof KRContactDraft, label: string, list: ReadonlyArray<readonly [string, string]>, fallback = ''): ReactNode => (
    <select aria-label={label} className={STYLES.input} data-kr-element={`contact-edit-paste-${field}`} disabled={busy} value={(draft[field] as string | undefined) || fallback} onChange={(event) => onDraftChange({ ...draft, [field]: event.target.value })}>
      {list.map(([value, words]) => <option key={value} value={value}>{words}</option>)}
    </select>
  )

  const label = (words: string, field?: keyof ContactFieldProblems): ReactNode => <span className={`${STYLES.label} ${field ? contactFieldMark(fieldProblems, field).label : ''}`}>{words}</span>

  // The client number check, in words beside the number (the Legacy card's states).
  const availability = props.clientNumberAvailability ?? 'idle'
  const shownNumber = props.clientNumberAvailabilityNumber ?? draft.clientNumber
  let found: ReactNode = null
  if (props.clientNumberSuggestionLoading) found = <span className={STYLES.found}>Suggesting...</span>
  else if (props.clientNumberChanged && draft.isClient) {
    if (!draft.clientNumber) found = <span className={STYLES.found} title="Number is estimated; actual number will be determined on save.">Set on save</span>
    else if (availability === 'checking') found = <span className={STYLES.found}>Checking...</span>
    else if (availability === 'available') found = <span className={`${LAYOUT_STYLES.check} ${STYLES.foundGood}`}><KRHomebaseIcon className={LAYOUT_STYLES.foundIcon} name="check" />{shownNumber} is available</span>
    else if (availability === 'assigned') found = <span className={STYLES.foundBad} role="alert">{`${shownNumber} is assigned to ${props.clientNumberAssignedTo ?? 'another contact'}`}</span>
    else if (availability === 'invalid') found = <span className={STYLES.foundBad} role="alert">Enter a positive whole number.</span>
    else found = <button className={`${LAYOUT_STYLES.checkButton} ${STYLES.smallButton}`} disabled={busy} title="Check client number availability" type="button" onClick={() => void props.onCheckClientNumberAvailability?.()}>Check</button>
  }

  // A business's compliance in one line while folded.
  const complianceSummary = [
    draft.ein ? `EIN ${draft.ein}` : '',
    optionWords(ENTITY_STATUS_OPTIONS, draft.entityStatus || 'active'),
    draft.stateOfFormation ?? '',
    draft.sosFileNumber ? `SOS ${draft.sosFileNumber}` : '',
  ].filter(Boolean).join(' · ')

  // @formatter:off
  return (
    <ContactFieldMarksContext.Provider value={fieldProblems}>
    <KRModuleCard
      krId="ContactEditPasteCard-Dialog"
      plain={plain}
      title="Edit contact"
      bodyClassName={LAYOUT_STYLES.body}
      actions={
        <span className={LAYOUT_STYLES.headerControls} data-kr-element="contact-edit-actions">
          {headerControls}
          {/* Save Changes: Signal Orange while there is something to save; its place is kept */}
          <button className={`${LAYOUT_STYLES.button} ${STYLES.save} ${dirty ? '' : LAYOUT_STYLES.hidden}`} data-kr-element="contact-save" disabled={!dirty || !canSave || savingContact} type="button" onClick={onSave}>
            {savingContact ? 'Saving...' : 'Save Changes'}
          </button>
          <button className={`${LAYOUT_STYLES.button} ${STYLES.close}`} data-kr-element="contact-edit-close" disabled={savingContact} type="button" onClick={onClose}>Close</button>
        </span>
      }
    >
      {/* Linked account checkpoint: a person's email is also their login */}
      {contact.linkedUserId ? (
        <div className={`${LAYOUT_STYLES.notice} ${STYLES.notice}`} role="status">
          <strong>{contact.isCurrentUser ? 'This is You' : 'This individual has a user account'}</strong>
          <span>{contact.canEditLoginEmail ? 'Email is the login email for this account.' : 'Only Super Admin or this user can change the login email.'}</span>
          {draft.email.trim().toLowerCase() !== (contact.email ?? '').trim().toLowerCase() ? (
            <span>{contact.isCurrentUser ? 'You are about to save your email. This will change your login email and you will be logged out and forced to log back in.' : 'Saving this email changes the user’s login email and signs them out.'}</span>
          ) : null}
        </div>
      ) : null}

      {/* Paste: read at once; Read with AI only when pressed (step 3 of the plan makes this one row) */}
      <section aria-label="Paste contact text" className={LAYOUT_STYLES.paste} data-kr-element="contact-edit-paste-section">
        <div className={LAYOUT_STYLES.pasteRow}>
          {label('Paste')}
          <textarea aria-label="Paste contact text" className={STYLES.textarea} data-kr-element="contact-edit-paste" disabled={busy} maxLength={5000} placeholder="Paste an email signature, an address or a letter. The fields fill in; nothing is saved until Save Changes." rows={2} value={pasteText} onBlur={() => onPasteText(pasteText, true)} onChange={(event: ChangeEvent<HTMLTextAreaElement>) => onPasteText(event.target.value, /^insertFrom(?:Paste|Drop)/.test((event.nativeEvent as InputEvent).inputType ?? ''))} />
        </div>
        <div className={LAYOUT_STYLES.pasteLine}>
          <p className={STYLES.status} role="status">{pasteStatus || 'The pasted text is not saved.'}</p>
          <span className={LAYOUT_STYLES.pasteButtons}>
            {aiOn && !aiReading ? <button className={`${LAYOUT_STYLES.smallButton} ${STYLES.smallButton}`} data-kr-action="contact-edit-read-ai" disabled={savingContact || !pasteText.trim()} title="Sends this text to the firm's AI model" type="button" onClick={onReadWithAi}>Read with AI</button> : null}
            {aiReading ? <button className={`${LAYOUT_STYLES.smallButton} ${STYLES.smallButton}`} data-kr-action="contact-edit-stop-ai" type="button" onClick={onStopAi}>Stop</button> : null}
            <button className={`${LAYOUT_STYLES.smallButton} ${STYLES.revertAll} ${marked.length ? '' : LAYOUT_STYLES.hidden}`} data-kr-element="contact-edit-revert-all" disabled={busy || !marked.length} title="Put every marked field back as it was saved" type="button" onClick={onRevertAll}>Revert all ({marked.length})</button>
          </span>
        </div>
        {aiOn ? (
          <div className={LAYOUT_STYLES.aiLine}>
            {aiReading ? <RainbowBusySpinner ariaLabel="The AI is reading" busy size={12} /> : null}
            <p className={STYLES.status} role="status">{aiReading ? 'The AI is reading...' : aiStatus || "Read with AI sends this text to the firm's AI model."}</p>
          </div>
        ) : null}
        {/* People in the text: ‹ 1 of 3 › and the other person's form (step 2 of the plan moves it to a side column) */}
        {people}
      </section>

      {/* Name, and a person's other details or a business's type and people */}
      <section className={`${LAYOUT_STYLES.section} ${STYLES.section}`} data-kr-element="contact-edit-paste-name">
        <div className={LAYOUT_STYLES.pairs}>
          {person ? (
            <>
              {label('Name', 'firstName')}
              <div className={`${LAYOUT_STYLES.nameRow} ${LAYOUT_STYLES.wide}`}>
                <select aria-label="Title prefix" className={STYLES.input} data-kr-element="contact-edit-title-prefix-field" disabled={busy} title="Title prefix" value={draft.titlePrefix ?? ''} onChange={(event) => onDraftChange({ ...draft, titlePrefix: event.target.value })}>
                  {TITLE_PREFIX_OPTIONS.map((option) => <option key={option} value={option}>{option || '—'}</option>)}
                </select>
                {input('firstName', 'First name', 120)}
                {input('middleName', 'Middle', 120)}
                {input('lastName', 'Last name', 120)}
                {input('suffix', 'Suffix', 40)}
              </div>
              {label('Preferred name', 'preferredName')}
              {plainPreferredName()}
              {label('Date of birth', 'dob')}
              {plainInput('dob', 'Date of birth', { type: 'date' })}
              {label('SSN', 'ssn')}
              {plainInput('ssn', 'SSN', { onBlur: () => {
                const formatted = formatTaxId('individual', draft.ssn)
                if (formatted !== (draft.ssn ?? '')) onDraftChange({ ...draft, ssn: formatted })
              } })}
              {label('Attorney')}
              <label className={`${LAYOUT_STYLES.check} ${STYLES.check}`} data-kr-element="contact-attorney-status-row">
                <input checked={draft.isAttorney ?? false} className={STYLES.checkBox} disabled={busy} type="checkbox" onChange={(event) => onDraftChange({ ...draft, isAttorney: event.target.checked })} />
                <span>Is Attorney</span>
              </label>
            </>
          ) : (
            <>
              {label('Business', 'displayName')}
              <div className={LAYOUT_STYLES.wide}>{input('displayName', 'Full legal name', 300)}</div>
              {label('Entity type')}
              <span className={LAYOUT_STYLES.field}>
                <select aria-label="Entity type" className={`${STYLES.input} ${markClasses('entitySubtype')}`} data-kr-element="contact-edit-paste-entitySubtype" disabled={busy} value={draft.entitySubtype || 'unknown'} onChange={(event) => onDraftChange({ ...draft, entitySubtype: event.target.value })}>
                  {ENTITY_SUBTYPE_OPTIONS.map(([value, words]) => <option key={value} value={value}>{words}</option>)}
                </select>
                {revert('entitySubtype')}
              </span>
              {label('Entity status')}
              {select('entityStatus', 'Entity status', ENTITY_STATUS_OPTIONS, 'active')}
              {label('Point of contact')}
              <EntityPersonPick
                busy={busy}
                current={contact.pointOfContact?.displayName || contact.pointOfContactName || ''}
                empty="None recorded"
                onPick={(picked) => onDraftChange({ ...draft, pointOfContactId: picked?.id ?? null })}
              />
              {label('Registered agent')}
              <EntityPersonPick
                busy={busy}
                current={contact.registeredAgent?.displayName || draft.registeredAgentName || ''}
                empty="None recorded"
                onPick={(picked) => onDraftChange({ ...draft, registeredAgentId: picked?.id ?? null, ...(picked ? { registeredAgentName: picked.name } : {}) })}
              />
            </>
          )}
        </div>
      </section>

      {/* Email, phones and website */}
      <section className={`${LAYOUT_STYLES.section} ${STYLES.section}`} data-kr-element="contact-edit-paste-contact-methods">
        <div className={LAYOUT_STYLES.pairs}>
          {label('Email', 'email')}
          <div className={LAYOUT_STYLES.wide}>{input('email', person ? 'Email' : 'Company email', 254, 'email')}</div>
          {label('Phone', 'phone')}
          {input('phone', 'Phone', 40)}
          {label('Phone 2', 'phoneSecondary')}
          {input('phoneSecondary', 'Additional phone', 40)}
          {label('Fax', 'fax')}
          {input('fax', 'Fax', 40)}
          {label('Website', 'website')}
          {input('website', 'Website')}
        </div>
      </section>

      {/* Address */}
      <section className={`${LAYOUT_STYLES.section} ${STYLES.section}`} data-kr-element="contact-edit-paste-address">
        <div className={LAYOUT_STYLES.pairs}>
          {label('Street', 'addressLine1')}
          {input('addressLine1', 'Street')}
          {label('Suite', 'addressLine2')}
          {input('addressLine2', 'Suite or unit')}
          {label('City', 'city')}
          <div className={`${LAYOUT_STYLES.cityRow} ${LAYOUT_STYLES.wide}`}>
            {input('city', 'City', 120)}
            {input('state', 'State', 40)}
            {input('postalCode', 'ZIP', 20)}
          </div>
        </div>
      </section>

      {/* Client account and Default office on one row */}
      <section className={`${LAYOUT_STYLES.section} ${STYLES.section}`} data-kr-element="contact-edit-paste-client">
        <div className={LAYOUT_STYLES.pairs}>
          {label('Client account')}
          <div className={`${LAYOUT_STYLES.client} ${showOffice ? '' : LAYOUT_STYLES.wide}`} data-kr-element="contact-edit-card-IsClientFields">
            <label className={`${LAYOUT_STYLES.check} ${STYLES.check}`}>
              <input checked={draft.isClient ?? false} className={STYLES.checkBox} disabled={busy} type="checkbox" onChange={(event) => onDraftChange({ ...draft, isClient: event.target.checked })} />
              <span>Is Client</span>
            </label>
            <span className={LAYOUT_STYLES.clientNumber}>
            <input
              aria-invalid={availability === 'assigned' || availability === 'invalid' ? true : undefined}
              aria-label="Client Number"
              className={STYLES.input}
              data-kr-element="contact-client-number"
              disabled={!draft.isClient || busy}
              inputMode="numeric"
              placeholder="Number"
              type="text"
              value={draft.clientNumber ?? ''}
              onChange={(event) => onDraftChange({ ...draft, clientNumber: event.target.value.replace(/[^0-9]/g, '') })}
            />
            </span>
            {found}
          </div>
          {office && showOffice ? <ContactOfficeField choice={office} disabled={busy} rowClassName={LAYOUT_STYLES.officeCells} /> : null}
        </div>
      </section>

      {/* A business's registration and compliance, folded behind one line */}
      {person ? null : (
        <section className={`${LAYOUT_STYLES.section} ${STYLES.section}`} data-kr-element="contact-edit-paste-compliance">
          <div className={LAYOUT_STYLES.foldRow}>
            <button aria-expanded={showCompliance} className={`${LAYOUT_STYLES.foldButton} ${STYLES.fold}`} data-kr-action="contact-edit-compliance-fold" type="button" onClick={() => setComplianceOpen(!showCompliance)}>
              <KRHomebaseIcon className={`${LAYOUT_STYLES.foldIcon} ${showCompliance ? 'rotate-180' : ''}`} name="chevron" />
              Registration and compliance
            </button>
            {showCompliance ? null : <span className={STYLES.foldSummary}>{complianceSummary || 'Nothing recorded'}</span>}
          </div>
          {/* Drawn while folded, so the fields keep their values and a refused field can open it */}
          <div className={LAYOUT_STYLES.pairs} hidden={!showCompliance}>
            {label('EIN', 'ein')}
            {plainInput('ein', 'EIN', { onBlur: () => {
              const formatted = formatTaxId('entity', draft.ein)
              if (formatted !== (draft.ein ?? '')) onDraftChange({ ...draft, ein: formatted })
            } })}
            {label('Formation state', 'stateOfFormation')}
            {plainInput('stateOfFormation', 'State of registration / formation', { upper: 2 })}
            {label('Formation date', 'formationDate')}
            {plainInput('formationDate', 'Formation date', { type: 'date' })}
            {label('Partnership')}
            {select('partnershipType', 'Partnership type', PARTNERSHIP_OPTIONS)}
            {label('Management')}
            {select('managementStructure', 'Management', MANAGEMENT_OPTIONS)}
            {label('SOS file #', 'sosFileNumber')}
            {plainInput('sosFileNumber', 'SOS file number')}
            {label('Taxpayer #', 'stateTaxpayerNumber')}
            {plainInput('stateTaxpayerNumber', 'State taxpayer number')}
            {label('BOI status')}
            {select('boiStatus', 'BOI status', BOI_OPTIONS, 'unknown')}
            {label('BOI confirm #', 'boiConfirmationNumber')}
            {plainInput('boiConfirmationNumber', 'BOI confirmation')}
            {label('Foreign')}
            <span className={STYLES.status}>Record foreign registrations in the notes for now.</span>
          </div>
        </section>
      )}

      {/* Notes: a paste adds under what is there */}
      <section className={`${LAYOUT_STYLES.section} ${STYLES.section}`} data-kr-element="contact-edit-paste-notes">
        <div className={LAYOUT_STYLES.pairs}>
          {label('Notes', 'notes')}
          <span className={`${LAYOUT_STYLES.field} ${LAYOUT_STYLES.wide}`}>
            <textarea aria-label="Notes" className={`${STYLES.textarea} ${markClasses('notes')}`} data-kr-element="contact-edit-paste-notes-field" disabled={busy} rows={2} value={draft.notes} onChange={(event) => onDraftChange({ ...draft, notes: event.target.value })} />
            {revert('notes')}
          </span>
        </div>
      </section>

      {/* Current matters and related contacts, as in the Legacy design */}
      <div className={`${LAYOUT_STYLES.related} ${STYLES.section}`} data-kr-element="contact-related-records">
        <ClientEditCardCurrentMatters contact={contact} />
        <ClientEditCardRelatedContacts contact={contact} draft={draft} onDraftChange={onDraftChange} onEditRelatedContact={onEditRelatedContact} savingContact={busy} />
      </div>

      {errorMessage ? <p className={STYLES.error} role="alert">{errorMessage}</p> : null}
    </KRModuleCard>
    </ContactFieldMarksContext.Provider>
  )

  /** Preferred name: also renames the person, as the Legacy design does. */
  function plainPreferredName(): ReactNode {
    const problem = contactFieldMark(fieldProblems, 'preferredName')
    return (
      <input
          {...problem.props}
          aria-label="Preferred name"
          autoComplete="off"
          className={`${STYLES.input} ${problem.input}`}
          data-kr-element="contact-edit-paste-preferredName"
          disabled={busy}
          maxLength={120}
          value={draft.preferredName ?? ''}
          onChange={(event) => {
            const next = { ...draft, preferredName: event.target.value }
            onDraftChange({ ...next, displayName: getIndividualDisplayName(next) })
          }}
        />
    )
  }
}

/** A business's point of contact or registered agent: who it is now, and a search to choose another. */
function EntityPersonPick({ busy, current, empty, onPick }: { busy: boolean; current: string; empty: string; onPick: (picked: { id: string; name: string } | null) => void }) {
  const [chosen, setChosen] = useState<string | null>(null)
  const name = chosen ?? current
  return (
    <span className={LAYOUT_STYLES.pickPerson}>
      <span className={name ? STYLES.person : STYLES.personNone} title={name || empty}>{name || empty}</span>
      <IndividualSearch
        disabled={busy}
        label="Search individual"
        onAddLater={() => {
          setChosen('')
          onPick(null)
        }}
        onSelect={(selected) => {
          setChosen(selected.displayName)
          onPick({ id: selected.id, name: selected.displayName })
        }}
      />
    </span>
  )
}
