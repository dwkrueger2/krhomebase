'use client'
// file: apps/web/features/tasks/components/TaskCreateCard.client.tsx
/**
 * New task, in the record panel (web patch 629, the requester, Dec 2, 2026; it replaces the New task dialog). The keyboard
 * starts in the title; Enter there, Ctrl+Enter anywhere, or **Create task** saves it, and the panel then shows the task.
 * Nothing is saved before that.
 *
 * `assigneeUserIds` is sent only when the person changed the ticks; left as is, the API applies the person's Task Settings
 * (assign the creator by default, D20), as the note beside Assignees says. A refusal shows the API's sentence and keeps
 * what was typed. Create task shows (Signal Orange, place kept) while the form holds anything, and leaving asks first
 * (Unsaved Changes Standard). Saves go to the live database, also under `pnpm dev`.
 *
 * Dec 6, 2026 (date and time picker plan, stage D6): the due date beside the quick dates is the family's `KRDatePicker`
 * (`components/ui/date-time`) in place of the browser's date box; the value is still `YYYY-MM-DD` or ''.
 */

import { TASK_BILLING_STATUSES, TASK_PRIORITIES, TASK_STATUSES, type Task, type WorkstreamAssignee } from '@krhomebase/contracts'
import { useEffect, useRef, useState } from 'react'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import KRDatePicker from '@/components/ui/date-time/KRDatePicker.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import RichNoteEditor, { type RichNoteEditorHandle } from '@/features/communications/components/RichNoteEditor.client'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import { L } from '@/lib/KRUtilities'
import { createTask } from '../api.client'
import { dueChoices } from '../taskGroups'
import { emptyTaskDraft, localToday, taskBillingStatusLabel, taskCreateBody, taskDraftProblem, taskPriorityLabel, taskStatusLabel, toggleAssignee, type TaskDraft } from '../taskRows'
import { useTaskStaff } from '../useTaskStaff.client'
import TaskClientPicker from './TaskClientPicker.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  label: 'text-[11px] font-[700] text-(color:--kr-theme-text-muted)',
  input:
    'px-[6px] py-[2px] min-h-[24px] w-full min-w-0 rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] leading-tight text-(color:--kr-theme-text) outline-none placeholder:text-(color:--kr-theme-text-muted) focus:border-(--kr-theme-accent) disabled:opacity-60',
  quick: 'min-h-[22px] px-[6px] py-[1px] cursor-pointer rounded-[3px] border border-(--kr-theme-line) bg-transparent text-[11px] font-[700] text-(color:--kr-theme-text) hover:border-(--kr-theme-accent)',
  quickOn: 'border-(--kr-theme-accent) text-(color:--kr-theme-accent)',
  box: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  checkLabel: 'min-w-0 cursor-pointer truncate text-[12px] leading-tight text-(color:--kr-theme-text)',
  check: 'size-[13px] shrink-0 cursor-pointer',
  note: 'text-[10.5px] leading-tight text-(color:--kr-theme-text-muted)',
  problem: 'text-[11px] font-[700] text-(color:--kr-theme-danger)',
  head: 'bg-(--kr-theme-shell-surface)',
  create: 'min-h-[24px] px-[10px] py-[2px] cursor-pointer rounded-[3px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[11px] font-[800] text-white disabled:cursor-wait disabled:opacity-70',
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
  form: 'p-[6px] gap-[4px] grid min-w-0',
  // The title and Create task stay in view while the form scrolls.
  head: 'pb-[2px] gap-[3px] sticky top-0 z-[5] grid',
  headActions: 'gap-[6px] flex min-h-[24px] items-center justify-end',
  headWords: 'm-0 min-w-0 flex-1',
  hidden: 'invisible',
  row: 'gap-x-[3px] grid grid-cols-1 items-center md:grid-cols-[84px_minmax(0,1fr)]',
  rowTop: 'gap-x-[3px] grid grid-cols-1 items-start md:grid-cols-[84px_minmax(0,1fr)]',
  labelTop: 'pt-[3px]',
  due: 'gap-[3px] flex flex-wrap items-center',
  dueDate: 'max-w-[140px]',
  people: 'gap-[2px] grid min-w-0',
  box: 'px-[4px] py-[2px] gap-x-[8px] grid max-h-[96px] grid-cols-[repeat(auto-fit,minmax(110px,1fr))] overflow-y-auto',
  person: 'gap-[3px] flex min-h-[18px] min-w-0 items-center',
  text: 'm-0',
} as const

export interface TaskCreateCardProps {
  /** The task the API made. */
  onCreated: (task: Task) => void
  /** Told while the form holds anything. */
  onDirtyChange?: (dirty: boolean) => void
  /** The client the task starts with (the Tasks tab of a client, web patch 634); it can be changed. */
  client?: { id: string; label: string } | null
  /** The staff, when the caller has them (tests). */
  initialStaff?: readonly WorkstreamAssignee[]
}

/** Draws the New task form and saves it. */
export default function TaskCreateCard({ client = null, initialStaff, onCreated, onDirtyChange }: TaskCreateCardProps) {
  const [empty] = useState<TaskDraft>(() => ({ ...emptyTaskDraft(), clientId: client?.id ?? null, clientLabel: client?.label ?? '' }))
  const [draft, setDraft] = useState<TaskDraft>(empty)
  const [peopleTouched, setPeopleTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState('')
  const { failed, staff, want } = useTaskStaff(initialStaff)
  const contacts = useOptionalDataStore()?.contacts
  // New contact, opened from the description, holds work.
  const [contactDirty, setContactDirty] = useState(false)
  const descriptionRef = useRef<RichNoteEditorHandle>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const today = localToday()
  const dirty = peopleTouched || contactDirty || JSON.stringify(draft) !== JSON.stringify(empty)
  useReportUnsavedChanges('task-new', dirty)
  useEffect(() => {
    onDirtyChange?.(dirty)
    // Told about the form, not about the parent's new function.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty])

  useEffect(want, [want])

  // After the panel is in its place and has taken the keyboard itself.
  useEffect(() => {
    const timer = window.setTimeout(() => titleRef.current?.focus(), 0)
    return () => window.clearTimeout(timer)
  }, [])

  const change = (fields: Partial<TaskDraft>): void => setDraft((current) => ({ ...current, ...fields }))

  async function create(): Promise<void> {
    if (saving || (descriptionRef.current && !descriptionRef.current.readyToSave())) return
    const wrong = taskDraftProblem(draft)
    if (wrong) {
      setProblem(wrong)
      return
    }
    setSaving(true)
    setProblem('')
    try {
      const { task } = await createTask(taskCreateBody(draft, peopleTouched))
      L(`[TASK_CREATE:123] created taskId=${task.id} assigneesSent=${peopleTouched}`)
      onDirtyChange?.(false)
      onCreated(task)
    } catch (caught) {
      L(`[TASK_CREATE:127] not created error=${caught instanceof Error ? caught.message.slice(0, 80) : 'unknown'}`)
      setProblem(caught instanceof Error && caught.message ? caught.message : 'The task was not saved.')
      setSaving(false)
    }
  }

  return (
    <div
      className={LAYOUT_STYLES.form}
      data-kr-id="task-create-card"
      onKeyDown={(event) => {
        if (event.key !== 'Enter' || event.defaultPrevented || !(event.ctrlKey || event.metaKey)) return
        event.preventDefault()
        void create()
      }}
    >
      {/* Head, always in view: the title, then Create task */}
      <div className={`${LAYOUT_STYLES.head} ${STYLES.head}`}>
        <input
          aria-label="Title"
          className={STYLES.input}
          data-kr-element="task-create-title"
          disabled={saving}
          maxLength={300}
          placeholder="What is to be done (required)"
          ref={titleRef}
          value={draft.title}
          onChange={(event) => change({ title: event.target.value })}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            void create()
          }}
        />
        <div className={LAYOUT_STYLES.headActions}>
          {problem ? (
            <p className={`${LAYOUT_STYLES.headWords} ${STYLES.problem}`} role="alert">
              {problem}
            </p>
          ) : null}
          {saving ? <RainbowBusySpinner ariaLabel="Saving the task" busy size={12} /> : null}
          <button className={`${STYLES.create} ${dirty ? '' : LAYOUT_STYLES.hidden}`} data-kr-action="create-task" disabled={saving} title="Create task (Enter in the title)" type="button" onClick={() => void create()}>
            Create task
          </button>
        </div>
      </div>

      {/* Due: the quick dates, or any date */}
      <div className={LAYOUT_STYLES.row}>
        <span className={STYLES.label}>Due</span>
        <div className={LAYOUT_STYLES.due}>
          {dueChoices(today).map((choice) => (
            <button aria-pressed={draft.dueDate === choice.date} className={`${STYLES.quick} ${draft.dueDate === choice.date ? STYLES.quickOn : ''}`} disabled={saving} key={choice.label} type="button" onClick={() => change({ dueDate: draft.dueDate === choice.date ? '' : choice.date })}>
              {choice.label}
            </button>
          ))}
          <KRDatePicker aria-label="Due date" className={LAYOUT_STYLES.dueDate} disabled={saving} fieldClassName={STYLES.input} value={draft.dueDate} onChange={(dueDate) => change({ dueDate })} />
        </div>
      </div>
      <label className={LAYOUT_STYLES.row}>
        <span className={STYLES.label}>Priority</span>
        <select className={STYLES.input} disabled={saving} value={draft.priority} onChange={(event) => change({ priority: event.target.value as TaskDraft['priority'] })}>
          {TASK_PRIORITIES.map((value) => (
            <option key={value} value={value}>
              {taskPriorityLabel(value)}
            </option>
          ))}
        </select>
      </label>

      {/* Client and its matter */}
      <TaskClientPicker disabled={saving} value={{ clientId: draft.clientId, clientLabel: draft.clientLabel, matterId: draft.matterId }} onChange={(next) => change(next)} />

      {/* Assignees: tick boxes of the active staff, with the note on how they are saved */}
      <div className={LAYOUT_STYLES.rowTop} data-kr-element="task-create-people">
        <span className={`${LAYOUT_STYLES.labelTop} ${STYLES.label}`}>Assignees</span>
        <div className={LAYOUT_STYLES.people}>
          <div aria-label="Assignees" className={`${LAYOUT_STYLES.box} ${STYLES.box}`} role="group">
            {staff.map((user) => (
              <label className={LAYOUT_STYLES.person} key={user.id} title={user.label}>
                <input
                  checked={draft.assigneeUserIds.includes(user.id)}
                  className={STYLES.check}
                  disabled={saving}
                  type="checkbox"
                  onChange={(event) => {
                    setPeopleTouched(true)
                    change({ assigneeUserIds: toggleAssignee(draft.assigneeUserIds, user.id, event.target.checked) })
                  }}
                />
                <span className={STYLES.checkLabel}>{user.displayName}</span>
              </label>
            ))}
            {staff.length || failed ? null : <RainbowBusySpinner busy hideWhenIdle={false} label="Loading staff..." size={12} />}
          </div>
          <p className={`${LAYOUT_STYLES.text} ${STYLES.note}`}>
            {failed ? 'The staff list could not be loaded. Your Task Settings decide who is assigned.' : peopleTouched ? 'Saved as ticked; none ticked assigns nobody.' : 'Left as is, your Task Settings decide (by default you are assigned).'}
          </p>
        </div>
      </div>

      {/* Description, in the shared note editor (web patch 638) */}
      <div className={LAYOUT_STYLES.rowTop}>
        <span className={`${LAYOUT_STYLES.labelTop} ${STYLES.label}`}>Description</span>
        <RichNoteEditor
          ariaLabel="Description"
          contacts={contacts}
          dataKrElement="task-create-description"
          disabled={saving}
          guardNewContact={false}
          handle={descriptionRef}
          low
          tagClientId={draft.clientId}
          tone="page"
          onChange={(value) => change({ description: value.changed ? value.body : '', descriptionHtml: value.changed && value.rich ? value.html : '' })}
          onNewContactDirtyChange={setContactDirty}
          onSubmit={() => void create()}
        />
      </div>
      <label className={LAYOUT_STYLES.row}>
        <span className={STYLES.label}>Status</span>
        <select className={STYLES.input} disabled={saving} value={draft.status} onChange={(event) => change({ status: event.target.value as TaskDraft['status'] })}>
          {TASK_STATUSES.map((value) => (
            <option key={value} value={value}>
              {taskStatusLabel(value)}
            </option>
          ))}
        </select>
      </label>
      <label className={LAYOUT_STYLES.row}>
        <span className={STYLES.label}>Supervisor</span>
        <select className={STYLES.input} disabled={saving} value={draft.supervisorUserId} onChange={(event) => change({ supervisorUserId: event.target.value })}>
          <option value="">None</option>
          {staff.map((user) => (
            <option key={user.id} value={user.id}>
              {user.displayName}
            </option>
          ))}
        </select>
      </label>

      {/* Billing: value, status and note */}
      <label className={LAYOUT_STYLES.row}>
        <span className={STYLES.label}>Billing value</span>
        <input className={STYLES.input} disabled={saving} inputMode="decimal" placeholder="0.00" value={draft.billingValue} onChange={(event) => change({ billingValue: event.target.value })} />
      </label>
      <label className={LAYOUT_STYLES.row}>
        <span className={STYLES.label}>Billing status</span>
        <select className={STYLES.input} disabled={saving} value={draft.billingStatus} onChange={(event) => change({ billingStatus: event.target.value as TaskDraft['billingStatus'] })}>
          {TASK_BILLING_STATUSES.map((value) => (
            <option key={value} value={value}>
              {taskBillingStatusLabel(value)}
            </option>
          ))}
        </select>
      </label>
      <label className={LAYOUT_STYLES.row}>
        <span className={STYLES.label}>Billing note</span>
        <input className={STYLES.input} disabled={saving} maxLength={4000} value={draft.billingDescription} onChange={(event) => change({ billingDescription: event.target.value })} />
      </label>
    </div>
  )
}
