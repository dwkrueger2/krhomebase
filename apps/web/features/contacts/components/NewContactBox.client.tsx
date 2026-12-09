'use client'
// file: apps/web/features/contacts/components/NewContactBox.client.tsx
/**
 * The New contact box (web patch 635; the requester, Dec 2, 2026): add a person, lead, business or client without leaving
 * the WorkStream note. Text pasted into the top box fills the fields at once (typed text does when the person leaves the
 * box; there is no Read button, web patch 636); a field that is a guess is marked **Check** until the
 * person changes it or presses the mark. The pasted text is never saved or logged.
 *
 * **Read with AI** (web patch 636; the requester, Dec 2, 2026) sends that text to the firm's AI model, only when it is
 * pressed. Its fields and notes are marked Check. While it reads, the text is locked and **Stop** ends the wait.
 *
 * **Notes** are the person's own words ("No email found") and are saved: a contact's notes, or a lead's inquiry words.
 *
 * The box only draws: its caller owns the form (`newContactForm.ts`), the matches and the save. It holds no `<form>`,
 * because it is drawn through a portal and React would send a submit up to the screen behind it.
 *
 * Fits Entry Context's 300px column and the 380px pop-out. Density Contract; Communication Colors.
 *
 * Web patch 650: `tourButton`, the New contact tour's flag, beside the title.
 *
 * Web patch 657 (the requester, Dec 5, 2026):
 *  - **Client** shows one line under the type row: it opens a client account (a new contact is never a client unless the
 *    person presses Client).
 *  - **Several people in one paste:** `stepper` (the `‹ 2 of 3 ›` arrows, `NewContactStepper`) sits under the AI line;
 *    `doneText` draws a step already created as one line instead of the form.
 *  - `tone="page"` gives the box the light page colors, for the contact editor; `showPaste={false}` leaves out the paste
 *    rows there (the editor has its own paste box); `title` and `createLabel` name the box and its Create there.
 *
 * Web patch 664 (the requester, Dec 6, 2026: "modify the paste box to behave in a similar manner as the edit form box.
 * Keep the same height. and put the buttons to the right of it."):
 *  - The paste box keeps its two-line height (35px). Once text is pasted into it, it becomes the button
 *    **Input received - click to view**, as in the contact editor's test design; typed text stays a text box until the
 *    person leaves it.
 *  - The button opens a small pop-up over the box with the text, **Clear input** and the X. Clear input empties the box
 *    so the next paste is read again (the fields already filled stay). Escape closes the pop-up only.
 *  - **Read with AI** and **Stop** sit to the right of the box; what the paste found is the line under it.
 *  - **An X beside the tour flag** (the requester: "The cancel ... is below the fold ... Add an X up next the flag"):
 *    the same as **Cancel**, which stays at the bottom with Create. `showClose={false}` leaves it out where a window's
 *    own X already closes the box (the WorkStream pop-out).
 */

import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from 'react'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { withModelLine } from '@/features/gpt/modelInUse'
import { useModelInUse } from '@/features/gpt/useModelInUse.client'
import { BUSINESS_KINDS, duplicateMatchWords, isBusinessForm, NEW_CONTACT_TYPES, type NewContactField, type NewContactForm, type NewContactType, type PossibleDuplicate } from '../newContactForm'
import type { KRContactRecord } from '../types'

export interface NewContactBoxProps {
  form: NewContactForm
  pasteText: string
  /** How many fields the last paste found; null before the first. */
  pasteFound: number | null
  exact: readonly PossibleDuplicate[]
  similar: readonly PossibleDuplicate[]
  dirty: boolean
  busy: boolean
  error: string
  onField: (field: NewContactField, value: string) => void
  onChecked: (fields: readonly NewContactField[]) => void
  onType: (type: NewContactType) => void
  onClientKind: (kind: 'individual' | 'entity') => void
  onPasteText: (text: string, read: boolean) => void
  /** Read with AI: shown at all, reading now, what it said last, and its two presses. */
  aiOn: boolean
  aiReading: boolean
  aiStatus: string
  onReadWithAi: () => void
  onStopAi: () => void
  onUse: (contact: KRContactRecord) => void
  onCreate: () => void
  onCancel: () => void
  /** The tour flag of the box's help tour, beside its title (web patch 650). */
  tourButton?: ReactNode
  /** Web patch 657: Communication Colors (the WorkStream, the default) or the light page colors (the contact editor). */
  tone?: 'communication' | 'page'
  /** The paste box and the AI rows; false where the screen has its own paste box. */
  showPaste?: boolean
  /** The X beside the tour flag, the same as Cancel (web patch 665); false where the window has its own X. */
  showClose?: boolean
  /** The `‹ 2 of 3 ›` arrows when the text named several people. */
  stepper?: ReactNode
  /** A step already created or chosen: this line is drawn instead of the form. */
  doneText?: string
  title?: string
  createLabel?: string
}

/** Color, type, border, and general-esthetic utilities (Communication Colors). */
const STYLES = {
  box: 'border-b border-l-[3px] border-b-(--kr-theme-communication-line) border-l-(--kr-theme-communication-accent-strong) bg-(--kr-theme-communication-surface) text-(color:--kr-theme-communication-text)',
  eyebrow: 'text-[10px] font-black uppercase tracking-[.08em] text-(color:--kr-theme-communication-accent)',
  label: 'text-[11px] text-(color:--kr-theme-communication-text-muted)',
  input: 'h-[22px] w-full min-w-0 px-[4px] rounded-[2px] border bg-(--kr-theme-communication-surface-raised) text-[11px] text-(color:--kr-theme-communication-text) outline-none focus:border-(--kr-theme-communication-accent-strong)',
  inputPlain: 'border-(--kr-theme-communication-line)',
  inputCheck: 'border-(--kr-theme-warning)',
  textarea: 'w-full resize-y px-[4px] py-[2px] rounded-[2px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface-raised) text-[11px] leading-[1.3] text-(color:--kr-theme-communication-text) outline-none focus:border-(--kr-theme-communication-accent-strong)',
  // The paste box and what it becomes once text is in it (web patch 664)
  pasteBox: 'resize-none px-[4px] py-[2px] rounded-[2px] border border-dashed border-(--kr-theme-communication-accent-strong) bg-(--kr-theme-communication-surface-raised) text-[11px] leading-[1.3] text-(color:--kr-theme-communication-text) outline-none focus:border-solid disabled:cursor-not-allowed disabled:opacity-60',
  pasteReceived: 'cursor-pointer rounded-[2px] border border-(--kr-theme-communication-accent-strong) bg-(--kr-theme-communication-surface-raised) text-[11px] font-bold leading-[1.25] text-(color:--kr-theme-communication-text) transition-[border-color] duration-100 hover:enabled:border-(--kr-theme-communication-accent) disabled:cursor-not-allowed disabled:opacity-60',
  popup: 'rounded-[2px] border border-(--kr-theme-communication-accent-strong) bg-(--kr-theme-communication-surface-raised) shadow-[0_10px_28px_rgba(0,30,58,0.28)]',
  popupTitle: 'text-[11px] font-bold text-(color:--kr-theme-communication-text)',
  popupText: 'm-0 whitespace-pre-wrap break-words text-[11px] leading-[1.3] text-(color:--kr-theme-communication-text)',
  iconButton: 'cursor-pointer rounded-[2px] border border-(--kr-theme-communication-line) bg-transparent text-(color:--kr-theme-communication-text-muted) hover:enabled:border-(--kr-theme-communication-accent-strong) hover:enabled:text-(color:--kr-theme-communication-text)',
  check: 'h-[16px] px-[3px] cursor-pointer rounded-[2px] border border-(--kr-theme-warning) bg-transparent text-[9.5px] font-bold leading-none text-(color:--kr-theme-warning)',
  choice: 'h-[22px] px-[2px] min-w-0 cursor-pointer rounded-[2px] border text-[10.5px] font-bold disabled:cursor-not-allowed disabled:opacity-50',
  choiceOff: 'border-(--kr-theme-communication-line) bg-transparent text-(color:--kr-theme-communication-text-muted) hover:border-(--kr-theme-communication-accent-strong)',
  choiceOn: 'border-(--kr-theme-communication-accent-strong) bg-(--kr-theme-communication-accent-strong) text-(color:--kr-theme-communication-surface-elevated)',
  button: 'h-[24px] px-[8px] cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-[11px] font-bold text-(color:--kr-theme-communication-text) hover:enabled:border-(--kr-theme-communication-accent-strong) disabled:cursor-not-allowed disabled:opacity-50',
  create: 'h-[24px] px-[8px] cursor-pointer rounded-[3px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[11px] font-bold text-white disabled:cursor-wait disabled:opacity-70',
  matches: 'rounded-[2px] border border-(--kr-theme-warning)',
  matchesTitle: 'text-[11px] font-bold text-(color:--kr-theme-warning)',
  matchName: 'min-w-0 truncate text-[11px] font-bold',
  matchMeta: 'min-w-0 truncate text-[10px] text-(color:--kr-theme-communication-text-muted)',
  use: 'h-[20px] px-[6px] shrink-0 cursor-pointer rounded-[2px] border border-(--kr-theme-communication-accent-strong) bg-transparent text-[10.5px] font-bold text-(color:--kr-theme-communication-text) disabled:cursor-not-allowed disabled:opacity-50',
  status: 'm-0 text-[10px] text-(color:--kr-theme-communication-text-muted)',
  error: 'm-0 text-[11px] leading-[1.3] font-bold text-(color:--kr-theme-danger)',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

const COMMUNICATION_STYLES: Record<keyof typeof STYLES, string> = STYLES

/** The same looks in the light page colors (web patch 657: the box inside the contact editor). */
const PAGE_STYLES: Record<keyof typeof STYLES, string> = {
  box: 'rounded-[2px] border border-l-[3px] border-(--kr-theme-line) border-l-(--kr-theme-accent2) bg-(--kr-theme-card-surface) text-(color:--kr-theme-text)',
  eyebrow: 'text-[10px] font-black uppercase tracking-[.08em] text-(color:--kr-theme-accent-dark)',
  label: 'text-[11px] text-(color:--kr-theme-text-muted)',
  input: 'h-[22px] w-full min-w-0 px-[4px] rounded-[2px] border bg-(--kr-theme-muted-surface) text-[11px] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active)',
  inputPlain: 'border-(--kr-theme-line)',
  inputCheck: 'border-(--kr-theme-warning)',
  textarea: 'w-full resize-y px-[4px] py-[2px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface) text-[11px] leading-[1.3] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active)',
  pasteBox: 'resize-none px-[4px] py-[2px] rounded-[2px] border border-dashed border-(--kr-theme-brand-primary-active) bg-(--kr-theme-muted-surface) text-[11px] leading-[1.3] text-(color:--kr-theme-text) outline-none focus:border-solid disabled:cursor-not-allowed disabled:opacity-60',
  pasteReceived: 'cursor-pointer rounded-[2px] border border-(--kr-theme-brand-primary-active) bg-[color-mix(in_srgb,var(--kr-theme-brand-primary-active)_8%,var(--kr-theme-card-surface))] text-[11px] font-bold leading-[1.25] text-(color:--kr-theme-text) transition-[background-color,border-color] duration-100 hover:enabled:border-(--kr-theme-brand-primary) hover:enabled:bg-[color-mix(in_srgb,var(--kr-theme-brand-primary-active)_18%,var(--kr-theme-card-surface))] disabled:cursor-not-allowed disabled:opacity-60',
  popup: 'rounded-[2px] border border-(--kr-theme-brand-primary-active) bg-(--kr-theme-card-surface) shadow-[0_10px_28px_rgba(0,30,58,0.28)]',
  popupTitle: 'text-[11px] font-bold text-(color:--kr-theme-text)',
  popupText: 'm-0 whitespace-pre-wrap break-words text-[11px] leading-[1.3] text-(color:--kr-theme-text)',
  iconButton: 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-transparent text-(color:--kr-theme-text-muted) hover:enabled:border-(--kr-theme-brand-primary) hover:enabled:text-(color:--kr-theme-text)',
  check: STYLES.check,
  choice: STYLES.choice,
  choiceOff: 'border-(--kr-theme-line) bg-transparent text-(color:--kr-theme-text-muted) hover:border-(--kr-theme-brand-primary-active)',
  choiceOn: 'border-(--kr-theme-brand-primary) bg-(--kr-theme-brand-primary) text-(color:--kr-theme-text-inverse)',
  button: 'h-[24px] px-[8px] cursor-pointer rounded-[3px] border border-(--kr-theme-line) bg-transparent text-[11px] font-bold text-(color:--kr-theme-text) hover:enabled:border-(--kr-theme-brand-primary-active) disabled:cursor-not-allowed disabled:opacity-50',
  create: STYLES.create,
  matches: STYLES.matches,
  matchesTitle: STYLES.matchesTitle,
  matchName: STYLES.matchName,
  matchMeta: 'min-w-0 truncate text-[10px] text-(color:--kr-theme-text-muted)',
  use: 'h-[20px] px-[6px] shrink-0 cursor-pointer rounded-[2px] border border-(--kr-theme-brand-primary-active) bg-transparent text-[10.5px] font-bold text-(color:--kr-theme-text) disabled:cursor-not-allowed disabled:opacity-50',
  status: 'm-0 text-[10px] text-(color:--kr-theme-text-muted)',
  error: STYLES.error,
}

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  // 5px after the 3px bar: the text stays 8px from the edge
  box: 'pr-[8px] pl-[5px] py-[4px] gap-[3px] relative grid',
  titleRow: 'gap-[6px] flex items-center justify-between',
  titleTools: 'gap-[4px] flex shrink-0 items-center',
  row: 'gap-x-[3px] grid grid-cols-[50px_minmax(0,1fr)_auto] items-center',
  notesRow: 'items-start',
  fields: 'gap-[3px] flex min-w-0',
  short: 'max-w-[52px] shrink-0',
  state: 'max-w-[42px] shrink-0',
  zip: 'max-w-[72px] shrink-0',
  fourChoices: 'gap-[2px] grid grid-cols-4',
  twoChoices: 'gap-[2px] grid grid-cols-2',
  pasteLine: 'gap-[4px] flex items-center justify-between',
  // The paste box keeps its two-line height; its buttons stand to its right (web patch 664)
  pasteRow: 'gap-[4px] flex min-w-0 items-start',
  pasteBox: 'h-[35px] min-w-0 flex-1',
  pasteSide: 'gap-[3px] flex shrink-0 flex-col items-stretch',
  // The pasted text, over the box below its title row
  popup: 'p-[6px] gap-[4px] absolute inset-x-[5px] top-[22px] z-[20] grid max-h-[240px] min-h-[120px] grid-rows-[auto_minmax(0,1fr)]',
  popupHead: 'gap-[6px] flex items-center justify-between',
  popupActions: 'gap-[4px] flex items-center',
  popupText: 'min-h-0 overflow-y-auto',
  iconButton: 'size-[20px] p-0 grid shrink-0 place-items-center',
  icon: 'size-[12px]',
  // Always as tall as the spinner, so the fields do not move while the AI reads
  aiLine: 'gap-[4px] flex min-h-[15px] items-center',
  matches: 'p-[4px] gap-[2px] grid',
  match: 'gap-[4px] flex min-w-0 items-center',
  matchWords: 'min-w-0 flex-1 grid',
  actions: 'mt-[2px] gap-[6px] flex items-center justify-end',
  create: 'gap-[4px] inline-flex items-center',
} as const

/** The box (see the file comment). */
export default function NewContactBox({ tourButton, aiOn, aiReading, aiStatus, busy, createLabel = 'Create', dirty, doneText, error, exact, form, onCancel, onChecked, onClientKind, onCreate, onField, onPasteText, onReadWithAi, onStopAi, onType, onUse, pasteFound, pasteText, showClose = true, showPaste = true, similar, stepper, title = 'New contact', tone = 'communication' }: NewContactBoxProps) {
  // Web patch 688: Read with AI's tip names the model it sends to.
  const aiModel = useModelInUse()
  const STYLES = tone === 'page' ? PAGE_STYLES : COMMUNICATION_STYLES
  const pasteRef = useRef<HTMLTextAreaElement>(null)
  // Typing in the paste box keeps it a text box; the pop-up with the pasted text is open (web patch 664).
  const [pasteTyping, setPasteTyping] = useState(false)
  const [pasteViewOpen, setPasteViewOpen] = useState(false)
  useEffect(() => {
    pasteRef.current?.focus({ preventScroll: true })
    pasteRef.current?.closest('section')?.scrollIntoView({ block: 'nearest' })
  }, [])
  const business = isBusinessForm(form)

  /** One text field, amber while it is a guess. */
  const input = (field: NewContactField, label: string, layout = '', limit = 200): ReactNode => {
    const guess = form.guessed.includes(field)
    return <input aria-label={label} autoComplete="off" className={`${layout} ${STYLES.input} ${guess ? STYLES.inputCheck : STYLES.inputPlain}`} data-kr-element={`new-contact-${field}`} disabled={busy} maxLength={limit} placeholder={label} title={guess ? `${label}: a guess from the pasted text. Check it.` : label} type="text" value={form.fields[field]} onChange={(event) => onField(field, event.target.value)} />
  }
  /** The Check mark of a row that holds a guess; a press says it was checked. */
  const check = (...fields: NewContactField[]): ReactNode =>
    fields.some((field) => form.guessed.includes(field)) ? <button className={STYLES.check} data-kr-action="new-contact-checked" title="A guess from the pasted text. Press when you have checked it." type="button" onClick={() => onChecked(fields)}>Check</button> : <span />

  const match = (possible: PossibleDuplicate): ReactNode => (
    <div className={LAYOUT_STYLES.match} data-kr-element="new-contact-match" key={possible.contact.id}>
      <span className={LAYOUT_STYLES.matchWords}>
        <span className={STYLES.matchName} title={possible.contact.displayName}>{possible.contact.displayName}</span>
        <span className={STYLES.matchMeta} title={duplicateMatchWords(possible)}>{duplicateMatchWords(possible)}</span>
      </span>
      <button className={STYLES.use} data-kr-action="new-contact-use" disabled={busy} title={`Use ${possible.contact.displayName} in the note; nothing is created`} type="button" onClick={() => onUse(possible.contact)}>Use</button>
    </div>
  )

  const choice = (label: string, on: boolean, title: string, onClick: () => void): ReactNode => (
    <button aria-pressed={on} className={`${STYLES.choice} ${on ? STYLES.choiceOn : STYLES.choiceOff}`} disabled={busy} key={label} title={title} type="button" onClick={onClick}>{label}</button>
  )

  /** Clear input: the text goes and the pop-up closes, so the next paste is read again (web patch 664). */
  const clearPaste = (): void => {
    setPasteViewOpen(false)
    setPasteTyping(false)
    onPasteText('', false)
    requestAnimationFrame(() => pasteRef.current?.focus({ preventScroll: true }))
  }
  /** Escape closes the pop-up only, not the box. */
  const popupKeys = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Escape') return
    event.stopPropagation()
    event.preventDefault()
    setPasteViewOpen(false)
  }

  // The tour flag, and the X that cancels as Cancel does (web patch 665), so it is never below the fold.
  const titleTools = (
    <span className={LAYOUT_STYLES.titleTools}>
      {tourButton}
      {showClose ? (
        <button aria-label={`Cancel ${title}`} className={`${LAYOUT_STYLES.iconButton} ${STYLES.iconButton}`} data-kr-action="new-contact-close" disabled={busy} title="Cancel" type="button" onClick={onCancel}>
          <KRHomebaseIcon className={LAYOUT_STYLES.icon} name="close" />
        </button>
      ) : null}
    </span>
  )

  if (doneText !== undefined) {
    // A step already created or chosen (web patch 657)
    return (
      <section aria-label={title} className={`${LAYOUT_STYLES.box} ${STYLES.box}`} data-kr-id="new-contact-box">
        <div className={LAYOUT_STYLES.titleRow}>
          <span className={STYLES.eyebrow}>{title}</span>
          {titleTools}
        </div>
        {stepper}
        <p className={STYLES.status} data-kr-element="new-contact-step-done" role="status">{doneText}</p>
      </section>
    )
  }

  return (
    <section aria-label={title} className={`${LAYOUT_STYLES.box} ${STYLES.box}`} data-kr-id="new-contact-box">
      {/* Title, the tour flag (web patch 650) and the X (web patch 665) */}
      <div className={LAYOUT_STYLES.titleRow}>
        <span className={STYLES.eyebrow}>{title}</span>
        {titleTools}
      </div>
      {/* Type: what the new contact is */}
      <div aria-label="Type of contact" className={LAYOUT_STYLES.fourChoices} data-kr-element="new-contact-type-row" role="group">
        {NEW_CONTACT_TYPES.map((type) => choice(type.label, form.type === type.value, type.title, () => onType(type.value)))}
      </div>
      {form.type === 'client' ? (
        <>
          {/* A client is a person or a business */}
          <div aria-label="Kind of client" className={LAYOUT_STYLES.twoChoices} data-kr-element="new-contact-client-kind-row" role="group">
            {choice('Person', form.clientKind === 'individual', 'The client is a person', () => onClientKind('individual'))}
            {choice('Business', form.clientKind === 'entity', 'The client is a business', () => onClientKind('entity'))}
          </div>
          {/* What Client does (web patch 657) */}
          <p className={STYLES.status} data-kr-element="new-contact-client-note">Opens a client account with the next client number and its General Matter (.0).</p>
        </>
      ) : null}
      {showPaste ? (
        <>
          {/* Paste: read at once; typed text is read when the person leaves the box. Once text is in, the box becomes a
              button that shows it (web patch 664); Read with AI and Stop stand to its right */}
          <div className={LAYOUT_STYLES.pasteRow}>
            {pasteText && !pasteTyping ? (
              <button aria-haspopup="dialog" className={`${LAYOUT_STYLES.pasteBox} ${STYLES.pasteReceived}`} data-kr-element="new-contact-paste" disabled={busy || aiReading} title="The pasted text is not saved. Click to see it or clear it." type="button" onClick={() => setPasteViewOpen(true)}>
                Input received - click to view
              </button>
            ) : (
              <textarea
                aria-label="Paste contact text"
                className={`${LAYOUT_STYLES.pasteBox} ${STYLES.pasteBox}`}
                data-kr-element="new-contact-paste"
                disabled={busy || aiReading}
                maxLength={5000}
                placeholder="Paste an email signature or address here. The fields fill in."
                ref={pasteRef}
                rows={2}
                value={pasteText}
                onBlur={() => {
                  setPasteTyping(false)
                  onPasteText(pasteText, true)
                }}
                onChange={(event: ChangeEvent<HTMLTextAreaElement>) => {
                  const pasted = /^insertFrom(?:Paste|Drop)/.test((event.nativeEvent as InputEvent).inputType ?? '')
                  setPasteTyping(!pasted)
                  onPasteText(event.target.value, pasted)
                }}
              />
            )}
            {aiOn ? (
              <span className={LAYOUT_STYLES.pasteSide}>
                {!aiReading ? <button className={STYLES.use} data-kr-action="new-contact-read-ai" disabled={busy || !pasteText.trim()} title={withModelLine('Sends this text to your AI model (your own choice in Preferences, else the firm default).', aiModel.line)} type="button" onClick={onReadWithAi}>Read with AI</button> : null}
                {aiReading ? <button className={STYLES.use} data-kr-action="new-contact-stop-ai" type="button" onClick={onStopAi}>Stop</button> : null}
              </span>
            ) : null}
          </div>
          {/* What the paste found */}
          <div className={LAYOUT_STYLES.pasteLine} data-kr-element="new-contact-paste-row">
            <p className={STYLES.status} role="status">{pasteFound === null ? 'This text is not saved.' : pasteFound ? `Found ${pasteFound} ${pasteFound === 1 ? 'field' : 'fields'}. The text is not saved.` : 'Nothing could be read from it.'}</p>
          </div>
          {/* The pasted text, Clear input and the X (web patch 664) */}
          {pasteViewOpen && pasteText ? (
            <div aria-label="Pasted text" aria-modal="false" className={`${LAYOUT_STYLES.popup} ${STYLES.popup}`} data-kr-element="new-contact-paste-view" role="dialog" onKeyDown={popupKeys}>
              <div className={LAYOUT_STYLES.popupHead}>
                <span className={STYLES.popupTitle}>Pasted text</span>
                <span className={LAYOUT_STYLES.popupActions}>
                  <button autoFocus className={STYLES.use} data-kr-action="new-contact-paste-clear" disabled={busy || aiReading} title="Empty the paste box, so the next paste is read again. The fields stay as they are." type="button" onClick={clearPaste}>Clear input</button>
                  <button aria-label="Close the pasted text" className={`${LAYOUT_STYLES.iconButton} ${STYLES.iconButton}`} data-kr-action="new-contact-paste-view-close" title="Close" type="button" onClick={() => setPasteViewOpen(false)}>
                    <KRHomebaseIcon className={LAYOUT_STYLES.icon} name="close" />
                  </button>
                </span>
              </div>
              <div className={LAYOUT_STYLES.popupText}>
                <p className={STYLES.popupText}>{pasteText}</p>
              </div>
            </div>
          ) : null}
          {aiOn ? (
            // Read with AI: what it does, the wait, or what it did
            <div className={LAYOUT_STYLES.aiLine} data-kr-element="new-contact-ai-row">
              {aiReading ? <RainbowBusySpinner ariaLabel="The AI is reading" busy size={12} /> : null}
              <p className={STYLES.status} role="status">{aiReading ? 'The AI is reading...' : aiStatus || 'Read with AI sends this text to your AI model.'}</p>
            </div>
          ) : null}
        </>
      ) : null}
      {/* People in the text: ‹ 2 of 3 › (web patch 657) */}
      {stepper}
      {business ? (
        <>
          {/* Business name */}
          <div className={LAYOUT_STYLES.row} data-kr-element="new-contact-business-row"><span className={STYLES.label}>Name</span>{input('legalName', 'Business name', '', 300)}{check('legalName')}</div>
          {/* Kind of business */}
          <div className={LAYOUT_STYLES.row} data-kr-element="new-contact-business-kind-row">
            <span className={STYLES.label}>Kind</span>
            <select aria-label="Kind of business" className={`${STYLES.input} ${form.guessed.includes('entitySubtype') ? STYLES.inputCheck : STYLES.inputPlain}`} disabled={busy} value={form.fields.entitySubtype} onChange={(event) => onField('entitySubtype', event.target.value)}>
              {BUSINESS_KINDS.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}
            </select>
            {check('entitySubtype')}
          </div>
        </>
      ) : (
        <>
          {/* First and middle name */}
          <div className={LAYOUT_STYLES.row} data-kr-element="new-contact-first-name-row"><span className={STYLES.label}>First</span><div className={LAYOUT_STYLES.fields}>{input('firstName', 'First name', '', 120)}{input('middleName', 'Middle', LAYOUT_STYLES.short, 120)}</div>{check('firstName', 'middleName')}</div>
          {/* Last name and suffix */}
          <div className={LAYOUT_STYLES.row} data-kr-element="new-contact-last-name-row"><span className={STYLES.label}>Last</span><div className={LAYOUT_STYLES.fields}>{input('lastName', 'Last name', '', 120)}{input('suffix', 'Suffix', LAYOUT_STYLES.short, 40)}</div>{check('lastName', 'suffix')}</div>
        </>
      )}
      {/* Email */}
      <div className={LAYOUT_STYLES.row} data-kr-element="new-contact-email-row"><span className={STYLES.label}>Email</span>{input('email', 'Email')}{check('email')}</div>
      {/* Phone */}
      <div className={LAYOUT_STYLES.row} data-kr-element="new-contact-phone-row"><span className={STYLES.label}>Phone</span>{input('phone', 'Phone', '', 40)}{check('phone')}</div>
      {/* Second phone */}
      <div className={LAYOUT_STYLES.row} data-kr-element="new-contact-phone-2-row"><span className={STYLES.label}>Phone 2</span>{input('phoneSecondary', 'Phone 2', '', 40)}{check('phoneSecondary')}</div>
      {/* Website */}
      <div className={LAYOUT_STYLES.row} data-kr-element="new-contact-website-row"><span className={STYLES.label}>Website</span>{input('website', 'Website')}{check('website')}</div>
      {/* Street */}
      <div className={LAYOUT_STYLES.row} data-kr-element="new-contact-street-row"><span className={STYLES.label}>Street</span>{input('addressLine1', 'Street')}{check('addressLine1')}</div>
      {/* Suite or unit */}
      <div className={LAYOUT_STYLES.row} data-kr-element="new-contact-suite-row"><span className={STYLES.label}>Suite</span>{input('addressLine2', 'Suite or unit')}{check('addressLine2')}</div>
      {/* City, state and ZIP */}
      <div className={LAYOUT_STYLES.row} data-kr-element="new-contact-city-row"><span className={STYLES.label}>City</span><div className={LAYOUT_STYLES.fields}>{input('city', 'City', '', 120)}{input('state', 'State', LAYOUT_STYLES.state, 40)}{input('postalCode', 'ZIP', LAYOUT_STYLES.zip, 20)}</div>{check('city')}</div>
      {/* Notes: saved with the contact */}
      <div className={`${LAYOUT_STYLES.row} ${LAYOUT_STYLES.notesRow}`} data-kr-element="new-contact-notes-row">
        <span className={STYLES.label}>Notes</span>
        <textarea aria-label="Notes" className={STYLES.textarea} data-kr-element="new-contact-notes" disabled={busy} maxLength={4000} placeholder="Other information. Saved with the contact." rows={form.fields.notes.includes('\n') ? 3 : 2} value={form.fields.notes} onChange={(event) => onField('notes', event.target.value)} />
        {check('notes')}
      </div>
      {exact.length ? (
        // The same email, phone or name: use it, or Create (which asks first)
        <div className={`${LAYOUT_STYLES.matches} ${STYLES.matches}`} data-kr-element="new-contact-exact-matches" role="status">
          <span className={STYLES.matchesTitle}>Already in KR Homebase?</span>
          {exact.map(match)}
        </div>
      ) : null}
      {similar.length ? (
        // Similar names: choices only
        <div className={`${LAYOUT_STYLES.matches} ${STYLES.matches}`} data-kr-element="new-contact-similar-matches" role="status">
          <span className={STYLES.matchesTitle}>Similar names</span>
          {similar.slice(0, 3).map(match)}
        </div>
      ) : null}
      {error ? <p className={STYLES.error} role="alert">{error}</p> : null}
      {/* Cancel and Create */}
      <div className={LAYOUT_STYLES.actions} data-kr-element="new-contact-actions-row">
        <button className={STYLES.button} disabled={busy} type="button" onClick={onCancel}>Cancel</button>
        <button className={`${LAYOUT_STYLES.create} ${dirty || exact.length ? STYLES.create : STYLES.button}`} data-kr-action="new-contact-create" disabled={busy} type="button" onClick={onCreate}>
          {busy ? <RainbowBusySpinner ariaLabel="Creating the contact" busy size={12} /> : null}
          {/* Web patch 670: Create asks about likely duplicates itself ("Create contact ...?"), so no "anyway" */}
          {busy ? 'Creating...' : createLabel}
        </button>
      </div>
    </section>
  )
}
