'use client'
// file: apps/web/features/preferences/components/TaskDefaultsCard.client.tsx
/**
 * User Settings → Preferences → Tasks → **Task defaults** (web patch 688; the requester, Dec 8, 2026; voice notes plan
 * V3d): what a task the AI suggests from the person's note gets when the note does not say. A name or a date in the
 * note always wins.
 *
 * - "When the note names no staff member, assign it to": **Me** (the default), **These people** (one or more staff
 *   users, chosen from the staff list and shown as chips; the requester, Dec 8, 2026: "let the user set the task to
 *   another user or task default" and "Allow user to select default multiple user assignment") or **My task default**
 *   (the Task Settings card above: you, or nobody).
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
import {
  SUGGESTED_TASK_DUE_DAYS_MAX,
  SUGGESTED_TASK_DUE_DAYS_MIN,
  SUGGESTED_TASK_MAX_USERS,
  type SuggestedTaskAssignChoice,
} from '@krhomebase/contracts'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { PreferencesApiError } from '@/features/preferences/api.client'
import { PREFERENCE_SECTION_BAR } from '@/features/preferences/components/preferenceSectionStyles'
import { usePreferences } from '@/features/preferences/PreferencesProvider.client'
import {
  addBusinessDays,
  assignedWords,
  parseDueBusinessDays,
  staffName,
  taskDefaultsChanged,
  taskDefaultsDraft,
  taskDefaultsPeopleProblem,
} from '@/features/preferences/taskDefaults'
import { useTaskStaff } from '@/features/tasks/useTaskStaff.client'
import { L } from '@/lib/KRUtilities'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  choice: 'cursor-pointer text-[12.5px] text-(color:--kr-theme-text)',
  label: 'text-[12.5px] text-(color:--kr-theme-text)',
  legend: 'p-0 text-[12.5px] font-[600] text-(color:--kr-theme-text)',
  chip: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface) text-[12px] leading-tight text-(color:--kr-theme-text)',
  chipRemove: 'cursor-pointer border-0 bg-transparent text-(color:--kr-theme-text-muted) hover:text-(color:--kr-theme-danger) disabled:cursor-not-allowed',
  add: 'px-[3px] py-[2px] h-[22px] max-w-[220px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active) disabled:opacity-60',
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
  assignGroup: 'm-0 p-0 gap-[2px] grid border-0 min-w-0',
  assignRow: 'gap-[3px] inline-flex items-center justify-self-start',
  peopleRow: 'ml-[18px] gap-[3px] flex flex-wrap items-center',
  chip: 'pl-[5px] pr-[2px] py-[1px] gap-[2px] inline-flex items-center',
  chipRemove: 'px-[2px] inline-flex items-center',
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
  const [choice, setChoice] = useState<SuggestedTaskAssignChoice>(saved.assignWhenNoStaff)
  const [people, setPeople] = useState<readonly string[]>(saved.assignUserIds)
  const [daysText, setDaysText] = useState(String(saved.dueInBusinessDays))
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const { staff, failed: staffFailed, want: wantStaff } = useTaskStaff()

  // The staff list names the chosen people and fills the Add list; it is read once per page.
  useEffect(() => wantStaff(), [wantStaff])

  // A newer saved value (this card's save, or another copy in a pop-out) replaces the form.
  useEffect(() => {
    setChoice(saved.assignWhenNoStaff)
    setPeople(saved.assignUserIds)
    setDaysText(String(saved.dueInBusinessDays))
  }, [saved])

  const days = parseDueBusinessDays(daysText)
  const draft = taskDefaultsDraft(choice, people, days ?? saved.dueInBusinessDays)
  const peopleProblem = taskDefaultsPeopleProblem(choice, people)
  // A box that does not read as a number differs from what was saved, so it counts as a change, but cannot be saved.
  const dirty = days === null || taskDefaultsChanged(saved, draft)
  const canSave = days !== null && peopleProblem === null && !saving
  useReportUnsavedChanges('user-task-defaults', dirty)
  const addable = staff.filter((person) => !people.includes(person.id))

  const today = new Date()
  const due = addBusinessDays(today, days ?? saved.dueInBusinessDays)

  /** Saves the draft. */
  async function saveDraft(): Promise<void> {
    if (!canSave || days === null) return
    const next = taskDefaultsDraft(choice, people, days)
    setSaving(true)
    setError(null)
    try {
      await save({ suggestedTaskDefaults: next })
      setStatus('Task defaults saved to your account.')
    } catch (caught) {
      L(`[TASK_DEFAULTS:150] save failed error=${caught instanceof Error ? caught.message : 'unknown'}`)
      setError(caught instanceof PreferencesApiError ? caught.message : 'Task defaults were not saved. Try again.')
    } finally {
      setSaving(false)
    }
  }

  /** Chooses Me, These people or My task default. */
  function choose(next: SuggestedTaskAssignChoice): void {
    setChoice(next)
    setStatus(null)
  }

  /** Adds a person to "These people" and chooses it. */
  function addPerson(id: string): void {
    if (!id || people.includes(id) || people.length >= SUGGESTED_TASK_MAX_USERS) return
    setPeople([...people, id])
    setChoice('users')
    setStatus(null)
  }

  /** Takes a person off "These people". */
  function removePerson(id: string): void {
    setPeople(people.filter((candidate) => candidate !== id))
    setStatus(null)
  }

  /** Puts back the saved values. */
  function undo(): void {
    setChoice(saved.assignWhenNoStaff)
    setPeople(saved.assignUserIds)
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
          <button className={`${STYLES.save} ${dirty ? '' : LAYOUT_STYLES.hidden}`} data-kr-action="save-task-defaults" disabled={!canSave} onClick={() => void saveDraft()} type="button">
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
        {/* Assign group: who gets a suggested task when the note names no staff member */}
        <fieldset className={LAYOUT_STYLES.assignGroup} data-kr-element="task-defaults-assign-row">
          <legend className={STYLES.legend}>When the note names no staff member, assign the task to</legend>
          <label className={`${LAYOUT_STYLES.assignRow} ${STYLES.choice}`}>
            <input checked={choice === 'me'} disabled={saving} name="task-defaults-assign" onChange={() => choose('me')} type="radio" />
            Me
          </label>
          <label className={`${LAYOUT_STYLES.assignRow} ${STYLES.choice}`}>
            <input checked={choice === 'users'} disabled={saving} name="task-defaults-assign" onChange={() => choose('users')} type="radio" />
            These people
          </label>

          {/* People: the chosen people as chips, and a list to add one more */}
          <div className={LAYOUT_STYLES.peopleRow} data-kr-element="task-defaults-people">
            {people.map((id) => (
              <span className={`${LAYOUT_STYLES.chip} ${STYLES.chip}`} data-kr-element="task-defaults-person" key={id}>
                {staffName(id, staff)}
                <button
                  aria-label={`Remove ${staffName(id, staff)}`}
                  className={`${LAYOUT_STYLES.chipRemove} ${STYLES.chipRemove}`}
                  disabled={saving}
                  onClick={() => removePerson(id)}
                  title="Remove"
                  type="button"
                >
                  <KRHomebaseIcon className="size-[10px]" name="close" />
                </button>
              </span>
            ))}
            <select
              aria-label="Add a person"
              className={STYLES.add}
              data-kr-element="task-defaults-add-person"
              disabled={saving || addable.length === 0 || people.length >= SUGGESTED_TASK_MAX_USERS}
              onChange={(event) => addPerson(event.target.value)}
              value=""
            >
              <option value="">{staffFailed ? 'Staff list not read' : people.length === 0 ? 'Choose a person...' : 'Add another person...'}</option>
              {addable.map((person) => (
                <option key={person.id} value={person.id}>
                  {staffName(person.id, staff)}
                </option>
              ))}
            </select>
          </div>

          <label className={`${LAYOUT_STYLES.assignRow} ${STYLES.choice}`}>
            <input checked={choice === 'task-default'} disabled={saving} name="task-defaults-assign" onChange={() => choose('task-default')} type="radio" />
            My task default ({data.preferences.assignCreatorByDefault ? 'me' : 'nobody'}, from Task Settings)
          </label>
        </fieldset>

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
        {peopleProblem && choice === 'users' && dirty ? (
          <p className={STYLES.error} id="task-defaults-due-hint" role="alert">
            {peopleProblem}
          </p>
        ) : staffFailed ? (
          <p className={STYLES.error} id="task-defaults-due-hint" role="alert">
            The staff list could not be read, so names may be missing. Open this page again to try once more.
          </p>
        ) : days === null ? (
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
            <span className={STYLES.sampleValue}>{assignedWords(draft, staff, data.preferences.assignCreatorByDefault)}</span>
            <span>· Due:</span>
            <span className={STYLES.sampleValue}>{shortDay(due)}</span>
          </span>
        </div>
      </div>
    </KRModuleCard>
  )
}
