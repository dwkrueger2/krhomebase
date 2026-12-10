// file: apps/web/features/billing/tidyBillingEntry.ts
/**
 * Tidy in the billing entry dialog (docs/21_WorkStream_WIP_Plan.md, stage B; B002, the requester, Dec 9, 2026): "The
 * Tidy up will do the AI work now. And if there are other fields on this form that change (such as Hours, Rate, or
 * Time ...) it will add the orange dashed and blue text like we do in the Create contact AI".
 *
 * Pure rules, so they are tested without a browser: which fields the AI's answer changes (the description, the hours
 * and the category; the requester's answer "Description, hours, category (Recommended)"), and the date of the work the
 * AI is told. Nothing here calls the API.
 */

import type { BillingNoteSuggestionData } from '@krhomebase/contracts'
import type { BillingTimeEntry } from './types'

/** The fields Tidy may change, each marked until the person changes it. */
export type TidyField = 'description' | 'hours' | 'activityCategory'

/** What one Tidy answer does to the entry: the values to lay over it and the fields it changed. */
export interface TidyResult {
  patch: Partial<Pick<BillingTimeEntry, TidyField>>
  changed: TidyField[]
}

/**
 * The changes an answer makes. A field is changed only when the answer has a value and it differs from the entry's:
 * an empty description, hours the model did not give (null), or no category leave the entry as it is. Hours are left
 * alone on a flat fee whose time is not tracked (the dialog sends no hours for it).
 */
export function tidyResult(entry: Pick<BillingTimeEntry, TidyField | 'kind' | 'internalTimeTracked'>, answer: Pick<BillingNoteSuggestionData, 'description' | 'hours' | 'activityCategory'>): TidyResult {
  const patch: TidyResult['patch'] = {}
  const changed: TidyField[] = []
  const description = answer.description.trim()
  if (description && description !== entry.description.trim()) {
    patch.description = description
    changed.push('description')
  }
  const hoursCount = entry.kind !== 'Flat Fee Service' || Boolean(entry.internalTimeTracked)
  if (hoursCount && answer.hours !== null && Number.isFinite(answer.hours) && answer.hours >= 0) {
    // The dialog takes tenths of an hour (six minutes); the model's figure is put on the nearest tenth.
    const hours = Math.round(answer.hours * 10) / 10
    if (hours !== entry.hours) {
      patch.hours = hours
      changed.push('hours')
    }
  }
  const category = answer.activityCategory?.trim() ?? ''
  if (category && category !== entry.activityCategory) {
    patch.activityCategory = category
    changed.push('activityCategory')
  }
  return { patch, changed }
}

/**
 * The dialog's date (MM/DD/YYYY) as the AI is told it (YYYY-MM-DD); today when the date cannot be read.
 *
 * @param date - The Transaction date box.
 * @param now - Today (for tests).
 */
export function workDateForTidy(date: string, now = new Date()): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(date.trim())
  if (match) return `${match[3]}-${match[1]}-${match[2]}`
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}
