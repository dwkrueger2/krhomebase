'use client'
// file: apps/test/client-editor-dialog/ContactEditPreview.client.tsx
/**
 * Development only (web patch 659; the requester, Dec 5, 2026): the contact editor's **Paste & fill** design while it is
 * worked on, drawn by `ContactEditDialog` in place of the Legacy card when **Test design** is on under `pnpm dev`. The
 * dialog keeps the draft, the load, the save, the office and "Leave without saving?", so a save here is the same save.
 * This file holds what only this design has, moved from the dialog of web patch 657:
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
 *
 * Not yet: pasted text alone does not count as unsaved work here (the dialog does not know of it).
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ContactReadingApiError, readTextWithAi, useContactReadingOn } from '@/features/contact-reading/api.client'
import { buildContactFuzzyIndexes } from '@/features/contacts/contactSearchIndex'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import { joinDuplicates } from '@/features/contacts/duplicateMatches.client'
import { findPossibleDuplicates, newContactDirty, readingWords, withField, type NewContactForm } from '@/features/contacts/newContactForm'
import { nextOpenStep, otherSteps, readingForContact, type NewContactStep } from '@/features/contacts/newContactSteps'
import { useNewContactSave } from '@/features/contacts/useNewContactSave.client'
import type { ClientOfficeChoice } from '@/features/contacts/components/ContactOfficeField.client'
import NewContactBox from '@/features/contacts/components/NewContactBox.client'
import NewContactStepper from '@/features/contacts/components/NewContactStepper.client'
import type { KRContactDraft, KRContactRecord } from '@/features/contacts/types'
import { L } from '@/lib/KRUtilities'
import ContactEditPasteCard, { type ContactEditPasteCardBaseProps } from './ContactEditPasteCard.client'
import { pasteIntoDraft, pasteWords, reapplyAll, revertField, undoAll, valuesFromText, type PasteDraftField, type PasteMarks, type PasteUndo } from './contactEditPaste'

/** Another person in the pasted text: the id of the contact made or chosen for them. */
type PersonStep = NewContactStep<{ contactId: string; label: string; created: boolean }>

export interface ContactEditPreviewProps extends ContactEditPasteCardBaseProps {
  /** The client's Default office, as the dialog holds it. */
  office: ClientOfficeChoice
}

const NO_CONTACTS: readonly KRContactRecord[] = []

/** See the file comment. */
export default function ContactEditPreview(props: ContactEditPreviewProps) {
  const { contact, draft, onDraftChange, savingContact = false } = props
  const dataStore = useOptionalDataStore()
  const [pasteText, setPasteText] = useState('')
  const [pasteStatus, setPasteStatus] = useState('')
  const [marks, setMarks] = useState<PasteMarks>({})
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
  const draftRef = useRef<KRContactDraft>(draft)
  draftRef.current = draft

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
    setUndone(null)
    setPeople([])
    setPersonAt(0)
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
    const { values, unsure } = valuesFromText(text)
    const pasted = pasteIntoDraft(draft, contact.kind, values, unsure, marks)
    setMarks(pasted.marks)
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
      const values = picked.self.fields
      const pasted = pasteIntoDraft(now, contact.kind, values, Object.keys(values), marks)
      setMarks(pasted.marks)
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

  /** Clear input: the text, its status and the AI's words go; the fields keep what was read (Revert all puts them back). */
  function clearPaste(): void {
    stopAi()
    setPasteText('')
    setPasteStatus('')
    setAiStatus('')
    setUndone(null)
    patternReadRef.current = ''
    aiReadRef.current = false
    L(`[CONTACT_EDIT_TEST:160] paste cleared contactId=${contact.id}`)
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
    if (contactId !== contact.id && !related.includes(contactId)) onDraftChange({ ...draftRef.current, relatedContactIds: [...related, contactId] })
    const open = nextOpenStep(list, at)
    setPersonAt(open === null ? 0 : open + 1)
    L(`[CONTACT_EDIT_TEST:166] person in the text ${created ? 'created' : 'chosen'} contactId=${contact.id} related=${contactId}`)
  }

  async function createPerson(): Promise<void> {
    if (!personStep || personSaver.savingRef.current) return
    const saved = await personSaver.save(personStep.form, personExact)
    if (!saved) return
    if (saved.kind === 'lead') personDone(saved.lead.individualId, saved.contact?.displayName ?? saved.lead.displayName, true)
    else personDone(saved.saved.contactId, saved.saved.displayName, true)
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
    </PeopleColumn>
  ) : null

  return (
    <ContactEditPasteCard
      {...props}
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
} as const

/** Padding, spacing, display, and layout utilities of the people column. */
const LAYOUT_STYLES = {
  column: 'gap-[6px] grid min-w-0 content-start overflow-hidden',
  band: 'px-[8px] py-[4px] gap-[6px] flex items-center justify-between',
  inner: 'px-[6px] pb-[6px] gap-[6px] grid min-w-0',
} as const

/**
 * The people in the text, beside the form (step 2 of the critique plan, web patch 661). While one of them is shown
 * the column is framed in Active Blue under a band "New contact 2 of 3 · Spouse" and says they are not the contact
 * being edited; on "this contact" it is a quiet dashed column with the arrows.
 */
function PeopleColumn({ active, children, contactName, done, relation, stepAt, stepCount, stepper }: { active: boolean; children: ReactNode; contactName: string; done: number; relation: string; stepAt: number; stepCount: number; stepper: ReactNode }) {
  return (
    <aside aria-label="People in the text" className={`${LAYOUT_STYLES.column} ${active ? STYLES.columnActive : STYLES.column}`} data-kr-element="contact-edit-people-column">
      <div className={`${LAYOUT_STYLES.band} ${active ? STYLES.band : STYLES.bandQuiet}`}>
        <span>{active ? `New contact ${stepAt} of ${stepCount}${relation ? ` · ${relation}` : ''}` : `${stepCount} more ${stepCount === 1 ? 'contact' : 'contacts'} in the text`}</span>
        <span>{done ? `${done} done` : ''}</span>
      </div>
      <div className={LAYOUT_STYLES.inner}>
        {stepper}
        {active ? (
          <p className={STYLES.note}>{`A different person from ${contactName || 'the contact being edited'}. Create and relate saves them now and adds them to Related contacts.`}</p>
        ) : (
          <p className={STYLES.muted}>Use the arrows to create or choose each one. The form on the left stays this contact.</p>
        )}
        {children}
      </div>
    </aside>
  )
}
