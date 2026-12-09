// file: apps/web/features/preferences/taskDefaults.ts
/**
 * The rules of the **Task defaults** card (User Settings → Preferences → Tasks; web patch 688, the requester, Dec 8,
 * 2026; voice notes plan V3d, `docs/20_Voice_Notes_Plan.md`): what a task the AI suggests from a note gets when the note
 * does not say. The value is the preference `suggestedTaskDefaults` (contracts `SuggestedTaskDefaultsPreference`,
 * API patch 124). Moved from the design in `apps/test/user-settings/taskDefaults.ts`. Who gets the task: Me, These
 * people (one or more staff users) or My task default (the requester, Dec 8, 2026).
 */

import {
  SUGGESTED_TASK_DUE_DAYS_MAX,
  SUGGESTED_TASK_DUE_DAYS_MIN,
  SUGGESTED_TASK_MAX_USERS,
  type SuggestedTaskAssignChoice,
  type SuggestedTaskDefaultsPreference,
  type WorkstreamAssignee,
} from '@krhomebase/contracts'

/**
 * Reads the business-days box.
 *
 * @param text - What the person typed.
 * @returns A whole number from 1 to 30, or null when the text is not one (the box then shows a problem).
 */
export function parseDueBusinessDays(text: string): number | null {
  const trimmed = text.trim()
  if (!/^\d{1,2}$/.test(trimmed)) return null
  const days = Number(trimmed)
  return days >= SUGGESTED_TASK_DUE_DAYS_MIN && days <= SUGGESTED_TASK_DUE_DAYS_MAX ? days : null
}

/**
 * The date a number of business days after a day. Saturdays and Sundays are skipped; firm holidays are not (the
 * requester's open decision).
 *
 * @param from - The note's date (only its calendar day is used).
 * @param days - Business days to add (0 or more).
 * @returns A new date at the same time of day.
 */
export function addBusinessDays(from: Date, days: number): Date {
  const result = new Date(from.getTime())
  let left = Math.max(0, Math.floor(days))
  while (left > 0) {
    result.setDate(result.getDate() + 1)
    const weekday = result.getDay()
    if (weekday !== 0 && weekday !== 6) left -= 1
  }
  return result
}

/**
 * True when two sets of defaults differ (the Unsaved Changes Standard: dirty means different from what was saved).
 *
 * @param saved - The values saved last.
 * @param draft - The values on the form.
 */
export function taskDefaultsChanged(saved: SuggestedTaskDefaultsPreference, draft: SuggestedTaskDefaultsPreference): boolean {
  if (saved.assignWhenNoStaff !== draft.assignWhenNoStaff || saved.dueInBusinessDays !== draft.dueInBusinessDays) return true
  if (saved.assignUserIds.length !== draft.assignUserIds.length) return true
  return saved.assignUserIds.some((id, index) => id !== draft.assignUserIds[index])
}

/**
 * The values to save for a choice (the requester, Dec 8, 2026: "Allow user to select default multiple user
 * assignment"). The people are kept only with "These people", so the saved value always passes the contract.
 *
 * @param choice - Me, These people or My task default.
 * @param people - The people chosen on the form (kept on the form while another choice is on, so switching back keeps them).
 * @param dueInBusinessDays - The business days read from the box.
 */
export function taskDefaultsDraft(choice: SuggestedTaskAssignChoice, people: readonly string[], dueInBusinessDays: number): SuggestedTaskDefaultsPreference {
  return { assignWhenNoStaff: choice, assignUserIds: choice === 'users' ? [...people] : [], dueInBusinessDays }
}

/**
 * Why the people cannot be saved, or null.
 *
 * @param choice - The choice on the form.
 * @param people - The people chosen.
 */
export function taskDefaultsPeopleProblem(choice: SuggestedTaskAssignChoice, people: readonly string[]): string | null {
  if (choice !== 'users') return null
  if (people.length === 0) return 'Choose at least one person, or another choice.'
  if (people.length > SUGGESTED_TASK_MAX_USERS) return `Choose at most ${SUGGESTED_TASK_MAX_USERS} people.`
  return null
}

/**
 * A person's name as the card shows it: "DK · Dan Krueger", or "A user no longer listed" when the staff list does not
 * have them (an account made inactive since).
 */
export function staffName(id: string, staff: readonly WorkstreamAssignee[]): string {
  const person = staff.find((candidate) => candidate.id === id)
  if (!person) return 'A user no longer listed'
  return person.staffCode ? `${person.staffCode} · ${person.displayName}` : person.displayName
}

/**
 * Who the sample task goes to, in words.
 *
 * @param draft - The values on the form.
 * @param staff - The staff list (for the names).
 * @param assignCreatorByDefault - The person's Task Settings ("Assign new tasks to me by default").
 */
export function assignedWords(draft: SuggestedTaskDefaultsPreference, staff: readonly WorkstreamAssignee[], assignCreatorByDefault: boolean): string {
  if (draft.assignWhenNoStaff === 'me') return 'you'
  if (draft.assignWhenNoStaff === 'task-default') return assignCreatorByDefault ? 'you (your Task Settings)' : 'nobody yet (your Task Settings)'
  if (draft.assignUserIds.length === 0) return 'nobody chosen yet'
  return draft.assignUserIds.map((id) => staffName(id, staff).replace(/^.* · /, '')).join(', ')
}
