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
 *  - **Leaving:** an unfinished form asks "Leave without saving?" (Cancel, the X, Escape, another screen, Log out).
 *  - The pasted text is never saved or logged. It is sent to the firm's AI model only when the person presses **Read with
 *    AI** (web patch 636); Stop, Create or closing ignores a late answer.
 *  - **Help tour** (web patch 650; the requester, Dec 4, 2026): the box has a tour of its own
 *    (`trainer/workstreamNewContactTour.tsx`), opened the first time the box shows and from its tour flag. It greys only
 *    the box.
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
import { ContactApiError, createContact, fetchContactDetail } from '@/features/contacts/contactEdits.client'
import { buildContactFuzzyIndexes } from '@/features/contacts/contactSearchIndex'
import { joinDuplicates, refusedDuplicates, refusedDuplicateWords, withoutPrivateNumbers } from '@/features/contacts/duplicateMatches.client'
import { findPossibleDuplicates, newContactBody, newContactDirty, newContactForm, newContactProblem, newLeadBody, pasteCount, readingWords, withField, withPaste, withReading, type NewContactForm, type PossibleDuplicate } from '@/features/contacts/newContactForm'
import type { KRContactRecord } from '@/features/contacts/types'
import { ContactReadingApiError, readTextWithAi, useContactReadingOn } from '@/features/contact-reading/api.client'
import { createLead, LeadsApiError } from '@/features/leads/api.client'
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
  /** The contact's chip goes into the note: one just created, or an existing one chosen. */
  onDone: (candidate: WorkstreamTagCandidate, created: boolean) => void
  onClose: () => void
}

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
const NO_MATCHES: readonly PossibleDuplicate[] = []

/** True while the slot is drawn (Entry Context is hidden on narrow screens). */
function isShown(slot: HTMLElement | null): boolean {
  return Boolean(slot?.isConnected && slot.getClientRects().length)
}

/** See the file comment. */
export default function WorkstreamNewContact({ guardLeave, leads, onClose, onDirtyChange, onDone, page, request, slot }: WorkstreamNewContactProps) {
  const store = useOptionalDataStore()
  const contacts = store?.contacts ?? NO_CONTACTS
  const [start] = useState<NewContactForm>(() => newContactForm(request.query))
  const [form, setForm] = useState<NewContactForm>(start)
  const [pasteText, setPasteText] = useState('')
  const [pasteFound, setPasteFound] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Matches the API found at the save that the browser's list did not have.
  const [apiMatches, setApiMatches] = useState<readonly PossibleDuplicate[]>(NO_MATCHES)
  const [leaving, setLeaving] = useState<(() => void) | null>(null)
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
    onOpenSettings: () => openSection('user-settings', 'user-settings'),
  })
  const savingRef = useRef(false)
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

  const dirty = newContactDirty(form, start) || Boolean(pasteText.trim())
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

  /** Every change: the last refusal is out of date. */
  const change = (next: NewContactForm): void => {
    setForm(next)
    setError('')
    setApiMatches(NO_MATCHES)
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
      // The form as it is now: the person may have typed while waiting.
      const next = withReading(formRef.current, reading)
      change(next.form)
      aiReadRef.current = true
      setAiStatus(readingWords(next.filled.length, reading.dropped.length))
      L(`[WORKSTREAM_NEW_CONTACT:169] AI read fields=${next.filled.length} dropped=${reading.dropped.length} tokens=${reading.totalTokens}`)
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

  /** Puts the contact into the browser's list; a failure only delays it until the next refresh. */
  const readBack = async (contactId: string): Promise<KRContactRecord | null> => {
    try {
      const contact = withoutPrivateNumbers(await fetchContactDetail(contactId))
      await store?.upsertContact(contact).catch(() => undefined)
      return contact
    } catch {
      L('[WORKSTREAM_NEW_CONTACT:150] created, not read back')
      void store?.refresh()
      return null
    }
  }

  const create = async (): Promise<void> => {
    if (savingRef.current) return
    const problem = newContactProblem(form)
    if (problem) {
      setError(problem)
      return
    }
    stopAi()
    savingRef.current = true
    setBusy(true)
    setError('')
    const approved = exact.map((match) => match.contact.id)
    L(`[WORKSTREAM_NEW_CONTACT:184] create type=${form.type} approved=${approved.length}`)
    try {
      if (form.type === 'lead') {
        const { lead } = await createLead(newLeadBody(form, approved))
        await readBack(lead.individualId)
        onDone(createdLeadCandidate(lead), true)
      } else {
        const saved = await createContact(newContactBody(form, approved))
        onDone(createdContactCandidate(saved, await readBack(saved.contactId)), true)
      }
      L(`[WORKSTREAM_NEW_CONTACT:194] created type=${form.type}`)
    } catch (failure) {
      const refused = failure instanceof ContactApiError || failure instanceof LeadsApiError ? failure : null
      L(`[WORKSTREAM_NEW_CONTACT:197] not created code=${refused?.code ?? 'NETWORK_ERROR'}`)
      const matches = await refusedDuplicates(failure, contacts)
      if (matches) {
        setApiMatches(matches)
        void store?.refresh()
        setError(refusedDuplicateWords(matches.length))
      } else setError(refused ? refused.message : 'KR Homebase could not be reached. Check the connection and try again.')
    } finally {
      savingRef.current = false
      setBusy(false)
    }
  }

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
      onCancel={() => leave(onClose)}
      onChecked={(fields) => setForm({ ...form, guessed: form.guessed.filter((name) => !fields.includes(name)) })}
      onClientKind={(clientKind) => change({ ...form, clientKind, typeChosen: true })}
      onCreate={() => void create()}
      onField={(field, value) => change(withField(form, field, value))}
      onPasteText={takePasteText}
      onReadWithAi={() => void readWithAi()}
      onStopAi={stopAi}
      onType={(type) => change({ ...form, type, typeChosen: true, clientKind: type === 'business' ? 'entity' : type === 'client' ? (form.type === 'business' ? 'entity' : form.clientKind) : 'individual' })}
      onUse={(contact) => onDone(contactTagCandidate(contact, new Map(leads.map((lead) => [lead.individualId, lead]))), false)}
      pasteFound={pasteFound}
      pasteText={pasteText}
      similar={found.similar}
      tourButton={tour.available ? <TrainerHelpButton name={tour.name} onStart={tour.start} /> : null}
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
        ? createPortal(<div {...inside(() => leave(onClose))}>{box}</div>, slot)
        : createPortal(
            <div className={LAYOUT_STYLES.layer} data-kr-element="new-contact-popout" {...inside(() => leave(onClose))}>
              <PopOutWindow closeOnEscape={false} onClose={() => leave(onClose)} size="small" title="New contact">
                <div className={`${LAYOUT_STYLES.body} ${STYLES.body}`}>{box}</div>
              </PopOutWindow>
            </div>,
            page.body,
          )}
      {/* The open help tour (web patch 650) */}
      {tour.overlay}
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
                  onClose()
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
