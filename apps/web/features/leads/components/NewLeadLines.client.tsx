'use client'
// file: apps/web/features/leads/components/NewLeadLines.client.tsx
/**
 * New leads, one line each, over the LeadStream's entries (web patch 724, docs/30): a lead that arrived in the last 30
 * days and has no entry in the list yet would otherwise not show there at all. Pressing a line opens the lead. Six at most;
 * the rest are counted and are on Show all. Once a lead has an entry, the entry takes the line's place.
 */

import type { Lead } from '@krhomebase/contracts'
import { leadNumber, leadSourceLabel } from '../leadRows'

const MAX_LINES = 6

const LAYOUT_STYLES = {
  box: 'mx-[6px] my-[4px] grid min-w-0',
  heading: 'px-[6px] py-[2px]',
  line: 'px-[6px] py-[2px] gap-[6px] flex w-full min-w-0 items-baseline',
  name: 'flex-none',
  words: 'min-w-0 flex-1',
  date: 'flex-none',
} as const

const STYLES = {
  box: 'rounded-[3px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface-elevated)',
  heading: 'text-[10px] font-black uppercase tracking-[.08em] text-(color:--kr-theme-communication-accent)',
  line: 'cursor-pointer border-0 border-t border-(--kr-theme-communication-line) bg-transparent text-left text-[11px] leading-tight text-(color:--kr-theme-communication-text) hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--kr-theme-communication-accent-strong)',
  name: 'font-bold',
  words: 'truncate text-(color:--kr-theme-communication-text-muted)',
  date: 'text-[10px] text-(color:--kr-theme-communication-text-subtle)',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

export interface NewLeadLinesProps {
  /** Newest first (`newLeads`). */
  leads: readonly Lead[]
  onOpen: (lead: Lead) => void
}

/** Draws the new leads' lines; nothing when there are none. */
export default function NewLeadLines({ leads, onOpen }: NewLeadLinesProps) {
  if (!leads.length) return null
  const more = leads.length - MAX_LINES
  return (
    <section aria-label="New leads" className={`${LAYOUT_STYLES.box} ${STYLES.box}`} data-kr-element="leadstream-new-leads">
      <span className={`${LAYOUT_STYLES.heading} ${STYLES.heading}`}>New leads{more > 0 ? ` (${more} more on Show all)` : ''}</span>
      {leads.slice(0, MAX_LINES).map((lead) => (
        <button className={`${LAYOUT_STYLES.line} ${STYLES.line}`} data-kr-element="leadstream-new-lead-row" key={lead.id} onClick={() => onOpen(lead)} title={`Open ${leadNumber(lead)} ${lead.displayName}`} type="button">
          <span className={`${LAYOUT_STYLES.name} ${STYLES.name}`}>{leadNumber(lead)} {lead.displayName}</span>
          <span className={`${LAYOUT_STYLES.words} ${STYLES.words}`}>{lead.summary?.trim() || leadSourceLabel(lead)}</span>
          <span className={`${LAYOUT_STYLES.date} ${STYLES.date}`}>{new Date(lead.receivedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
        </button>
      ))}
    </section>
  )
}
