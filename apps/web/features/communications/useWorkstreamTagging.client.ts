'use client'
// file: apps/web/features/communications/useWorkstreamTagging.client.ts
/**
 * The WorkStream editor's half of tagging (FB-0027, web patch 590): watches the caret for a tag prefix
 * (`findWorkstreamTagTrigger`), lists the records (`workstreamTagCandidates`), handles Up, Down, Tab, Enter and
 * Escape, and puts the picked record into the note as a chip (`workstreamTagChipAttributes`) followed by a space.
 * `WorkStreamRTE` uses it; the rules and the chip's shape are in `workstreamTags.ts`.
 *
 * - The prefixes are the person's own (`usePreferences`, `workstreamTagsOf`; the defaults outside the provider).
 * - Leads are read from the API once per page, the first time the lead tag is typed (`fetchLeads`, open leads, 500 at
 *   most). Without them the lead tag still lists the people who are not clients.
 * - The client tag also lists the firm's users (web patch 609, the requester, Dec 1, 2026), read once per page the first
 *   time it is typed (`fetchWorkstreamAssignees`). A user chip (`data-ws-tag="user"`) opens Tasks.
 * - Works on the editor's own page, so tags also work in a pop-out window (web patch 627).
 * - `++` (web patch 635; the requester, Dec 2, 2026) lists clients, leads, people and businesses together
 *   (`contactTagCandidates`). Its last line is **New contact**, only for people who may add contacts (`canCreate`); picking
 *   it hands the name and its place in the note to `onNewContact`. `forgetLeads` reads the leads again after one is added.
 * - A third `+` (`newContactShortcut`, web patch 636) opens New contact at once; after a name that `+` is taken out of the note again.
 * - A chip cannot be typed into (`contenteditable="false"`); Backspace removes it whole.
 * - **The tag rematch** (web patch 687; voice notes stage V3b): a prefix typed straight before words already written lists
 *   the records for the next two words after the caret, else the next one (`workstreamTagAhead`), else the usual list.
 *   A pick, or New contact, takes the prefix and those words; Escape leaves them as they were. Moving the caret off the
 *   tag (a click, the arrow keys) closes the list (`followCaret`).
 * - Web patch 680: the same leads feed the `Lead:` cue and the Lead button's search (`useTagLeads`), so a lead can own
 *   the entry; `forgetLeads` also drops them there.
 */

import { workstreamTagsOf } from '@krhomebase/contracts'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react'
import type { KRContactRecord } from '@/features/contacts/types'
import { fetchLeads } from '@/features/leads/api.client'
import { usePreferences } from '@/features/preferences/PreferencesProvider.client'
import { L } from '@/lib/KRUtilities'
import { fetchWorkstreamAssignees } from './api.client'
import { replaceWithChip, type NewContactRequest } from './workstreamChipInsert.client'
import { contactTagCandidates } from './workstreamContactTag'
import { findWorkstreamTagTrigger, newContactShortcut, workstreamTagAhead, workstreamTagCandidates, type WorkstreamTagAhead, type WorkstreamTagCandidate, type WorkstreamTagLead, type WorkstreamTagMatter, type WorkstreamTagTrigger, type WorkstreamTagUser } from './workstreamTags'

/** The leads for the person tag, read once per page and shared by every editor. */
let leadsRequest: Promise<WorkstreamTagLead[]> | null = null

export function loadTagLeads(): Promise<WorkstreamTagLead[]> {
  leadsRequest ??= fetchLeads({ limit: 500 })
    .then((data) => data.leads.map((lead) => ({ id: lead.id, lcid: lead.lcid, individualId: lead.individualId, displayName: lead.displayName, email: lead.email, phone: lead.phone })))
    .catch((error: unknown) => {
      L(`[WORKSTREAM_TAGS:30] leads not read error=${error instanceof Error ? error.message : 'unknown'}`)
      leadsRequest = null
      return []
    })
  return leadsRequest
}

const NO_LEADS: readonly WorkstreamTagLead[] = []

/**
 * The leads for the `Lead:` cue and the Lead button (web patch 680): read once per page, the first time they are wanted.
 *
 * @param wanted - True once a lead search is open; nothing is read before.
 * @returns The leads (empty until read, or when they could not be read).
 */
export function useTagLeads(wanted: boolean): readonly WorkstreamTagLead[] {
  const [leads, setLeads] = useState<readonly WorkstreamTagLead[]>(NO_LEADS)
  useEffect(() => {
    if (!wanted) return undefined
    let cancelled = false
    void loadTagLeads().then((loaded) => { if (!cancelled) setLeads(loaded.length ? loaded : NO_LEADS) })
    return () => { cancelled = true }
  }, [wanted])
  return leads
}

/** The staff users for the client tag (web patch 609), read once per page and shared by every editor. */
let usersRequest: Promise<WorkstreamTagUser[]> | null = null

export function loadTagUsers(): Promise<WorkstreamTagUser[]> {
  usersRequest ??= fetchWorkstreamAssignees()
    .then((data) => data.users.map((user) => ({ id: user.id, displayName: user.displayName, staffCode: user.staffCode })))
    .catch((error: unknown) => {
      L(`[WORKSTREAM_TAGS:47] users not read error=${error instanceof Error ? error.message : 'unknown'}`)
      usersRequest = null
      return []
    })
  return usersRequest
}

const NO_USERS: readonly WorkstreamTagUser[] = []

interface UseWorkstreamTaggingOptions {
  editorRef: RefObject<HTMLDivElement | null>
  contacts: readonly KRContactRecord[]
  matters: readonly WorkstreamTagMatter[]
  /** The client the entry is for, so a matter chip opens the right contact. */
  clientId?: string | null
  /** Called after a chip went in, with what was picked (the editor updates its draft and the save target). */
  onTagged: (candidate: WorkstreamTagCandidate) => void
  /** `++` may offer New contact. */
  canCreate?: boolean
  /** New contact was picked: the name typed, and its place in the note. */
  onNewContact?: (request: NewContactRequest) => void
}

/**
 * The text of the caret's text node up to the caret and from it on, with the node and offset, or null when the caret is
 * elsewhere.
 */
function caretText(editor: HTMLElement): { node: Text; offset: number; before: string; after: string } | null {
  // The editor's own page (it may be in a pop-out window), whose Node is not the main window's.
  const selection = editor.ownerDocument.getSelection()
  if (!selection?.rangeCount || !selection.isCollapsed) return null
  const range = selection.getRangeAt(0)
  const node = range.startContainer
  if (node.nodeType !== Node.TEXT_NODE || !editor.contains(node)) return null
  return { node: node as Text, offset: range.startOffset, before: (node as Text).data.slice(0, range.startOffset), after: (node as Text).data.slice(range.startOffset) }
}

const NO_AHEAD: readonly WorkstreamTagAhead[] = []

/** Two lists of readings are the same when their queries and lengths are. */
const sameAhead = (left: readonly WorkstreamTagAhead[], right: readonly WorkstreamTagAhead[]) =>
  left.length === right.length && left.every((reading, index) => reading.query === right[index]!.query && reading.length === right[index]!.length)

/** See the file comment. */
export function useWorkstreamTagging({ canCreate = false, clientId, contacts, editorRef, matters, onNewContact, onTagged }: UseWorkstreamTaggingOptions) {
  const { preferences } = usePreferences().data
  const prefixes = useMemo(() => workstreamTagsOf(preferences), [preferences])
  const [trigger, setTrigger] = useState<WorkstreamTagTrigger | null>(null)
  // The tag rematch's readings of the words after the caret, longest first (web patch 687).
  const [ahead, setAhead] = useState<readonly WorkstreamTagAhead[]>(NO_AHEAD)
  const [highlighted, setHighlighted] = useState(0)
  const [leads, setLeads] = useState<readonly WorkstreamTagLead[]>(NO_LEADS)
  const [users, setUsers] = useState<readonly WorkstreamTagUser[]>(NO_USERS)
  const onTaggedRef = useRef(onTagged)
  onTaggedRef.current = onTagged

  const onNewContactRef = useRef(onNewContact)
  onNewContactRef.current = onNewContact

  // The lead tag (and ++) reads the leads the first time it is typed.
  const wantsLeads = trigger?.kind === 'person' || trigger?.kind === 'contact'
  useEffect(() => {
    if (!wantsLeads || leads !== NO_LEADS) return undefined
    let cancelled = false
    void loadTagLeads().then((loaded) => { if (!cancelled && loaded.length) setLeads(loaded) })
    return () => { cancelled = true }
  }, [leads, wantsLeads])

  // The client tag reads the users the first time it is typed (web patch 609).
  const wantsUsers = trigger?.kind === 'client'
  useEffect(() => {
    if (!wantsUsers || users !== NO_USERS) return undefined
    let cancelled = false
    void loadTagUsers().then((loaded) => { if (!cancelled && loaded.length) setUsers(loaded) })
    return () => { cancelled = true }
  }, [users, wantsUsers])

  // The list, and the reading of the words after the caret it was found for (the first that finds anything), if any.
  const { candidates, reading } = useMemo(() => {
    if (!trigger || trigger.kind === 'newContact') return { candidates: [] as WorkstreamTagCandidate[], reading: null }
    const kind = trigger.kind
    const find = (query: string) => (kind === 'contact' ? contactTagCandidates(query, { contacts, leads }) : workstreamTagCandidates({ kind, query }, { contacts, matters, leads, users, clientId }))
    for (const words of ahead) {
      const found = find(words.query)
      if (found.length) return { candidates: found, reading: words }
    }
    return { candidates: find(trigger.query), reading: null }
  }, [ahead, clientId, contacts, leads, matters, trigger, users])

  /**
   * How many characters after the caret a pick takes: the reading's, when the note still holds those words there (the
   * note may have changed since the list was drawn).
   */
  const takenAfter = useCallback((current: WorkstreamTagTrigger, after: string): number => {
    if (!reading) return 0
    return workstreamTagAhead(current, after).find((words) => words.query === reading.query)?.length ?? 0
  }, [reading])

  /** Looks for a tag before the caret; call after every input. */
  const detect = useCallback((): void => {
    const editor = editorRef.current
    const caret = editor ? caretText(editor) : null
    const next = caret ? findWorkstreamTagTrigger(caret.before, prefixes) : null
    const shortcut = canCreate ? newContactShortcut(next, prefixes) : null
    if (editor && caret && next && shortcut) {
      // After a name: taken out again, so the note holds `++name` as when New contact is picked from the list.
      const end = caret.offset - shortcut.extra
      const extra = editor.ownerDocument.createRange()
      extra.setStart(caret.node, end)
      extra.setEnd(caret.node, caret.offset)
      extra.deleteContents()
      const range = editor.ownerDocument.createRange()
      range.setStart(caret.node, next.start)
      range.setEnd(caret.node, end)
      setTrigger(null)
      onNewContactRef.current?.({ query: shortcut.name, typed: range.toString(), range })
      return
    }
    if (next?.kind === 'newContact') {
      setTrigger(null)
      return
    }
    setTrigger((current) => (current?.kind === next?.kind && current?.query === next?.query && current?.start === next?.start ? current : next))
    const words = caret ? workstreamTagAhead(next, caret.after) : NO_AHEAD
    setAhead((current) => (sameAhead(current, words) ? current : words.length ? words : NO_AHEAD))
    setHighlighted(0)
  }, [canCreate, editorRef, prefixes])

  const close = useCallback((): void => setTrigger(null), [])

  /** The caret moved without typing (a click, an arrow key): the list closes when the caret is no longer on its tag. */
  const followCaret = useCallback((): void => {
    if (!trigger) return
    const editor = editorRef.current
    const caret = editor ? caretText(editor) : null
    const next = caret ? findWorkstreamTagTrigger(caret.before, prefixes) : null
    if (next?.kind !== trigger.kind || next.query !== trigger.query || next.start !== trigger.start) setTrigger(null)
  }, [editorRef, prefixes, trigger])

  /** Replaces the typed prefix and query with the chip and a space, and leaves the caret after them. */
  const accept = useCallback((candidate: WorkstreamTagCandidate): void => {
    const editor = editorRef.current
    const caret = editor ? caretText(editor) : null
    const current = caret ? findWorkstreamTagTrigger(caret.before, prefixes) : null
    setTrigger(null)
    if (!editor || !caret || !current) return
    const range = editor.ownerDocument.createRange()
    range.setStart(caret.node, current.start)
    // The tag rematch: the words after the caret the list was found for go too.
    range.setEnd(caret.node, caret.offset + takenAfter(current, caret.after))
    replaceWithChip(editor, range, candidate)
    onTaggedRef.current(candidate)
  }, [editorRef, prefixes, takenAfter])

  // New contact is the line after the matches.
  const offersNew = canCreate && trigger?.kind === 'contact'
  const lineCount = candidates.length + (offersNew ? 1 : 0)

  /** Hands the typed name and its place to the New contact box; the note keeps what was typed until the contact exists. */
  const startNewContact = useCallback((): void => {
    const editor = editorRef.current
    const caret = editor ? caretText(editor) : null
    const current = caret ? findWorkstreamTagTrigger(caret.before, prefixes) : null
    setTrigger(null)
    if (!editor || !caret || current?.kind !== 'contact') return
    // The tag rematch: `++` before "Ann Example" offers New contact for Ann Example.
    const taken = takenAfter(current, caret.after)
    const range = editor.ownerDocument.createRange()
    range.setStart(caret.node, current.start)
    range.setEnd(caret.node, caret.offset + taken)
    const words = caret.after.slice(0, taken)
    onNewContactRef.current?.({ query: (current.query + words).trim(), typed: current.prefix + current.query + words, range })
  }, [editorRef, prefixes, takenAfter])

  /** A lead was added: the leads are read again the next time they are wanted. */
  const forgetLeads = useCallback((): void => {
    leadsRequest = null
    setLeads(NO_LEADS)
  }, [])

  /** The list's keys; returns true when the key was used. */
  const handleKeyDown = useCallback((event: ReactKeyboardEvent<HTMLDivElement>): boolean => {
    if (!trigger) return false
    if (event.key === 'Escape') { event.preventDefault(); setTrigger(null); return true }
    if (!lineCount) return false
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setHighlighted((index) => (event.key === 'ArrowDown' ? Math.min(index + 1, lineCount - 1) : Math.max(index - 1, 0)))
      return true
    }
    if ((event.key === 'Tab' || event.key === 'Enter') && !event.ctrlKey && !event.metaKey && offersNew && highlighted === candidates.length) {
      event.preventDefault()
      startNewContact()
      return true
    }
    if ((event.key === 'Tab' || event.key === 'Enter') && !event.ctrlKey && !event.metaKey && candidates[highlighted]) {
      event.preventDefault()
      accept(candidates[highlighted]!)
      return true
    }
    return false
  }, [accept, candidates, highlighted, lineCount, offersNew, startNewContact, trigger])

  // What the list searched for: the words after the caret when it was found for them, else what was typed.
  const query = reading?.query ?? trigger?.query ?? ''

  return { accept, candidates, close, detect, followCaret, forgetLeads, handleKeyDown, highlighted, leads, offersNew, prefixes, query, setHighlighted, startNewContact, trigger }
}
