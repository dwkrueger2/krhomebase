'use client'
// file: apps/web/features/communications/components/WorkstreamEntryDialog.client.tsx
/**
 * One WorkStream entry's dialog (`data-kr-id="workstream-summary-edit-dialog"`): its full view, its edit, and, since web
 * patch 571, adding a new entry. Split out of `WorkstreamSummaryCard.client.tsx` (the requester, Nov 18, 2026), so the
 * client tab's + AddActivity, a row's double-click, the card's buttons and a followed WSID (`KRCodeLink`, through
 * `WorkstreamEntryLoader`) all open the same dialog. It replaces the separate Add activity dialog.
 *
 * Kept from the card's full view: dark Communication Colors, drawn into `document.body` with `data-kr-theme-scope`;
 * Escape or a press on the backdrop (not while editing) closes; Reassign (`WorkstreamReassignDialog`, D16); Delete
 * entry for a super admin, asked first in `U6ConfirmationDialog`; Edit note with the composer's type buttons and, while
 * Task is chosen, its Assignees menu.
 *
 * Changed in web patch 571:
 *  - The top line that named the types and the mode ("Note · Task · full view") is gone; the line under the title
 *    keeps the types, as colored chips, and its "Client 090" follows the code (closes the dialog, opens the client).
 *  - Adding: the client comes from the screen (the tab's client), the matter is chosen here (the client's .0 first),
 *    and the editor shows the composer's prompt. It starts as a Note; the first type picked (a button, or one the
 *    note's words imply) replaces it, and later picks add types. Slash commands (`/pc`, `/t`, `/sub:`) add a type and
 *    set the title as they did. The old Add dialog's Assignee list is
 *    not kept: the API assigns the person saving, and a Task takes its people from the Assignees menu.
 *  - The dialog carries `panelColors` (`Communications.module.css`), so the type buttons and chips have their colors.
 *
 * Changed Nov 24, 2026 (web patch 592, the requester; the Unsaved Changes Standard): while adding or editing, a change
 * (the note, its formatting, the title, the types, the matter, the next steps or the task's people) is never thrown
 * away without asking. Escape, Close and Cancel ask "Leave without saving?" (Leave, Stay) when something changed, and
 * close at once when nothing did. An Escape the editor used for itself (closing the tag list, the suggestions, the
 * link editor or the client lookup) no longer closes the dialog (`defaultPrevented`). The change is reported to the
 * page (`useReportUnsavedChanges`), so Log out asks too, and a code followed from the context line no longer closes a
 * changed dialog (the record opens behind it).
 *
 * Changed Nov 25, 2026 (web patch 593): the editor gets the contact list and the entry's client, so the tags list
 * clients, matters, people and businesses here as they do in the composer (they found nothing before).
 *
 * Changed Nov 25, 2026 (web patch 594, the requester; item C1 of the WorkStream usability review): the date of the
 * work. The editor's "When" chip starts at Now when adding and at the entry's time when editing; a chosen time is
 * saved as `activityAt` (an edit sends it only when it changed), and a changed time counts as a change (patch 592).
 *
 * Changed Nov 25, 2026 (web patch 595, API patch 62, the requester): an entry KR Homebase wrote itself (a billing
 * document or a WorkStream email it sent; contracts `workstreamDateLocked`) shows its date with a padlock in Edit
 * note, without the picker. The API refuses a new date for it (`WORKSTREAM_DATE_LOCKED`).
 *
 * Changed Nov 30, 2026 (web patch 596, the requester: "replace the Expanded presentation with a dialog like view that
 * the user can click an edit pencil icon and then it goes straight to the edit without a pop-up dialog"):
 * - `inline`: the same full view and editor drawn in place, inside an expanded row of the client WorkStream tab
 *   (`WorkstreamActivityCards`), with no backdrop and no pop-up. Its Close folds the row (asking first when changed);
 *   Escape is left to the editor, since nothing floats over the page.
 * - A pencil beside the title goes straight to the editor (both forms).
 * - `onDirtyChange` tells the parent while a change is unsaved, so folding the row from outside (its chevron, Single
 *   Line, a filter) can ask "Leave without saving?" first.
 * The pop-up form stays for + AddActivity and for a followed WSID (`WorkstreamEntryLoader`).
 *
 * Changed Nov 30, 2026 (web patch 597, the requester):
 * - The matter is named once: the context line carries its title ("Matter 090.0 Client General Matters"), and the
 *   matter box under it is gone from the full view.
 * - A note's client and matter chips get their descriptive tip from the contact list when drawn ("Open Client 090
 *   Best In Class · Matter 090.0 · ..."; `retitleWorkstreamTagChips`), also in notes saved before web patch 596.
 *
 * Changed Nov 30, 2026 (web patch 598, API patch 63, the requester: "make the reply to be a comment. And change the
 * 'next things to do' to 'Comments'"):
 * - The full view's "Next things to do" is now Comments (`WorkstreamComments`): the replies, oldest first, and the box
 *   that adds one. Next steps saved before stay readable above them ("Next steps", only when an entry has some); the
 *   editor no longer edits them, and a save keeps them as they are.
 * - `focusComment` (Reply) opens the full view with the cursor in the comment box.
 * - `onCommentsChange` hands the parent the entry with its new `commentCount`, so the rows and the feed show it.
 * - Web patch 615 (Dec 2, 2026, the requester): **Billing note** in the header, while `billingNoteClientId` is given (the
 *   client's WorkStream tab), opens the AI billing note in a pop-out (`BillingNotePopOut`), from the saved note or the one
 *   being written. It is offered only where there is a note to bill from (`billingNoteOffer`).
 * - A typed comment not yet added (or, since web patch 599, a comment being changed) is unsaved work: Close asks
 *   "Leave without saving?" as an edit does.
 *
 * Changed Dec 7, 2026 (web patch 680, Leads stage E, the requester): with `entryContextClientId` (the client's WorkStream
 * tab), Entry Context (`CommunicationAttributionPanel`) shows under the editor while adding or editing: the client, the
 * matter chosen and what the note tags, with Copy and Insert. It reads the note's HTML only when its chips change.
 */

import { cleanNoteHtml, workstreamDateLocked, type Matter, type WorkstreamActivity, type WorkstreamSubgroup, type WorkstreamTaskInput } from '@krhomebase/contracts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { useWorkspaceLeaveGuard } from '@/components/shell/workspaceLeave.client'
import { useUnloadWarning } from '@/components/shell/useUnloadWarning.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { billingNoteOffer } from '@/features/billing-note/billingNoteText'
import BillingNotePopOut from '@/features/billing-note/components/BillingNotePopOut.client'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import type { KRContactRecord } from '@/features/contacts/types'
import EntryTasks from '@/features/tasks/components/EntryTasks.client'
import { useFollowNoteTag } from '../workstreamFollow.client'
import { linkCodesInNoteHtml, retitleWorkstreamTagChips, WORKSTREAM_TAG_CHIP_STYLES } from '../workstreamTags'
import { workstreamNoteChipKey } from '../workstreamEntryContext'
import { communicationDateLabel, parseWorkstreamSlashCommands } from '../communicationTypes'
import { activityTypesOf, ledgerRowFromActivity, titleFromNote } from '../workstreamLedgerRows'
// Read, not only imported: a CSS module imported for its side effect is left out of the production build (web patch 554).
import CommunicationAttributionPanel from './CommunicationAttributionPanel.client'
import communicationColors from './Communications.module.css'
import WorkstreamComments from './WorkstreamComments.client'
import WorkstreamContextLine from './WorkstreamContextLine.client'
import WorkstreamEditor, { type WorkstreamEditorAssigneeOption } from './WorkstreamEditor.client'
import WorkstreamReassignDialog from './WorkstreamReassignDialog.client'

/** The composer's prompt, shown while the note is empty. */
export const WORKSTREAM_NOTE_PROMPT = 'Type the note; /pc, /email, /n, /t, /sub: and Client: work here...'

/** The fields an edit saves. */
export interface WorkstreamSummaryUpdate {
  /** Every type chosen, the main one first (FB-0016). */
  subgroups: WorkstreamSubgroup[]
  title: string
  note: string
  /** HTML from the editor; null turns the note back to plain text. */
  noteHtml: string | null
  nextSteps: string[]
  /** New tasks, only while Task is one of the types and the entry has none yet (web patch 630). */
  tasks?: WorkstreamTaskInput[]
  /** When the work was done (ISO), sent only when the person changed it (web patch 594). */
  activityAt?: string
}

/** What adding saves (the client is the parent's). */
export interface WorkstreamEntryCreateInput {
  subgroups: WorkstreamSubgroup[]
  title: string
  note: string
  noteHtml?: string
  nextSteps: string[]
  /** One of the client's matters; null for the client's .0 (the API's choice, D12). */
  matterId: string | null
  /** The new tasks, only while Task is chosen (web patch 630). */
  tasks?: WorkstreamTaskInput[]
  /** When the work was done (ISO); left out, the time of the save (web patch 594). */
  activityAt?: string
}

export interface WorkstreamEntryDialogProps {
  /** The entry; null to add one. */
  activity: WorkstreamActivity | null
  /** The client's number, for an older entry without a matter. */
  clientNumber?: string | null
  /** Opens in Edit (the card's Edit note). Adding always edits. */
  startEditing?: boolean
  assigneeOptions: readonly WorkstreamEditorAssigneeOption[]
  /** Shows Delete entry (super admin). */
  canDelete: boolean
  /** Contacts for the Reassign client search. */
  contacts: readonly KRContactRecord[]
  /** The signed-in person: who a new task is for at first. */
  viewerUserId?: string | null
  /** Adding: the client's matters, `.0` first, and the one chosen at first. */
  matters?: readonly Matter[]
  defaultMatterId?: string | null
  onClose: () => void
  /** Saves an edit; rejects with a plain sentence (the editor shows it). */
  onUpdate?: (wsid: string, update: WorkstreamSummaryUpdate) => Promise<void>
  /** Saves a new entry; rejects with a plain sentence. */
  onCreate?: (input: WorkstreamEntryCreateInput) => Promise<void>
  /** Deletes the entry; rejects with a plain sentence. */
  onDelete?: (wsid: string) => Promise<void>
  /** The entry after a reassign (it may now belong to another client). */
  onReassigned?: (activity: WorkstreamActivity) => void
  /** Drawn in place (an expanded row) instead of as a pop-up (web patch 596). */
  inline?: boolean
  /** Told while an add or an edit holds an unsaved change (web patch 596), or a typed comment is not added (598). */
  onDirtyChange?: (dirty: boolean) => void
  /** The client the AI billing note is for (web patch 615); left out, no Billing note button. */
  billingNoteClientId?: string | null
  /** False where something else closes it (the record panel has its own Close, web patch 625). */
  showClose?: boolean
  /** Told when an edit ends, saved or not (web patch 627: the task card goes back to its brief box). */
  onEditingEnd?: () => void
  /** Opens with the cursor in the comment box (Reply, web patch 598). */
  focusComment?: boolean
  /** The entry with its new `commentCount`, after a comment is added (web patch 598). */
  onCommentsChange?: (activity: WorkstreamActivity) => void
  /**
   * The client whose Entry Context shows under the editor while adding or editing (web patch 680, Leads stage E): the
   * client, the matter and what the note tags, to copy or insert. Left out, none.
   */
  entryContextClientId?: string | null
}

/** Color, type, border, and general-esthetic utilities (Communication Colors). */
const STYLES = {
  backdrop: 'bg-[rgba(15,30,48,0.48)]',
  dialog: 'rounded-[4px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface-elevated) text-(color:--kr-theme-communication-text) shadow-[0_12px_36px_rgba(0,0,0,0.45)]',
  rule: 'border-(--kr-theme-communication-line)',
  eyebrow: 'm-0 text-[10px] font-[900] uppercase tracking-[0.07em] text-(color:--kr-theme-communication-text-muted)',
  title: 'm-0 text-[14px] font-[800] leading-[1.2] text-(color:--kr-theme-communication-text)',
  helper: 'm-0 text-[11px] text-(color:--kr-theme-communication-text-muted)',
  entryContext: 'rounded-[3px] overflow-hidden',
  note: 'm-0 border-l-[3px] border-l-(--kr-theme-teal) text-[12px] leading-[1.4] whitespace-pre-line [overflow-wrap:anywhere] [&_a]:text-(color:--kr-theme-communication-accent) [&_a]:underline',
  list: 'text-[11.5px] leading-[1.3]',
  link: 'text-[11px] font-[700] text-(color:--kr-theme-communication-accent) underline-offset-2 hover:underline',
  label: 'text-[11px] font-[700] text-(color:--kr-theme-communication-text-muted)',
  input:
    'min-h-[24px] min-w-0 px-[6px] py-[2px] rounded-[3px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface-raised) text-[12px] text-(color:--kr-theme-communication-text) outline-none focus:border-(--kr-theme-communication-accent-strong)',
  error: 'm-0 text-[11px] font-[700] text-(color:--kr-theme-danger)',
  action:
    'min-h-[24px] px-[8px] py-[2px] cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-[11px] font-[800] text-(color:--kr-theme-communication-text-muted) hover:border-(--kr-theme-communication-accent-strong) hover:text-(color:--kr-theme-communication-text) disabled:cursor-not-allowed disabled:opacity-50',
  primary:
    'min-h-[24px] px-[8px] py-[2px] cursor-pointer rounded-[3px] border border-(--kr-theme-communication-accent-strong) bg-(--kr-theme-communication-accent-strong) text-[11px] font-[800] text-(color:--kr-theme-communication-surface-elevated) hover:bg-(--kr-theme-communication-accent)',
  close: 'cursor-pointer rounded-[3px] border border-(--kr-theme-communication-accent-strong) bg-(--kr-theme-communication-accent-strong) text-(color:--kr-theme-communication-surface-elevated) hover:bg-(--kr-theme-communication-accent)',
  danger:
    'min-h-[24px] px-[8px] py-[2px] cursor-pointer rounded-[3px] border border-(--kr-theme-danger) bg-transparent text-[11px] font-[800] text-(color:--kr-theme-danger) hover:bg-(--kr-theme-danger) hover:text-(color:--kr-theme-text-inverse)',
  // Web patch 596: the in-place form inside an expanded row, and the pencil that goes straight to the editor.
  inline: 'border-t border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface-elevated) text-(color:--kr-theme-communication-text)',
  pencil:
    'cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-(color:--kr-theme-communication-text-muted) hover:border-(--kr-theme-communication-accent-strong) hover:text-(color:--kr-theme-communication-accent)',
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
  backdrop: 'p-[10px] fixed inset-0 z-[1000] grid place-items-center overflow-auto',
  dialog: 'max-h-[min(820px,calc(100vh-32px))] w-[min(720px,100%)] overflow-y-auto p-[10px]',
  header: 'pb-[6px] gap-[8px] flex items-start justify-between border-b',
  body: 'pt-[6px] gap-[5px] grid',
  entryContext: 'mt-[2px]',
  contextRow: 'gap-[8px] flex items-center justify-between',
  note: 'pl-[8px]',
  list: 'm-0 pl-[16px]',
  // Adding: the matter beside its label, as the editor's rows are.
  matterRow: 'gap-x-[3px] grid grid-cols-[84px_minmax(0,1fr)] items-center max-[767px]:grid-cols-1',
  actions: 'mt-[8px] pt-[6px] gap-[6px] flex flex-wrap justify-end border-t',
  // Web patch 596: the in-place form (an expanded row) and the header's buttons.
  inline: 'px-[8px] py-[6px]',
  headerTools: 'gap-[6px] flex shrink-0 items-center',
  titleRow: 'gap-[6px] flex min-w-0 items-center',
  // The X, as bright as Edit note (web patch 631).
  close: 'size-[24px] p-0 shrink-0 inline-flex items-center justify-center',
  closeIcon: 'size-[12px]',
  pencil: 'size-[22px] p-0 shrink-0 inline-flex items-center justify-center',
  pencilIcon: 'size-[13px]',
} as const

/** Stable empty list for a note drawn outside the data store. */
const NO_CONTACTS: readonly KRContactRecord[] = []

/** A saved HTML note is drawn as cleaned HTML; a plain note as text. */
export function NoteBody({ activity, className }: { activity: WorkstreamActivity; className: string }) {
  const contacts = useOptionalDataStore()?.contacts ?? NO_CONTACTS
  const follow = useFollowNoteTag()
  const html = activity.noteHtml?.trim()
  // FB-0027: a tag chip in the note is followed (`useFollowNoteTag`); web patch 597: its tip names the client.
  if (html) return <div className={`${className} ${WORKSTREAM_TAG_CHIP_STYLES}`} dangerouslySetInnerHTML={{ __html: linkCodesInNoteHtml(retitleWorkstreamTagChips(cleanNoteHtml(html), contacts)) }} onClick={follow} onKeyDown={follow} />
  return <p className={className}>{activity.note.trim() || 'No note entered.'}</p>
}

/** "Recorded 11/13/2026 2:05 PM by Dan Krueger · changed ..." */
export function updatedLine(activity: WorkstreamActivity): string {
  const recorded = `Recorded ${communicationDateLabel(activity.createdAt)}${activity.performedByLabel ? ` by ${activity.performedByLabel}` : ''}`
  return activity.updatedAt && activity.updatedAt !== activity.createdAt ? `${recorded} · changed ${communicationDateLabel(activity.updatedAt)}` : recorded
}

/** "306.1 · Estate plan", or the matter number alone. */
export function matterLabel(activity: WorkstreamActivity, matterNumber: string): string {
  return activity.matterTitle ? `${matterNumber} · ${activity.matterTitle}` : matterNumber
}

/**
 * True while an add or an edit holds a change worth asking about before it is thrown away (web patch 592): the
 * editor's own (note, formatting, next steps, task people), the title, the types, or the new entry's matter.
 */
export function workstreamEntryChanged(state: {
  editing: boolean
  editorDirty: boolean
  title: string
  startTitle: string
  types: readonly string[]
  startTypes: readonly string[]
  matterId: string
  startMatterId: string
}): boolean {
  if (!state.editing) return false
  return state.editorDirty
    || state.title.trim() !== state.startTitle.trim()
    || state.types.join('|') !== state.startTypes.join('|')
    || state.matterId !== state.startMatterId
}

/** Draws the dialog for one entry, or for a new one. */
export default function WorkstreamEntryDialog(props: WorkstreamEntryDialogProps) {
  const { activity, assigneeOptions, billingNoteClientId = null, canDelete, clientNumber = null, contacts, defaultMatterId = null, entryContextClientId = null, focusComment = false, inline = false, matters = [], onClose, onCommentsChange, onCreate, onDelete, onDirtyChange, onEditingEnd, onReassigned, onUpdate, showClose = true, startEditing = false, viewerUserId = null } = props
  const adding = !activity
  const [editing, setEditing] = useState(adding || startEditing)
  const [title, setTitle] = useState(activity?.title ?? '')
  const [types, setTypes] = useState<WorkstreamSubgroup[]>(activity ? activityTypesOf(activity) : ['Notes'])
  const [typesChosen, setTypesChosen] = useState(!adding)
  const [matterId, setMatterId] = useState<string>(defaultMatterId ?? matters[0]?.id ?? '')
  const [problem, setProblem] = useState('')
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [reassignOpen, setReassignOpen] = useState(false)
  const [editorDirty, setEditorDirty] = useState(false)
  // A typed comment not yet added (web patch 598); only the full view shows the comment box.
  const [commentDirty, setCommentDirty] = useState(false)
  // A typed new task not yet added (web patch 630).
  const [taskDirty, setTaskDirty] = useState(false)
  // Who a new task is for at first: the entry's people, else the person here.
  const taskPeople = useMemo(() => (activity?.assigneeUserIds.length ? activity.assigneeUserIds : viewerUserId ? [viewerUserId] : []), [activity?.assigneeUserIds, viewerUserId])
  // The billing note (web patch 615): its pop-out, and the note as it is being written.
  const [billingNoteOpen, setBillingNoteOpen] = useState(false)
  const [draftHasText, setDraftHasText] = useState(Boolean(activity?.note.trim()))
  const draftNoteRef = useRef<{ text: string; activityAt: string | null }>({ text: activity?.note ?? '', activityAt: activity?.activityAt ?? null })
  // Entry Context under the editor (web patch 680): the note's HTML, kept only when its chips change, so typing does not redraw it.
  const [contextHtml, setContextHtml] = useState(activity?.noteHtml ?? '')
  const contextChipKeyRef = useRef(workstreamNoteChipKey(activity?.noteHtml ?? ''))
  // What waits for "Leave without saving?": closing the dialog, or leaving edit for the full view.
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null)
  const row = activity ? ledgerRowFromActivity(activity, clientNumber) : null
  // The entry's client as a contact's `clientId`, so the matter tag lists that client's matters first (web patch 593).
  const tagClientId = (clientNumber && contacts.find((contact) => contact.isClient && contact.clientNumber === clientNumber)?.clientId) || null
  const titleId = `workstream-entry-${activity?.wsid ?? 'new'}-title`

  // Web patch 592: a change made while adding or editing is never thrown away without asking.
  const entryChanged = workstreamEntryChanged({
    editing,
    editorDirty,
    title,
    startTitle: activity?.title ?? '',
    types,
    startTypes: activity ? activityTypesOf(activity) : ['Notes'],
    matterId: adding ? matterId : '',
    startMatterId: adding ? (defaultMatterId ?? matters[0]?.id ?? '') : '',
  })
  // The title and types, for the editor's Save (its own note, date and tasks it knows).
  const otherChanges = adding ? Boolean(title.trim()) || typesChosen : title.trim() !== activity!.title.trim() || types.join('|') !== activityTypesOf(activity!).join('|')
  const dirty = entryChanged || (!editing && (commentDirty || taskDirty))
  useReportUnsavedChanges(`workstream-entry-${activity?.wsid ?? 'new'}`, dirty)
  // Another menu item, Back, or closing the browser tab asks too (web patch 631).
  useWorkspaceLeaveGuard(dirty, (proceed) => setPendingLeave(() => proceed))
  useUnloadWarning('workstream-entry', dirty, () => [window])
  // The parent of an in-place form asks before folding it while changed (web patch 596).
  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  /** Runs `leave` at once when nothing changed, else after "Leave without saving?" is answered Leave. */
  function guardLeave(leave: () => void): void {
    if (dirty) setPendingLeave(() => leave)
    else leave()
  }

  /** Leaves edit for the full view (a new entry has none, so the dialog closes). */
  function leaveEditing(): void {
    if (adding) {
      onClose()
      return
    }
    setEditing(false)
    setEditorDirty(false)
    setTitle(activity?.title ?? '')
    if (activity) setTypes(activityTypesOf(activity))
    onEditingEnd?.()
  }

  useEffect(() => {
    // In place (web patch 596) nothing floats over the page, so Escape does not fold the row.
    if (inline) return
    function closeOnEscape(event: KeyboardEvent): void {
      // An Escape the editor used for itself (a list or the link editor) is marked handled; leave it alone.
      if (event.key !== 'Escape' || event.defaultPrevented || reassignOpen || deleteOpen || pendingLeave || billingNoteOpen) return
      if (dirty) setPendingLeave(() => onClose)
      else onClose()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [billingNoteOpen, deleteOpen, dirty, inline, onClose, pendingLeave, reassignOpen])

  /** Saves the edit, or the new entry. The editor shows a rejection and keeps the draft (next steps pass through unchanged). */
  async function save(note: string, nextSteps: string[], noteHtml?: string, tasks?: WorkstreamTaskInput[], activityAt?: string | null): Promise<void> {
    const withTask = (list: WorkstreamSubgroup[]) => (list.includes('Tasks') && tasks?.length ? { tasks } : {})
    if (activity) {
      const movedTime = activityAt && activityAt !== activity.activityAt ? { activityAt } : {}
      await onUpdate?.(activity.wsid, { subgroups: types, title: title.trim() || activity.title, note, noteHtml: noteHtml ?? null, nextSteps, ...withTask(types), ...movedTime })
      setEditing(false)
      setEditorDirty(false)
      onEditingEnd?.()
      return
    }
    // Adding: slash commands set a type and the title as before; the title falls back to the note's first line.
    const parsed = parseWorkstreamSlashCommands(note, types[0] ?? 'Notes')
    const chosen = parsed.activityCommand ? Array.from(new Set([...types, parsed.activityType])) : types
    const finalTitle = title.trim() || parsed.subject || titleFromNote(parsed.body)
    if (!finalTitle) {
      setProblem('Give the activity a title, or type a note.')
      return
    }
    setProblem('')
    await onCreate?.({ subgroups: chosen, title: finalTitle, note: parsed.body, noteHtml: parsed.body === note.trim() ? noteHtml : undefined, nextSteps, matterId: matterId || null, ...withTask(chosen), ...(activityAt ? { activityAt } : {}) })
  }

  async function confirmDelete(): Promise<void> {
    if (!activity) return
    setDeleteBusy(true)
    setDeleteError('')
    try {
      await onDelete?.(activity.wsid)
      setDeleteOpen(false)
      onClose()
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'The WorkStream entry was not deleted.')
    } finally {
      setDeleteBusy(false)
    }
  }

  const billingNote = billingNoteClientId ? billingNoteOffer(activity, editing, editing ? (draftHasText ? 'x' : '') : (activity?.note ?? '')) : 'hidden'

  const nextSteps = activity?.nextSteps.length ? (
    <ul className={`${LAYOUT_STYLES.list} ${STYLES.list}`}>
      {activity.nextSteps.map((step, index) => (
        <li key={`${index}-${step}`}>{step}</li>
      ))}
    </ul>
  ) : null

  // The pop-up needs the page's body; the in-place form does not (it also draws on the server).
  if (!inline && typeof document === 'undefined') return null
  const panel = (
          <section
            aria-labelledby={titleId}
            aria-modal={inline ? undefined : true}
            className={inline ? `${LAYOUT_STYLES.inline} ${STYLES.inline}` : `${LAYOUT_STYLES.dialog} ${STYLES.dialog} ${communicationColors.panelColors}`}
            data-kr-id={inline ? `workstream-entry-inline-${activity?.wsid ?? 'new'}` : 'workstream-summary-edit-dialog'}
            role={inline ? 'region' : 'dialog'}
          >
            {/* Header: the entry's title (or Add activity), the pencil (web patch 596) and Close. */}
            <header className={`${LAYOUT_STYLES.header} ${STYLES.rule}`}>
              <div>
                {adding ? <p className={STYLES.eyebrow}>WorkStream activity</p> : null}
                <div className={LAYOUT_STYLES.titleRow}>
                  <h2 className={STYLES.title} id={titleId}>
                    {activity ? activity.title : 'Add activity'}
                  </h2>
                </div>
              </div>
              <div className={LAYOUT_STYLES.headerTools}>
                {billingNote !== 'hidden' ? (
                  <button className={STYLES.action} data-kr-action="workstream-billing-note" disabled={billingNote === 'off'} title={billingNote === 'off' ? 'Write the note first' : 'Suggest a billing description from this note'} type="button" onClick={() => setBillingNoteOpen(true)}>
                    Billing note
                  </button>
                ) : null}
                {!editing && activity && onUpdate ? (
                  <button aria-label="Edit this entry" className={`${LAYOUT_STYLES.pencil} ${STYLES.pencil}`} data-kr-element="workstream-edit-pencil" title="Edit this entry" type="button" onClick={() => guardLeave(() => setEditing(true))}>
                    <KRHomebaseIcon className={LAYOUT_STYLES.pencilIcon} name="pencil" />
                  </button>
                ) : null}
                {showClose ? (
                  <button aria-label={inline ? 'Fold the WorkStream entry' : 'Close the WorkStream entry'} className={`${LAYOUT_STYLES.close} ${STYLES.close}`} data-kr-element="workstream-entry-close" title="Close" type="button" onClick={() => guardLeave(onClose)}>
                    <KRHomebaseIcon className={LAYOUT_STYLES.closeIcon} name="close" />
                  </button>
                ) : null}
              </div>
            </header>
            <div className={LAYOUT_STYLES.body}>
              {/* The owner, matter, types, WSID and task, with the owner and task as links. */}
              {row ? (
                <div className={LAYOUT_STYLES.contextRow}>
                  {/* A changed dialog stays open; the followed record opens behind it. In place, nothing is in the panel's way. */}
                  <WorkstreamContextLine className={STYLES.helper} row={row} tone="dark" withMatterTitle onBeforeOpen={dirty || inline ? undefined : onClose} />
                  {!editing && onReassigned ? (
                    <button className={STYLES.action} data-kr-element="workstream-reassign" type="button" onClick={() => setReassignOpen(true)}>
                      Reassign
                    </button>
                  ) : null}
                </div>
              ) : null}
              {/* Adding: the matter (the client's .0 first). */}
              {adding ? (
                <label className={LAYOUT_STYLES.matterRow} data-kr-element="workstream-add-matter-row">
                  <span className={STYLES.label}>Matter</span>
                  <select className={STYLES.input} value={matterId} onChange={(event) => setMatterId(event.target.value)}>
                    {matters.length ? null : <option value="">The client&apos;s .0 (General)</option>}
                    {matters.map((matter) => (
                      <option key={matter.id} value={matter.id}>
                        {matter.matterNumber} · {matter.title}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {editing ? (
                <>
                <WorkstreamEditor
                  key={`${activity?.wsid ?? 'new'}-${activity?.updatedAt ?? ''}`}
                  activityTypes={types}
                  assigneeOptions={assigneeOptions}
                  activityAt={activity?.activityAt ?? null}
                  workDateLocked={activity ? workstreamDateLocked(activity) : false}
                  defaultAssigneeIds={taskPeople}
                  offerTasks={!activity?.taskId}
                  contacts={contacts}
                  dataKrElement={adding ? 'workstream-add-editor' : 'workstream-edit-editor'}
                  focusNote={!adding}
                  otherChanges={otherChanges}
                  nextSteps={activity?.nextSteps ?? []}
                  note={activity?.note ?? ''}
                  noteHtml={activity?.noteHtml}
                  placeholder={WORKSTREAM_NOTE_PROMPT}
                  saveLabel={adding ? 'Save activity' : 'Save note'}
                  tagClientId={tagClientId}
                  title={title}
                  onActivityTypesChange={(next) => {
                    // While adding, the first type picked (a button, or the note's words) replaces the starting Note.
                    const added = next.filter((type) => !types.includes(type))
                    setTypes(adding && !typesChosen && added.length ? added : next)
                    setTypesChosen(true)
                  }}
                  onCancel={() => guardLeave(leaveEditing)}
                  onDirtyChange={setEditorDirty}
                  onNoteChange={(draft) => {
                    draftNoteRef.current = { text: draft.text, activityAt: draft.activityAt }
                    const chipKey = workstreamNoteChipKey(draft.html)
                    if (entryContextClientId && chipKey !== contextChipKeyRef.current) {
                      contextChipKeyRef.current = chipKey
                      setContextHtml(draft.html)
                    }
                    setDraftHasText(Boolean(draft.text.trim()))
                  }}
                  onSave={save}
                  onTitleChange={setTitle}
                />
                {/* Entry Context for the entry being written (web patch 680): copy or insert into the note */}
                {entryContextClientId ? (
                  <div className={`${LAYOUT_STYLES.entryContext} ${STYLES.entryContext}`} data-kr-element="workstream-entry-context">
                    <CommunicationAttributionPanel clientId={entryContextClientId} contacts={contacts} matterId={adding ? matterId || null : (activity?.matterId ?? null)} noteHtml={contextHtml} />
                  </div>
                ) : null}
                </>
              ) : activity && row ? (
                <>
                  {/* The matter is on the context line above (web patch 597: it was listed twice). */}
                  {/* A double-click on the text edits it, as Edit note does (web patch 632) */}
                  <div
                    data-kr-element="workstream-entry-note"
                    title={onUpdate ? 'Double-click to edit' : undefined}
                    onDoubleClick={(event) => {
                      if (!onUpdate || (event.target as Element).closest('a, button, [data-ws-tag]')) return
                      event.stopPropagation()
                      guardLeave(() => setEditing(true))
                    }}
                  >
                    <NoteBody activity={activity} className={`${LAYOUT_STYLES.note} ${STYLES.note}`} />
                  </div>
                  {/* Next steps saved before web patch 598, still shown; new entries have none. */}
                  {nextSteps ? <p className={STYLES.eyebrow}>Next steps</p> : null}
                  {nextSteps}
                  {activity.documentUrl ? (
                    <a className={STYLES.link} href={activity.documentUrl} rel="noopener noreferrer" target="_blank">
                      {activity.documentLabel || activity.documentUrl}
                    </a>
                  ) : null}
                  <p className={STYLES.helper}>{updatedLine(activity)}</p>
                  {/* The entry's tasks, on their line (web patch 630) */}
                  <EntryTasks canWrite={Boolean(onUpdate)} showAdd tasks={activity.tasks} wsid={activity.wsid} onDirtyChange={setTaskDirty} />
                  {/* The replies (web patch 598), where "Next things to do" was. */}
                  <WorkstreamComments
                    commentCount={activity.commentCount ?? 0}
                    focusOnOpen={focusComment}
                    wsid={activity.wsid}
                    onCountChange={(count) => onCommentsChange?.({ ...activity, commentCount: count })}
                    onDirtyChange={setCommentDirty}
                  />
                </>
              ) : null}
              {problem ? (
                <p className={STYLES.error} role="alert">
                  {problem}
                </p>
              ) : null}
            </div>
            {!editing && activity ? (
              <div className={`${LAYOUT_STYLES.actions} ${STYLES.rule}`}>
                {canDelete && onDelete ? (
                  <button className={STYLES.danger} data-kr-element="workstream-delete" type="button" onClick={() => setDeleteOpen(true)}>
                    Delete entry
                  </button>
                ) : null}
                {onUpdate ? (
                  <button className={STYLES.primary} data-kr-element="workstream-edit" type="button" onClick={() => guardLeave(() => setEditing(true))}>
                    Edit note
                  </button>
                ) : null}
              </div>
            ) : null}
          </section>
  )
  return (
    <>
      {inline
        ? panel
        : createPortal(
            <div
              className={`${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`}
              data-kr-theme-scope="krhomebase"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget && !editing) onClose()
              }}
            >
              {panel}
            </div>,
            document.body,
          )}
      {/* The AI billing note, floating beside the note (web patch 615) */}
      {billingNoteOpen && billingNoteClientId && billingNote !== 'hidden' ? (
        <BillingNotePopOut
          clientId={billingNoteClientId}
          matterId={activity ? (activity.matterId ?? null) : matterId || null}
          readNote={() => (editing ? draftNoteRef.current : { text: activity?.note ?? '', activityAt: activity?.activityAt ?? null })}
          types={types}
          onClose={() => setBillingNoteOpen(false)}
        />
      ) : null}
      {reassignOpen && activity ? (
        <WorkstreamReassignDialog
          contacts={contacts}
          currentLabel={`${activity.title} · ${row ? matterLabel(activity, row.matterNumber) : ''}`}
          wsid={activity.wsid}
          onCancel={() => setReassignOpen(false)}
          onReassigned={(moved) => {
            setReassignOpen(false)
            onReassigned?.(moved)
            onClose()
          }}
        />
      ) : null}
      {/* "Leave without saving?" (web patch 592), drawn after the dialog so it sits above it. */}
      {pendingLeave
        ? createPortal(
            <div data-kr-theme-scope="krhomebase">
              <U6ConfirmationDialog
                cancelLabel="Stay"
                confirmLabel="Leave"
                description={adding ? 'This new activity has not been saved. Leaving throws it away.' : !editing && commentDirty ? 'Your comment has not been saved. Leaving throws it away.' : !editing && taskDirty ? 'Your new task has not been saved. Leaving throws it away.' : 'Your changes to this entry have not been saved. Leaving throws them away.'}
                open
                title="Leave without saving?"
                onCancel={() => setPendingLeave(null)}
                onConfirm={() => {
                  const leave = pendingLeave
                  setPendingLeave(null)
                  setEditorDirty(false)
                  setCommentDirty(false)
                  setTaskDirty(false)
                  leave()
                }}
              />
            </div>,
            document.body,
          )
        : null}
      {/* The delete question is drawn into the body after the dialog, so it sits above it. */}
      {deleteOpen
        ? createPortal(
            <div data-kr-theme-scope="krhomebase">
              <U6ConfirmationDialog
                busy={deleteBusy}
                confirmLabel="Delete entry"
                description={`This permanently deletes the selected WorkStream entry and removes it from the client history.${activity?.tasks?.length ? ` Its ${activity.tasks.length === 1 ? 'task stays' : `${activity.tasks.length} tasks stay`} on the Tasks screen, but no longer in WorkStream.` : ''}`}
                error={deleteError}
                open
                title="Delete WorkStream entry?"
                onCancel={() => {
                  if (!deleteBusy) setDeleteOpen(false)
                }}
                onConfirm={() => void confirmDelete()}
              />
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
