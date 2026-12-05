'use client'
// file: apps/web/features/contacts/components/ContactEditPasteCard.client.tsx
/**
 * The contact editor's **Paste & fill** design (web patch 657; the requester, Dec 4 and Dec 5, 2026), beside the
 * **Legacy** design (`ContactEditCard`). Both edit the one draft `ContactEditDialog` holds, so the switch keeps what was
 * typed; the dialog owns the paste, Read with AI, the save and "Leave without saving?". This card only draws.
 *
 *  - **Paste:** text pasted into the top box is read at once by the patterns (`contactPaste.ts`); typed text when the
 *    person leaves the box. **Read with AI** sends it to the firm's AI model only when pressed. A read value replaces
 *    the saved one: **blue** where the field was empty, **orange** where it replaced a value, dashed where it is only a
 *    guess. Each changed field has a small revert button; **Revert all** sits by the paste box
 *    (`contactEditPaste.ts`). The pasted text is never saved or logged.
 *  - **People in the text:** when the AI names other people or businesses, `people` (from the dialog) shows the
 *    `‹ 1 of 3 ›` arrows and the other person's New contact form; one created is added to Related contacts.
 *  - **Every field of the Legacy design** is here (`contactEditDesigns.test.tsx` compares them), with the labels beside
 *    the fields (Density Contract). A business keeps the Legacy entity sections, without their name and email, which
 *    are drawn here with their marks.
 *  - **Save Changes** is Signal Orange while the draft differs from the saved contact, and keeps its place when hidden
 *    (Unsaved Changes Standard).
 */

import type { ChangeEvent, ReactNode } from 'react'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { markedFields, pasteTone, type PasteDraftField, type PasteMarks } from '../contactEditPaste'
import type { ContactFieldProblems } from '../contactSaveProblems'
import type { KRContactDraft, KRContactRecord } from '../types'
import { ClientEditCardCurrentMatters, ClientEditCardRelatedContacts, ClientStatusAndNumberFields, IndividualAdditionalFields, type ClientNumberAvailability } from './ContactEditCard.client'
import { contactFieldMark, ContactFieldMarksContext } from './contactFieldMarks.client'
import { EntityComplianceFields, EntityIdentityFields, EntityTypeSelector } from './EntityEditSections.client'

/** The editor's two designs; the choice is kept in this browser (`localStorage`). */
export type ContactEditDesign = 'paste' | 'legacy'
export const CONTACT_EDIT_DESIGN_KEY = 'kr.contactEditor.design'

/** Prefix values of a person's name (the Legacy design's list). */
const TITLE_PREFIX_OPTIONS = ['', 'Mr.', 'Mrs.', 'Ms.', 'Dr.', 'Judge']

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  label: 'text-[11px] font-[780] text-(color:--kr-theme-text-muted)',
  input: 'min-h-[24px] w-full min-w-0 rounded-[2px] border border-(--kr-theme-line) bg-[color-mix(in_srgb,var(--kr-theme-muted-surface)_72%,var(--kr-theme-card-surface))] px-[5px] text-[12px] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active) disabled:cursor-not-allowed disabled:opacity-60',
  textarea: 'w-full min-w-0 resize-y rounded-[2px] border border-(--kr-theme-line) bg-[color-mix(in_srgb,var(--kr-theme-muted-surface)_72%,var(--kr-theme-card-surface))] px-[5px] py-[3px] text-[12px] leading-[1.35] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active) disabled:cursor-not-allowed disabled:opacity-60',
  // A paste filled an empty field: bright blue. A paste replaced a value: bright orange. A guess: dashed.
  filled: 'border-2! border-(--kr-theme-accent2)! bg-[color-mix(in_srgb,var(--kr-theme-accent2)_10%,var(--kr-theme-card-surface))]!',
  replaced: 'border-2! border-(--kr-theme-orange)! bg-[color-mix(in_srgb,var(--kr-theme-orange)_10%,var(--kr-theme-card-surface))]!',
  unsure: 'border-dashed!',
  markWrap: 'rounded-[3px] outline-2 outline-offset-1',
  markWrapFilled: 'outline-(--kr-theme-accent2)',
  markWrapReplaced: 'outline-(--kr-theme-orange)',
  revert: 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-(color:--kr-theme-text-muted) hover:border-(--kr-theme-brand-primary) hover:text-(color:--kr-theme-text) disabled:cursor-not-allowed disabled:opacity-50',
  smallButton: 'cursor-pointer rounded-[2px] border border-(--kr-theme-brand-primary-active) bg-transparent text-[11px] font-bold text-(color:--kr-theme-text) hover:enabled:bg-(--kr-theme-brand-primary) hover:enabled:text-(color:--kr-theme-text-inverse) disabled:cursor-not-allowed disabled:opacity-50',
  revertAll: 'cursor-pointer rounded-[2px] border border-(--kr-theme-orange) bg-transparent text-[11px] font-bold text-(color:--kr-theme-text) hover:enabled:bg-(--kr-theme-orange) hover:enabled:text-white disabled:cursor-not-allowed disabled:opacity-50',
  status: 'm-0 text-[11px] leading-[1.3] text-(color:--kr-theme-text-muted)',
  section: 'border-t border-(--kr-theme-line)',
  sectionTitle: 'm-0 text-[11px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted)',
  notice: 'rounded-[2px] border border-(--kr-theme-warning) bg-(--kr-theme-muted-surface) text-[12px] text-(color:--kr-theme-text)',
  output: 'min-h-[24px] rounded-[2px] border border-(--kr-theme-line) px-[5px] text-[12px] leading-[22px] text-(color:--kr-theme-text)',
  error: 'm-0 text-[11px] leading-[1.35] text-(color:--kr-theme-danger)',
  close: 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-transparent text-[12px] font-extrabold text-(color:--kr-theme-text) hover:enabled:border-(--kr-theme-brand-primary) hover:enabled:bg-(--kr-theme-brand-primary) hover:enabled:text-(color:--kr-theme-text-inverse) disabled:cursor-not-allowed disabled:opacity-[0.56]',
  save: 'cursor-pointer rounded-[2px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[12px] font-extrabold text-white disabled:cursor-wait disabled:opacity-70',
  switchGroup: 'rounded-[3px] border border-(--kr-theme-line)',
  switchOff: 'cursor-pointer bg-transparent text-[11px] font-bold text-(color:--kr-theme-text-muted) hover:text-(color:--kr-theme-text)',
  switchOn: 'cursor-default bg-(--kr-theme-brand-primary) text-[11px] font-bold text-(color:--kr-theme-text-inverse)',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  body: 'gap-[6px] p-[var(--kr-theme-padding-2-6,2px_6px)] grid',
  notice: 'p-[6px] gap-[2px] grid',
  paste: 'gap-[3px] grid',
  pasteRow: 'gap-[6px] grid grid-cols-[56px_minmax(0,1fr)] items-start',
  pasteLine: 'gap-[6px] flex min-h-[20px] flex-wrap items-center justify-between',
  pasteButtons: 'gap-[4px] flex shrink-0 items-center',
  aiLine: 'gap-[4px] flex min-h-[15px] items-center',
  smallButton: 'h-[22px] px-[8px]',
  // Two label-field pairs on one line; one pair on a phone
  pairs: 'gap-x-[8px] gap-y-[4px] grid grid-cols-[56px_minmax(0,1fr)_56px_minmax(0,1fr)] items-center max-[640px]:grid-cols-[56px_minmax(0,1fr)]',
  wide: 'col-span-3 max-[640px]:col-span-1',
  nameRow: 'gap-[4px] grid grid-cols-[64px_minmax(0,1fr)_72px_minmax(0,1fr)_52px] items-center max-[640px]:grid-cols-2',
  cityRow: 'gap-[4px] grid grid-cols-[minmax(0,1fr)_48px_84px] items-center',
  field: 'gap-[2px] flex min-w-0 items-center',
  revert: 'size-[18px] p-0 grid shrink-0 place-items-center',
  revertIcon: 'size-[11px]',
  section: 'pt-[5px] gap-[5px] grid min-w-0',
  // Under Notes: matters beside related contacts, as in the Legacy design.
  related: 'pt-[5px] gap-x-[10px] gap-y-[4px] grid min-w-0 grid-cols-[minmax(150px,0.7fr)_minmax(0,1.6fr)] items-start max-[640px]:grid-cols-1',
  actions: 'gap-[6px] flex items-center justify-end',
  button: 'h-[26px] px-[10px]',
  // The save button keeps its place while hidden, so nothing moves when it appears.
  hidden: 'invisible',
  switchGroup: 'flex overflow-hidden',
  switchButton: 'h-[22px] px-[7px] border-0',
  headerControls: 'gap-[6px] flex items-center',
} as const

/** The two-part switch between the designs (`contact-edit-design-toggle`). */
export function ContactEditDesignSwitch({ design, disabled = false, onChange }: { design: ContactEditDesign; disabled?: boolean; onChange: (design: ContactEditDesign) => void }) {
  const part = (value: ContactEditDesign, label: string, title: string): ReactNode => (
    <button aria-pressed={design === value} className={`${LAYOUT_STYLES.switchButton} ${design === value ? STYLES.switchOn : STYLES.switchOff}`} disabled={disabled} title={title} type="button" onClick={() => design !== value && onChange(value)}>
      {label}
    </button>
  )
  return (
    <span aria-label="Editor design" className={`${LAYOUT_STYLES.switchGroup} ${STYLES.switchGroup}`} data-kr-element="contact-edit-design-toggle" role="group">
      {part('paste', 'Paste & fill', 'Paste text to fill the fields; changed fields are marked')}
      {part('legacy', 'Legacy', 'The editor as it was before')}
    </span>
  )
}

export interface ContactEditPasteCardProps {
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
  /** The design switch and the tour flag. */
  headerControls?: ReactNode
  /** A client's Default office row. */
  officeField?: ReactNode
  onEditRelatedContact?: (contactId: string) => void
  plain?: boolean
  // The client account, as in the Legacy design
  clientNumberAvailability?: ClientNumberAvailability
  clientNumberAvailabilityNumber?: string | null
  clientNumberAssignedTo?: string | null
  clientNumberSuggestionLoading?: boolean
  clientNumberChanged?: boolean
  onCheckClientNumberAvailability?: () => void | Promise<void>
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

/** See the file comment. */
export default function ContactEditPasteCard(props: ContactEditPasteCardProps) {
  const { contact, draft, onDraftChange, savingContact = false, dirty, canSave, onSave, onClose, errorMessage = '', fieldProblems = NO_FIELD_PROBLEMS, headerControls = null, officeField = null, onEditRelatedContact, plain = false, marks, onRevert, onRevertAll, pasteText, pasteStatus, onPasteText, aiOn, aiReading, aiStatus, onReadWithAi, onStopAi, people = null } = props
  const person = contact.kind === 'individual'
  const busy = savingContact || aiReading
  const marked = markedFields(draft, marks)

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
  const input = (field: PasteDraftField, label: string, limit = 200, type = 'text'): ReactNode => {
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
          onChange={(event) => onDraftChange({ ...draft, [field]: event.target.value })}
        />
        {revert(field)}
      </span>
    )
  }

  const label = (words: string, field?: keyof ContactFieldProblems): ReactNode => <span className={`${STYLES.label} ${field ? contactFieldMark(fieldProblems, field).label : ''}`}>{words}</span>
  const subtypeTone = pasteTone(draft, marks, 'entitySubtype')

  // @formatter:off
  return (
    <ContactFieldMarksContext.Provider value={fieldProblems}>
    <KRModuleCard
      krId="ContactEditPasteCard-Dialog"
      plain={plain}
      title="Edit contact"
      note="Paste text to fill the fields, check the marked ones, then Save Changes."
      bodyClassName={LAYOUT_STYLES.body}
      actions={
        <span className={LAYOUT_STYLES.headerControls}>
          {headerControls}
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

      {/* Paste: read at once; Read with AI only when pressed */}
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
        {/* People in the text: ‹ 1 of 3 › and the other person's form */}
        {people}
      </section>

      {/* Name */}
      <section className={`${LAYOUT_STYLES.section} ${STYLES.section}`} data-kr-element="contact-edit-paste-name">
        {person ? (
          <>
            <div className={LAYOUT_STYLES.pairs}>
              {label('Name', 'firstName')}
              <div className={`${LAYOUT_STYLES.nameRow} ${LAYOUT_STYLES.wide}`}>
                <select aria-label="Title prefix" className={STYLES.input} data-kr-element="contact-edit-title-prefix-field" disabled={busy} title="Title prefix" value={draft.titlePrefix ?? ''} onChange={(event) => onDraftChange({ ...draft, titlePrefix: event.target.value })}>
                  {TITLE_PREFIX_OPTIONS.map((option) => <option key={option} value={option}>{option || '(none)'}</option>)}
                </select>
                {input('firstName', 'First name', 120)}
                {input('middleName', 'Middle', 120)}
                {input('lastName', 'Last name', 120)}
                {input('suffix', 'Suffix', 40)}
              </div>
            </div>
            <IndividualAdditionalFields contact={contact} draft={draft} onDraftChange={onDraftChange} savingContact={busy} />
          </>
        ) : (
          <>
            <div className={LAYOUT_STYLES.pairs}>
              {label('Business', 'displayName')}
              <div className={LAYOUT_STYLES.wide}>{input('displayName', 'Full legal name', 300)}</div>
            </div>
            <span className={`${LAYOUT_STYLES.field} ${subtypeTone ? `${STYLES.markWrap} ${subtypeTone === 'filled' ? STYLES.markWrapFilled : STYLES.markWrapReplaced}` : ''}`}>
              <EntityTypeSelector draft={draft} onDraftChange={onDraftChange} savingContact={busy} />
              {revert('entitySubtype')}
            </span>
            <EntityIdentityFields contact={contact} draft={draft} hideNameAndEmail onDraftChange={onDraftChange} savingContact={busy} />
          </>
        )}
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

      {/* Client account and Default office */}
      <section className={`${LAYOUT_STYLES.section} ${STYLES.section}`} data-kr-element="contact-edit-paste-client">
        <ClientStatusAndNumberFields
          draft={draft}
          onDraftChange={onDraftChange}
          savingContact={busy}
          clientNumberAvailability={props.clientNumberAvailability}
          onCheckClientNumberAvailability={props.onCheckClientNumberAvailability}
          clientNumberAvailabilityNumber={props.clientNumberAvailabilityNumber}
          clientNumberAssignedTo={props.clientNumberAssignedTo}
          clientNumberSuggestionLoading={props.clientNumberSuggestionLoading}
          clientNumberChanged={props.clientNumberChanged}
        />
        {officeField}
      </section>

      {/* A business's registration and compliance, as in the Legacy design */}
      {person ? null : (
        <section className={`${LAYOUT_STYLES.section} ${STYLES.section}`} data-kr-element="contact-edit-paste-compliance">
          <EntityComplianceFields contact={contact} draft={draft} onDraftChange={onDraftChange} savingContact={busy} />
        </section>
      )}

      {/* Notes: a paste adds under what is there */}
      <section className={`${LAYOUT_STYLES.section} ${STYLES.section}`} data-kr-element="contact-edit-paste-notes">
        <div className={LAYOUT_STYLES.pairs}>
          {label('Notes', 'notes')}
          <span className={`${LAYOUT_STYLES.field} ${LAYOUT_STYLES.wide}`}>
            <textarea aria-label="Notes" className={`${STYLES.textarea} ${markClasses('notes')}`} data-kr-element="contact-edit-paste-notes-field" disabled={busy} rows={3} value={draft.notes} onChange={(event) => onDraftChange({ ...draft, notes: event.target.value })} />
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
      {/* Save Changes: Signal Orange while there is something to save; its place is kept */}
      <div className={LAYOUT_STYLES.actions} data-kr-element="contact-edit-actions">
        <button className={`${LAYOUT_STYLES.button} ${STYLES.save} ${dirty ? '' : LAYOUT_STYLES.hidden}`} data-kr-element="contact-save" disabled={!dirty || !canSave || savingContact} type="button" onClick={onSave}>
          {savingContact ? 'Saving...' : 'Save Changes'}
        </button>
      </div>
    </KRModuleCard>
    </ContactFieldMarksContext.Provider>
  )
}
