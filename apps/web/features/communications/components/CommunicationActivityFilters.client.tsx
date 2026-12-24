'use client'
// file: apps/web/features/communications/components/CommunicationActivityFilters.client.tsx
/**
 * The sticky activity filter row above the thread: All activity, the seven types, and Collapsed view.
 *
 * Ported from the old `hb-components/KR-Communications/CommunicationActivityFilters.client.tsx`. Unchanged: the
 * labels, the order, one filter at a time, Collapsed view as a pressed toggle, the sticky row with its shadow, and the
 * `data-kr-*` markers. Changed: the type colors come from `ACTIVITY_TYPE_STYLES` (the panel's custom properties) instead
 * of literal hex classes; the glyphs are SVG icons; the buttons are 24px tall with 11px text and 3px corners (Density
 * Contract; they were about 22px with 10px text and 5px corners). The parent now reloads the list from the API for the
 * chosen type (the old parent filtered the loaded entries in the browser, which paging would make incomplete).
 *
 * Changed Nov 30, 2026 (web patch 596): All and the seven types are the shared `WorkstreamTypeButtons`, the same
 * buttons as the client tab's SHOW row and the composer's "Log as" row.
 *
 * Changed Dec 7, 2026 (web patch 680, API patch 121; the requester: "need a filter for LEADs ... I think we can add a
 * Leads Button"): a **Leads** toggle after the types shows only the entries that belong to a lead (the feed's `owner`).
 * It is drawn only where the parent offers it (the firm feed); pressed, it takes the lead chip's color, and All activity
 * is not lit.
 *
 * Changed Dec 13, 2026 (web patch 706, the requester: one WorkStream, the same on both screens): a client's WorkStream tab
 * draws this row too, in place of its own SHOW bar. `actions` (the tab's Email) sits at the right end, and `barRef` gives
 * the row to `useWorkstreamColumns`, which places Entry Context under it.
 *
 * LeadStream (docs/28, web patch 723, the requester, Dec 24, 2026): a client's tab has a **LeadStream** toggle here, for the entries written while the client was
 * a lead; it is grey, with a tip, when there are none. The firm feed's Leads button is now called LeadStream too.
 */

import type { ReactNode } from 'react'
import type { WorkstreamCommunicationActivityType } from '../communicationTypes'
import WorkstreamTypeButtons, { toggledTypes } from './WorkstreamTypeButtons.client'

interface CommunicationActivityFiltersProps {
  /** The types shown; empty means All (multi-select since Nov 13, 2026: the requester's WorkStream view setting). */
  selectedActivityTypes: readonly WorkstreamCommunicationActivityType[]
  onChangeActivityTypes: (activityTypes: WorkstreamCommunicationActivityType[]) => void
  collapsedView: boolean
  onToggleCollapsedView: () => void
  /** The More filters button (web patch 633), after Collapsed view. */
  moreFilters?: ReactNode
  /** No More filter is on: only then is All activity lit. */
  unfiltered?: boolean
  /** All activity was pressed: every filter goes, the More filters too. */
  onAll?: () => void
  /** Only a lead's entries (web patch 680). */
  leadsOnly?: boolean
  /** Turns that on or off; left out, the firm feed's LeadStream button is not drawn (a client's or a lead's own list). */
  onToggleLeadsOnly?: () => void
  /** A client's LeadStream toggle (docs/28): whether its entries show, and how many there are (0: the button is off). */
  leadStream?: { shown: boolean; count: number; onToggle: () => void }
  /** The screen's own buttons, at the right end (web patch 706: Email on a client's tab). */
  actions?: ReactNode
  /** The sticky row itself, to measure. */
  barRef?: (element: HTMLElement | null) => void
}

/** Reusable visual treatments for the activity filter categories and view toggle. */
const STYLES = {
  filterWrapper: 'border-b border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface) shadow-[0_2px_5px_rgb(0_0_0_/_0.24)]',
  filterBar: 'border-b border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface-elevated)',
  label: 'text-[11px] font-extrabold text-(color:--kr-theme-communication-text-muted)',
  separator: 'h-[16px] w-px bg-(--kr-theme-communication-line)',
  filter: 'px-[6px] h-[24px] cursor-pointer rounded-[3px] border text-[11px] font-bold leading-tight disabled:cursor-not-allowed disabled:opacity-50',
  collapsedIdle: 'border-(--kr-theme-communication-text-muted) bg-transparent text-(color:--kr-theme-communication-text-muted) hover:bg-(--kr-theme-communication-reaction-surface)',
  collapsedActive: 'border-(--kr-theme-communication-text-muted) bg-(--kr-theme-communication-reaction-surface) text-(color:--kr-theme-communication-text)',
  /** Leads pressed: the lead chip's colors (web patch 680), so the button says what the list now holds. */
  leadsActive: 'border-(--kr-theme-workstream-tag-lead-line) bg-[color-mix(in_srgb,var(--kr-theme-workstream-tag-lead-line)_22%,transparent)] text-(color:--kr-theme-workstream-tag-lead-text)',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Structural spacing and control sizing for the sticky filter row. */
const LAYOUT_STYLES = {
  filterWrapper: 'sticky top-0 z-[20]',
  filterBar: 'px-[8px] py-[4px] gap-[3px] flex flex-wrap items-center',
  label: 'mr-[3px]',
  separator: 'mx-[3px]',
  filter: 'gap-[3px] inline-flex items-center',
  // Clear of the workspace's pop-out icon, which sits over the row's end once the screen is scrolled.
  actions: 'ml-auto mr-[22px] gap-[6px] flex shrink-0 items-center',
} as const

/**
 * Renders the sticky WorkStream activity filter row used by the Communications section.
 *
 * The parent owns both values: the chosen type (which reloads the thread) and the collapsed view (which the thread
 * reads). This row only reports clicks.
 */
export default function CommunicationActivityFilters({ actions, barRef, collapsedView, leadStream, leadsOnly = false, onChangeActivityTypes, onToggleCollapsedView, onToggleLeadsOnly, moreFilters, onAll, selectedActivityTypes, unfiltered = true }: CommunicationActivityFiltersProps) {
  return (
    <div className={`${LAYOUT_STYLES.filterWrapper} ${STYLES.filterWrapper}`} ref={barRef}>
      {/* Activity filter bar: one type at a time, then the collapsed view toggle */}
      <nav className={`${LAYOUT_STYLES.filterBar} ${STYLES.filterBar}`} data-kr-id="Workstream-Activity-Filters" aria-label="WorkStream communication activity filters">
        <span className={`${LAYOUT_STYLES.label} ${STYLES.label}`}>Filter by activity</span>
        {/* All, then a type button adds or removes that type (removing the last one goes back to All) */}
        <WorkstreamTypeButtons
          all={{ pressed: selectedActivityTypes.length === 0 && unfiltered && !leadsOnly, onPress: () => (onAll ? onAll() : onChangeActivityTypes([])) }}
          chosen={selectedActivityTypes}
          markerElement="workstream-activity-filter"
          onToggle={(type) => onChangeActivityTypes(toggledTypes(selectedActivityTypes, type))}
        />
        <span aria-hidden="true" className={`${LAYOUT_STYLES.separator} ${STYLES.separator}`} />
        {/* LeadStream on a client's tab: also the entries written while the client was a lead */}
        {leadStream ? (
          <button
            aria-pressed={leadStream.shown && leadStream.count > 0}
            className={`${LAYOUT_STYLES.filter} ${STYLES.filter} ${leadStream.shown && leadStream.count > 0 ? STYLES.leadsActive : STYLES.collapsedIdle}`}
            data-kr-element="workstream-leadstream-filter"
            disabled={leadStream.count === 0}
            title={leadStream.count === 0 ? 'Nothing was written while this client was a lead' : leadStream.shown ? 'Hide the entries from when this client was a lead' : `Show the ${leadStream.count} ${leadStream.count === 1 ? 'entry' : 'entries'} from when this client was a lead`}
            type="button"
            onClick={leadStream.onToggle}
          >
            LeadStream{leadStream.count ? ` ${leadStream.count}` : ''}
          </button>
        ) : null}
        {/* LeadStream on the firm feed: only the entries that belong to a lead (web patch 680; it was called Leads) */}
        {onToggleLeadsOnly ? (
          <button aria-pressed={leadsOnly} className={`${LAYOUT_STYLES.filter} ${STYLES.filter} ${leadsOnly ? STYLES.leadsActive : STYLES.collapsedIdle}`} data-kr-element="workstream-activity-leads-filter" onClick={onToggleLeadsOnly} title={leadsOnly ? 'Show every entry again' : "Show only the entries that belong to a lead"} type="button">
            LeadStream
          </button>
        ) : null}
        <button aria-pressed={collapsedView} className={`${LAYOUT_STYLES.filter} ${STYLES.filter} ${collapsedView ? STYLES.collapsedActive : STYLES.collapsedIdle}`} data-kr-element="workstream-activity-collapsed-view" onClick={onToggleCollapsedView} title={collapsedView ? 'Show full communication entries' : 'Show condensed communication entries'} type="button">
          Collapsed view
        </button>
        {moreFilters}
        {actions ? <div className={LAYOUT_STYLES.actions} data-kr-element="workstream-activity-actions">{actions}</div> : null}
      </nav>
    </div>
  )
}
