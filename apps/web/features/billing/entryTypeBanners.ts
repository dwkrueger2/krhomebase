// file: apps/web/features/billing/entryTypeBanners.ts
/**
 * The banner colors of the billing entry types (web patch 720; the requester, Dec 23, 2026: "Work into the plan color
 * styles ... Make No Charge and Pro Bono have the same color"). One map, because two places must always agree: the entry
 * dialog's header (`EditTimeAndFeeDialog`) and the entry type cards of the billing Help tab (`BillingHelp`).
 *
 * To change a color, change the token named in both the `border-l` and the `color-mix` fill; the percentage is how
 * strong the fill is. The fills mix into the card surface, so each works in the light and the dark theme.
 */
import type { BillingEntryKind, NoChargeReason } from '@krhomebase/contracts'
import type { FLAT_FEE_WORK } from './flatFeeWork'

/** What the entry dialog's Entry type list offers. */
export type EntryTypeChoice = BillingEntryKind | typeof FLAT_FEE_WORK | NoChargeReason

const BASE = 'border-b border-l-[3px] border-[var(--kr-theme-line,#d7dee5)] pl-[9px]'
// Taupe, one value for both reasons: work that bills nothing under no fee.
const NO_CHARGE = `${BASE} border-l-(--kr-theme-accent) bg-[color-mix(in_srgb,var(--kr-theme-accent)_24%,var(--kr-theme-card-surface))]`

export const ENTRY_TYPE_BANNERS: Record<EntryTypeChoice, string> = {
  // Neutral grey with a navy bar (mixed with the text color, so the bar still shows in the dark theme).
  Time: `${BASE} border-l-[color-mix(in_srgb,var(--kr-theme-brand-primary)_60%,var(--kr-theme-text))] bg-[var(--kr-theme-muted-surface,#eef3f7)]`,
  'No Charge': NO_CHARGE,
  'Pro Bono': NO_CHARGE,
  // The fee and the work under it share Sea Teal: strong for the fee, pale for its work.
  'Flat Fee Service': `${BASE} border-l-(--kr-theme-teal) bg-[color-mix(in_srgb,var(--kr-theme-teal)_42%,var(--kr-theme-card-surface))]`,
  'Flat Fee Work': `${BASE} border-l-(--kr-theme-teal) bg-[color-mix(in_srgb,var(--kr-theme-teal)_16%,var(--kr-theme-card-surface))]`,
  'Expense Recovery': `${BASE} border-l-(--kr-theme-accent2) bg-[color-mix(in_srgb,var(--kr-theme-accent2)_16%,var(--kr-theme-card-surface))]`,
}
