'use client'
// file: apps/web/features/tasks/components/TaskCardFields.client.tsx
/**
 * The small parts a task's card is changed with (web patch 629, the requester, Dec 2, 2026): a pencil that opens a list
 * beside a value, text that is typed where it stands, and the billing status list. `TaskDetailCard` draws them and
 * `useTaskCard` keeps and saves what they change. A value stays plain until pointed at, as in the rows.
 */

import { TASK_BILLING_STATUSES, type Task, type WorkstreamAssignee } from '@krhomebase/contracts'
import { useRef, useState, type ReactNode } from 'react'
import { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import { taskBillingStatusLabel, taskDisplayId } from '../taskRows'
import TaskRowPopover from './TaskRowPopover.client'

const STYLES = {
  pencil: 'p-0 size-[18px] shrink-0 cursor-pointer rounded-[2px] border border-transparent bg-transparent text-(color:--kr-theme-text-muted) hover:border-(--kr-theme-accent) hover:text-(color:--kr-theme-accent) focus-visible:outline-2 focus-visible:outline-(--kr-theme-accent)',
  icon: 'size-[10px]',
  // Text typed where it stands: plain until pointed at.
  typed: 'px-[3px] py-[1px] block w-full min-w-0 resize-none rounded-[2px] border border-transparent bg-transparent leading-[1.3] field-sizing-content text-(color:--kr-theme-text) outline-none placeholder:text-(color:--kr-theme-text-muted) hover:border-(--kr-theme-text-muted) focus:border-(--kr-theme-accent) focus:bg-(--kr-theme-card-surface) disabled:opacity-60',
  list: 'px-[3px] h-[18px] w-full min-w-0 cursor-pointer appearance-none truncate rounded-[2px] border border-transparent bg-transparent text-[12px] leading-tight text-(color:--kr-theme-text) hover:border-(--kr-theme-text-muted) hover:bg-(--kr-theme-muted-surface) focus-visible:outline-2 focus-visible:outline-(--kr-theme-accent)',
  option: 'bg-(--kr-theme-muted-surface) text-(color:--kr-theme-text)',
  choice: 'min-h-[22px] px-[6px] py-[1px] cursor-pointer rounded-[2px] border-0 bg-transparent text-left text-[12px] text-(color:--kr-theme-text) hover:bg-(--kr-theme-table-row-selected) focus-visible:outline-2 focus-visible:outline-(--kr-theme-accent)',
  choiceOn: 'font-[800] text-(color:--kr-theme-accent)',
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
  pencil: 'inline-grid place-items-center align-middle',
  choices: 'gap-[1px] grid',
} as const

/** A pencil beside a value. */
export function PencilButton({ label, marker, onPress }: { label: string; marker: string; onPress: () => void }) {
  return (
    <button aria-label={label} className={`${LAYOUT_STYLES.pencil} ${STYLES.pencil}`} data-kr-action={marker} title={label} type="button" onClick={onPress}>
      <KRHomebaseIcons.Pencil className={STYLES.icon} />
    </button>
  )
}

/** A pencil that opens a list under itself. `children` may close the list. */
export function PencilList({ children, label, marker, onOpen }: { label: string; marker: string; onOpen?: () => void; children: (close: () => void) => ReactNode }) {
  const place = useRef<HTMLSpanElement>(null)
  const [open, setOpen] = useState(false)
  const button = place.current?.querySelector('button') ?? null
  return (
    <span ref={place}>
      <PencilButton
        label={label}
        marker={marker}
        onPress={() => {
          onOpen?.()
          setOpen(!open)
        }}
      />
      {open && button ? (
        <TaskRowPopover anchor={button} label={label} marker={`${marker}-choices`} onClose={() => setOpen(false)}>
          {children(() => {
            setOpen(false)
            button.focus()
          })}
        </TaskRowPopover>
      ) : null}
    </span>
  )
}

/** The supervisor's choices: nobody, the staff, and a saved supervisor who is no longer on that list. */
export function SupervisorChoices({ onChoose, staff, task }: { task: Task; staff: readonly WorkstreamAssignee[]; onChoose: (userId: string | null, label: string | null) => void }) {
  const people = staff.map((user) => ({ id: user.id, label: user.displayName }))
  if (task.supervisorUserId && !people.some((person) => person.id === task.supervisorUserId)) people.push({ id: task.supervisorUserId, label: task.supervisorLabel ?? 'Saved supervisor' })
  return (
    <div className={LAYOUT_STYLES.choices}>
      <button className={`${STYLES.choice} ${task.supervisorUserId ? '' : STYLES.choiceOn}`} type="button" onClick={() => onChoose(null, null)}>
        None
      </button>
      {people.map((person) => (
        <button className={`${STYLES.choice} ${person.id === task.supervisorUserId ? STYLES.choiceOn : ''}`} key={person.id} type="button" onClick={() => onChoose(person.id, person.label)}>
          {person.label}
        </button>
      ))}
    </div>
  )
}

/** The billing status, changed in place. */
export function BillingStatusList({ onChange, task }: { task: Task; onChange: (status: Task['billingStatus']) => void }) {
  return (
    <select aria-label={`Billing status of ${taskDisplayId(task)}`} className={STYLES.list} data-kr-element="task-card-billing-status" title="Press to change" value={task.billingStatus} onChange={(event) => onChange(event.target.value as Task['billingStatus'])}>
      {TASK_BILLING_STATUSES.map((status) => (
        <option className={STYLES.option} key={status} value={status}>
          {taskBillingStatusLabel(status)}
        </option>
      ))}
    </select>
  )
}

export interface TypedTextProps {
  label: string
  marker: string
  value: string
  disabled: boolean
  maxLength: number
  placeholder?: string
  /** The text's own size and weight. */
  look: string
  /** Enter saves, and a line break is not possible. */
  oneLine?: boolean
  /** The keyboard goes in, at the end of the text. */
  focused?: boolean
  onChange: (value: string) => void
  /** Escape: put this text back. */
  onPutBack: () => void
  /** Enter (one line) or Ctrl+Enter. */
  onSave: () => void
  onLeave?: () => void
}

/** Text typed where it stands; it grows with what is typed. */
export function TypedText({ disabled, focused = false, label, look, marker, maxLength, onChange, onLeave, onPutBack, onSave, oneLine = false, placeholder, value }: TypedTextProps) {
  return (
    <textarea
      aria-label={label}
      className={`${STYLES.typed} ${look}`}
      data-kr-element={marker}
      disabled={disabled}
      maxLength={maxLength}
      placeholder={placeholder}
      ref={(box) => {
        if (!box || !focused || box.dataset.krFocused) return
        box.dataset.krFocused = 'true'
        box.focus()
        box.setSelectionRange(box.value.length, box.value.length)
      }}
      rows={oneLine ? 1 : 3}
      value={value}
      onBlur={onLeave}
      onChange={(event) => onChange(oneLine ? event.target.value.replace(/[\r\n]+/g, ' ') : event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          // The text only; the panel's own Escape (close) skips a press already handled.
          event.preventDefault()
          onPutBack()
        }
        if (event.key === 'Enter' && (oneLine || event.ctrlKey || event.metaKey)) {
          event.preventDefault()
          onSave()
        }
      }}
    />
  )
}
