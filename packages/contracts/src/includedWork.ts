// file: packages/contracts/src/includedWork.ts
/**
 * Flat Fee Work on invoices (docs/26_Flat_Fee_Work_Plan.md, stage A2; the requester, Dec 21, 2026): what a client sees of
 * the work included in a flat fee. It is chosen per matter (`matter.included_work_view`, migration 170) and may be
 * changed for one invoice (`invoice.included_work_view`; null follows the matter). The work never adds to a bill: every
 * choice prints the same totals.
 *
 *  - `hidden` (the default, and what every matter did before): nothing is printed.
 *  - `total`: "Work included in this fee: 12.4 hours." under the fee's line.
 *  - `detail`: each piece of work (date, staff, description, hours), then the hours together and "Included in the flat
 *    fee; no additional charge." No rates and no amounts are ever printed.
 */

import { z } from 'zod'

export const INCLUDED_WORK_VIEWS = ['hidden', 'total', 'detail'] as const

export const IncludedWorkView = z
  .enum(INCLUDED_WORK_VIEWS)
  .describe('What the client sees of Flat Fee Work on an invoice: hidden (nothing), total (the hours under the fee), or detail (each piece of work, its hours and the total; never rates or amounts).')
export type IncludedWorkView = z.infer<typeof IncludedWorkView>

/** What the screens call each choice. */
export const INCLUDED_WORK_VIEW_LABELS: Record<IncludedWorkView, string> = {
  hidden: 'Hidden',
  total: 'Total hours',
  detail: 'Work detail',
}

/** The words printed under a flat fee in the Work detail view, and with Total hours. */
export const INCLUDED_WORK_NOTE = 'Included in the flat fee; no additional charge.'

/**
 * The view an invoice prints: its own choice, else its matter's, else Hidden. An unknown value (an older or newer API)
 * reads as Hidden, so nothing is shown by mistake.
 */
export function includedWorkViewOf(invoiceView: string | null | undefined, matterView: string | null | undefined): IncludedWorkView {
  return readIncludedWorkView(invoiceView) ?? readIncludedWorkView(matterView) ?? 'hidden'
}

/** A stored choice as a view, or null when there is none (or it is not one of the three). */
export function readIncludedWorkView(value: string | null | undefined): IncludedWorkView | null {
  const rVal = (INCLUDED_WORK_VIEWS as readonly string[]).includes(value ?? '') ? (value as IncludedWorkView) : null
  return rVal
}
