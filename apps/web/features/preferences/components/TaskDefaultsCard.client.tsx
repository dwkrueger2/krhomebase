'use client'
// file: apps/web/features/preferences/components/TaskDefaultsCard.client.tsx
/**
 * User Settings → Preferences → Tasks → **Task defaults** (web patch 688; the requester, Dec 8, 2026; voice notes plan
 * V3d): what a task the AI suggests from the person's note gets when the note does not say. A name or a date in the
 * note always wins.
 *
 * - "Assign a suggested task to me when the note names no staff member" (on by default).
 * - "Due in N business days when the note gives no date" (2 by default; 1 to 30; Saturdays and Sundays skipped).
 *
 * Under them, one sample line shows what a suggested task would get from a made-up note. Saved as the preference
 * `suggestedTaskDefaults` (API patch 124). The suggested tasks themselves (stage V3d) are not built yet; they read it.
 *
 * Follows the Unsaved Changes Standard: Undo and Save Changes (Signal Orange) show only while a value differs from the
 * saved one, their place kept, and the card reports its draft (`useReportUnsavedChanges`), so the Preferences nav,
 * the User Settings tabs and Log out ask "Leave without saving?" first. Designed in `apps/test/user-settings`.
 *
 * @returns The Task defaults card (`data-kr-id="user-task-defaults-KRModuleCard"`).
 */

import { useEffect, useState } from 'react'
import { SUGGESTED_TASK_DUE_DAYS_MAX, SUGGESTED_TASK_DUE_DAYS_MIN, type SuggestedTaskDefaultsPreference } from '@krhomebase/contracts'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { PreferencesApiError } from '@/features/preferences/api.client'
import { PREFERENCE_SECTION_BAR } from '@/features/preferences/components/preferenceSectionStyles'
import { usePreferences } from '@/features/preferences/PreferencesProvider.client'
import { addBusinessDays, parseDueBusinessDays, taskDefaultsChanged } from '@/features/preferences/taskDefaults'
import { L } from '@/lib/KRUtilities'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  choice: 'cursor-pointer text-[12.5px] text-(color:--kr-theme-text)',
  label: 'text-[12.5px] text-(color:--kr-theme-text)',
  days: 'px-[3px] py-[2px] h-[22px] w-[40px] rounded-[2px] border bg-(--kr-theme-card-surface) text-right text-[13px] tabular-nums text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active) disabled:opacity-60',
  daysGood: 'border-(--kr-theme-line)',
  daysBad: 'border-(--kr-theme-danger)',
  hint: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  error: 'm-0 text-[12px] font-[600] text-(color:--kr-theme-danger)',
  status: 'm-0 text-[12px] text-(color:--kr-theme-text-muted)',
  sample: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface) text-[12px] leading-tight text-(color:--kr-theme-text)',
  sampleLabel: 'text-[10.5px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted)',
  sampleValue: 'font-[700]',
  save: 'min-h-[24px] px-[8px] py-[2px] cursor-pointer whitespace-nowrap rounded-[2px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[12px] font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-[0.56]',
  undo: 'min-h-[24px] px-[8px] py-[2px] cursor-pointer whitespace-nowrap rounded-[2px] border border-(--kr-theme-line) bg-transparent text-[12px] font-semibold text-(color:--kr-theme-text) disabled:cursor-not-allowed disabled:opacity-[0.56]',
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

/** A date as the sample line shows it: "Thu, Dec 10". */
function shortDay(date: Date): string {
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

/** See the file comment. */
export default function TaskDefaultsCard() {
  const { data, save } = usePreferences()
  const saved = data.preferences.suggestedTaskDefaults
  const [assign, setAssign] = useState(saved.assignToMeWhenNoStaff)
  const [daysText, setDaysText] = useState(String(saved.dueInBusinessDays))
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // A newer saved value (this card's save, or another copy in a pop-out) replaces the form.
  useEffect(() => {
    setAssign(saved.assignToMeWhenNoStaff)
    setDaysText(String(saved.dueInBusinessDays))
  }, [saved])

  const days = parseDueBusinessDays(daysText)
  // A box that does not read as a number differs from what was saved, so it counts as a change, but cannot be saved.
  const dirty = days === null || taskDefaultsChanged(saved, { assignToMeWhenNoStaff: assign, dueInBusinessDays: days })
  useReportUnsavedChanges('user-task-defaults', dirty)

  const today = new Date()
  const due = addBusinessDays(today, days ?? saved.dueInBusinessDays)

  /** Saves the draft. */
  async function saveDraft(): Promise<void> {
    if (days === null || saving) return
    const next: SuggestedTaskDefaultsPreference = { assignToMeWhenNoStaff: assign, dueInBusinessDays: days }
    setSaving(true)
    setError(null)
    try {
      await save({ suggestedTaskDefaults: next })
      setStatus('Task defaults saved to your account.')
    } catch (caught) {
      L(`[TASK_DEFAULTS:107] save failed error=${caught instanceof Error ? caught.message : 'unknown'}`)
      setError(caught instanceof PreferencesApiError ? caught.message : 'Task defaults were not saved. Try again.')
    } finally {
      setSaving(false)
    }
  }

  /** Puts back the saved values. */
  function undo(): void {
    setAssign(saved.assignToMeWhenNoStaff)
    setDaysText(String(saved.dueInBusinessDays))
    setStatus(null)
    setError(null)
  }

  return (
    <KRModuleCard
      actions={(
        <div className={LAYOUT_STYLES.actions}>
          {saving ? <RainbowBusySpinner busy hideWhenIdle={false} label="Saving..." size={14} /> : null}
          <button className={`${STYLES.undo} ${dirty ? '' : LAYOUT_STYLES.hidden}`} data-kr-action="undo-task-defaults" disabled={saving} onClick={undo} type="button">
            Undo
          </button>
          <button className={`${STYLES.save} ${dirty ? '' : LAYOUT_STYLES.hidden}`} data-kr-action="save-task-defaults" disabled={days === null || saving} onClick={() => void saveDraft()} type="button">
            Save Changes
          </button>
        </div>
      )}
      className={PREFERENCE_SECTION_BAR}
      component="TaskDefaultsCard"
      krId="user-task-defaults"
      note="For tasks the AI suggests from your notes. A name or a date in the note always wins."
      title="Task defaults"
    >
      <div className={LAYOUT_STYLES.body}>
        {/* Assign row: who gets a suggested task when the note names no staff member */}
        <label className={`${LAYOUT_STYLES.assignRow} ${STYLES.choice}`} data-kr-element="task-defaults-assign-row">
          <input
            checked={assign}
            disabled={saving}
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
            disabled={saving}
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
            Enter a whole number of business days from {SUGGESTED_TASK_DUE_DAYS_MIN} to {SUGGESTED_TASK_DUE_DAYS_MAX}.
          </p>
        ) : error ? (
          <p className={STYLES.error} id="task-defaults-due-hint" role="alert">
            {error}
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
