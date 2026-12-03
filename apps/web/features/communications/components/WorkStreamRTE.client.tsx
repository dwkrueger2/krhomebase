'use client'
// file: apps/web/features/communications/components/WorkStreamRTE.client.tsx
/**
 * The shared WorkStream rich-text editor: the selector bar (`WorkStreamEntrySelector`), the formatting toolbar, the
 * contentEditable note, the context cue line and its suggestions, the link editor, and the send button.
 *
 * Ported from the old `hb-components/KR-Communications/WorkStreamRTE.client.tsx`. Unchanged: Bold, Italic, Underline
 * and Link (Ctrl+K) through `document.execCommand` (deprecated in browsers but still supported; kept as ported
 * behavior), links opened in a new window with `noopener`, a natural-language trigger adding its activity type as the
 * person types, context cues looked up after three characters (or at once for `/c306`) with a 120 ms pause, Up / Down /
 * Tab / Enter / Escape in the suggestions, the accepted suggestion replacing the cue with "number name · phone",
 * Ctrl+Enter to send, the draft cleared after a successful send, and stored HTML sanitized before it is loaded.
 *
 * Changed:
 * - The selector bar and its menus moved to `WorkStreamEntrySelector.client.tsx` (this file was over 500 lines).
 * - The editor keeps no copy of the client, lead or matter: the panel owns them and passes the labels down (the old
 *   copy here never reached the save). Internal is resolved by the panel (client 050, matter 050.1).
 * - Contacts come from the `contextCandidates` prop (the panel reads the browser's data store); there is no
 *   contacts request. A lead cue finds nothing until the Leads screen brings a lead lookup.
 * - Unchecking a type the draft's trigger chose keeps it unchecked while that trigger stays (the old composer's rule,
 *   described in the help dialog; the old editor reselected it at the next key).
 * - @mention suggestions and the mock "testing state" are not ported: no mention candidates were ever passed, and the
 *   mock state belonged to a test prototype.
 * - The send button is a 24px square with 4px corners and the `send` icon (it was a 26px circle); the editor box has
 *   4px corners (7px before) and 12px text with 1.3 line height. Ellipses are "...".
 * - Nov 18, 2026 (FB-0017, web patch 570): a cleared note is emptied, so the prompt shows again; the edit dialog
 *   starts the task assignees from the entry (`initialAssigneeUserIds`).
 * - Nov 24, 2026 (FB-0027, web patch 590): tags. A tag prefix typed at the start of a word (`@@` clients, `##`
 *   matters, `!!` leads and non-clients, `$$` businesses since web patch 591; the person's own in Preferences) lists
 *   the records under the editor (`WorkstreamTagList`); the pick goes into the note as a chip that opens the record once
 *   saved (`useWorkstreamTagging`, `workstreamTags.ts`). The first client tagged, while no client is chosen, becomes the
 *   entry's client (`onContextContactSelected`), and a tagged matter, while no matter is chosen, its matter.
 * - Nov 24, 2026 (web patch 591, the requester): a matter is tagged by number from any client; with no client chosen
 *   (Internal included) it sets the client and the matter, with a client chosen only that client's matter is taken.
 *   A small **Auto AI** switch sits above Send, greyed and off: a place for the coming feature, not a working control.
 * - Nov 24, 2026 (web patch 592): every Escape the editor uses for itself (the tag list, the suggestions, the link
 *   editor, the client lookup) is marked handled (`preventDefault`), so a dialog around the editor leaves it alone.
 * - Nov 25, 2026 (web patch 594, the requester): the date of the work. A "When: Now" chip ends the formatting row
 *   (`WorkstreamWorkDate`); the chosen time is the draft's `activityAt` (null: Now, the time of the save). The edit
 *   dialog starts it at the entry's time (`initialActivityAt`). After a send it goes back to Now.
 * - Nov 25, 2026 (web patch 595, the requester): Bold, Italic, Underline and Link are symbols (B, I, U and a link icon)
 *   with their names and keys as tips, which leaves room for the date chip; the chip opens a small calendar pop-up.
 *   `workDateLocked` shows the date of an entry KR Homebase wrote itself without the pop-up.
 * - Nov 30, 2026 (web patch 601, Entry Context): the editor registers as a place to insert (`useWorkstreamInsertTarget`),
 *   so the Entry Context panel's Insert puts a name chip, a phone, an email or an address at the caret.
 * - Dec 2, 2026 (web patch 635, the requester): `++` lists everyone, with New contact last (`WorkstreamNewContact`, drawn in
 *   `newContactSlot` or a pop-out). The new chip replaces the typed `++name`. While that form holds work, Send waits.
 */

import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import type { KRContactRecord } from '@/features/contacts/types'
import { useContactCapabilities } from '@/features/contacts/useContactCapabilities.client'
import { detectCommunicationActivityTypeTrigger } from '../communicationActivityTypeTriggers'
import { detectCommunicationContextCue, type CommunicationContextCueMatch } from '../communicationContextTriggers'
import { sanitizeWorkstreamNoteHtml, type CommunicationClientState, type CommunicationUser, type WorkstreamCommunicationActivityType } from '../communicationTypes'
import { contextCandidateInsertText, contextCandidateLabel, rankContacts } from '../workStreamContacts'
import { useWorkstreamInsertTarget } from '../workstreamInsert.client'
import { chipPlace, replaceWithChip, type NewContactRequest } from '../workstreamChipInsert.client'
import { useWorkstreamTagging } from '../useWorkstreamTagging.client'
import { WORKSTREAM_TAG_CHIP_STYLES, type WorkstreamTagCandidate } from '../workstreamTags'
import WorkStreamEntrySelector, { type WorkStreamRTEAssigneeOption, type WorkStreamRTEMatterOption } from './WorkStreamEntrySelector.client'
import WorkstreamNewContact from './WorkstreamNewContact.client'
import WorkstreamTagList from './WorkstreamTagList.client'
import WorkstreamWorkDate from './WorkstreamWorkDate.client'

export type { WorkStreamRTEAssigneeOption, WorkStreamRTEMatterOption } from './WorkStreamEntrySelector.client'

/** The draft state exposed to the parent without moving persistence into the editor. */
export interface WorkStreamRTEDraftState {
  body: string
  html: string
  contextCue: CommunicationContextCueMatch | null
  contextMatchCount: number
  assigneeUserIds: string[]
  /** When the work was done (ISO), or null for Now (web patch 594). */
  activityAt: string | null
}

/** Props for the shared rich-text editor used by the composer (and later the WorkStream edit dialog). */
export interface WorkStreamRTEProps {
  initialBody?: string
  initialHtml?: string
  activityTypes: readonly WorkstreamCommunicationActivityType[]
  onActivityTypesChange: (activityTypes: WorkstreamCommunicationActivityType[]) => void
  clientState: CommunicationClientState
  onClientStateChange: (clientState: CommunicationClientState) => void
  /** `Cnt:050` once a client is chosen. */
  clientButtonLabel?: string | null
  /** `Lead:<name>` for a fixed lead context. */
  leadButtonLabel?: string | null
  /** A fixed context (the section was opened for one client or lead). */
  contextLocked?: boolean
  currentUser?: CommunicationUser
  /** Contacts for the cue lookups and the client lookup (the browser's data store). */
  contextCandidates?: readonly KRContactRecord[]
  assigneeOptions?: readonly WorkStreamRTEAssigneeOption[]
  /** The task assignees chosen at first (the edit dialog: the entry's own); left out, the current user. */
  initialAssigneeUserIds?: readonly string[]
  /** When the work was done at first (the edit dialog: the entry's time); left out, Now (web patch 594). */
  initialActivityAt?: string | null
  /** The entry's date cannot change (KR Homebase wrote it; web patch 595). */
  workDateLocked?: boolean
  matterOptions?: readonly WorkStreamRTEMatterOption[]
  selectedMatterNumber?: string | null
  onMatterChange?: (matter: WorkStreamRTEMatterOption | null) => void
  onContextContactSelected?: (contact: KRContactRecord) => void
  /** The client the entry is for, so a tagged matter opens the right contact (FB-0027). */
  tagClientId?: string | null
  /** Entry Context's place for the New contact box (web patch 635); left out, the box is a pop-out. */
  newContactSlot?: HTMLElement | null
  /** Told while the New contact box holds work; the form around the editor then asks before leaving. */
  onNewContactDirtyChange?: (dirty: boolean) => void
  onDraftChange?: (draft: WorkStreamRTEDraftState) => void
  onSubmit?: (draft: WorkStreamRTEDraftState) => void | Promise<void>
  /** Opens the quick-entry help when the person types the `/help` command. */
  onHelpRequest?: () => void
  showActivityTypes?: boolean
  showContextControls?: boolean
  showAssigneeMenu?: boolean
  /** Takes the keyboard when it is drawn (Edit note, web patch 631). */
  autoFocus?: boolean
  showMatterMenu?: boolean
  showSendButton?: boolean
  canSubmit?: boolean
  disabled?: boolean
  editorDataKrElement?: string
  editorAriaLabel?: string
  placeholder?: string
}

const STYLES = {
  shell: 'text-(color:--kr-theme-communication-text)',
  // Web patch 595: the formatting buttons are symbols in 22px squares; the letters carry their own look.
  editorSymbol: 'w-[22px] h-[22px] p-0 inline-flex items-center justify-center cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-[12px] leading-none text-(color:--kr-theme-communication-text-muted) hover:border-(--kr-theme-communication-accent-strong) hover:text-(color:--kr-theme-communication-text) disabled:cursor-not-allowed disabled:opacity-40',
  symbolBold: 'font-extrabold',
  symbolItalic: 'font-serif italic font-bold',
  symbolUnderline: 'font-bold underline',
  symbolIcon: 'size-[13px]',
  editorButton: 'px-[6px] h-[22px] cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-[11px] font-bold leading-tight text-(color:--kr-theme-communication-text-muted) hover:border-(--kr-theme-communication-accent-strong) hover:text-(color:--kr-theme-communication-text) disabled:cursor-not-allowed disabled:opacity-40',
  editorInput: `${WORKSTREAM_TAG_CHIP_STYLES} px-[6px] py-[4px] box-border min-h-[72px] w-full rounded-[4px] border bg-(--kr-theme-communication-composer-surface) text-[12px] leading-[1.3] text-(color:--kr-theme-communication-text) outline-none whitespace-pre-wrap [&_a]:text-(color:--kr-theme-communication-accent) [&_a]:underline empty:before:content-[attr(data-placeholder)] empty:before:text-(color:--kr-theme-communication-text-subtle)`,
  editorIdle: 'border-(--kr-theme-communication-line)',
  editorActive: 'border-(--kr-theme-communication-accent-strong) ring-2 ring-[color-mix(in_srgb,var(--kr-theme-communication-accent-strong)_28%,transparent)]',
  contextCue: 'px-[6px] py-[2px] rounded-[3px] border border-(--kr-theme-communication-accent-strong) bg-[color-mix(in_srgb,var(--kr-theme-communication-accent-strong)_8%,transparent)] text-[11px] text-(color:--kr-theme-communication-text-muted)',
  contextCueStrong: 'font-bold text-(color:--kr-theme-communication-accent)',
  contextTag: 'px-[4px] py-[1px] inline-block rounded-[3px] border border-(--CommunicationTagLine) bg-(--CommunicationTagSurface) font-mono text-[10px] font-bold text-(color:--CommunicationTagText)',
  contextSuggestions: 'rounded-[3px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface-raised)',
  contextSuggestion: 'px-[4px] min-h-[20px] cursor-pointer border-0 bg-transparent text-left text-[11px] leading-tight text-(color:--kr-theme-communication-text) hover:bg-(--kr-theme-communication-reaction-surface) aria-selected:bg-(--kr-theme-communication-reaction-surface)',
  contextSuggestionPrimary: 'min-w-0 truncate font-bold text-(color:--kr-theme-communication-text)',
  contextSuggestionMeta: 'shrink-0 text-[10px] leading-tight text-(color:--kr-theme-communication-text-subtle)',
  linkInput: 'px-[6px] h-[24px] min-w-0 flex-1 rounded-[3px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-composer-surface) text-[12px] text-(color:--kr-theme-communication-text) outline-none focus:border-(--kr-theme-communication-accent-strong)',
  notice: 'm-0 text-[11px] font-bold text-(color:--kr-theme-warning)',
  status: 'text-[11px] text-(color:--kr-theme-communication-text-muted)',
  autoAi: 'cursor-not-allowed border-0 bg-transparent p-0 opacity-45',
  autoAiLabel: 'text-[8.5px] font-bold uppercase leading-none tracking-[.04em] text-(color:--kr-theme-communication-text-subtle)',
  autoAiTrack: 'rounded-[6px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-composer-surface)',
  autoAiKnob: 'rounded-full bg-(--kr-theme-communication-text-subtle)',
  sendButton: 'p-0 cursor-pointer rounded-[4px] border border-(--kr-theme-communication-accent-strong) bg-(--kr-theme-communication-accent-strong) text-(color:--kr-theme-communication-surface-elevated) hover:bg-(--kr-theme-communication-accent) disabled:cursor-not-allowed disabled:opacity-40',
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
  editorToolbar: 'mb-[3px] gap-[3px] flex flex-wrap items-center',
  editorRow: 'gap-[6px] flex items-end',
  sendColumn: 'gap-[3px] flex shrink-0 flex-col items-center',
  autoAi: 'gap-[2px] flex flex-col items-center',
  autoAiTrack: 'p-[1px] h-[12px] w-[22px] relative inline-flex items-center',
  autoAiKnob: 'h-[8px] w-[8px]',
  editorColumn: 'min-w-0 flex-1',
  contextCue: 'mt-[3px]',
  contextSuggestions: 'mt-[3px] p-[2px] gap-[1px] grid',
  suggestionLine: 'gap-[4px] flex min-w-0 items-center',
  linkEditor: 'mt-[3px] gap-[3px] flex items-center',
  status: 'mt-[3px]',
  sendButton: 'h-[24px] w-[24px] shrink-0 relative inline-flex items-center justify-center',
  sendIcon: 'h-[20px] w-[20px] absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2',
} as const

/** What one editor belongs to: pressing anywhere in it keeps the blue box. */
const EDITOR_AREA = '[data-kr-id^="workstream-entry-inline"], [data-kr-id="workstream-summary-edit-dialog"], [data-kr-id="communication-composer-card"]'

// Fixed empty lists for the defaults: a fresh `[]` on every draw would re-run the cue lookup effect, whose
// `setContextMatches([])` draws again, without end ("Maximum update depth exceeded"; found Nov 13, 2026 when the
// client WorkStream editor left `contextCandidates` out).
const NO_ASSIGNEES: readonly WorkStreamRTEAssigneeOption[] = []
const NO_CANDIDATES: readonly KRContactRecord[] = []
const NO_MATTERS: readonly WorkStreamRTEMatterOption[] = []

/**
 * Provides one shared WorkStream editor surface for both new and existing entries.
 *
 * The editor owns the draft (text and HTML), the recognized cue and its matches, the link editor, the chosen task
 * assignees (the current user by default) and the sending flag. The parent owns the activity types, the client state,
 * the context labels and the matter; `onSubmit` receives the draft and does the saving. A rejected `onSubmit` keeps the
 * draft so nothing typed is lost.
 */
export default function WorkStreamRTE({
  activityTypes,
  assigneeOptions = NO_ASSIGNEES,
  autoFocus = false,
  canSubmit = true,
  clientButtonLabel,
  clientState,
  contextCandidates = NO_CANDIDATES,
  contextLocked = false,
  currentUser,
  disabled = false,
  editorAriaLabel = 'WorkStream rich text editor',
  editorDataKrElement = 'communications-composer-input-workstream-editor',
  initialActivityAt = null,
  workDateLocked = false,
  initialAssigneeUserIds,
  initialBody = '',
  initialHtml,
  leadButtonLabel,
  matterOptions = NO_MATTERS,
  newContactSlot = null,
  onActivityTypesChange,
  onClientStateChange,
  onContextContactSelected,
  onDraftChange,
  onHelpRequest,
  onMatterChange,
  onNewContactDirtyChange,
  onSubmit,
  placeholder,
  selectedMatterNumber,
  showActivityTypes = true,
  showAssigneeMenu = true,
  showContextControls = true,
  showMatterMenu = true,
  showSendButton = true,
  tagClientId = null,
}: WorkStreamRTEProps) {
  const currentUserId = currentUser?.id || null
  const [body, setBody] = useState(initialBody)
  const [contextCue, setContextCue] = useState<CommunicationContextCueMatch | null>(null)
  const [contextMatches, setContextMatches] = useState<KRContactRecord[]>([])
  const [contextLookupLoading, setContextLookupLoading] = useState(false)
  const [contextHighlightedIndex, setContextHighlightedIndex] = useState(0)
  const [assigneeIds, setAssigneeIds] = useState<string[]>(() => (initialAssigneeUserIds ? [...initialAssigneeUserIds] : currentUserId ? [currentUserId] : []))
  const [workAt, setWorkAt] = useState<string | null>(initialActivityAt)
  const [linkEditorOpen, setLinkEditorOpen] = useState(false)
  const [linkLabel, setLinkLabel] = useState('')
  const [linkUrl, setLinkUrl] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const editorRef = useRef<HTMLDivElement>(null)
  // New contact (web patch 635): what it was asked for, whether its form holds work, and why Send is waiting.
  const { canCreate } = useContactCapabilities()
  const [newContact, setNewContact] = useState<(NewContactRequest & { key: number }) | null>(null)
  const [newContactDirty, setNewContactDirty] = useState(false)
  const [newContactNotice, setNewContactNotice] = useState('')
  const linkUrlRef = useRef<HTMLInputElement>(null)
  const savedSelectionRef = useRef<Range | null>(null)
  const bodyRef = useRef(body)
  const suppressedAutoTriggerRef = useRef<string | null>(null)
  const assigneeKey = assigneeIds.join('|')
  // The blue box (web patch 631, the requester): on when the note takes the keyboard, off when the person goes somewhere
  // else in KR Homebase. Another program's window taking over is not going somewhere else.
  const [active, setActive] = useState(false)
  useEffect(() => {
    const editor = editorRef.current
    const doc = editor?.ownerDocument
    if (!active || !editor || !doc) return undefined
    const area = editor.closest(EDITOR_AREA) ?? editor.closest('[data-kr-element="workstream-rte"]') ?? editor
    const onElsewhere = (event: Event): void => {
      const target = event.target as Element | null
      // Its own dialogs, lists and calendar, and Entry Context (Insert), belong to it.
      if (!target?.closest || area.contains(target) || target.closest('[role="dialog"], [role="alertdialog"], [role="listbox"], [data-kr-id="communication-attribution-panel"]')) return
      setActive(false)
    }
    doc.addEventListener('pointerdown', onElsewhere, { capture: true })
    doc.addEventListener('focusin', onElsewhere)
    return () => {
      doc.removeEventListener('pointerdown', onElsewhere, { capture: true })
      doc.removeEventListener('focusin', onElsewhere)
    }
  }, [active])

  // Edit note: the cursor goes to the end of the text (after the click that asked for it is over).
  useEffect(() => {
    if (!autoFocus) return undefined
    const timer = window.setTimeout(() => {
      const editor = editorRef.current
      if (!editor) return
      editor.focus()
      const selection = editor.ownerDocument.getSelection()
      selection?.selectAllChildren(editor)
      selection?.collapseToEnd()
      setActive(true)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [autoFocus])

  // FB-0027: tags. A picked client or matter also becomes the entry's own while none is chosen.
  const tagging = useWorkstreamTagging({
    editorRef,
    contacts: contextCandidates,
    matters: matterOptions,
    clientId: tagClientId,
    canCreate,
    // A form that holds work stays open, and its contact goes to the newest place.
    onNewContact: (request) => {
      setNewContact((current) => ({ ...request, key: current && newContactDirty ? current.key : (current?.key ?? 0) + 1 }))
      // Symbols after a name were taken out of the note.
      readDraft()
    },
    onTagged: takeTagged,
  })

  /** A chip went in: a first client or matter becomes the entry's own, and the draft is read again. */
  function takeTagged(candidate: WorkstreamTagCandidate): void {
    const noClientYet = !clientButtonLabel && !contextLocked
    if (candidate.contact && noClientYet) onContextContactSelected?.(candidate.contact)
    // A matter is taken only for the entry's own client (or with the client it just set), never another client's.
    const matterFits = candidate.matter && (noClientYet ? Boolean(candidate.contact) : candidate.matter.clientId === tagClientId)
    if (candidate.matter && matterFits && !selectedMatterNumber) onMatterChange?.(candidate.matter)
    readDraft()
  }

  /** Reads the note again after something other than typing changed it. */
  function readDraft(): void {
    const element = editorRef.current
    if (element) setEditorBody(element.innerText || element.textContent || '', element.innerHTML)
  }

  /** New contact was closed without one: a tag with no name after it goes, and the cursor is back in the note. */
  function closeNewContact(): void {
    const editor = editorRef.current
    const range = newContact?.range
    const bare = newContact && !newContact.query ? newContact.typed : null
    setNewContact(null)
    if (!editor || !range || !editor.contains(range.commonAncestorContainer)) return
    if (range.toString() === bare) range.deleteContents()
    editor.focus()
    range.collapse(false)
    const selection = editor.ownerDocument.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    readDraft()
  }

  function changeNewContactDirty(dirty: boolean): void {
    setNewContactDirty(dirty)
    onNewContactDirtyChange?.(dirty)
    if (!dirty) setNewContactNotice('')
  }

  /** The New contact box is done: its chip takes the place of the typed `++name`. */
  function finishNewContact(candidate: WorkstreamTagCandidate, created: boolean): void {
    const editor = editorRef.current
    const request = newContact
    setNewContact(null)
    if (created) tagging.forgetLeads()
    if (!editor || !request) return
    editor.focus()
    replaceWithChip(editor, chipPlace(editor, request), candidate)
    takeTagged(candidate)
  }
  const assignmentOptions = useMemo(() => {
    const currentOption = currentUserId ? assigneeOptions.find((option) => option.id === currentUserId) : null
    const current = currentOption
      ? { ...currentOption, label: `${currentOption.label} (current user)` }
      : currentUserId && currentUser
        ? { id: currentUserId, label: `${currentUser.handle} - ${currentUser.name} (current user)` }
        : null
    const otherOptions = assigneeOptions.filter((option) => option.id !== currentUserId)
    return current ? [current, ...otherOptions] : otherOptions
  }, [assigneeOptions, currentUser, currentUserId])

  const setEditorBody = (nextBody: string, nextHtml: string): void => {
    bodyRef.current = nextBody
    setBody(nextBody)
    const nextCue = detectCommunicationContextCue(nextBody)
    setContextCue(nextCue)
    onDraftChange?.({ body: nextBody, html: nextHtml, contextCue: nextCue, contextMatchCount: contextMatches.length, assigneeUserIds: assigneeIds, activityAt: workAt })
  }

  // Entry Context's Insert (web patch 601): what went in is read back as if typed.
  useWorkstreamInsertTarget(editorRef, () => {
    const element = editorRef.current
    if (element) setEditorBody(element.innerText || element.textContent || '', element.innerHTML)
  }, disabled || submitting)

  useEffect(() => {
    if (!editorRef.current) return
    editorRef.current.innerHTML = initialHtml?.trim() ? sanitizeWorkstreamNoteHtml(initialHtml) : initialBody
    normalizeEditorLinks()
    // The link normalizer only touches the editor DOM and is intentionally not a reactive dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialBody, initialHtml])

  useEffect(() => {
    if (linkEditorOpen) linkUrlRef.current?.focus()
  }, [linkEditorOpen])

  useEffect(() => {
    setContextMatches([])
    setContextHighlightedIndex(0)
    if (!contextCue || contextCue.kind === 'lead' || (!contextCue.referenceNumber && contextCue.query.length < 3)) {
      setContextLookupLoading(false)
      return
    }
    let cancelled = false
    setContextLookupLoading(true)
    const timer = window.setTimeout(() => {
      if (cancelled) return
      setContextMatches(rankContacts(contextCue, contextCandidates))
      setContextLookupLoading(false)
    }, 120)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [contextCandidates, contextCue])

  useEffect(() => {
    onDraftChange?.({ body, html: editorRef.current?.innerHTML ?? body, contextCue, contextMatchCount: contextMatches.length, assigneeUserIds: assigneeIds, activityAt: workAt })
    // The callback is intentionally omitted: parents commonly provide it inline,
    // and re-running solely because its identity changed would create draft loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assigneeKey, body, contextCue, contextMatches.length, workAt])

  /** The page the editor is on: the main window's, or a pop-out's (web patch 627). */
  function page(): Document {
    return editorRef.current?.ownerDocument ?? document
  }

  function rememberSelection(): string {
    const selection = page().getSelection()
    if (selection?.rangeCount) {
      savedSelectionRef.current = selection.getRangeAt(0).cloneRange()
      return selection.toString().trim()
    }
    return ''
  }

  function applyCommand(command: 'bold' | 'italic' | 'underline'): void {
    editorRef.current?.focus()
    page().execCommand(command)
  }

  function openLinkEditor(): void {
    setLinkLabel(rememberSelection())
    setLinkUrl('')
    setLinkEditorOpen(true)
  }

  /** Applies safe new-window link behavior to every anchor currently in the editor. */
  function normalizeEditorLinks(): void {
    editorRef.current?.querySelectorAll<HTMLAnchorElement>('a').forEach((anchor) => {
      anchor.target = '_blank'
      anchor.rel = 'noopener noreferrer'
    })
  }

  function applyLink(): void {
    if (!linkUrl.trim() || !editorRef.current) return
    editorRef.current.focus()
    const selection = page().getSelection()
    if (selection && savedSelectionRef.current) {
      selection.removeAllRanges()
      selection.addRange(savedSelectionRef.current)
    }
    const range = savedSelectionRef.current
    if (range && !range.collapsed) page().execCommand('createLink', false, linkUrl.trim())
    else if (range && linkLabel.trim()) {
      const anchor = page().createElement('a')
      anchor.href = linkUrl.trim()
      anchor.textContent = linkLabel.trim()
      range.deleteContents()
      range.insertNode(anchor)
    }
    normalizeEditorLinks()
    setEditorBody(editorRef.current.innerText || editorRef.current.textContent || '', editorRef.current.innerHTML)
    setLinkEditorOpen(false)
    setLinkLabel('')
    setLinkUrl('')
  }

  /**
   * Toggles one type; at least one type remains selected for saving. Unchecking a type that the draft's own trigger
   * selected remembers that trigger, so typing does not reselect it at once (from the old composer's
   * `toggleActivityType`, which the help dialog describes; the old editor reselected it on the next key).
   */
  function toggleActivityType(nextActivityType: WorkstreamCommunicationActivityType): void {
    const selected = activityTypes.includes(nextActivityType)
    const next = selected
      ? activityTypes.length > 1 ? activityTypes.filter((value) => value !== nextActivityType) : [...activityTypes]
      : [...activityTypes, nextActivityType]
    const trigger = detectCommunicationActivityTypeTrigger(bodyRef.current)
    if (selected && !next.includes(nextActivityType) && trigger?.activityType === nextActivityType) suppressedAutoTriggerRef.current = trigger.id
    onActivityTypesChange(next)
  }

  /** Accepts a suggestion: the cue in the draft becomes "number name · phone", and the parent learns the contact. */
  function acceptContact(candidate: KRContactRecord): void {
    onContextContactSelected?.(candidate)
    if (contextCue && editorRef.current) {
      const currentBody = bodyRef.current
      const query = contextCue.referenceNumber ? `/${contextCue.kind === 'client' ? 'c' : 'l'}${contextCue.referenceNumber}` : contextCue.query
      const start = currentBody.toLowerCase().lastIndexOf(query.toLowerCase())
      if (start >= 0) {
        const nextBody = `${currentBody.slice(0, start)}${contextCandidateInsertText(candidate)}${currentBody.slice(start + query.length)}`
        // Changed: the text goes in as text, so a name with "<" or "&" cannot become markup (the old code set innerHTML).
        editorRef.current.textContent = nextBody
        setEditorBody(nextBody, editorRef.current.innerHTML)
      }
    }
    setContextMatches([])
  }

  /** Sends the draft; the editor clears only after the parent's save succeeded. */
  async function submit(): Promise<void> {
    if (!body.trim() || disabled || !canSubmit || submitting) return
    if (newContactDirty) {
      setNewContactNotice('Finish or cancel the new contact first.')
      return
    }
    setNewContact(null)
    const draft: WorkStreamRTEDraftState = { body, html: editorRef.current?.innerHTML.trim() ?? body, contextCue, contextMatchCount: contextMatches.length, assigneeUserIds: assigneeIds, activityAt: workAt }
    setSubmitting(true)
    try {
      await onSubmit?.(draft)
      setBody('')
      bodyRef.current = ''
      setContextCue(null)
      setContextMatches([])
      tagging.close()
      setWorkAt(initialActivityAt)
      suppressedAutoTriggerRef.current = null
      if (editorRef.current) editorRef.current.innerHTML = ''
      onDraftChange?.({ body: '', html: '', contextCue: null, contextMatchCount: 0, assigneeUserIds: assigneeIds, activityAt: initialActivityAt })
    } catch {
      // The parent has already shown why the save failed; the draft stays for another try.
    } finally {
      setSubmitting(false)
    }
  }

  /**
   * Typing: a natural-language trigger adds its type (unless the person unchecked that type for this same trigger),
   * then the draft and its cue are updated.
   */
  function handleInput(element: HTMLDivElement): void {
    // FB-0017: a cleared editor keeps a stray line break, so `:empty` (the prompt) never matched again; empty it.
    if (!(element.textContent ?? '').trim() && !element.querySelector('a, img')) element.innerHTML = ''
    const nextBody = element.innerText || element.textContent || ''
    if (nextBody.trim().toLowerCase() === '/help') {
      element.innerHTML = ''
      setEditorBody('', '')
      onHelpRequest?.()
      return
    }
    const trigger = detectCommunicationActivityTypeTrigger(nextBody)
    if (!trigger) suppressedAutoTriggerRef.current = null
    else if (suppressedAutoTriggerRef.current !== trigger.id && !activityTypes.includes(trigger.activityType)) {
      suppressedAutoTriggerRef.current = null
      onActivityTypesChange([...activityTypes, trigger.activityType])
    }
    setEditorBody(nextBody, element.innerHTML)
    tagging.detect()
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>): void {
    // An open tag list takes the arrow keys, Tab, Enter and Escape first (FB-0027).
    if (tagging.handleKeyDown(event)) return
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); openLinkEditor() }
    else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && contextMatches.length) { event.preventDefault(); setContextHighlightedIndex((current) => event.key === 'ArrowDown' ? Math.min(current + 1, contextMatches.length - 1) : Math.max(current - 1, 0)) }
    else if ((event.key === 'Tab' || event.key === 'Enter') && !event.ctrlKey && !event.metaKey && contextMatches[contextHighlightedIndex]) { event.preventDefault(); acceptContact(contextMatches[contextHighlightedIndex]!) }
    else if (event.key === 'Escape' && contextMatches.length) { event.preventDefault(); setContextMatches([]) }
    else if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); void submit() }
  }

  /** A click on a link in the editor opens it in a new window (unsafe schemes are ignored). */
  function handleEditorClick(target: EventTarget): void {
    const link = (target as HTMLElement).closest('a')
    const href = link?.getAttribute('href')?.trim()
    if (!link || !href || /^(?:javascript|vbscript|data):/i.test(href)) return
    window.open(link.href, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className={STYLES.shell} data-kr-element="workstream-rte">
      <WorkStreamEntrySelector
        activityTypes={activityTypes}
        assigneeIds={assigneeIds}
        assignmentOptions={assignmentOptions}
        clientButtonLabel={clientButtonLabel}
        clientState={clientState}
        contacts={contextCandidates}
        contextLocked={contextLocked}
        disabled={disabled}
        leadButtonLabel={leadButtonLabel}
        matterOptions={matterOptions}
        onAcceptContact={acceptContact}
        onAssigneeIdsChange={setAssigneeIds}
        onSelectClientState={onClientStateChange}
        onSelectMatter={(matter) => onMatterChange?.(matter)}
        onToggleActivityType={toggleActivityType}
        selectedMatterNumber={selectedMatterNumber}
        showActivityTypes={showActivityTypes}
        showAssigneeMenu={showAssigneeMenu}
        showContextControls={showContextControls}
        showMatterMenu={showMatterMenu}
      />
      {/* Shared rich-text editor: formatting, context suggestions, and send behavior live together. */}
      <div className={LAYOUT_STYLES.editorRow}>
        <div className={LAYOUT_STYLES.editorColumn}>
          {/* Formatting toolbar */}
          <div className={LAYOUT_STYLES.editorToolbar} aria-label="Rich text formatting toolbar" role="toolbar">
            {/* Formatting symbols (web patch 595): the name and the key are the tip */}
            <button aria-label="Bold (Ctrl+B)" className={STYLES.editorSymbol} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={() => applyCommand('bold')} title="Bold (Ctrl+B)" type="button"><span className={STYLES.symbolBold}>B</span></button>
            <button aria-label="Italic (Ctrl+I)" className={STYLES.editorSymbol} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={() => applyCommand('italic')} title="Italic (Ctrl+I)" type="button"><span className={STYLES.symbolItalic}>I</span></button>
            <button aria-label="Underline (Ctrl+U)" className={STYLES.editorSymbol} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={() => applyCommand('underline')} title="Underline (Ctrl+U)" type="button"><span className={STYLES.symbolUnderline}>U</span></button>
            <button aria-label="Link (Ctrl+K)" className={STYLES.editorSymbol} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={openLinkEditor} title="Link (Ctrl+K)" type="button"><KRHomebaseIcon className={STYLES.symbolIcon} name="link" /></button>
            {/* When the work was done (web patch 594): Now, or a chosen date and time; a pop-up calendar (web patch 595) */}
            <WorkstreamWorkDate allowNow={!initialActivityAt} disabled={disabled} locked={workDateLocked} value={workAt} onChange={setWorkAt} />
          </div>
          {/* Note: the contentEditable surface */}
          <div aria-label={editorAriaLabel} aria-multiline="true" className={`${STYLES.editorInput} ${active ? STYLES.editorActive : STYLES.editorIdle}`} contentEditable={!disabled} data-kr-element={editorDataKrElement} data-placeholder={placeholder} onBlur={tagging.close} onFocus={() => setActive(true)} onClick={(event) => handleEditorClick(event.target)} onInput={(event) => handleInput(event.currentTarget)} onKeyDown={handleKeyDown} ref={editorRef} role="textbox" suppressContentEditableWarning />
          {/* Tag list (FB-0027): the records for the tag being typed */}
          {tagging.trigger && tagging.trigger.kind !== 'newContact' ? <WorkstreamTagList candidates={tagging.candidates} highlighted={tagging.highlighted} kind={tagging.trigger.kind} onHighlight={tagging.setHighlighted} onNewContact={tagging.offersNew ? tagging.startNewContact : undefined} onPick={tagging.accept} prefix={tagging.trigger.prefix} query={tagging.trigger.query} /> : null}
          {/* Why Send is waiting (web patch 635) */}
          {newContactNotice ? <p className={`${LAYOUT_STYLES.status} ${STYLES.notice}`} role="alert">{newContactNotice}</p> : null}
          {/* New contact: in Entry Context, or a pop-out */}
          {newContact && editorRef.current ? <WorkstreamNewContact guardLeave={!onNewContactDirtyChange} key={newContact.key} leads={tagging.leads} page={page()} request={newContact} slot={newContactSlot} onClose={closeNewContact} onDirtyChange={changeNewContactDirty} onDone={finishNewContact} /> : null}
          {/* Context cue line: what the parser recognized and whether a match is ready */}
          {contextCue ? <div className={`${LAYOUT_STYLES.contextCue} ${STYLES.contextCue}`} data-kr-element="communications-context-cue" role="status"><strong className={STYLES.contextCueStrong}>{contextCue.label} reference recognized:</strong>{' '}<code className={STYLES.contextTag}>{contextCue.prefix} {contextCue.query}</code>{' '}{contextCue.kind === 'lead' ? 'Lead lookup comes with the Leads screen.' : contextLookupLoading ? 'Looking up matching records...' : contextMatches.length ? 'Match ready. Press Tab or Enter to use it.' : 'No match found yet; keep typing to continue.'}</div> : null}
          {/* Context suggestions: up to five contacts for the cue */}
          {contextMatches.length ? <div className={`${LAYOUT_STYLES.contextSuggestions} ${STYLES.contextSuggestions}`} data-kr-element="communications-context-suggestions" role="listbox" aria-label="Communication context suggestions">{contextMatches.map((candidate, index) => <button aria-selected={index === contextHighlightedIndex} className={`${LAYOUT_STYLES.suggestionLine} ${STYLES.contextSuggestion}`} data-kr-element="communications-context-suggestion" key={candidate.id} onMouseDown={(event) => event.preventDefault()} onClick={() => acceptContact(candidate)} role="option" type="button"><span className={STYLES.contextSuggestionPrimary}>{contextCandidateLabel(candidate)}</span><span className={STYLES.contextSuggestionMeta}>| {candidate.typeLabel} - ({candidate.icid ?? candidate.ecid ?? candidate.id})</span></button>)}</div> : null}
          {/* Link editor: opened by Link or Ctrl+K */}
          {linkEditorOpen ? <div className={LAYOUT_STYLES.linkEditor} data-kr-element="workstream-rte-link-editor"><input aria-label="Document link text" className={STYLES.linkInput} onChange={(event) => setLinkLabel(event.target.value)} placeholder="Link text" value={linkLabel} /><input aria-label="Document link URL" className={STYLES.linkInput} onChange={(event) => setLinkUrl(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); applyLink() } else if (event.key === 'Escape') { event.preventDefault(); setLinkEditorOpen(false) } }} placeholder="https:// or folder path" ref={linkUrlRef} value={linkUrl} /><button className={STYLES.editorButton} disabled={!linkUrl.trim()} onClick={applyLink} type="button">Add link</button></div> : null}
        </div>
        {showSendButton ? (
          <div className={LAYOUT_STYLES.sendColumn}>
            {/* Auto AI (web patch 591): drawn for the coming feature; greyed, off and not clickable yet */}
            <button aria-checked={false} aria-label="Auto AI (coming later)" className={`${LAYOUT_STYLES.autoAi} ${STYLES.autoAi}`} data-kr-element="workstream-auto-ai-toggle" disabled role="switch" title="Auto AI: coming later" type="button">
              <span className={STYLES.autoAiLabel}>Auto AI</span>
              <span className={`${LAYOUT_STYLES.autoAiTrack} ${STYLES.autoAiTrack}`}><span className={`${LAYOUT_STYLES.autoAiKnob} ${STYLES.autoAiKnob}`} /></span>
            </button>
            <button aria-label={submitting ? 'Saving communication entry' : 'Send communication entry'} className={`${LAYOUT_STYLES.sendButton} ${STYLES.sendButton}`} data-kr-element="communications-composer-send-button" disabled={!body.trim() || disabled || !canSubmit || submitting} onClick={() => void submit()} title="Send (Ctrl+Enter)" type="button"><KRHomebaseIcon className={LAYOUT_STYLES.sendIcon} name="send" /></button>
          </div>
        ) : null}
      </div>
    </div>
  )
}
