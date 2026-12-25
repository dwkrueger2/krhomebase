'use client'
// file: apps/web/features/communications/components/WorkStreamRTE.client.tsx
/**
 * The WorkStream entry's editor: the selector bar (`WorkStreamEntrySelector`) and the send button around the one shared
 * note editor (`RichNoteEditor`: formatting, note, tags, New contact and links), with the context cue line and its
 * suggestions under the note.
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
 * - Dec 2, 2026 (web patch 638, the requester): the note itself (formatting, tags, New contact, links, the blue box) moved to
 *   `RichNoteEditor`, so the task description uses the same one. Ctrl+K and pasting a web address make links
 *   (`useNoteLinks`).
 * - Dec 6, 2026 (date and time picker plan, stage D5, the requester): the date chip is the family's `KRDateTimePicker`
 *   (`components/ui/date-time`) in place of `WorkstreamWorkDate`: the same chip, pop-up, value (ISO in UTC, or null
 *   for Now) and markers, nothing after today, with the family's keys (T today, N Now, M, H, Y, R, + and −; in the time
 *   box Up and Down an hour, Ctrl + Up and Ctrl + Down a minute), today in Central Time, typed numbers only and a keys
 *   help. Escape in the pop-up puts back the time it opened with.
 * - Dec 7, 2026 (web patch 680, Leads stage B, the requester): a lead can own the entry. A lead chip (`!!`, `++`, or a lead
 *   made with `+++`), while no client or lead is chosen, makes the entry the lead's (`onContextLeadSelected`), as a first
 *   client chip does; the `Lead:` cue lists the leads (`rankTagLeads`, the leads the tags read) and the Lead button
 *   searches them (`WorkStreamEntrySelector`).
 */

import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MutableRefObject } from 'react'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import KRDateTimePicker from '@/components/ui/date-time/KRDateTimePicker.client'
import type { KRContactRecord } from '@/features/contacts/types'
import { detectCommunicationActivityTypeTrigger } from '../communicationActivityTypeTriggers'
import { detectCommunicationContextCue, type CommunicationContextCueMatch } from '../communicationContextTriggers'
import type { CommunicationClientState, CommunicationUser, WorkstreamCommunicationActivityType } from '../communicationTypes'
import { contextCandidateInsertText, contextCandidateLabel, rankContacts } from '../workStreamContacts'
import type { CommunicationComposerLead } from '../communicationSaveTarget'
import { useTagLeads } from '../useWorkstreamTagging.client'
import { rankTagLeads, type WorkstreamTagCandidate, type WorkstreamTagLead } from '../workstreamTags'
import RichNoteEditor, { type NoteValue, type RichNoteEditorHandle } from './RichNoteEditor.client'
import WorkStreamEntrySelector, { type WorkStreamRTEAssigneeOption, type WorkStreamRTEMatterOption } from './WorkStreamEntrySelector.client'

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
  /** No Internal button (the LeadStream screen, web patch 724). */
  withoutInternal?: boolean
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
  /** A lead chosen to own the entry: a lead chip while nothing is chosen, the `Lead:` cue or the Lead button (web patch 680). */
  onContextLeadSelected?: (lead: CommunicationComposerLead) => void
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
  /**
   * Web patch 697: the editor's own Send, given to the parent, so another part of the screen can send the note first
   * (Entry Context's Create Billing Entry saves an unsent note before it opens the billing dialog).
   */
  submitRef?: MutableRefObject<(() => Promise<void>) | null>
  canSubmit?: boolean
  disabled?: boolean
  editorDataKrElement?: string
  editorAriaLabel?: string
  placeholder?: string
}

const STYLES = {
  shell: 'text-(color:--kr-theme-communication-text)',
  contextCue: 'px-[6px] py-[2px] rounded-[3px] border border-(--kr-theme-communication-accent-strong) bg-[color-mix(in_srgb,var(--kr-theme-communication-accent-strong)_8%,transparent)] text-[11px] text-(color:--kr-theme-communication-text-muted)',
  contextCueStrong: 'font-bold text-(color:--kr-theme-communication-accent)',
  contextTag: 'px-[4px] py-[1px] inline-block rounded-[3px] border border-(--CommunicationTagLine) bg-(--CommunicationTagSurface) font-mono text-[10px] font-bold text-(color:--CommunicationTagText)',
  contextSuggestions: 'rounded-[3px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface-raised)',
  contextSuggestion: 'px-[4px] min-h-[20px] cursor-pointer border-0 bg-transparent text-left text-[11px] leading-tight text-(color:--kr-theme-communication-text) hover:bg-(--kr-theme-communication-reaction-surface) aria-selected:bg-(--kr-theme-communication-reaction-surface)',
  contextSuggestionPrimary: 'min-w-0 truncate font-bold text-(color:--kr-theme-communication-text)',
  contextSuggestionMeta: 'shrink-0 text-[10px] leading-tight text-(color:--kr-theme-communication-text-subtle)',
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
  editorRow: 'gap-[6px] flex items-end',
  sendColumn: 'gap-[3px] flex shrink-0 flex-col items-center',
  autoAi: 'gap-[2px] flex flex-col items-center',
  autoAiTrack: 'p-[1px] h-[12px] w-[22px] relative inline-flex items-center',
  autoAiKnob: 'h-[8px] w-[8px]',
  editorColumn: 'min-w-0 flex-1',
  contextCue: 'mt-[3px]',
  contextSuggestions: 'mt-[3px] p-[2px] gap-[1px] grid',
  suggestionLine: 'gap-[4px] flex min-w-0 items-center',
  sendButton: 'h-[24px] w-[24px] shrink-0 relative inline-flex items-center justify-center',
  sendIcon: 'h-[20px] w-[20px] absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2',
  // `ml-auto` puts the work date at the right end of the toolbar (as `WorkstreamWorkDate`'s own root did).
  workDate: 'ml-auto',
} as const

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
  onContextLeadSelected,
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
  submitRef,
  tagClientId = null,
  withoutInternal = false,
}: WorkStreamRTEProps) {
  const currentUserId = currentUser?.id || null
  const [body, setBody] = useState(initialBody)
  const [contextCue, setContextCue] = useState<CommunicationContextCueMatch | null>(null)
  const [contextMatches, setContextMatches] = useState<KRContactRecord[]>([])
  const [contextLookupLoading, setContextLookupLoading] = useState(false)
  const [contextHighlightedIndex, setContextHighlightedIndex] = useState(0)
  const [assigneeIds, setAssigneeIds] = useState<string[]>(() => (initialAssigneeUserIds ? [...initialAssigneeUserIds] : currentUserId ? [currentUserId] : []))
  const [workAt, setWorkAt] = useState<string | null>(initialActivityAt)
  const [submitting, setSubmitting] = useState(false)
  const note = useRef<RichNoteEditorHandle>(null)
  const bodyRef = useRef(body)
  const suppressedAutoTriggerRef = useRef<string | null>(null)
  const assigneeKey = assigneeIds.join('|')
  // Web patch 680: the `Lead:` cue lists the leads.
  const cueLeads = useTagLeads(contextCue?.kind === 'lead')
  const leadMatches = useMemo(() => (contextCue?.kind === 'lead' && contextCue.query.length >= 1 ? rankTagLeads(contextCue.query, cueLeads) : []), [contextCue, cueLeads])
  const [leadHighlightedIndex, setLeadHighlightedIndex] = useState(0)
  const [leadCueDismissed, setLeadCueDismissed] = useState<string | null>(null)
  const shownLeadMatches = leadCueDismissed !== null && contextCue && leadCueDismissed === `${contextCue.prefix}|${contextCue.query}` ? [] : leadMatches

  /** A chip went in: a first client, lead (web patch 680) or matter becomes the entry's own (FB-0027). */
  function takeTagged(candidate: WorkstreamTagCandidate): void {
    const noClientYet = !clientButtonLabel && !leadButtonLabel && !contextLocked
    if (candidate.lead && noClientYet && onContextLeadSelected) {
      onContextLeadSelected({ leadId: candidate.lead.id, lcid: candidate.lead.lcid, displayName: candidate.lead.displayName })
      return
    }
    if (candidate.contact && noClientYet) onContextContactSelected?.(candidate.contact)
    // A matter is taken only for the entry's own client (or with the client it just set), never another client's.
    const matterFits = candidate.matter && (noClientYet ? Boolean(candidate.contact) : candidate.matter.clientId === tagClientId)
    if (candidate.matter && matterFits && !selectedMatterNumber) onMatterChange?.(candidate.matter)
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
    onDraftChange?.({ body, html: note.current?.html() ?? body, contextCue, contextMatchCount: contextMatches.length, assigneeUserIds: assigneeIds, activityAt: workAt })
    // The callback is intentionally omitted: parents commonly provide it inline,
    // and re-running solely because its identity changed would create draft loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assigneeKey, body, contextCue, contextMatches.length, workAt])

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
    if (contextCue) {
      const currentBody = bodyRef.current
      const query = contextCue.referenceNumber ? `/${contextCue.kind === 'client' ? 'c' : 'l'}${contextCue.referenceNumber}` : contextCue.query
      const start = currentBody.toLowerCase().lastIndexOf(query.toLowerCase())
      if (start >= 0) {
        const nextBody = `${currentBody.slice(0, start)}${contextCandidateInsertText(candidate)}${currentBody.slice(start + query.length)}`
        // Changed: the text goes in as text, so a name with "<" or "&" cannot become markup (the old code set innerHTML).
        note.current?.setText(nextBody)
      }
    }
    setContextMatches([])
  }

  /** Accepts a lead for the `Lead:` cue (web patch 680): the cue becomes "L012 Ann Example", and the lead owns the entry. */
  function acceptLead(lead: WorkstreamTagLead): void {
    onContextLeadSelected?.({ leadId: lead.id, lcid: lead.lcid, displayName: lead.displayName })
    if (contextCue) {
      const currentBody = bodyRef.current
      const words = [lead.lcid, lead.displayName].filter(Boolean).join(' ')
      const start = currentBody.toLowerCase().lastIndexOf(contextCue.query.toLowerCase())
      if (start >= 0) note.current?.setText(`${currentBody.slice(0, start)}${words}${currentBody.slice(start + contextCue.query.length)}`)
      // The cue now reads the lead's words; its list stays closed for them.
      setLeadCueDismissed(`${contextCue.prefix}|${start >= 0 ? words : contextCue.query}`)
    }
    setLeadHighlightedIndex(0)
  }

  // Web patch 697: the parent may press Send itself (always the latest `submit`, which reads this draw's note).
  if (submitRef) submitRef.current = submit

  /** Sends the draft; the editor clears only after the parent's save succeeded. */
  async function submit(): Promise<void> {
    if (!body.trim() || disabled || !canSubmit || submitting) return
    if (note.current && !note.current.readyToSave()) return
    const draft: WorkStreamRTEDraftState = { body, html: note.current?.html().trim() ?? body, contextCue, contextMatchCount: contextMatches.length, assigneeUserIds: assigneeIds, activityAt: workAt }
    setSubmitting(true)
    try {
      await onSubmit?.(draft)
      setBody('')
      bodyRef.current = ''
      setContextCue(null)
      setContextMatches([])
      setWorkAt(initialActivityAt)
      suppressedAutoTriggerRef.current = null
      note.current?.clear()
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
  function handleNote({ body: nextBody, html }: NoteValue, typed: boolean): void {
    if (!typed) return setEditorBody(nextBody, html)
    if (nextBody.trim().toLowerCase() === '/help') {
      note.current?.clear()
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
    setEditorBody(nextBody, html)
  }

  /** The suggestions' keys; true when one was used. */
  function handleKey(event: ReactKeyboardEvent<HTMLDivElement>): boolean {
    if (shownLeadMatches.length) {
      const lead = shownLeadMatches[leadHighlightedIndex]
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') setLeadHighlightedIndex((current) => event.key === 'ArrowDown' ? Math.min(current + 1, shownLeadMatches.length - 1) : Math.max(current - 1, 0))
      else if ((event.key === 'Tab' || event.key === 'Enter') && !event.ctrlKey && !event.metaKey && lead) acceptLead(lead)
      else if (event.key === 'Escape' && contextCue) setLeadCueDismissed(`${contextCue.prefix}|${contextCue.query}`)
      else return false
      event.preventDefault()
      return true
    }
    if (!contextMatches.length) return false
    const pick = contextMatches[contextHighlightedIndex]
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') setContextHighlightedIndex((current) => event.key === 'ArrowDown' ? Math.min(current + 1, contextMatches.length - 1) : Math.max(current - 1, 0))
    else if ((event.key === 'Tab' || event.key === 'Enter') && !event.ctrlKey && !event.metaKey && pick) acceptContact(pick)
    else if (event.key === 'Escape') setContextMatches([])
    else return false
    event.preventDefault()
    return true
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
        onAcceptLead={(lead) => onContextLeadSelected?.({ leadId: lead.id, lcid: lead.lcid, displayName: lead.displayName })}
        onAssigneeIdsChange={setAssigneeIds}
        onSelectClientState={onClientStateChange}
        onSelectMatter={(matter) => onMatterChange?.(matter)}
        onToggleActivityType={toggleActivityType}
        selectedMatterNumber={selectedMatterNumber}
        showActivityTypes={showActivityTypes}
        showAssigneeMenu={showAssigneeMenu}
        showContextControls={showContextControls}
        showMatterMenu={showMatterMenu}
        withoutInternal={withoutInternal}
      />
      {/* Shared rich-text editor: formatting, context suggestions, and send behavior live together. */}
      <div className={LAYOUT_STYLES.editorRow}>
        <div className={LAYOUT_STYLES.editorColumn}>
          {/* The shared note editor; the date of the work (web patch 594) ends its formatting row */}
          <RichNoteEditor
            ariaLabel={editorAriaLabel}
            autoFocus={autoFocus}
            contacts={contextCandidates}
            dataKrElement={editorDataKrElement}
            disabled={disabled}
            guardNewContact={!onNewContactDirtyChange}
            handle={note}
            initialBody={initialBody}
            initialHtml={initialHtml}
            matters={matterOptions}
            newContactSlot={newContactSlot}
            placeholder={placeholder}
            tagClientId={tagClientId}
            toolbarEnd={
              // The date of the work (stage D5): at the right end of the formatting row; its pop-up hangs from it, over the note.
              <KRDateTimePicker
                align="right"
                allowNow={!initialActivityAt}
                aria-label="When the work was done"
                className={LAYOUT_STYLES.workDate}
                disabled={disabled}
                locked={workDateLocked}
                lockedTitle="KR Homebase wrote this entry itself (a document or email it sent), so its date cannot change."
                markerElement="workstream-work-date"
                noFuture
                popupLabel="Date and time the work was done"
                popupMarkerElement="workstream-work-date-editor"
                timeMarkerElement="workstream-work-time"
                value={workAt}
                onChange={setWorkAt}
              />
            }
            onChange={handleNote}
            onKey={handleKey}
            onNewContactDirtyChange={onNewContactDirtyChange}
            onSubmit={() => void submit()}
            onTagged={takeTagged}
          >
          {/* Context cue line: what the parser recognized and whether a match is ready */}
          {contextCue ? <div className={`${LAYOUT_STYLES.contextCue} ${STYLES.contextCue}`} data-kr-element="communications-context-cue" role="status"><strong className={STYLES.contextCueStrong}>{contextCue.label} reference recognized:</strong>{' '}<code className={STYLES.contextTag}>{contextCue.prefix} {contextCue.query}</code>{' '}{contextCue.kind === 'lead' ? (shownLeadMatches.length ? 'Lead ready. Press Tab or Enter to use it.' : leadButtonLabel ? `Saving to ${leadButtonLabel.replace(/^Lead:/, 'Lead ')}.` : cueLeads.length ? 'No lead matches yet; keep typing.' : 'Reading the leads...') : contextLookupLoading ? 'Looking up matching records...' : contextMatches.length ? 'Match ready. Press Tab or Enter to use it.' : 'No match found yet; keep typing to continue.'}</div> : null}
          {/* Context suggestions: up to five contacts for the cue */}
          {contextMatches.length ? <div className={`${LAYOUT_STYLES.contextSuggestions} ${STYLES.contextSuggestions}`} data-kr-element="communications-context-suggestions" role="listbox" aria-label="Communication context suggestions">{contextMatches.map((candidate, index) => <button aria-selected={index === contextHighlightedIndex} className={`${LAYOUT_STYLES.suggestionLine} ${STYLES.contextSuggestion}`} data-kr-element="communications-context-suggestion" key={candidate.id} onMouseDown={(event) => event.preventDefault()} onClick={() => acceptContact(candidate)} role="option" type="button"><span className={STYLES.contextSuggestionPrimary}>{contextCandidateLabel(candidate)}</span><span className={STYLES.contextSuggestionMeta}>| {candidate.typeLabel} - ({candidate.icid ?? candidate.ecid ?? candidate.id})</span></button>)}</div> : null}
          {/* Lead suggestions for the `Lead:` cue (web patch 680): the lead chosen owns the entry */}
          {shownLeadMatches.length ? <div className={`${LAYOUT_STYLES.contextSuggestions} ${STYLES.contextSuggestions}`} data-kr-element="communications-lead-suggestions" role="listbox" aria-label="Lead suggestions">{shownLeadMatches.map((lead, index) => <button aria-selected={index === leadHighlightedIndex} className={`${LAYOUT_STYLES.suggestionLine} ${STYLES.contextSuggestion}`} data-kr-element="communications-lead-suggestion" key={lead.id} onMouseDown={(event) => event.preventDefault()} onClick={() => acceptLead(lead)} role="option" type="button"><span className={STYLES.contextSuggestionPrimary}>{[lead.lcid, lead.displayName].filter(Boolean).join(' ')}</span><span className={STYLES.contextSuggestionMeta}>| Lead{lead.email ? ` - ${lead.email}` : ''}</span></button>)}</div> : null}
          </RichNoteEditor>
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
