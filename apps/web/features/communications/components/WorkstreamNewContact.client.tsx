'use client'
// file: apps/web/features/communications/components/WorkstreamNewContact.client.tsx
/**
 * New contact from a WorkStream note (`++`, web patch 635; the requester, Dec 2, 2026). Holds the form, draws the box
 * (`NewContactBox`), saves, and hands the new chip back to the editor.
 *
 *  - **Where:** in Entry Context (`slot`) while it is on screen; else in a small pop-out on the editor's own page. The form
 *    lives here, so moving between the two (a window made narrower) keeps what was typed.
 *  - **Duplicates:** the box looks through the whole contact list as the person types (`findPossibleDuplicates`). The API
 *    looks again at the save; a match it finds that the browser did not know is read and shown, and nothing is saved.
 *    Since web patch 670 (docs/17 stage 5) **Create** asks the editor's question first when there are likely duplicates
 *    ("Create contact ...?", the 2 by 2 grid, **Oops - Don't Create**, **Yes - This is a new Person**, and **Use this
 *    one** on each card), through the one rule `quickBoxQuestion`.
 *  - **Leaving:** an unfinished form asks "Leave without saving?" (Cancel, the X, Escape, another screen, Log out).
 *  - The pasted text is never saved or logged. It is sent to the firm's AI model only when the person presses **Read with
 *    AI** (web patch 636); Stop, Create or closing ignores a late answer.
 *  - **Help tour** (web patch 650; the requester, Dec 4, 2026): the box has a tour of its own
 *    (`trainer/workstreamNewContactTour.tsx`), opened the first time the box shows and from its tour flag. It greys only
 *    the box.
 *  - **Several people in one paste** (web patch 657; the requester, Dec 5, 2026: "Lets put in both places and inject all 3
 *    contacts created ... limit it to 5 discoverable contacts"): Read with AI may name up to four more people or businesses.
 *    Each is a step (`newContactSteps.ts`), moved through with `‹ 2 of 3 ›`, each starting as Non-client or Business.
 *    Create (or Use) finishes a step and moves to the next open one; when none is left, every chip goes into the note in
 *    order. Closing with some made puts theirs in. The paste box and Read with AI are on step 1 only. Saving is shared
 *    with the contact editor (`useNewContactSave`).
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import U6ConfirmationDialog from '@/components/dialogs/U6ConfirmationDialog.client'
import { useDevViewAccess } from '@/components/dev-view/devViewAccess'
import PopOutWindow from '@/components/shell/PopOutWindow.client'
import { useShellNavigation } from '@/components/shell/shellNavigation'
import TrainerHelpButton from '@/components/trainer/TrainerHelpButton.client'
import { useTrainerTour } from '@/components/trainer/useTrainerTour.client'
import { useWorkspaceLeaveGuard } from '@/components/shell/workspaceLeave.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import NewContactBox from '@/features/contacts/components/NewContactBox.client'
import { DuplicateGrid } from '@/features/contacts/components/ContactEditPasteForm.client'
import NewContactStepper from '@/features/contacts/components/NewContactStepper.client'
import { buildContactFuzzyIndexes } from '@/features/contacts/contactSearchIndex'
import { joinDuplicates } from '@/features/contacts/duplicateMatches.client'
import { quickBoxName, quickBoxQuestion } from '@/features/contacts/newContactDraft'
import type { DuplicateWarning } from '@/features/contacts/personDuplicates'
import { findPossibleDuplicates, newContactDirty, newContactForm, pasteCount, readingWords, withField, withPaste, withReading, type NewContactForm } from '@/features/contacts/newContactForm'
import { mainStep, MAX_DISCOVERED_CONTACTS, nextOpenStep, otherSteps, stepResults, type NewContactStep } from '@/features/contacts/newContactSteps'
import type { KRContactRecord } from '@/features/contacts/types'
import { useNewContactSave } from '@/features/contacts/useNewContactSave.client'
import { ContactReadingApiError, readTextWithAi, useContactReadingOn } from '@/features/contact-reading/api.client'
import { L } from '@/lib/KRUtilities'
import type { NewContactRequest } from '../workstreamChipInsert.client'
import { WORKSTREAM_NEW_CONTACT_TOUR_ID } from '../trainer/workstreamNewContactTour'
import { contactTagCandidate, createdContactCandidate, createdLeadCandidate } from '../workstreamContactTag'
import type { WorkstreamTagCandidate, WorkstreamTagLead } from '../workstreamTags'

interface WorkstreamNewContactProps {
  request: NewContactRequest
  /** The page the note is on (a pop-out window has its own). */
  page: Document
  /** Entry Context's place for the box, or null where there is none. */
  slot: HTMLElement | null
  leads: readonly WorkstreamTagLead[]
  /** False where the form around the note asks before leaving (its own dialog covers this box too). */
  guardLeave: boolean
  onDirtyChange: (dirty: boolean) => void
  /** The chips go into the note, in order: each contact just created, or an existing one chosen (web patch 657: several). */
  onDone: (results: readonly NewContactResult[]) => void
  onClose: () => void
}

/** One step's chip: a contact just created, or an existing one chosen. */
export interface NewContactResult {
  candidate: WorkstreamTagCandidate
  created: boolean
}

type Step = NewContactStep<NewContactResult>

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  body: 'bg-(--kr-theme-communication-surface) text-(color:--kr-theme-communication-text)',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  layer: 'relative z-[1000]',
  // Over the pop-out, which has the same layer.
  dialogLayer: 'relative z-[1010]',
  body: 'min-h-full',
} as const

const NO_CONTACTS: readonly KRContactRecord[] = []

/** True while the slot is drawn (Entry Context is hidden on narrow screens). */
function isShown(slot: HTMLElement | null): boolean {
  return Boolean(slot?.isConnected && slot.getClientRects().length)
}

/** See the file comment. */
export default function WorkstreamNewContact({ guardLeave, leads, onClose, onDirtyChange, onDone, page, request, slot }: WorkstreamNewContactProps) {
  const store = useOptionalDataStore()
  const contacts = store?.contacts ?? NO_CONTACTS
  // Step 1 is the box's own form; Read with AI may add the other people in the text (web patch 657).
  const [steps, setSteps] = useState<readonly Step[]>(() => [mainStep(newContactForm(request.query))])
  const [current, setCurrent] = useState(0)
  const stepsRef = useRef(steps)
  stepsRef.current = steps
  const step = steps[current] ?? steps[0]!
  const form = step.form
  const [pasteText, setPasteText] = useState('')
  const [pasteFound, setPasteFound] = useState<number | null>(null)
  const saver = useNewContactSave('WORKSTREAM_NEW_CONTACT')
  const { apiMatches, busy, error, savingRef } = saver
  const [leaving, setLeaving] = useState<(() => void) | null>(null)
  // The likely duplicates Create asks about (web patch 670)
  const [duplicateAsk, setDuplicateAsk] = useState<readonly DuplicateWarning[] | null>(null)
  const [inSlot, setInSlot] = useState(() => isShown(slot))
  // The help tour (web patch 650): the box's own element is its host.
  const [tourHost, setTourHost] = useState<HTMLDivElement | null>(null)
  const { openSection } = useShellNavigation()
  const tour = useTrainerTour({
    tourId: WORKSTREAM_NEW_CONTACT_TOUR_ID,
    host: tourHost,
    cover: 'host',
    isDeveloper: useDevViewAccess(),
    loaded: true,
    ready: true,
    // Popped out, the box is on the dialogs' layer (1000): the tour is drawn over it (web patch 664).
    layer: inSlot && slot ? 'page' : 'dialog',
    onOpenSettings: () => openSection('user-settings', 'user-settings'),
  })
  // Read with AI: the request out now, whether one is, and what the last one said.
  const aiOn = useContactReadingOn()
  const readingRef = useRef<AbortController | null>(null)
  const [aiReading, setAiReading] = useState(false)
  const [aiStatus, setAiStatus] = useState('')
  // The text the patterns read last, and whether the AI has read since the last paste (then typing is not read over it).
  const patternReadRef = useRef('')
  const aiReadRef = useRef(false)
  const formRef = useRef(form)
  formRef.current = form

  // Unsaved: a step not yet created that differs from where it started, or pasted text.
  const dirty = steps.some((item) => !item.result && newContactDirty(item.form, item.start)) || Boolean(pasteText.trim())
  const onDirtyChangeRef = useRef(onDirtyChange)
  onDirtyChangeRef.current = onDirtyChange
  useEffect(() => {
    onDirtyChangeRef.current(dirty || busy)
  }, [busy, dirty])
  useEffect(() => () => onDirtyChangeRef.current(false), [])
  useReportUnsavedChanges('workstream-new-contact', dirty)
  useWorkspaceLeaveGuard(dirty && guardLeave, (proceed) => setLeaving(() => proceed))

  // Entry Context is hidden under 1024px; the box then moves to the pop-out, and back.
  useLayoutEffect(() => {
    const view = page.defaultView
    const place = (): void => setInSlot(isShown(slot))
    place()
    view?.addEventListener('resize', place)
    return () => view?.removeEventListener('resize', place)
  }, [page, slot])

  const indexes = useMemo(() => buildContactFuzzyIndexes(contacts), [contacts])
  const found = useMemo(() => findPossibleDuplicates(form, contacts, indexes), [contacts, form, indexes])
  const exact = useMemo(() => joinDuplicates(found.exact, apiMatches), [apiMatches, found.exact])

  /** Every change to the step on screen: the last refusal is out of date. */
  const change = (next: NewContactForm): void => {
    const at = current
    setSteps((list) => list.map((item, index) => (index === at ? { ...item, form: next } : item)))
    saver.clear()
  }

  /** Another step on screen. */
  const goTo = (index: number): void => {
    if (index < 0 || index >= steps.length) return
    setCurrent(index)
    saver.clear()
  }

  /** The chips made so far go into the note, or the box just closes when there are none. */
  const finish = (list: readonly Step[] = stepsRef.current): void => {
    const results = stepResults(list)
    if (results.length) onDone(results)
    else onClose()
  }

  /** The step on screen is done: the next open one shows, or, with none left, every chip goes in. */
  const complete = (result: NewContactResult): void => {
    const at = current
    const list = stepsRef.current.map((item, index) => (index === at ? { ...item, result } : item))
    const open = nextOpenStep(list, at)
    if (open === null) {
      onDone(stepResults(list))
      return
    }
    stepsRef.current = list
    setSteps(list)
    setCurrent(open)
  }

  /** Ends the wait for the AI; a late answer is ignored. */
  const stopAi = (): void => {
    readingRef.current?.abort()
    readingRef.current = null
    setAiReading(false)
  }
  useEffect(() => () => readingRef.current?.abort(), [])

  const readWithAi = async (): Promise<void> => {
    if (readingRef.current || savingRef.current || !pasteText.trim()) return
    const mine = new AbortController()
    readingRef.current = mine
    setAiReading(true)
    setAiStatus('')
    L(`[WORKSTREAM_NEW_CONTACT:161] read with AI characters=${pasteText.length}`)
    try {
      const reading = await readTextWithAi(pasteText.trim(), mine.signal)
      if (readingRef.current !== mine) return
      // Step 1 as it is now: the person may have typed while waiting.
      const main = stepsRef.current[0]!
      const next = withReading(main.form, reading)
      // Steps already made stay; the others are the new reading's (five contacts in all at most).
      const made = stepsRef.current.slice(1).filter((item) => item.result)
      const others = otherSteps<NewContactResult>(reading.others, MAX_DISCOVERED_CONTACTS - 1 - made.length)
      const list: Step[] = [{ ...main, form: next.form, filled: next.filled }, ...made, ...others]
      stepsRef.current = list
      setSteps(list)
      setCurrent(0)
      saver.clear()
      aiReadRef.current = true
      setAiStatus(`${readingWords(next.filled.length, reading.dropped.length)}${others.length ? ` ${others.length} more ${others.length === 1 ? 'contact' : 'contacts'} in the text: use the arrows.` : ''}`)
      L(`[WORKSTREAM_NEW_CONTACT:169] AI read fields=${next.filled.length} dropped=${reading.dropped.length} others=${others.length} tokens=${reading.totalTokens}`)
    } catch (failure) {
      if (readingRef.current !== mine) return
      L(`[WORKSTREAM_NEW_CONTACT:172] AI not read code=${failure instanceof ContactReadingApiError ? failure.code : 'unknown'}`)
      setAiStatus(failure instanceof Error ? failure.message : 'Read with AI did not complete.')
    } finally {
      if (readingRef.current === mine) {
        readingRef.current = null
        setAiReading(false)
      }
    }
  }

  /** The text box changed. `read`: it was pasted, dropped, or left by the person, so the patterns read it once. */
  const takePasteText = (text: string, read: boolean): void => {
    const changed = text !== pasteText
    if (changed) {
      setPasteText(text)
      setAiStatus('')
      if (read) aiReadRef.current = false
    }
    // An empty box (Clear input, web patch 664): the next paste is read again, even the same text.
    if (!text.trim()) {
      patternReadRef.current = ''
      aiReadRef.current = false
      setPasteFound(null)
      return
    }
    if (!read || !text.trim() || aiReadRef.current || text === patternReadRef.current) return
    patternReadRef.current = text
    const next = withPaste(form, text)
    change(next)
    setPasteFound(pasteCount(text, next))
  }

  /** Runs `then` now, or after "Leave without saving?". */
  const leave = (then: () => void): void => {
    if (busy) return
    if (dirty) setLeaving(() => then)
    else then()
  }

  /**
   * Creates the step on screen (the save is shared: `useNewContactSave`). Likely duplicates ask first; `confirmed` is the
   * answer Yes - This is a new Person, and the contacts shown are then told to the API as seen (web patch 670).
   */
  const create = async (confirmed = false): Promise<void> => {
    if (savingRef.current) return
    const { warnings, seen } = quickBoxQuestion(exact, found.similar)
    if (warnings.length && !confirmed) {
      L(`[WS_NEW_CONTACT:286] may be a duplicate warnings=${warnings.length}`)
      setDuplicateAsk(warnings)
      return
    }
    setDuplicateAsk(null)
    stopAi()
    const saved = await saver.save(form, seen)
    if (!saved) return
    complete({ candidate: saved.kind === 'lead' ? createdLeadCandidate(saved.lead) : createdContactCandidate(saved.saved, saved.contact), created: true })
  }

  const several = steps.length > 1
  const stepper = several ? <NewContactStepper current={current} disabled={busy || aiReading} steps={steps.map((item) => ({ relation: item.relation, done: Boolean(item.result) }))} onStep={goTo} /> : null

  const box = (
    <div ref={setTourHost}>
    <NewContactBox
      aiOn={aiOn}
      aiReading={aiReading}
      aiStatus={aiStatus}
      busy={busy}
      dirty={dirty}
      error={error}
      exact={exact}
      form={form}
      doneText={step.result ? `${step.result.created ? 'Created' : 'Chosen'}: ${step.result.candidate.label}. Its chip goes into the note.` : undefined}
      onCancel={() => leave(() => finish())}
      // Popped out, the window's own X closes the box (web patch 665).
      showClose={Boolean(inSlot && slot)}
      onChecked={(fields) => change({ ...form, guessed: form.guessed.filter((name) => !fields.includes(name)) })}
      onClientKind={(clientKind) => change({ ...form, clientKind, typeChosen: true })}
      onCreate={() => void create()}
      onField={(field, value) => change(withField(form, field, value))}
      onPasteText={takePasteText}
      onReadWithAi={() => void readWithAi()}
      onStopAi={stopAi}
      onType={(type) => change({ ...form, type, typeChosen: true, clientKind: type === 'business' ? 'entity' : type === 'client' ? (form.type === 'business' ? 'entity' : form.clientKind) : 'individual' })}
      onUse={(contact) => complete({ candidate: contactTagCandidate(contact, new Map(leads.map((lead) => [lead.individualId, lead]))), created: false })}
      pasteFound={pasteFound}
      pasteText={pasteText}
      showPaste={current === 0}
      similar={found.similar}
      stepper={stepper}
      tourButton={tour.available ? <TrainerHelpButton changes={tour.changes} name={tour.name} onStart={tour.start} /> : null}
    />
    </div>
  )

  const keepInside = (event: SyntheticEvent): void => event.stopPropagation()
  /** Presses and keys stay inside: React would pass them up to the note's row. Escape answers here only. */
  const inside = (onEscape: () => void) => ({
    'data-kr-theme-scope': 'krhomebase',
    onClick: keepInside,
    onDoubleClick: keepInside,
    onMouseDown: keepInside,
    onKeyDown: (event: ReactKeyboardEvent): void => {
      event.stopPropagation()
      if (event.key !== 'Escape') return
      event.preventDefault()
      onEscape()
    },
  })

  return (
    <>
      {/* The box: Entry Context's place, or a pop-out */}
      {inSlot && slot
        ? createPortal(<div {...inside(() => leave(() => finish()))}>{box}</div>, slot)
        : createPortal(
            <div className={LAYOUT_STYLES.layer} data-kr-element="new-contact-popout" {...inside(() => leave(() => finish()))}>
              <PopOutWindow closeOnEscape={false} onClose={() => leave(() => finish())} size="small" title="New contact">
                <div className={`${LAYOUT_STYLES.body} ${STYLES.body}`}>{box}</div>
              </PopOutWindow>
            </div>,
            page.body,
          )}
      {/* The open help tour (web patch 650) */}
      {tour.overlay}
      {/* Likely duplicates: Create asks first (web patch 670), drawn into the page body over everything */}
      {duplicateAsk
        ? createPortal(
            <div className={LAYOUT_STYLES.dialogLayer} {...inside(() => setDuplicateAsk(null))}>
              <U6ConfirmationDialog
                cancelLabel="Oops - Don't Create"
                confirmLabel="Yes - This is a new Person"
                description="Warning: this appears to be a duplicate of a contact already saved:"
                open
                title={`Create contact ${quickBoxName(form)}?`}
                onCancel={() => setDuplicateAsk(null)}
                onConfirm={() => void create(true)}
              >
                <DuplicateGrid
                  onUse={(contact) => {
                    setDuplicateAsk(null)
                    complete({ candidate: contactTagCandidate(contact, new Map(leads.map((lead) => [lead.individualId, lead]))), created: false })
                  }}
                  warnings={duplicateAsk}
                />
              </U6ConfirmationDialog>
            </div>,
            page.body,
          )
        : null}
      {/* Leave without saving?: drawn into the page body, over everything */}
      {leaving
        ? createPortal(
            <div className={LAYOUT_STYLES.dialogLayer} {...inside(() => setLeaving(null))}>
              <U6ConfirmationDialog
                cancelLabel="Stay"
                confirmLabel="Leave"
                description="The new contact is not saved."
                onCancel={() => setLeaving(null)}
                onConfirm={() => {
                  const go = leaving
                  setLeaving(null)
                  finish()
                  go()
                }}
                open
                title="Leave without saving?"
              />
            </div>,
            page.body,
          )
        : null}
    </>
  )
}
