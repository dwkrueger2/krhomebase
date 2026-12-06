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
import { pasteIntoDraft, pasteWords, revertAll, revertField, valuesFromText, type PasteDraftField, type PasteMarks } from './contactEditPaste'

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
    setPeople([])
    setPersonAt(0)
    patternReadRef.current = ''
    aiReadRef.current = false
  }, [contact.id, contact.updatedAt, stopAi])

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

  /** One marked field back as it was saved. */
  function revertOne(field: PasteDraftField): void {
    const back = revertField(draft, marks, field)
    setMarks(back.marks)
    onDraftChange(back.draft)
  }

  /** Every marked field back as it was saved. */
  function revertEvery(): void {
    onDraftChange(revertAll(draft, marks))
    setMarks({})
    setPasteStatus('')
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
      onPasteText={takePasteText}
      onReadWithAi={() => void readWithAi()}
      onRevert={revertOne}
      onRevertAll={revertEvery}
      onStopAi={stopAi}
      pasteStatus={pasteStatus}
      pasteText={pasteText}
      people={peopleView}
    />
  )
}
