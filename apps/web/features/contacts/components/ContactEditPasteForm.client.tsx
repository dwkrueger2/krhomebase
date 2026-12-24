'use client'
// file: apps/web/features/contacts/components/ContactEditPasteForm.client.tsx
/**
 * The contact editor's form (web patch 665; the requester, Dec 6, 2026: "I think this concludes the contact editor
 * design. Remove Legacy editor"): drawn by `ContactEditDialog`, the only contact editor. It was the **Paste & fill**
 * design in `apps/test/client-editor-dialog` (`ContactEditPreview`, web patch 659) and moved here unchanged, but for its
 * tour, which is now listed in `app/trainerTours.ts`. The dialog keeps the draft, the load, the save, the office and
 * "Leave without saving?". This file holds the paste and the people in the text, moved from the dialog of web patch 657:
 *
 *  - **Paste:** the patterns read pasted text at once; **Read with AI** sends it only when pressed (Stop or leaving
 *    ignores a late answer). A read value replaces the saved one and is marked, with a revert per field and Revert all
 *    (`contactEditPaste.ts`). The reading named most like this contact fills it (`readingForContact`).
 *  - **People in the text:** the AI's other contacts (four at most) are steps behind `‹ 1 of 3 ›`; each is the New
 *    contact form, starting as Non-client, and **Create and relate** (or Use) adds it to Related contacts in the draft.
 *  - The paste and its marks are put away when the contact changes (opened again, saved, reloaded after a conflict).
 *  - **Re-apply** (web patch 660): after Revert all, the pasted values can be put back while the text is unchanged.
 *  - **Read again** (web patch 661; the requester, Dec 6, 2026: "when I repasted text it did not re-read"): emptying the
 *    paste box, or **Clear input** in its pop-up, forgets what was read, so the same text pasted again is read again.
 *  - **Step 2 of the critique plan** (web patch 661): the people in the text are a column beside the form, with a band
 *    naming the new contact while one is shown (`PeopleColumn`).
 *  - Web patch 662 (the requester, Dec 6, 2026):
 *     - **Clear input resets the whole paste** ("revert all text back to original state"): every pasted value is put
 *       back as it was saved, and the people in the text not yet created or chosen go.
 *     - **Ignore Other Contacts** empties the people column; **Ignore this contact**, under the person shown, takes
 *       that one off the list.
 *     - **A likely duplicate asks first:** Create and relate on a person whose email or phone is already saved, or
 *       whose name is more than 80% like a saved contact's, opens "Create contact ...?" with up to four such contacts
 *       in a 2 by 2 grid, and **Oops - Don't Create** or **Yes - This is a new Person** (`personDuplicates.ts`).
 *
 *  - Web patch 663 (the requester, Dec 6, 2026):
 *     - **Phone kinds:** the labels beside numbers in the text ("c", "ofc", "fx") or the AI's `phoneKind` name the phone
 *       rows (`pasteKinds`); a fax fills the fax number; numbers past two phones and a fax go under Notes.
 *     - **Help tour** (`features/contacts/trainer/contactEditorTour.tsx`): its tour flag sits beside the header's
 *       buttons; it opens by itself the first time, while nothing is unsaved. Since web patch 665 it is listed in
 *       `app/trainerTours.ts`, and it is drawn over the dialog (`layer: 'dialog'`).
 *
 * Not yet: pasted text alone does not count as unsaved work here (the dialog does not know of it).
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import TrainerHelpButton from '@/components/trainer/TrainerHelpButton.client'
import { useTrainerTour } from '@/components/trainer/useTrainerTour.client'
import { ContactReadingApiError, readTextWithAi, useContactReadingOn } from '@/features/contact-reading/api.client'
import { buildContactFuzzyIndexes } from '@/features/contacts/contactSearchIndex'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import { joinDuplicates } from '@/features/contacts/duplicateMatches.client'
import { findPossibleDuplicates, newContactDirty, readingWords, withField, type NewContactForm } from '@/features/contacts/newContactForm'
import { withRelatedContact } from '@/features/contacts/relatedLinks'
import { nextOpenStep, otherSteps, readingForContact, type NewContactStep } from '@/features/contacts/newContactSteps'
import { useNewContactSave } from '@/features/contacts/useNewContactSave.client'
import type { ClientOfficeChoice } from '@/features/contacts/components/ContactOfficeField.client'
import NewContactBox from '@/features/contacts/components/NewContactBox.client'
import NewContactStepper from '@/features/contacts/components/NewContactStepper.client'
import type { KRContactDraft, KRContactRecord } from '@/features/contacts/types'
import { L } from '@/lib/KRUtilities'
import ContactEditPasteCard, { type ContactEditPasteCardBaseProps } from './ContactEditPasteCard.client'
import { CONTACT_EDITOR_TOUR_ID } from '../trainer/contactEditorTour'
import { pasteIntoDraft, pasteWords, reapplyAll, revertField, splitReadingKinds, undoAll, valuesFromText, type PastedPhoneKinds, type PasteDraftField, type PasteMarks, type PasteUndo } from '../contactEditPaste'
import { quickBoxName, quickBoxQuestion } from '../newContactDraft'
import type { DuplicateWarning } from '../personDuplicates'

/** Another person in the pasted text: the id of the contact made or chosen for them. */
type PersonStep = NewContactStep<{ contactId: string; label: string; created: boolean }>

export interface ContactEditPasteFormProps extends ContactEditPasteCardBaseProps {
  /** The client's Default office, as the dialog holds it. */
  office: ClientOfficeChoice
}

const NO_CONTACTS: readonly KRContactRecord[] = []

/** See the file comment. */
export default function ContactEditPasteForm(props: ContactEditPasteFormProps) {
  const { contact, draft, onDraftChange, savingContact = false } = props
  const dataStore = useOptionalDataStore()
  const [pasteText, setPasteText] = useState('')
  const [pasteStatus, setPasteStatus] = useState('')
  const [marks, setMarks] = useState<PasteMarks>({})
  // What the pasted or read phone numbers are, by their labels (web patch 663): the card names their rows.
  const [pasteKinds, setPasteKinds] = useState<PastedPhoneKinds>({})
  // What Revert all took back, for Re-apply; dropped when the text or the reading changes.
  const [undone, setUndone] = useState<PasteUndo | null>(null)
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
  // Create and relate found likely duplicates: the question is open (web patch 662)
  const [duplicateAsk, setDuplicateAsk] = useState<readonly DuplicateWarning[] | null>(null)
  const draftRef = useRef<KRContactDraft>(draft)
  draftRef.current = draft

  // The help tour (web patch 663; listed in app/trainerTours.ts since web patch 665): it greys only the editor's dialog.
  // Web patch 664: drawn over the dialog's layer (`layer: 'dialog'`); before, it opened behind the dialog and the flag seemed to do nothing.
  const [tourHost, setTourHost] = useState<HTMLElement | null>(null)
  useEffect(() => setTourHost(document.querySelector<HTMLElement>('[data-kr-id="ContactDetailEditDialog"]')), [])
  const tour = useTrainerTour({ tourId: CONTACT_EDITOR_TOUR_ID, host: tourHost, cover: 'host', isDeveloper: false, layer: 'dialog', loaded: contact.detailsLoaded !== false, ready: !props.dirty })

  /** Ends the wait for the AI; a late answer is ignored. */
  const stopAi = useCallback((): void => {
    readingRef.current?.abort()
    readingRef.current = null
    setAiReading(false)
  }, [])
  useEffect(() => () => readingRef.current?.abort(), [])

  // A contact opened, saved or reloaded: the paste, its marks and the other people are put away.
  useEffect(() => {
    stopAi()
    setPasteText('')
    setPasteStatus('')
    setAiStatus('')
    setMarks({})
    setPasteKinds({})
    setUndone(null)
    setPeople([])
    setPersonAt(0)
    setDuplicateAsk(null)
    patternReadRef.current = ''
    aiReadRef.current = false
  }, [contact.id, contact.updatedAt, stopAi])

  /** The paste box changed. `read`: it was pasted, dropped or left, so the patterns read it once. */
  function takePasteText(text: string, read: boolean): void {
    // Emptied: what was read is forgotten, so the next paste is read again (web patch 661).
    if (!text.trim()) {
      patternReadRef.current = ''
      aiReadRef.current = false
    }
    if (text !== pasteText) {
      setPasteText(text)
      setAiStatus('')
      setUndone(null)
      if (read) aiReadRef.current = false
    }
    if (!read || !text.trim() || aiReadRef.current || text === patternReadRef.current) return
    patternReadRef.current = text
    const { values, unsure, kinds } = valuesFromText(text)
    const pasted = pasteIntoDraft(draft, contact.kind, values, unsure, marks)
    setMarks(pasted.marks)
    setPasteKinds((before) => ({ ...before, ...kinds }))
    setUndone(null)
    if (pasted.changed.length) onDraftChange(pasted.draft)
    setPasteStatus(pasteWords(pasted.changed.length))
    L(`[CONTACT_EDIT_TEST:93] paste read contactId=${contact.id} changed=${pasted.changed.length}`)
  }

  /** Sends the pasted text to the firm's AI model; the reading named like this contact fills it, the rest are steps. */
  async function readWithAi(): Promise<void> {
    if (readingRef.current || savingContact || !pasteText.trim()) return
    const mine = new AbortController()
    readingRef.current = mine
    setAiReading(true)
    setAiStatus('')
    L(`[CONTACT_EDIT_TEST:103] read with AI contactId=${contact.id} characters=${pasteText.length}`)
    try {
      const reading = await readTextWithAi(pasteText.trim(), mine.signal)
      if (readingRef.current !== mine) return
      const now = draftRef.current
      const picked = readingForContact(reading, { kind: contact.kind, firstName: now.firstName ?? '', lastName: now.lastName ?? '', legalName: now.displayName ?? '' })
      // Every AI value is shown as one to check.
      const { values, kinds } = splitReadingKinds(picked.self.fields)
      const pasted = pasteIntoDraft(now, contact.kind, values, Object.keys(values), marks)
      setMarks(pasted.marks)
      setPasteKinds((before) => ({ ...before, ...kinds }))
      setUndone(null)
      if (pasted.changed.length) onDraftChange(pasted.draft)
      const made = peopleRef.current.filter((step) => step.result)
      const others = otherSteps<PersonStep['result'] & object>(picked.others, 4 - made.length)
      setPeople([...made, ...others])
      setPersonAt(0)
      aiReadRef.current = true
      setAiStatus(`${readingWords(pasted.changed.length, reading.dropped.length)}${others.length ? ` ${others.length} more ${others.length === 1 ? 'contact' : 'contacts'} in the text: use the arrows.` : ''}`)
      L(`[CONTACT_EDIT_TEST:119] AI read contactId=${contact.id} changed=${pasted.changed.length} others=${others.length} tokens=${reading.totalTokens}`)
    } catch (failure) {
      if (readingRef.current !== mine) return
      L(`[CONTACT_EDIT_TEST:122] AI not read code=${failure instanceof ContactReadingApiError ? failure.code : 'unknown'}`)
      setAiStatus(failure instanceof Error ? failure.message : 'Read with AI did not complete.')
    } finally {
      if (readingRef.current === mine) {
        readingRef.current = null
        setAiReading(false)
      }
    }
  }

  /**
   * Clear input resets the whole paste (web patch 662): the text and its words go, every pasted value is put back as it
   * was saved, and the people in the text not yet created or chosen go. Fields typed by hand keep what was typed.
   */
  function clearPaste(): void {
    stopAi()
    const back = undoAll(draftRef.current, marks)
    if (back.undone) onDraftChange(back.draft)
    setMarks({})
    setPasteKinds({})
    setPasteText('')
    setPasteStatus(back.undone ? 'Input cleared: the pasted values are put back as they were saved.' : '')
    setAiStatus('')
    setUndone(null)
    setPeople((list) => list.filter((step) => step.result))
    setPersonAt(0)
    setDuplicateAsk(null)
    personSaver.clear()
    patternReadRef.current = ''
    aiReadRef.current = false
    L(`[CONTACT_EDIT_TEST:160] paste cleared contactId=${contact.id} reverted=${back.undone ? Object.keys(back.undone.values).length : 0}`)
  }

  /** One marked field back as it was saved. */
  function revertOne(field: PasteDraftField): void {
    const back = revertField(draft, marks, field)
    setMarks(back.marks)
    onDraftChange(back.draft)
  }

  /** Every marked field back as it was saved; the pasted values are kept for Re-apply. */
  function revertEvery(): void {
    const back = undoAll(draft, marks)
    onDraftChange(back.draft)
    setMarks({})
    setUndone(back.undone)
    setPasteStatus(back.undone ? 'Put back as saved. Re-apply puts the pasted values in again.' : '')
  }

  /** Puts back what Revert all took. */
  function reapplyEvery(): void {
    if (!undone) return
    const again = reapplyAll(draft, undone)
    onDraftChange(again.draft)
    setMarks(again.marks)
    setUndone(null)
    setPasteStatus(pasteWords(Object.keys(undone.values).length))
  }

  // The other people in the text: the step on screen, its matches, and its save.
  const contacts = dataStore?.contacts ?? NO_CONTACTS
  // Web patch 676: built only once the text names other people (it was built on every opening, and twice).
  const hasPeople = people.length > 0
  const indexes = useMemo(() => (hasPeople ? buildContactFuzzyIndexes(contacts) : null), [contacts, hasPeople])
  const personStep = personAt > 0 ? (people[personAt - 1] ?? null) : null
  const personFound = useMemo(() => (personStep && !personStep.result && indexes ? findPossibleDuplicates(personStep.form, contacts, indexes) : { exact: [], similar: [] }), [contacts, indexes, personStep])
  const personExact = useMemo(() => joinDuplicates(personFound.exact, personSaver.apiMatches).filter((match) => match.contact.id !== contact.id), [contact.id, personFound.exact, personSaver.apiMatches])

  /** The person on screen changed. */
  function changePerson(form: NewContactForm): void {
    const at = personAt - 1
    setPeople((list) => list.map((step, index) => (index === at ? { ...step, form } : step)))
    personSaver.clear()
  }

  /** The person on screen is made or chosen: they join Relationships in the draft, and the next open one shows. */
  function personDone(contactId: string, label: string, created: boolean): void {
    const at = personAt - 1
    const list = peopleRef.current.map((step, index) => (index === at ? { ...step, result: { contactId, label, created } } : step))
    setPeople(list)
    const related = draftRef.current.relatedLinks
    if (contactId !== contact.id && !related?.some((link) => link.contactId === contactId)) onDraftChange({ ...draftRef.current, relatedLinks: withRelatedContact(related, 'individual', contactId) })
    const open = nextOpenStep(list, at)
    setPersonAt(open === null ? 0 : open + 1)
    L(`[CONTACT_EDIT_TEST:166] person in the text ${created ? 'created' : 'chosen'} contactId=${contact.id} related=${contactId}`)
  }

  /**
   * Create and relate. Likely duplicates (the same email or phone, or a name more than 80% alike) ask first; `confirmed`
   * is the answer Yes - This is a new Person, and the warned contacts are then told to the API as seen.
   */
  async function createPerson(confirmed = false): Promise<void> {
    if (!personStep || personSaver.savingRef.current) return
    const { warnings, seen } = quickBoxQuestion(personExact, personFound.similar.filter((match) => match.contact.id !== contact.id))
    if (warnings.length && !confirmed) {
      setDuplicateAsk(warnings)
      L(`[CONTACT_EDIT_TEST:232] person in the text may be a duplicate contactId=${contact.id} warnings=${warnings.length}`)
      return
    }
    setDuplicateAsk(null)
    const saved = await personSaver.save(personStep.form, seen)
    if (!saved) return
    if (saved.kind === 'lead') personDone(saved.lead.individualId, saved.contact?.displayName ?? saved.lead.displayName, true)
    else personDone(saved.saved.contactId, saved.saved.displayName, true)
  }

  /** Ignore this contact: the person shown leaves the list; the next open one shows, or this contact. */
  function ignorePerson(): void {
    const at = personAt - 1
    if (at < 0) return
    const list = peopleRef.current.filter((_, index) => index !== at)
    setPeople(list)
    personSaver.clear()
    setDuplicateAsk(null)
    const open = list.findIndex((step, index) => index >= at && !step.result)
    const anyOpen = list.findIndex((step) => !step.result)
    setPersonAt(open >= 0 ? open + 1 : anyOpen >= 0 ? anyOpen + 1 : 0)
    L(`[CONTACT_EDIT_TEST:258] person in the text ignored contactId=${contact.id} left=${list.length}`)
  }

  /** Ignore Other Contacts: the column goes (people already created stay in Related contacts). */
  function ignoreEveryPerson(): void {
    setPeople([])
    setPersonAt(0)
    setDuplicateAsk(null)
    personSaver.clear()
    L(`[CONTACT_EDIT_TEST:268] people in the text ignored contactId=${contact.id}`)
  }

  const peopleSteps = [{ relation: 'this contact', done: false }, ...people.map((step) => ({ relation: step.relation, done: Boolean(step.result) }))]
  const stepper = (
    <NewContactStepper current={personAt} disabled={personSaver.busy || aiReading || savingContact} steps={peopleSteps} tone="page" onStep={(index) => {
      setPersonAt(index)
      personSaver.clear()
    }} />
  )
  const peopleView: ReactNode = people.length ? (
    <PeopleColumn
      active={Boolean(personStep)}
      contactName={contact.displayName}
      done={people.filter((step) => step.result).length}
      busy={personSaver.busy || savingContact}
      onIgnore={personStep && !personStep.result ? ignorePerson : undefined}
      onIgnoreAll={ignoreEveryPerson}
      relation={personStep?.relation ?? ''}
      stepAt={personAt}
      stepCount={people.length}
      stepper={stepper}
    >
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
          onCreate={() => void createPerson(false)}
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
      {/* Likely duplicates: Create and relate asks first (the requester, Dec 6, 2026) */}
      <U6ConfirmationDialog
        cancelLabel="Oops - Don't Create"
        confirmLabel="Yes - This is a new Person"
        description="Warning: this appears to be a duplicate of a contact already saved:"
        open={Boolean(duplicateAsk?.length && personStep)}
        title={`Create contact ${personStep ? quickBoxName(personStep.form) : ''}?`}
        onCancel={() => setDuplicateAsk(null)}
        onConfirm={() => void createPerson(true)}
      >
        <DuplicateGrid
          onUse={(chosen) => {
            setDuplicateAsk(null)
            personDone(chosen.id, chosen.displayName, false)
          }}
          warnings={duplicateAsk ?? []}
        />
      </U6ConfirmationDialog>
    </PeopleColumn>
  ) : null

  return (
    <ContactEditPasteCard
      {...props}
      headerControls={
        <>
          {tour.available ? <TrainerHelpButton changes={tour.changes} name={tour.name} onStart={tour.start} /> : null}
          {props.headerControls}
          {tour.overlay}
        </>
      }
      aiOn={aiOn}
      aiReading={aiReading}
      aiStatus={aiStatus}
      marks={marks}
      onClose={() => {
        stopAi()
        props.onClose()
      }}
      onClearPaste={clearPaste}
      onPasteText={takePasteText}
      onReadWithAi={() => void readWithAi()}
      onRevert={revertOne}
      onReapply={reapplyEvery}
      onRevertAll={revertEvery}
      pasteKinds={pasteKinds}
      reapplyCount={undone ? Object.keys(undone.values).length : 0}
      onStopAi={stopAi}
      pasteStatus={pasteStatus}
      pasteText={pasteText}
      people={peopleView}
      personActive={Boolean(personStep)}
    />
  )
}

/** Color, type, border, and general-esthetic utilities of the people column. */
const STYLES = {
  // A new contact is shown: framed in Active Blue, with a band naming them (the requester, Dec 6, 2026: "make sure the
  // user can clearly tell they are working on a new client")
  columnActive: 'rounded-[2px] border-2 border-(--kr-theme-brand-primary-active) bg-(--kr-theme-card-surface)',
  column: 'rounded-[2px] border border-dashed border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  band: 'bg-(--kr-theme-brand-primary-active) text-[12px] font-extrabold text-white',
  bandQuiet: 'text-[11px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted)',
  note: 'm-0 text-[11px] leading-[1.35] text-(color:--kr-theme-text)',
  muted: 'm-0 text-[11px] leading-[1.35] text-(color:--kr-theme-text-muted)',
  // Ignore Other Contacts on the band: white on the Active Blue band, muted on the quiet one
  ignoreAllActive: 'cursor-pointer rounded-[2px] border border-white/70 bg-transparent text-[11px] font-bold text-white transition-[background-color,color] duration-100 hover:enabled:bg-white hover:enabled:text-(color:--kr-theme-brand-primary) disabled:cursor-not-allowed disabled:opacity-50',
  ignoreAllQuiet: 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-transparent text-[11px] font-bold normal-case tracking-normal text-(color:--kr-theme-text) transition-[background-color,border-color,color] duration-100 hover:enabled:border-(--kr-theme-brand-primary) hover:enabled:bg-(--kr-theme-brand-primary) hover:enabled:text-(color:--kr-theme-text-inverse) disabled:cursor-not-allowed disabled:opacity-50',
  // Ignore this contact, under the person shown
  ignore: 'cursor-pointer rounded-[2px] border border-(--kr-theme-orange) bg-transparent text-[11px] font-bold text-(color:--kr-theme-text) transition-[background-color,color] duration-100 hover:enabled:bg-(--kr-theme-orange) hover:enabled:text-white disabled:cursor-not-allowed disabled:opacity-50',
  // The likely duplicates in the question: one small card each
  duplicate: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface)',
  duplicateStrong: 'rounded-[2px] border border-(--kr-theme-orange) bg-[color-mix(in_srgb,var(--kr-theme-orange)_8%,var(--kr-theme-card-surface))]',
  duplicateName: 'truncate text-[12px] font-bold text-(color:--kr-theme-text)',
  duplicateWhy: 'text-[11px] font-[780] uppercase tracking-[0.04em] text-(color:--kr-theme-text)',
  duplicateLine: 'truncate text-[11px] text-(color:--kr-theme-text-muted)',
  // Use this one, on a likely duplicate's card (create mode, web patch 668)
  use: 'cursor-pointer rounded-[2px] border border-(--kr-theme-brand-primary) bg-transparent text-[11px] font-bold text-(color:--kr-theme-text) transition-[background-color,color] duration-100 hover:bg-(--kr-theme-brand-primary) hover:text-(color:--kr-theme-text-inverse)',
} as const

/** Padding, spacing, display, and layout utilities of the people column. */
const LAYOUT_STYLES = {
  column: 'gap-[6px] grid min-w-0 content-start overflow-hidden',
  band: 'px-[8px] py-[4px] gap-[6px] flex items-center justify-between',
  inner: 'px-[6px] pb-[6px] gap-[6px] grid min-w-0',
  ignoreAll: 'h-[20px] px-[6px] shrink-0',
  ignoreRow: 'pt-[2px] flex justify-end',
  ignore: 'h-[22px] px-[8px]',
  // The question's 2 by 2 grid of likely duplicates
  duplicates: 'mt-[8px] gap-[6px] grid grid-cols-2',
  duplicate: 'px-[6px] py-[4px] gap-[1px] grid min-w-0 content-start',
  use: 'mt-[3px] h-[22px] px-[6px] justify-self-start',
} as const

/** The new person's name for the question: a business's legal name, or a person's names. */
/** The likely duplicates, two to a row: who, why, and how to tell them apart (the editor's create mode uses it too). */
export function DuplicateGrid({ onUse, useLabel = 'Use this one', warnings }: { warnings: readonly DuplicateWarning[]; /** Web patch 668 (create mode): a button on each card that uses that contact instead. */ onUse?: (contact: KRContactRecord) => void; useLabel?: string }) {
  return (
    <ul className={`${LAYOUT_STYLES.duplicates} m-0 list-none p-0`} data-kr-element="contact-edit-person-duplicates">
      {warnings.map(({ contact, why, strong }) => {
        const kind = contact.isClient ? 'Client' : contact.kind === 'entity' ? 'Business' : 'Non-client'
        return (
          <li className={`${LAYOUT_STYLES.duplicate} ${strong ? STYLES.duplicateStrong : STYLES.duplicate}`} key={contact.id}>
            <span className={STYLES.duplicateWhy}>{why}</span>
            <span className={STYLES.duplicateName} title={contact.displayName}>{contact.displayName}</span>
            <span className={STYLES.duplicateLine}>{kind}</span>
            {contact.email ? <span className={STYLES.duplicateLine} title={contact.email}>{contact.email}</span> : null}
            {contact.phone ? <span className={STYLES.duplicateLine}>{contact.phone}</span> : null}
            {onUse ? (
              <button className={`${LAYOUT_STYLES.use} ${STYLES.use}`} data-kr-action="contact-create-use-existing" type="button" onClick={() => onUse(contact)}>
                {useLabel}
              </button>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

/**
 * The people in the text, beside the form (step 2 of the critique plan, web patch 661). While one of them is shown
 * the column is framed in Active Blue under a band "New contact 2 of 3 · Spouse" and says they are not the contact
 * being edited; on "this contact" it is a quiet dashed column with the arrows.
 */
function PeopleColumn({ active, busy, children, contactName, done, onIgnore, onIgnoreAll, relation, stepAt, stepCount, stepper }: { active: boolean; busy: boolean; children: ReactNode; contactName: string; done: number; onIgnore?: () => void; onIgnoreAll: () => void; relation: string; stepAt: number; stepCount: number; stepper: ReactNode }) {
  return (
    <aside aria-label="People in the text" className={`${LAYOUT_STYLES.column} ${active ? STYLES.columnActive : STYLES.column}`} data-kr-element="contact-edit-people-column">
      <div className={`${LAYOUT_STYLES.band} ${active ? STYLES.band : STYLES.bandQuiet}`}>
        <span>{active ? `New contact ${stepAt} of ${stepCount}${relation ? ` · ${relation}` : ''}` : `${stepCount} more ${stepCount === 1 ? 'contact' : 'contacts'} in the text`}</span>
        <span>{done ? `${done} done` : ''}</span>
        <button className={`${LAYOUT_STYLES.ignoreAll} ${active ? STYLES.ignoreAllActive : STYLES.ignoreAllQuiet}`} data-kr-action="contact-edit-people-ignore-all" disabled={busy} title="Take every person found in the text off this list (people already created stay in Related contacts)" type="button" onClick={onIgnoreAll}>
          Ignore Other Contacts
        </button>
      </div>
      <div className={LAYOUT_STYLES.inner}>
        {stepper}
        {active ? (
          <p className={STYLES.note}>{`A different person from ${contactName || 'the contact being edited'}. Create and relate saves them now and adds them to Related contacts.`}</p>
        ) : (
          <p className={STYLES.muted}>Use the arrows to create or choose each one. The form on the left stays this contact.</p>
        )}
        {children}
        {onIgnore ? (
          <div className={LAYOUT_STYLES.ignoreRow}>
            <button className={`${LAYOUT_STYLES.ignore} ${STYLES.ignore}`} data-kr-action="contact-edit-people-ignore" disabled={busy} title="Take this person off the list; nothing is saved for them" type="button" onClick={onIgnore}>
              Ignore this contact
            </button>
          </div>
        ) : null}
      </div>
    </aside>
  )
}
