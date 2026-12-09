// file: apps/web/features/preferences/taskDefaults.ts
/**
 * The rules of the **Task defaults** card (User Settings → Preferences → Tasks; web patch 688, the requester, Dec 8,
 * 2026; voice notes plan V3d, `docs/20_Voice_Notes_Plan.md`): what a task the AI suggests from a note gets when the note
 * does not say. The value is the preference `suggestedTaskDefaults` (contracts `SuggestedTaskDefaultsPreference`,
 * API patch 124). Moved from the design in `apps/test/user-settings/taskDefaults.ts`.
 */

import { SUGGESTED_TASK_DUE_DAYS_MAX, SUGGESTED_TASK_DUE_DAYS_MIN, type SuggestedTaskDefaultsPreference } from '@krhomebase/contracts'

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
  return saved.assignToMeWhenNoStaff !== draft.assignToMeWhenNoStaff || saved.dueInBusinessDays !== draft.dueInBusinessDays
}
