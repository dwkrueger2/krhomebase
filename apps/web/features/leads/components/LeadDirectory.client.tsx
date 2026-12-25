'use client'
// file: apps/web/features/leads/components/LeadDirectory.client.tsx
/**
 * The LeadStream section's **Show all** tab (web patch 724, docs/30; the requester, Dec 24, 2026): the header with the
 * boxes Leads and Proposals Sent, the five-result search, and the full list. Moved out of `LeadsPanel` when the section got
 * its two tabs; the panel keeps the data and every handler.
 *
 *  - **Leads:** open leads whose proposal has not gone out, newest first. "Show converted and closed" adds the others.
 *  - **Proposals Sent:** proposals not yet accepted or declined, the longest out first, with the days since they went out.
 *    A contact's own proposal without a lead is here too; its row opens the contact.
 *  - The search looks through both boxes. A saved person who is not a lead is found with Add Lead.
 *  - Every lead is loaded, so the counts are right; "Load more leads" shows only if the list was too long to finish (D10).
 */

import { KRModuleHero } from '@/components/ui/KRModuleHero.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { moreLeadsLine, type KRLeadContact } from '../leadRows'
import LeadLedger, { type LeadDirectoryFilter } from './LeadLedger.client'
import LeadSearch from './LeadSearch.client'

const LAYOUT_STYLES = {
  directory: 'gap-[6px] grid min-w-0',
  searchRow: 'gap-[6px] grid min-w-0 grid-cols-1 items-center md:grid-cols-[minmax(0,1fr)_auto]',
  closed: 'gap-[3px] inline-flex items-center',
  moreRow: 'gap-[6px] flex flex-wrap items-center',
} as const

const STYLES = {
  status: 'text-[11px] leading-[1.3] text-(color:--kr-theme-text-muted)',
  checkLabel: 'text-[12px] text-(color:--kr-theme-text) cursor-pointer',
  button: 'px-[10px] py-[3px] min-h-[26px] inline-flex items-center rounded-[2px] border border-(--kr-theme-line) bg-transparent text-[11px] font-extrabold text-(color:--kr-theme-text) cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

export interface LeadDirectoryProps {
  leadRows: KRLeadContact[]
  proposalRows: KRLeadContact[]
  filter: LeadDirectoryFilter
  onFilterChange: (filter: LeadDirectoryFilter) => void
  canAddLead: boolean
  /** Closed leads (converted, Won, Lost, Archived) are listed too. */
  showClosed: boolean
  onShowClosedChange: (show: boolean) => void
  loading: boolean
  /** Leads loaded so far, and whether older ones were left out. */
  loadedCount: number
  hasMore: boolean
  loadingMore: boolean
  onLoadMore: () => void
  onAddLead: () => void
  onSelectRow: (row: KRLeadContact) => void
}

/**
 * Draws the directory: header boxes, search, list and the line for older leads.
 *
 * @param props - The rows of both boxes, the chosen box, and the panel's handlers.
 */
export default function LeadDirectory({ canAddLead, filter, hasMore, leadRows, loadedCount, loading, loadingMore, onAddLead, onFilterChange, onLoadMore, onSelectRow, onShowClosedChange, proposalRows, showClosed }: LeadDirectoryProps) {
  return (
    <div className={LAYOUT_STYLES.directory} data-kr-element="lead-directory-workspace">
      {/* Header: the two boxes choose the list */}
      <KRModuleHero
        data_kr_id="LeadsPanel-hero"
        description="Every open lead, and every proposal still waiting for an answer."
        eyebrow="LeadStream"
        stats={[
          { id: 'leads', label: 'Leads', value: leadRows.length, active: filter === 'leads', ariaLabel: 'Show Leads', onClick: () => onFilterChange('leads') },
          { id: 'proposals', label: 'Proposals Sent', value: proposalRows.length, active: filter === 'proposals', ariaLabel: 'Show Proposals Sent', onClick: () => onFilterChange('proposals') },
        ]}
        title="Lead directory"
      />
      {/* Search and the closed leads' tick box */}
      <div className={LAYOUT_STYLES.searchRow} data-kr-element="lead-directory-search-row">
        <LeadSearch onSelect={onSelectRow} rows={[...leadRows, ...proposalRows]} />
        <label className={`${LAYOUT_STYLES.closed} ${STYLES.checkLabel}`} title="Also list leads that became clients, and leads that are Won, Lost or Archived.">
          <input checked={showClosed} disabled={loading} onChange={(event) => onShowClosedChange(event.target.checked)} type="checkbox" />
          Show converted and closed
        </label>
      </div>
      {loading ? <RainbowBusySpinner busy label="Loading leads..." size={16} /> : null}
      <LeadLedger canAddLead={canAddLead} filter={filter} key={filter} onAddLead={onAddLead} onSelectRow={onSelectRow} rows={filter === 'leads' ? leadRows : proposalRows} />
      {/* Older leads, only when the list was too long to load whole (D10) */}
      {hasMore ? (
        <div className={LAYOUT_STYLES.moreRow} data-kr-element="lead-directory-more">
          <button className={STYLES.button} disabled={loadingMore} onClick={onLoadMore} type="button">Load more leads</button>
          <span className={STYLES.status}>{moreLeadsLine(loadedCount, true)}</span>
          {loadingMore ? <RainbowBusySpinner busy size={14} /> : null}
        </div>
      ) : null}
    </div>
  )
}
