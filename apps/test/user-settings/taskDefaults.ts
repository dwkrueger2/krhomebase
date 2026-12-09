// file: apps/test/user-settings/taskDefaults.ts
/**
 * Development only (the requester, Dec 8, 2026). The rules of the proposed **Task defaults** section of User Settings →
 * Preferences, for tasks the AI suggests from a note (voice notes plan, `docs/20_Voice_Notes_Plan.md`, V3d):
 *
 * - "Assign a suggested task to me when the note names no staff member" (on by default).
 * - "Due in N business days when the note gives no date" (2 by default, 1 to 30).
 *
 * No React; the mockup's section and its tests read these. Nothing is saved: the real preference (its key and the API
 * that applies it) is for the requester to decide.
 */

/** The defaults a person starts with. */
export interface TaskDefaults {
  /** Assign a suggested task to the note's writer when the note names no staff member. */
  assignToMeWhenNoStaff: boolean
  /** Business days from the note's date to the task's due date when the note gives no date. */
  dueInBusinessDays: number
}

/** The starting values (the requester, Dec 8, 2026: on, and 2 business days). */
export const DEFAULT_TASK_DEFAULTS: TaskDefaults = { assignToMeWhenNoStaff: true, dueInBusinessDays: 2 }

/** The fewest and most business days the box takes. */
export const DUE_BUSINESS_DAYS_MIN = 1
export const DUE_BUSINESS_DAYS_MAX = 30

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
  return days >= DUE_BUSINESS_DAYS_MIN && days <= DUE_BUSINESS_DAYS_MAX ? days : null
}

/**
 * The date a number of business days after a day. Saturdays and Sundays are skipped; firm holidays are not (whether
 * they should be is one of the requester's decisions).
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
export function taskDefaultsChanged(saved: TaskDefaults, draft: TaskDefaults): boolean {
  return saved.assignToMeWhenNoStaff !== draft.assignToMeWhenNoStaff || saved.dueInBusinessDays !== draft.dueInBusinessDays
}
