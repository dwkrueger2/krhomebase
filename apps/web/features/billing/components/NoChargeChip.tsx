// file: apps/web/features/billing/components/NoChargeChip.tsx
// Web patch 719 (the requester, Dec 23, 2026): the chip of a No Charge or Pro Bono entry, the same in Time & Fees, Add
// Open Time & Fees, the invoice editor and Reclassify Selected. It sits before the description, as the WS chip does: the
// Status column has no room for it, and the entry's billing status stays in view because the entry still goes on an invoice.

import { noChargeReasonOf, noChargeTip } from '../noCharge'
import type { BillingTimeEntry } from '../types'

const STYLES = {
  chip: 'px-1 inline-block whitespace-nowrap rounded-[2px] border border-dashed border-[var(--kr-theme-brand-primary,#21394f)] text-[8.5pt] font-semibold leading-none text-[var(--kr-theme-brand-primary,#21394f)]',
} as const

const LAYOUT_STYLES = {
  chip: 'mr-[4px]',
} as const

/** Draws "No Charge" or "Pro Bono" with the entry's hours and value in its tip; nothing for any other entry. */
export default function NoChargeChip({ entry }: { entry: Pick<BillingTimeEntry, 'kind' | 'includedIn' | 'noChargeReason' | 'hours' | 'rate'> }) {
  const reason = noChargeReasonOf(entry)
  if (!reason) return null
  return (
    <span className={`${LAYOUT_STYLES.chip} ${STYLES.chip}`} data-kr-element="no-charge-chip" title={noChargeTip(entry, reason)}>
      {reason}
    </span>
  )
}
