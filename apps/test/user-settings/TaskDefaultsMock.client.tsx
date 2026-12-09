'use client'
// file: apps/test/user-settings/TaskDefaultsMock.client.tsx
/**
 * Development only (the requester, Dec 8, 2026). The proposed new section Tasks → **Task defaults** of User Settings →
 * Preferences, for tasks the AI suggests from a note (voice notes plan V3d):
 *
 * - "Assign a suggested task to me when the note names no staff member" (on by default).
 * - "Due in N business days when the note gives no date" (2 by default; 1 to 30; weekends skipped).
 *
 * Under the two controls, one sample line shows what a suggested task would get from a made-up note, so the person sees
 * the effect before saving.
 *
 * It follows the Unsaved Changes Standard as the real section would: Save Changes (Signal Orange, its place kept) and
 * Undo show only while a value differs from the saved one, and the section reports its draft with
 * `useReportUnsavedChanges`, so the mockup's nav and tabs ask "Leave without saving?" before leaving it.
 *
 * Nothing is sent: Save Changes keeps the values in this page's memory only (`mockSaved`, kept while the page is open
 * so a section change and back shows them), and says so.
 *
 * @returns The Task defaults card (`data-kr-id="mock-task-defaults-KRModuleCard"`).
 */

import { useState } from 'react'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { PREFERENCE_SECTION_BAR } from '@/features/preferences/components/preferenceSectionStyles'
import { addBusinessDays, DEFAULT_TASK_DEFAULTS, DUE_BUSINESS_DAYS_MAX, DUE_BUSINESS_DAYS_MIN, parseDueBusinessDays, taskDefaultsChanged, type TaskDefaults } from '@test/user-settings/taskDefaults'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  choice: 'cursor-pointer text-[12.5px] text-(color:--kr-theme-text)',
  label: 'text-[12.5px] text-(color:--kr-theme-text)',
  days: 'px-[3px] py-[2px] h-[22px] w-[40px] rounded-[2px] border bg-(--kr-theme-card-surface) text-right text-[13px] tabular-nums text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active)',
  daysGood: 'border-(--kr-theme-line)',
  daysBad: 'border-(--kr-theme-danger)',
  hint: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  error: 'm-0 text-[12px] font-[600] text-(color:--kr-theme-danger)',
  status: 'm-0 text-[12px] text-(color:--kr-theme-text-muted)',
  sample: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface) text-[12px] leading-tight text-(color:--kr-theme-text)',
  sampleLabel: 'text-[10.5px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted)',
  sampleValue: 'font-[700]',
  save: 'min-h-[24px] px-[8px] py-[2px] cursor-pointer rounded-[2px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[12px] font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-[0.56]',
  undo: 'min-h-[24px] px-[8px] py-[2px] cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-transparent text-[12px] font-semibold text-(color:--kr-theme-text)',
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
  body: 'gap-[4px] grid',
  assignRow: 'gap-[3px] inline-flex items-center justify-self-start',
  dueRow: 'gap-[3px] inline-flex flex-wrap items-center justify-self-start',
  sample: 'mt-[2px] px-[6px] py-[3px] gap-x-[10px] gap-y-[1px] grid grid-cols-1 md:grid-cols-[auto_minmax(0,1fr)] max-w-[640px]',
  sampleRow: 'gap-[4px] flex flex-wrap items-baseline',
  actions: 'gap-[6px] flex items-center',
  hidden: 'invisible',
} as const

/** The values "saved" in this mockup, kept while the page is open (nothing reaches the API). */
let mockSaved: TaskDefaults = DEFAULT_TASK_DEFAULTS

/** A date as the sample line shows it: "Thu, Dec 10". */
function shortDay(date: Date): string {
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

/** See the file comment. */
export default function TaskDefaultsMock() {
  const [saved, setSaved] = useState<TaskDefaults>(mockSaved)
  const [assign, setAssign] = useState(saved.assignToMeWhenNoStaff)
  const [daysText, setDaysText] = useState(String(saved.dueInBusinessDays))
  const [status, setStatus] = useState<string | null>(null)
  const days = parseDueBusinessDays(daysText)
  // A box that does not read as a number counts as a change (it differs from what was saved) but cannot be saved.
  const dirty = days === null || taskDefaultsChanged(saved, { assignToMeWhenNoStaff: assign, dueInBusinessDays: days })
  useReportUnsavedChanges('mock-task-defaults', dirty)

  const today = new Date()
  const due = addBusinessDays(today, days ?? saved.dueInBusinessDays)

  /** Keeps the draft as the saved values (in this page only). */
  function saveDraft(): void {
    if (days === null) return
    mockSaved = { assignToMeWhenNoStaff: assign, dueInBusinessDays: days }
    setSaved(mockSaved)
    setStatus('Mockup: kept on this page only. Nothing was sent to KR Homebase.')
  }

  /** Puts back the saved values. */
  function undo(): void {
    setAssign(saved.assignToMeWhenNoStaff)
    setDaysText(String(saved.dueInBusinessDays))
    setStatus(null)
  }

  return (
    <KRModuleCard
      actions={(
        <div className={LAYOUT_STYLES.actions}>
          <button className={`${STYLES.undo} ${dirty ? '' : LAYOUT_STYLES.hidden}`} data-kr-action="undo-task-defaults" onClick={undo} type="button">
            Undo
          </button>
          <button className={`${STYLES.save} ${dirty ? '' : LAYOUT_STYLES.hidden}`} data-kr-action="save-task-defaults" disabled={days === null} onClick={saveDraft} type="button">
            Save Changes
          </button>
        </div>
      )}
      className={PREFERENCE_SECTION_BAR}
      component="TaskDefaultsMock"
      krId="mock-task-defaults"
      note="For tasks the AI suggests from your notes. A name or a date in the note always wins."
      title="Task defaults"
    >
      <div className={LAYOUT_STYLES.body}>
        {/* Assign row: who gets a suggested task when the note names no staff member */}
        <label className={`${LAYOUT_STYLES.assignRow} ${STYLES.choice}`} data-kr-element="task-defaults-assign-row">
          <input
            checked={assign}
            type="checkbox"
            onChange={(event) => {
              setAssign(event.target.checked)
              setStatus(null)
            }}
          />
          Assign a suggested task to me when the note names no staff member
        </label>

        {/* Due row: business days to the due date when the note gives no date */}
        <div className={`${LAYOUT_STYLES.dueRow} ${STYLES.label}`} data-kr-element="task-defaults-due-row">
          <label htmlFor="task-defaults-due-days">Due in</label>
          <input
            aria-describedby="task-defaults-due-hint"
            className={`${STYLES.days} ${days === null ? STYLES.daysBad : STYLES.daysGood}`}
            id="task-defaults-due-days"
            inputMode="numeric"
            maxLength={2}
            onChange={(event) => {
              setDaysText(event.target.value)
              setStatus(null)
            }}
            value={daysText}
          />
          <span>business days when the note gives no date</span>
        </div>

        {/* Result line: the problem, the save result, or the rule in words */}
        {days === null ? (
          <p className={STYLES.error} id="task-defaults-due-hint" role="alert">
            Enter a whole number of business days from {DUE_BUSINESS_DAYS_MIN} to {DUE_BUSINESS_DAYS_MAX}.
          </p>
        ) : status ? (
          <p className={STYLES.status} id="task-defaults-due-hint" role="status">
            {status}
          </p>
        ) : (
          <p className={STYLES.hint} id="task-defaults-due-hint">
            Saturdays and Sundays are skipped. A note written today, {shortDay(today)}, gets a task due {shortDay(due)}.
          </p>
        )}

        {/* Sample: what one suggested task would get from a made-up note */}
        <div className={`${LAYOUT_STYLES.sample} ${STYLES.sample}`} data-kr-element="task-defaults-sample">
          <span className={STYLES.sampleLabel}>Sample note</span>
          <span>&ldquo;Call the bank about the sample trust account.&rdquo;</span>
          <span className={STYLES.sampleLabel}>Suggested task</span>
          <span className={LAYOUT_STYLES.sampleRow}>
            <span>Assigned:</span>
            <span className={STYLES.sampleValue}>{assign ? 'you' : 'nobody yet (you choose)'}</span>
            <span>· Due:</span>
            <span className={STYLES.sampleValue}>{shortDay(due)}</span>
          </span>
        </div>
      </div>
    </KRModuleCard>
  )
}
