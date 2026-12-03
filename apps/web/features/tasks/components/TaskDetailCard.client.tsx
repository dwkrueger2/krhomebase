'use client'
// file: apps/web/features/tasks/components/TaskDetailCard.client.tsx
/**
 * One task's card, drawn in the record panel (plan 10, stage 5): the title, the description and every field, as
 * label-beside-value rows (Save height before width). "—" stands for an empty value.
 *
 * Changed where it stands since web patch 629 (the requester, Dec 2, 2026; the Edit dialog is gone; `useTaskCard`):
 *  - the check box, status, priority, due date, people, supervisor and billing status save when chosen;
 *  - the title, description, billing value and billing note are typed in place, and the client and matter are chosen
 *    together; **Save Changes** (Signal Orange) shows beside Cancel only while one of them differs, and leaving asks first
 *    (Unsaved Changes Standard). Its row stays in view at the top of the card, and its place is always kept.
 * A person who may not write sees plain words.
 *
 * Dec 2, 2026 (web patch 626, the requester): no frame or title of its own. The panel's body is the card, with the marker
 * `TaskDetail-KRModuleCard`.
 *
 * Nov 18, 2026 (web patch 571, the requester): the WorkStream entry the task came from shows as a brief box
 * (`TaskWorkstreamBox`), and the follow-up notes sit at the end with their note box (`TaskNotes`). The entry's code is
 * linked once, in the description: "From WorkStream entry WS #SHZ7GWE." shows as "From WorkStream" and a small
 * "(#SHZ7GWE.)" link (`taskDescriptionParts`); the stored words do not change.
 */

import type { Task, WorkstreamAssignee } from '@krhomebase/contracts'
import { Fragment, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import KRCodeLink from '@/components/ui/KRCodeLink.client'
import KRCodeText from '@/components/ui/KRCodeText.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { assigneesFullLabel, formatBillingValue, formatShortDateTime, isTaskClosed, localToday, taskBillingStatusLabel, taskClientLabel, taskDescriptionParts, taskDisplayId, taskMatterLabel, taskOwnerKind } from '../taskRows'
import { CLIENT_FIELDS, useTaskCard } from '../useTaskCard.client'
import { useTaskStaff } from '../useTaskStaff.client'
import { BillingStatusList, PencilButton, PencilList, SupervisorChoices, TypedText } from './TaskCardFields.client'
import TaskClientPicker from './TaskClientPicker.client'
import TaskNotes from './TaskNotes.client'
import { TaskDueCell, TaskPeopleChoices, TaskPriorityCell, TaskStatusCell } from './TaskRowEditors.client'
import TaskWorkstreamBox from './TaskWorkstreamBox.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  // Stays at the top of the panel while the card scrolls under it.
  head: 'bg-(--kr-theme-shell-surface)',
  title: 'text-[13px] font-[800] leading-tight [overflow-wrap:anywhere] text-(color:--kr-theme-text)',
  titleText: 'text-[13px] font-[800]',
  check: 'size-[14px] shrink-0 cursor-pointer',
  description: 'text-[12px] leading-[1.3] whitespace-pre-wrap [overflow-wrap:anywhere] text-(color:--kr-theme-text)',
  editable: 'rounded-[2px] border border-transparent cursor-text hover:border-(--kr-theme-text-muted)',
  descriptionEmpty: 'text-[12px] leading-tight text-(color:--kr-theme-text-muted)',
  // The WorkStream link inside the description: smaller than the words around it.
  descriptionLink: 'text-[10.5px]',
  bodyText: 'text-[12px]',
  muted: 'text-[10.5px] text-(color:--kr-theme-text-muted)',
  problem: 'text-[11px] font-[700] text-(color:--kr-theme-danger)',
  factLabel: 'text-[10.5px] font-[700] text-(color:--kr-theme-text-muted)',
  factValue: 'min-w-0 text-[12px] leading-tight [overflow-wrap:anywhere] text-(color:--kr-theme-text)',
  rule: 'border-t border-(--kr-theme-line)',
  cancel: 'min-h-[22px] px-[8px] py-[1px] cursor-pointer rounded-[3px] border border-(--kr-theme-line) bg-transparent text-[11px] font-[800] text-(color:--kr-theme-text) hover:border-(--kr-theme-accent) disabled:opacity-60',
  save: 'min-h-[22px] px-[8px] py-[1px] cursor-pointer rounded-[3px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[11px] font-[800] text-white disabled:cursor-wait disabled:opacity-70',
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
  body: 'gap-[6px] grid min-w-0',
  head: 'py-[3px] gap-[2px] sticky top-0 z-[5] grid',
  titleRow: 'gap-[5px] flex items-start',
  check: 'm-0 mt-[4px]',
  headActions: 'gap-[4px] flex min-h-[22px] items-center',
  headWords: 'm-0 min-w-0 flex-1',
  hidden: 'invisible',
  text: 'm-0',
  descriptionRow: 'gap-[2px] flex items-start',
  description: 'px-[3px] py-[1px] m-0 -ml-[4px] min-w-0 flex-1',
  facts: 'gap-y-[2px] grid',
  fact: 'gap-x-[3px] grid min-w-0 grid-cols-[88px_minmax(0,1fr)]',
  // A cell that can be changed is pulled out by its own padding, so its words stay in line with the others.
  cell: '-ml-[3px]',
  typedCell: '-ml-[4px]',
  linked: 'gap-[2px] flex items-center',
  picker: 'gap-[3px] grid',
  divider: 'pt-[4px]',
} as const

export interface TaskDetailCardProps {
  task: Task
  /** May change tasks (the list's `viewer.canWrite`); without it every field is plain words. */
  canWrite: boolean
  /** Told while a change, a follow-up note or the entry's edit is not saved (the record panel asks before leaving it). */
  onDirtyChange?: (dirty: boolean) => void
  /** The staff, when the caller has them (tests); otherwise read when a list opens. */
  initialStaff?: readonly WorkstreamAssignee[]
  /** `YYYY-MM-DD` for the overdue rule; today by default (tests pass a fixed day). */
  today?: string
}

/** A label and its value. */
function Fact({ children, label, typed = false }: { label: string; children: ReactNode; /** The value is a box, which has no line of words to stand on. */ typed?: boolean }) {
  return (
    <div className={`${LAYOUT_STYLES.fact} ${typed ? 'items-center' : 'items-baseline'}`}>
      <dt className={STYLES.factLabel}>{label}</dt>
      <dd className={`${LAYOUT_STYLES.text} ${STYLES.factValue}`}>{children}</dd>
    </div>
  )
}

/**
 * Renders one task, changed where it stands.
 *
 * @param props - The task, whether the viewer may write, and who is told of unsaved work.
 * @returns The `task-detail-card` block.
 */
export default function TaskDetailCard({ canWrite, initialStaff, onDirtyChange, task: saved, today = localToday() }: TaskDetailCardProps) {
  const card = useTaskCard(saved)
  const { task } = card
  const { staff, want: wantStaff } = useTaskStaff(initialStaff)
  const [describing, setDescribing] = useState(false)
  const [choosingClient, setChoosingClient] = useState(false)
  const [noteDirty, setNoteDirty] = useState(false)
  const [entryDirty, setEntryDirty] = useState(false)
  const dirty = card.dirty || noteDirty || entryDirty
  useReportUnsavedChanges(`task-card-${saved.id}`, card.dirty)
  useEffect(() => {
    onDirtyChange?.(dirty)
    // Told about the work, not about the parent's new function.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty])

  // Another client or matter takes the entry and its other tasks along, and no client takes the task off it: ask first.
  const rootRef = useRef<HTMLDivElement>(null)
  const [askMove, setAskMove] = useState(false)
  const others = (saved.entry?.taskCount ?? 1) - 1
  const ownerChanged = card.draft.clientId !== saved.clientId || card.draft.matterId !== saved.matterId
  const leavesEntry = ownerChanged && card.draft.clientId === null
  const mustAsk = Boolean(saved.entry) && ownerChanged && (others > 0 || leavesEntry)

  function closeEditors(): void {
    setDescribing(false)
    setChoosingClient(false)
  }
  async function save(agreed = false): Promise<void> {
    if (mustAsk && !agreed) {
      setAskMove(true)
      return
    }
    if (await card.save()) closeEditors()
  }
  function cancel(): void {
    card.putBack()
    closeEditors()
  }
  /** A click in the description starts typing, but not on a link, and not at the end of selecting words to copy. */
  function describe(event: MouseEvent<HTMLElement>): void {
    if ((event.target as Element).closest('a, button')) return
    if (event.currentTarget.ownerDocument.getSelection()?.isCollapsed === false) return
    setDescribing(true)
  }

  const typing = { disabled: card.saving, onSave: () => void save() }
  const closed = isTaskClosed(task.status)
  const client = task.clientId ? (
    <KRCodeLink code={task.clientId} kind="client" title={`Open Client ${taskClientLabel(task)}`}>
      {taskClientLabel(task)}
    </KRCodeLink>
  ) : taskOwnerKind(task) === 'lead' ? (
    <KRCodeLink code={task.entry!.leadId!} kind="lead" title={`Open Lead ${taskClientLabel(task)}`}>
      {taskClientLabel(task)}
    </KRCodeLink>
  ) : (
    taskClientLabel(task)
  )

  return (
    <div data-kr-id="task-detail-card" ref={rootRef}>
      <div className={LAYOUT_STYLES.body}>
        {/* Head, always in view: finish the task, its title, then what happened and Save Changes */}
        <div className={`${LAYOUT_STYLES.head} ${STYLES.head}`} data-kr-element="task-detail-title-row">
          <div className={LAYOUT_STYLES.titleRow}>
            {canWrite ? (
              <>
                <input
                  aria-label={closed ? `Reopen ${taskDisplayId(task)}` : `Complete ${taskDisplayId(task)}`}
                  checked={closed}
                  className={`${LAYOUT_STYLES.check} ${STYLES.check}`}
                  data-kr-action="complete-task"
                  title={closed ? 'Reopen this task' : 'Mark this task completed'}
                  type="checkbox"
                  onChange={(event) => card.chooseFields({ status: event.target.checked ? 'completed' : 'open' })}
                />
                <TypedText {...typing} label="Title" look={STYLES.titleText} marker="task-card-title" maxLength={300} oneLine placeholder="What is to be done (required)" value={card.draft.title} onChange={(title) => card.type({ title })} onPutBack={() => card.putBack('title')} />
              </>
            ) : (
              <h3 className={`${LAYOUT_STYLES.text} ${STYLES.title}`}>{task.title}</h3>
            )}
          </div>
          <div className={LAYOUT_STYLES.headActions} data-kr-element="task-detail-save-row">
            {card.problem ? (
              <p className={`${LAYOUT_STYLES.headWords} ${STYLES.problem}`} role="alert">
                {card.problem}
              </p>
            ) : (
              <p className={`${LAYOUT_STYLES.headWords} ${STYLES.muted}`}>Updated {formatShortDateTime(task.updatedAt)}</p>
            )}
            {canWrite ? (
              <>
                {card.saving ? <RainbowBusySpinner ariaLabel="Saving the task" busy size={12} /> : null}
                <button className={`${STYLES.cancel} ${card.dirty || choosingClient || describing ? '' : LAYOUT_STYLES.hidden}`} data-kr-action="cancel-task-changes" disabled={card.saving} title="Put it back as it was" type="button" onClick={cancel}>
                  Cancel
                </button>
                <button className={`${STYLES.save} ${card.dirty ? '' : LAYOUT_STYLES.hidden}`} data-kr-action="save-task" disabled={card.saving} type="button" onClick={() => void save()}>
                  Save Changes
                </button>
              </>
            ) : null}
          </div>
        </div>

        {/* Description: a click types in it; a WorkStream entry named in it is a small link ("From WorkStream (#SHZ7GWE.)") */}
        {describing && canWrite ? (
          <TypedText
            {...typing}
            focused
            label="Description"
            look={STYLES.bodyText}
            marker="task-card-description"
            maxLength={10000}
            value={card.draft.description}
            onChange={(description) => card.type({ description })}
            onLeave={() => (card.draft.description === (saved.description ?? '') ? setDescribing(false) : undefined)}
            onPutBack={() => {
              card.putBack('description')
              setDescribing(false)
            }}
          />
        ) : (
          <div className={LAYOUT_STYLES.descriptionRow}>
            {/* The pencil beside it does the same from the keyboard */}
            <p className={`${LAYOUT_STYLES.description} ${canWrite ? STYLES.editable : ''} ${task.description ? STYLES.description : STYLES.descriptionEmpty}`} data-kr-element="task-detail-description" title={canWrite ? 'Click to edit' : undefined} onClick={canWrite ? describe : undefined}>
              {task.description
                ? taskDescriptionParts(task.description).map((part, index) =>
                    'wsid' in part ? (
                      <span className={STYLES.descriptionLink} key={index}>
                        <KRCodeLink code={part.wsid} kind="workstream">
                          {part.label}
                        </KRCodeLink>
                      </span>
                    ) : (
                      <KRCodeText key={index} text={part.text} />
                    ),
                  )
                : 'No task description.'}
            </p>
            {canWrite ? <PencilButton label="Edit the description" marker="edit-task-description" onPress={() => setDescribing(true)} /> : null}
          </div>
        )}

        {/* The WorkStream entry the task came from */}
        <TaskWorkstreamBox canWrite={canWrite} task={task} onDirtyChange={setEntryDirty} />

        {/* Work facts: status, dates, client and matter, people */}
        <dl className={`${LAYOUT_STYLES.text} ${LAYOUT_STYLES.facts}`} data-kr-element="task-detail-work">
          <Fact label="Status">
            <div className={canWrite ? LAYOUT_STYLES.cell : undefined}>
              <TaskStatusCell canWrite={canWrite} task={task} onChange={(status) => card.chooseFields({ status })} />
            </div>
          </Fact>
          <Fact label="Priority">
            <div className={canWrite ? LAYOUT_STYLES.cell : undefined}>
              <TaskPriorityCell canWrite={canWrite} task={task} onChange={(priority) => card.chooseFields({ priority })} />
            </div>
          </Fact>
          <Fact label="Due">
            <div className={canWrite ? LAYOUT_STYLES.cell : undefined}>
              <TaskDueCell canWrite={canWrite} full task={task} today={today} onChange={(dueDate) => card.chooseFields({ dueDate })} />
            </div>
          </Fact>
          {choosingClient && canWrite ? (
            // Client and matter are chosen together and saved together
            <div className={LAYOUT_STYLES.picker} data-kr-element="task-card-client">
              <TaskClientPicker
                disabled={card.saving}
                savedMatter={saved.matterId ? { id: saved.matterId, label: taskMatterLabel(saved) } : null}
                value={{ clientId: card.draft.clientId, clientLabel: card.draft.clientLabel, matterId: card.draft.matterId }}
                onChange={(next) => card.type(next)}
              />
            </div>
          ) : (
            <>
              <Fact label={taskOwnerKind(task) === 'lead' ? 'Lead' : 'Client'}>
                <span className={LAYOUT_STYLES.linked}>
                  <span>{client}</span>
                  {canWrite ? <PencilButton label="Change the client and matter" marker="change-task-client" onPress={() => setChoosingClient(true)} /> : null}
                </span>
              </Fact>
              <Fact label="Matter">
                <span className={LAYOUT_STYLES.linked}>
                  <span>
                    {task.matterId ? (
                      <KRCodeLink clientId={task.clientId} code={task.matterId} kind="matter" title={`Open Matter ${taskMatterLabel(task)}`}>
                        {taskMatterLabel(task)}
                      </KRCodeLink>
                    ) : (
                      taskMatterLabel(task)
                    )}
                  </span>
                </span>
              </Fact>
            </>
          )}
          <Fact label="Assignees">
            <span className={LAYOUT_STYLES.linked}>
              <span>
                {task.assignees.length
                  ? task.assignees.map((person, index) => (
                      <Fragment key={person.userId}>
                        {index ? ', ' : null}
                        <KRCodeLink code={person.userId} kind="user" title={`Open ${person.label}`}>
                          {person.label}
                        </KRCodeLink>
                      </Fragment>
                    ))
                  : assigneesFullLabel(task)}
              </span>
              {canWrite ? (
                <PencilList label="Change the people" marker="change-task-people" onOpen={wantStaff}>
                  {() => <TaskPeopleChoices staff={staff} task={task} onChange={card.choosePeople} />}
                </PencilList>
              ) : null}
            </span>
          </Fact>
          <Fact label="Supervisor">
            <span className={LAYOUT_STYLES.linked}>
              <span>
                {task.supervisorUserId && task.supervisorLabel ? (
                  <KRCodeLink code={task.supervisorUserId} kind="user" title={`Open ${task.supervisorLabel}`}>
                    {task.supervisorLabel}
                  </KRCodeLink>
                ) : (
                  task.supervisorLabel || '—'
                )}
              </span>
              {canWrite ? (
                <PencilList label="Change the supervisor" marker="change-task-supervisor" onOpen={wantStaff}>
                  {(close) => (
                    <SupervisorChoices
                      staff={staff}
                      task={task}
                      onChoose={(supervisorUserId, supervisorLabel) => {
                        close()
                        if (supervisorUserId !== task.supervisorUserId) card.chooseFields({ supervisorUserId }, { supervisorUserId, supervisorLabel })
                      }}
                    />
                  )}
                </PencilList>
              ) : null}
            </span>
          </Fact>
          {task.typeLabel ? <Fact label="Kind">{task.typeLabel}</Fact> : null}
        </dl>

        {/* Billing facts */}
        <div className={`${LAYOUT_STYLES.divider} ${STYLES.rule}`}>
          <dl className={`${LAYOUT_STYLES.text} ${LAYOUT_STYLES.facts}`} data-kr-element="task-detail-billing">
            <Fact label="Billing value" typed={canWrite}>
              {canWrite ? (
                <div className={LAYOUT_STYLES.typedCell}>
                  <TypedText {...typing} label="Billing value" look={STYLES.bodyText} marker="task-card-billing-value" maxLength={20} oneLine placeholder="—" value={card.billingValue} onChange={(billingValue) => card.type({ billingValue })} onPutBack={() => card.putBack('billingValue')} />
                </div>
              ) : (
                formatBillingValue(task.billingValue)
              )}
            </Fact>
            <Fact label="Billing status">
              {canWrite ? (
                <div className={LAYOUT_STYLES.typedCell}>
                  <BillingStatusList task={task} onChange={(billingStatus) => card.chooseFields({ billingStatus })} />
                </div>
              ) : (
                taskBillingStatusLabel(task.billingStatus)
              )}
            </Fact>
            <Fact label="Billing note" typed={canWrite}>
              {canWrite ? (
                <div className={LAYOUT_STYLES.typedCell}>
                  <TypedText {...typing} label="Billing note" look={STYLES.bodyText} marker="task-card-billing-note" maxLength={4000} oneLine placeholder="—" value={card.draft.billingDescription} onChange={(billingDescription) => card.type({ billingDescription })} onPutBack={() => card.putBack('billingDescription')} />
                </div>
              ) : (
                task.billingDescription || '—'
              )}
            </Fact>
          </dl>
        </div>

        {/* Record facts: who recorded it, and when it was finished */}
        <div className={`${LAYOUT_STYLES.divider} ${STYLES.rule}`}>
          <dl className={`${LAYOUT_STYLES.text} ${LAYOUT_STYLES.facts}`} data-kr-element="task-detail-record">
            <Fact label="Created">{`${formatShortDateTime(task.createdAt)} · ${task.createdByLabel}`}</Fact>
            {task.completedAt ? <Fact label="Completed">{formatShortDateTime(task.completedAt)}</Fact> : null}
          </dl>
        </div>

        {/* Follow-up notes and their box */}
        <div className={`${LAYOUT_STYLES.divider} ${STYLES.rule}`}>
          <TaskNotes canWrite={canWrite} taskId={task.id} onDirtyChange={setNoteDirty} />
        </div>
      </div>
      {/* Drawn on the page the card is on (the panel may be in its own window) */}
      {askMove && rootRef.current
        ? createPortal(
            <div data-kr-theme-scope="krhomebase">
              <U6ConfirmationDialog
                cancelLabel="Cancel"
                confirmLabel={leavesEntry ? 'Take it off' : 'Move them'}
                description={leavesEntry ? 'With no client this becomes a firm task. It leaves its WorkStream entry; the entry stays where it is.' : `The WorkStream entry and its ${others === 1 ? 'other task' : `${others} other tasks`} move to this client and matter too.`}
                open
                title={leavesEntry ? 'Take this task off its entry?' : 'Move the entry and its tasks?'}
                onCancel={() => setAskMove(false)}
                onConfirm={() => {
                  setAskMove(false)
                  void save(true)
                }}
              />
            </div>,
            rootRef.current.ownerDocument.body,
          )
        : null}
    </div>
  )
}
