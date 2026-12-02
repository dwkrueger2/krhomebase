'use client'
// file: apps/web/features/tasks/components/TaskDetailCard.client.tsx
/**
 * One task's card, drawn in the ID panel (plan 10, stage 5): the title, the description and every
 * field read-only, as label-beside-value rows (Save height before width), with Edit for people who may write.
 *
 * New code. The old screen (`hb-components/KR-WorkStream/TaskWorkstreamPanel.client.tsx`) showed a task in the
 * WorkStream summary card; its "No task description." wording is kept. "—" stands for an empty value.
 *
 * `TaskCodeView` owns the task and the edit dialog; this card draws the task and calls `onEdit`.
 *
 * Dec 2, 2026 (web patch 626, the requester): no frame or title of its own. The panel's body is the card now, with the
 * marker `TaskDetail-KRModuleCard`.
 *
 * Nov 18, 2026 (web patch 571, the requester): the WorkStream entry the task came from shows as a brief box with its
 * WSID link (`TaskWorkstreamBox`), and the follow-up notes sit at the end with their note box (`TaskNotes`). The entry's
 * code is linked once, in the description: "From WorkStream entry WS #SHZ7GWE." shows as "From WorkStream" and a small
 * "(#SHZ7GWE.)" link (`taskDescriptionParts`); the stored words do not change.
 */

import type { Task } from '@krhomebase/contracts'
import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import KRCodeLink from '@/components/ui/KRCodeLink.client'
import KRCodeText from '@/components/ui/KRCodeText.client'
import {
  assigneesFullLabel,
  formatBillingValue,
  formatShortDateTime,
  localToday,
  taskBillingStatusLabel,
  taskClientLabel,
  taskDescriptionParts,
  taskDueInfo,
  taskMatterLabel,
  taskPriorityLabel,
  taskStatusLabel,
} from '../taskRows'
import TaskNotes from './TaskNotes.client'
import TaskWorkstreamBox from './TaskWorkstreamBox.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  title: 'text-[13px] font-[800] leading-tight [overflow-wrap:anywhere] text-(color:--kr-theme-text)',
  description: 'text-[12px] leading-[1.3] whitespace-pre-wrap [overflow-wrap:anywhere] text-(color:--kr-theme-text)',
  descriptionEmpty: 'text-[12px] leading-tight text-(color:--kr-theme-text-muted)',
  // The WorkStream link inside the description: smaller than the words around it.
  descriptionLink: 'text-[10.5px]',
  factLabel: 'text-[10.5px] font-[700] text-(color:--kr-theme-text-muted)',
  factValue: 'min-w-0 text-[12px] leading-tight [overflow-wrap:anywhere]',
  // One color class per value: with both, the plain one won and an overdue date was not red (web patch 625).
  factColor: 'text-(color:--kr-theme-text)',
  overdue: 'font-[700] text-(color:--kr-theme-danger)',
  rule: 'border-t border-(--kr-theme-line)',
  button: 'shrink-0 px-[8px] py-[2px] gap-[4px] min-h-[24px] inline-flex items-center rounded-[3px] border border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) text-[11px] font-[800] text-(color:--kr-theme-text-inverse) cursor-pointer hover:bg-(--kr-theme-button-primary-hover-background)',
  icon: 'size-[12px]',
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
  titleRow: 'gap-[6px] flex items-start justify-between',
  text: 'm-0',
  facts: 'gap-y-[2px] grid',
  fact: 'gap-x-[3px] grid min-w-0 grid-cols-[88px_minmax(0,1fr)] items-baseline',
  divider: 'pt-[4px]',
} as const

export interface TaskDetailCardProps {
  task: Task
  /** May change tasks (the list's `viewer.canWrite`): shows Edit. */
  canWrite: boolean
  onEdit: () => void
  /** Told while a typed follow-up note or the entry's edit is not saved (the ID panel asks before leaving it). */
  onDirtyChange?: (dirty: boolean) => void
  /** `YYYY-MM-DD` for the overdue rule; today by default (tests pass a fixed day). */
  today?: string
}

/**
 * Renders one task read-only, with Edit.
 *
 * @param props - The task, whether the viewer may write, and the panel's Edit handler.
 * @returns The `task-detail-card` block.
 */
export default function TaskDetailCard({ canWrite, onDirtyChange, onEdit, task, today = localToday() }: TaskDetailCardProps) {
  const due = taskDueInfo(task, today)
  const [noteDirty, setNoteDirty] = useState(false)
  const [entryDirty, setEntryDirty] = useState(false)
  useEffect(() => {
    onDirtyChange?.(noteDirty || entryDirty)
    // Told about the work, not about the parent's new function.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryDirty, noteDirty])
  // The client, the matter and the people are links to the ID panel (web patch 625).
  const work: Array<[string, ReactNode, boolean?]> = [
    ['Status', taskStatusLabel(task.status)],
    ['Priority', taskPriorityLabel(task.priority)],
    ['Due', due.overdue ? `${due.label} (overdue)` : due.label, due.overdue],
    ['Client', task.clientId ? <KRCodeLink code={task.clientId} kind="client" title={`Open Client ${taskClientLabel(task)}`}>{taskClientLabel(task)}</KRCodeLink> : taskClientLabel(task)],
    ['Matter', task.matterId ? <KRCodeLink clientId={task.clientId} code={task.matterId} kind="matter" title={`Open Matter ${taskMatterLabel(task)}`}>{taskMatterLabel(task)}</KRCodeLink> : taskMatterLabel(task)],
    [
      'Assignees',
      task.assignees.length
        ? task.assignees.map((person, index) => (
            <Fragment key={person.userId}>
              {index ? ', ' : null}
              <KRCodeLink code={person.userId} kind="user" title={`Open ${person.label}`}>{person.label}</KRCodeLink>
            </Fragment>
          ))
        : assigneesFullLabel(task),
    ],
    ['Supervisor', task.supervisorUserId && task.supervisorLabel ? <KRCodeLink code={task.supervisorUserId} kind="user" title={`Open ${task.supervisorLabel}`}>{task.supervisorLabel}</KRCodeLink> : task.supervisorLabel || '—'],
  ]
  if (task.typeLabel) work.push(['Kind', task.typeLabel])
  const billing: Array<[string, string]> = [
    ['Billing value', formatBillingValue(task.billingValue)],
    ['Billing status', taskBillingStatusLabel(task.billingStatus)],
    ['Billing note', task.billingDescription || '—'],
  ]
  const record: Array<[string, string]> = [
    ['Created', `${formatShortDateTime(task.createdAt)} · ${task.createdByLabel}`],
    ['Updated', formatShortDateTime(task.updatedAt)],
  ]
  if (task.completedAt) record.push(['Completed', formatShortDateTime(task.completedAt)])

  const factList = (rows: Array<[string, ReactNode, boolean?]>, marker: string) => (
    <dl className={`${LAYOUT_STYLES.text} ${LAYOUT_STYLES.facts}`} data-kr-element={marker}>
      {rows.map(([label, value, alert]) => (
        <div className={LAYOUT_STYLES.fact} key={label}>
          <dt className={STYLES.factLabel}>{label}</dt>
          <dd className={`${LAYOUT_STYLES.text} ${STYLES.factValue} ${alert ? STYLES.overdue : STYLES.factColor}`}>{value}</dd>
        </div>
      ))}
    </dl>
  )

  return (
    <div data-kr-id="task-detail-card">
      <div className={LAYOUT_STYLES.body}>
        {/* Task title, with Edit, and description: what is to be done. The panel's header names the task's ID. */}
        <div className={LAYOUT_STYLES.titleRow} data-kr-element="task-detail-title-row">
          <h3 className={`${LAYOUT_STYLES.text} ${STYLES.title}`}>{task.title}</h3>
          {canWrite ? (
            <button className={STYLES.button} data-kr-action="edit-task" type="button" onClick={onEdit}>
              <KRHomebaseIcons.Pencil className={STYLES.icon} />
              Edit
            </button>
          ) : null}
        </div>
        {task.description ? (
          <p className={`${LAYOUT_STYLES.text} ${STYLES.description}`} data-kr-element="task-detail-description">
            {/* A WorkStream entry named in the text is a small link to it ("From WorkStream (#SHZ7GWE.)"). */}
            {taskDescriptionParts(task.description).map((part, index) =>
              'wsid' in part ? (
                <span className={STYLES.descriptionLink} key={index}>
                  <KRCodeLink code={part.wsid} kind="workstream">
                    {part.label}
                  </KRCodeLink>
                </span>
              ) : (
                <KRCodeText key={index} text={part.text} />
              ),
            )}
          </p>
        ) : (
          <p className={`${LAYOUT_STYLES.text} ${STYLES.descriptionEmpty}`}>No task description.</p>
        )}
        {/* The WorkStream entry the task came from, with its WSID link. */}
        <TaskWorkstreamBox canWrite={canWrite} description={task.description} onDirtyChange={setEntryDirty} />
        {/* Work facts: status, dates, client and matter, people. */}
        {factList(work, 'task-detail-work')}
        {/* Billing facts. */}
        <div className={`${LAYOUT_STYLES.divider} ${STYLES.rule}`}>{factList(billing, 'task-detail-billing')}</div>
        {/* Record facts: who recorded it and when it changed. */}
        <div className={`${LAYOUT_STYLES.divider} ${STYLES.rule}`}>{factList(record, 'task-detail-record')}</div>
        {/* Follow-up notes and their box. */}
        <div className={`${LAYOUT_STYLES.divider} ${STYLES.rule}`}>
          <TaskNotes canWrite={canWrite} taskId={task.id} onDirtyChange={setNoteDirty} />
        </div>
      </div>
    </div>
  )
}
