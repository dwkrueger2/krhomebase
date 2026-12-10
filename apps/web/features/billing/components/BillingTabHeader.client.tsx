'use client'
// file: apps/web/features/billing/components/BillingTabHeader.client.tsx
// Ported unchanged from the old app (hb-components/KR-Billing/BillingTabHeader.client.tsx) with Billing (plan stages 2 to 4).
//
// Web patch 696 (B005, the requester, Dec 9, 2026: "make the client name a hyperlink that navigates back to the
// client's Contact Detail view"): the client number and name are a link-style button when the open client panel gives
// `BillingClientLinkContext` (BillingClientPanel finds the client's contact in the shared contact list). Without it, or
// when the contact is not in the list, they stay plain text.

//
// Web patch 698 (practice accounts, docs/19; the requester, Dec 9, 2026: "a bright color on the UI for the Billing
// tabs"): a practice account's header carries the striped PRACTICE pill after its name, on every tab
// (`BillingPracticeContext`, given by BillingClientPanel).

import { createContext, useContext, type ReactNode } from 'react'
import { PracticePill } from '@/components/ui/PracticeMark.client'

/** Opens the open billing client's contact (Contact Detail), or null when there is no contact to open. */
export const BillingClientLinkContext = createContext<(() => void) | null>(null)

/** True while the open billing client is a practice account (docs/19). */
export const BillingPracticeContext = createContext(false)

export interface BillingTabHeaderProps {
  clientNumber: string
  clientDisplayName: string
  matterNumbers: readonly string[]
  selectedMatter: string
  onMatterChange: (matterNumber: string) => void
  /** Small controls rendered right after the matter selector (e.g. a show/hide toggle). */
  filters?: ReactNode
  actions?: ReactNode
}

const STYLES = {
  toolbar: 'border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#eef3f7)] text-[11pt]',
  identity: 'font-semibold text-[var(--kr-theme-text,#243142)]',
  // B005: the same words as a link back to the contact (the code link's color and dotted underline, KRCodeLink).
  identityLink: 'p-0 border-0 bg-transparent cursor-pointer font-semibold text-left text-(color:--kr-theme-accent-dark) underline decoration-dotted underline-offset-2 hover:decoration-solid focus-visible:outline-2 focus-visible:outline-(--kr-theme-accent)',
  matterLabel: 'font-normal text-[var(--kr-theme-text,#243142)]',
  matterSelect: 'px-1.5 py-0.5 rounded-[2px] border border-[var(--kr-theme-line,#b8c3cd)] bg-[var(--kr-theme-card-surface,#ffffff)] text-[11pt] text-[var(--kr-theme-text,#243142)] outline-none focus:border-[var(--kr-theme-brand-primary,#21394f)] focus:ring-1 focus:ring-[var(--kr-theme-brand-primary,#21394f)]',
} as const

const LAYOUT_STYLES = {
  toolbar: 'px-2 py-1 gap-2 flex flex-wrap items-center justify-between',
  identity: 'gap-1 flex min-w-0 flex-wrap items-center',
  actions: 'gap-2 flex shrink-0 flex-wrap items-center',
} as const

/** Shared client/matter header used by every data-bearing Billing tab. */
export default function BillingTabHeader({
  actions,
  filters,
  clientDisplayName,
  clientNumber,
  matterNumbers,
  onMatterChange,
  selectedMatter,
}: BillingTabHeaderProps) {
  const openContact = useContext(BillingClientLinkContext)
  const practice = useContext(BillingPracticeContext)
  return (
    <header className={`${LAYOUT_STYLES.toolbar} ${STYLES.toolbar}`} data-kr-element="billing-tab-header">
      <div className={LAYOUT_STYLES.identity}>
        {openContact ? (
          <span className={STYLES.identity}>
            <button className={STYLES.identityLink} data-kr-action="billing-open-contact" onClick={openContact} title={`Open ${clientDisplayName}'s contact details`} type="button">
              {clientNumber} {clientDisplayName}
            </button>{' '}
            ·
          </span>
        ) : (
          <span className={STYLES.identity}>{clientNumber} {clientDisplayName} ·</span>
        )}
        {practice ? <PracticePill /> : null}
        <label className={STYLES.matterLabel} htmlFor="billing-matter-selector"> Matter </label>
        <select
          aria-label="Select billing matter"
          className={STYLES.matterSelect}
          id="billing-matter-selector"
          value={selectedMatter}
          onChange={(event) => onMatterChange(event.target.value)}
        >
          <option value="ALL">All</option>
          {matterNumbers.map((matter) => <option key={matter} value={matter}>{matter}</option>)}
        </select>
        {filters}
      </div>
      {actions ? <div className={LAYOUT_STYLES.actions}>{actions}</div> : null}
    </header>
  )
}

