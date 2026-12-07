'use client'
// file: apps/web/features/communications/components/WorkstreamEditor.client.tsx
/**
 * The note editor of the client WorkStream ledger (plan 10, stage 4): the title, the shared rich-text editor
 * (`WorkStreamRTE`), and Cancel / Save (the next steps field was removed in web patch 598). The add dialog and the full-view edit use it. Ported from
 * `WorkstreamEditor` in the old `hb-components/KR-WorkStream/WorkstreamSummaryCard.client.tsx`.
 *
 * Unchanged: the shared editor is the only note surface (the old legacy toolbar stayed commented out and is not
 * ported); a natural-language cue in the note picks the activity type unless the person chose one; the next steps are
 * typed one per line; Save hands the plain text, the steps and the HTML to the parent, and a failed save keeps the
 * draft and shows the reason.
 *
 * Changes:
 *  - It is always drawn in the dark Communication Colors (the old light variant only wrapped the same dark editor).
 *  - The assignee is a plain choice of staff users (`assigneeOptions`), shown when the parent passes `onAssigneeChange`;
 *    the old editor's task multi-assignee menu was never saved by the API.
 *  - The old line "Rich text and links are saved ... after server-side sanitization" is dropped (save is the proof).
 *  - Density Contract: labels beside their fields, 24px controls, 3px gaps; Save shows `RainbowBusySpinner`.
 *  - Nov 18, 2026 (FB-0016, FB-0017, web patch 570): the edit behaves as the composer does. "Log as one or more" keeps
 *    every type chosen (it kept one), and while Task is chosen the composer's "Assignees" menu picks the task's
 *    people (several); the plain one-person Assignee list is gone. `onSave` receives the chosen assignees.
 *  - Nov 24, 2026 (web patch 592): `onDirtyChange` says whether the note, its formatting, the next steps or the task's
 *    people differ from where the editor started, so the dialog can ask before throwing them away.
 *  - Nov 25, 2026 (web patch 593): the tags (`@@`, `##`, `!!`, `$$`) found nothing here ("No clients match"), because
 *    the editor never handed the browser's contact list to `WorkStreamRTE`. The dialog now passes `contacts` and the
 *    entry's client (`tagClientId`, so its matters list first). The context is fixed (`contextLocked`): a tag here
 *    is a link in the note and never changes the entry's client or matter.
 *  - Nov 25, 2026 (web patch 594): the date of the work. The shared editor's "When" chip starts at `activityAt` (the
 *    entry's time; Now when adding); a changed time makes the editor dirty and is handed to `onSave`.
 *  - Nov 25, 2026 (web patch 595): `workDateLocked` shows the date of an entry KR Homebase wrote itself without the
 *    picker (the API refuses a new date for it, API patch 62).
 *  - Nov 30, 2026 (web patch 598, the requester: "change the 'next things to do' to 'Comments'"): the "Next things to
 *    do" field is gone; replies are comments, added in the full view (`WorkstreamComments`). `nextSteps` are handed to
 *    `onSave` unchanged, so the steps of an older entry are kept.
 *  - Dec 2, 2026 (web patch 630, the requester): while Task is chosen and the entry has no task yet (`offerTasks`), its new
 *    tasks are written in rows under the editor (`WorkstreamTaskStrip`) and handed to `onSave`. The Assignees menu is gone;
 *    an entry's own tasks are changed on their line (`EntryTasks`).
 *  - Dec 2, 2026 (web patch 635, the requester): `++` may open New contact (a pop-out here). While its form holds work,
 *    this editor counts as changed, and Save waits.
 */

import type { WorkstreamTaskInput } from '@krhomebase/contracts'
import { useEffect, useRef, useState } from 'react'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import type { KRContactRecord } from '@/features/contacts/types'
import { newTaskInputs, newTaskRow, type NewTaskRow } from '@/features/tasks/entryTasks'
import { detectCommunicationActivityTypeTrigger } from '../communicationActivityTypeTriggers'
import type { WorkstreamCommunicationActivityType } from '../communicationTypes'
import WorkstreamTaskStrip from './WorkstreamTaskStrip.client'
import WorkStreamRTE, { type WorkStreamRTEDraftState } from './WorkStreamRTE.client'

export interface WorkstreamEditorAssigneeOption {
  id: string
  label: string
}

export interface WorkstreamEditorProps {
  /** The saved note as plain text, and as HTML when it was written in the editor. */
  note: string
  noteHtml?: string | null
  /** Next steps saved before web patch 598; passed to `onSave` unchanged (no field edits them now). */
  nextSteps: readonly string[]
  /** Title field; left out, no title field is drawn. */
  title?: string
  onTitleChange?: (title: string) => void
  /** The entry's types; with `onActivityTypesChange` the "Log as one or more" buttons are shown. */
  activityTypes?: readonly WorkstreamCommunicationActivityType[]
  onActivityTypesChange?: (activityTypes: WorkstreamCommunicationActivityType[]) => void
  /** Called when the note's words imply a type (the add dialog follows it until the person picks one). */
  onActivityTypeDetected?: (activityType: WorkstreamCommunicationActivityType) => void
  /** Staff users for the new tasks' people. */
  assigneeOptions?: readonly WorkstreamEditorAssigneeOption[]
  /** Who a new task is for at first. */
  defaultAssigneeIds?: readonly string[]
  /** New tasks may be written with this save: the entry has none yet. */
  offerTasks?: boolean
  onCancel: () => void
  /** Saves; a rejection keeps the draft and shows its message. `tasks` are the new tasks; `activityAt` the "When" chip's (null: Now). */
  onSave: (note: string, nextSteps: string[], noteHtml?: string, tasks?: WorkstreamTaskInput[], activityAt?: string | null) => void | Promise<void>
  /** When the work was done (the entry's time); left out, Now (web patch 594). */
  activityAt?: string | null
  /** The entry's date cannot change: KR Homebase wrote it (a document or email it sent; web patch 595). */
  workDateLocked?: boolean
  saveLabel?: string
  /** The prompt shown while the note is empty (web patch 571: the composer's, also when adding). */
  placeholder?: string
  /** The editor's `data-kr-element`, so the add and edit editors can be told apart. */
  dataKrElement?: string
  /** Something outside the note differs (the title, the types), so it may be saved (web patch 631). */
  otherChanges?: boolean
  /** The cursor goes into the note at once (Edit note, web patch 631). */
  focusNote?: boolean
  /** Told when the editor starts or stops holding changes (web patch 592). */
  onDirtyChange?: (dirty: boolean) => void
  /** The note as it is now, as plain text, and the chosen time (null: Now); for the billing note (web patch 615). */
  onNoteChange?: (note: { text: string; activityAt: string | null; html: string }) => void
  /** The browser's contact list, for the tags (web patch 593). Pass a stable list (the data store's), never a fresh `[]`. */
  contacts?: readonly KRContactRecord[]
  /** The entry's client (a contact's `clientId`), so the matter tag lists its matters first. */
  tagClientId?: string | null
}

/** Color, type, border, and general-esthetic utilities (Communication Colors). */
const STYLES = {
  shell: 'text-(color:--kr-theme-communication-text)',
  label: 'text-[11px] font-[700] text-(color:--kr-theme-communication-text-muted)',
  input:
    'min-h-[24px] px-[6px] py-[2px] rounded-[3px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface-raised) text-[12px] text-(color:--kr-theme-communication-text) outline-none focus:border-(--kr-theme-communication-accent-strong)',
  error: 'm-0 text-[11px] font-[700] text-(color:--kr-theme-danger)',
  action:
    'min-h-[24px] px-[8px] py-[2px] cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-[11px] font-[800] text-(color:--kr-theme-communication-text-muted) hover:border-(--kr-theme-communication-accent-strong) hover:text-(color:--kr-theme-communication-text) disabled:cursor-not-allowed disabled:opacity-50',
  saveAction:
    'min-h-[24px] px-[10px] py-[2px] cursor-pointer rounded-[3px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[11px] font-[800] text-white disabled:cursor-wait disabled:opacity-70',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  shell: 'gap-[4px] grid',
  // A label beside its field (Density Contract: save height before width).
  fieldRow: 'gap-x-[3px] grid grid-cols-[84px_minmax(0,1fr)] items-center max-[767px]:grid-cols-1',
  actions: 'mt-[2px] gap-[6px] flex flex-wrap items-center justify-end',
  action: 'gap-[4px] inline-flex items-center',
} as const

const NOBODY: readonly string[] = []
const NO_STAFF: readonly WorkstreamEditorAssigneeOption[] = []

/** Edits one WorkStream note: title, rich text, and (while Task is chosen) its new tasks. */
export default function WorkstreamEditor({
  activityAt = null,
  workDateLocked = false,
  activityTypes,
  assigneeOptions = NO_STAFF,
  defaultAssigneeIds = NOBODY,
  focusNote = false,
  contacts,
  dataKrElement = 'workstream-rich-text-editor',
  nextSteps,
  note,
  noteHtml,
  offerTasks = false,
  onActivityTypesChange,
  onActivityTypeDetected,
  onCancel,
  onDirtyChange,
  onNoteChange,
  onSave,
  onTitleChange,
  otherChanges = false,
  placeholder,
  saveLabel = 'Save note',
  tagClientId = null,
  title,
}: WorkstreamEditorProps) {
  const [draftNote, setDraftNote] = useState(note)
  const [draftHtml, setDraftHtml] = useState(noteHtml ?? '')
  const [taskRows, setTaskRows] = useState<NewTaskRow[]>(() => [newTaskRow({ assigneeUserIds: [...defaultAssigneeIds] })])
  const [draftActivityAt, setDraftActivityAt] = useState<string | null>(activityAt)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [newContactDirty, setNewContactDirty] = useState(false)
  const showTypes = Boolean(activityTypes && onActivityTypesChange)
  // The editor's first report is where it started: the HTML as the browser drew it, not as it was stored.
  const startHtmlRef = useRef<string | null>(null)
  const writesTasks = offerTasks && showTypes && Boolean(activityTypes?.includes('Tasks'))
  // The note is compared as it is drawn: what is typed and taken away again is no change.
  const dirty = draftActivityAt !== activityAt
    || (startHtmlRef.current !== null && draftHtml !== startHtmlRef.current)
    || (writesTasks && (taskRows.length > 1 || taskRows.some((row) => row.title.trim() || row.dueDate || row.priority !== 'normal')))
  const changed = dirty || otherChanges
  const onDirtyChangeRef = useRef(onDirtyChange)
  onDirtyChangeRef.current = onDirtyChange
  useEffect(() => { onDirtyChangeRef.current?.(dirty || newContactDirty) }, [dirty, newContactDirty])

  async function save(): Promise<void> {
    if (newContactDirty) {
      setSaveError('Finish or cancel the new contact first.')
      return
    }
    setSaving(true)
    setSaveError('')
    try {
      await onSave(draftNote.trim(), [...nextSteps], draftHtml.trim() || undefined, writesTasks ? newTaskInputs(taskRows) : undefined, draftActivityAt)
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'The WorkStream entry was not saved.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={`${LAYOUT_STYLES.shell} ${STYLES.shell}`} data-kr-element={dataKrElement}>
      {title !== undefined ? (
        <label className={LAYOUT_STYLES.fieldRow} data-kr-element="workstream-editor-title-row">
          <span className={STYLES.label}>Title</span>
          <input aria-label="WorkStream activity title" className={STYLES.input} disabled={saving} placeholder="Short activity title (the note's first line when left empty)" value={title} onChange={(event) => onTitleChange?.(event.target.value)} />
        </label>
      ) : null}
      {/* The shared WorkStream editor: the same surface, and type buttons as the Workstream composer. */}
      <WorkStreamRTE
        activityTypes={activityTypes?.length ? activityTypes : ['Notes']}
        autoFocus={focusNote}
        assigneeOptions={assigneeOptions}
        clientState="Client"
        contextCandidates={contacts}
        contextLocked
        disabled={saving}
        editorAriaLabel="WorkStream rich text note"
        editorDataKrElement="communications-composer-input-workstream-editor"
        initialActivityAt={activityAt}
        workDateLocked={workDateLocked}
        initialBody={note}
        initialHtml={noteHtml ?? undefined}
        onActivityTypesChange={(types) => onActivityTypesChange?.(types)}
        onClientStateChange={() => undefined}
        onNewContactDirtyChange={setNewContactDirty}
        placeholder={placeholder}
        onDraftChange={(draft: WorkStreamRTEDraftState) => {
          setDraftNote(draft.body)
          if (startHtmlRef.current === null) startHtmlRef.current = draft.html
          setDraftHtml(draft.html)
          setDraftActivityAt(draft.activityAt)
          onNoteChange?.({ text: draft.body, activityAt: draft.activityAt, html: draft.html })
          const trigger = detectCommunicationActivityTypeTrigger(draft.body)
          if (trigger) onActivityTypeDetected?.(trigger.activityType)
        }}
        showActivityTypes={showTypes}
        showAssigneeMenu={false}
        showContextControls={false}
        showMatterMenu={false}
        showSendButton={false}
        tagClientId={tagClientId}
      />
      {/* The new tasks, a thin row each */}
      {writesTasks ? <WorkstreamTaskStrip assigneeOptions={assigneeOptions} defaultAssigneeIds={defaultAssigneeIds} disabled={saving} rows={taskRows} onChange={setTaskRows} /> : null}
      {saveError ? (
        <p className={STYLES.error} role="alert">
          {saveError}
        </p>
      ) : null}
      <div className={LAYOUT_STYLES.actions}>
        <button className={STYLES.action} disabled={saving} type="button" onClick={onCancel}>
          Cancel
        </button>
        {/* Off until something differs, then Signal Orange (Unsaved Changes Standard) */}
        <button className={`${LAYOUT_STYLES.action} ${changed ? STYLES.saveAction : STYLES.action}`} data-kr-element="workstream-editor-save" disabled={saving || !changed} title={changed ? undefined : 'Nothing has changed'} type="button" onClick={() => void save()}>
          {saving ? <RainbowBusySpinner ariaLabel="Saving the WorkStream entry" busy size={12} /> : null}
          {saving ? 'Saving...' : saveLabel}
        </button>
      </div>
    </div>
  )
}
