'use client'
// file: apps/web/features/communications/components/WorkstreamActivityLedger.client.tsx
/**
 * The client WorkStream ledger's frame (plan 10, stage 4): the header with the visible count, the filter bar with
 * + AddActivity, Email and the view switch, the rows on the left and the selected entry's card on the right. Ported
 * from the default export of the old `hb-components/KR-WorkStream/WorkstreamActivityLedger.client.tsx`; the parent
 * (`ClientWorkstreamTab`) owns the data, the selection and the dialogs.
 *
 * Unchanged: the title, subtitle and context lines; "All activity" and one filter per type; the ledger-wide Expand
 * View / Single Line switch, which clears each row's own choice; a row's own +/−; "No Workstream activity matches
 * this filter."; markers `kr-workstream-activity-ledger`, `Workstream-Activity-Filters`, `workstream-activity-list`.
 *
 * Changes:
 *  - A type filter asks the API (`subgroup`) instead of filtering the loaded rows, since rows now come a page at a
 *    time (D10): 50 newest first, "Load older entries", and a line saying when older entries exist.
 *  - The old assignee filter was used only by the Tasks screen; it is not ported here (Tasks is stage 5).
 *  - Loading and failure show in the list: `RainbowBusySpinner`, or the reason with Try again.
 *  - Density Contract: 6px to 8px padding, 3px to 6px gaps, 24px buttons, 4px corners, colors from the tokens.
 *  - The selected entry's card slides out to the right (the requester, Nov 16, 2026, web patch 554): the narrow tab on
 *    its left edge hides it, so the rows take the width, and brings it back. The choice is remembered in this browser
 *    (`localStorage`, read after mount; the card shows when storage cannot be read).
 *  - Nov 18, 2026 (FB-0016, web patch 570): a row's double-click opens that entry's full view (`onOpen`).
 *  - Nov 18, 2026 (web patch 571): the SHOW buttons wear the WorkStream type colors; the parent filters its loaded list
 *    (no request, so no spinner, when a SHOW button is pressed).
 *  - Nov 30, 2026 (web patch 597, the requester: "That's too redundant"): while any row shows its entry in place
 *    (`renderExpanded`: expanded, Open full view, Edit note, a double-click), the selected entry's side card is not
 *    drawn and the rows take the whole width; it returns when the rows fold. The remembered Hide choice is unchanged.
 *  - Nov 30, 2026 (web patch 596, the requester): the SHOW buttons are the shared `WorkstreamTypeButtons`, as in the
 *    Workstream section: icons, several types at once, the chosen look of patch 590, and a readable pressed "All
 *    activity" (its two text colors competed, and the muted one won).
 *  - Dec 4, 2026 (FB-0030, web patch 649, the requester): the client tab's More filters (`moreFilters`) follow the SHOW
 *    buttons, as on the Workstream section; All clears them too (`onAll`) and is not lit while one is on (`unfiltered`).
 *  - Dec 13, 2026 (web patch 706, the requester: the client's tab follows the Workstream section): this is now the list
 *    alone, under the composer in the left column (`WorkstreamColumns`). Its SHOW bar is the shared, sticky
 *    `CommunicationActivityFilters` at the top of the tab (Expand View / Single Line is its Collapsed view, and Email
 *    sits at its right end); the card that slid out beside the rows is in the right column over Entry Context, so the
 *    Hide / Details tab and its remembered choice are gone. Added: `tourButton`, the person's name in a row, and a new
 *    task's line under a row.
 */

import type { ReactNode } from 'react'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import type { LedgerActivityRow, LedgerRowPresentation } from '../workstreamLedgerRows'
import WorkstreamActivityCards from './WorkstreamActivityCards.client'

export interface WorkstreamActivityLedgerProps {
  title: string
  subtitle: string
  contextLabel: string
  rows: readonly LedgerActivityRow[]
  selectedId: string | null
  onSelect: (id: string) => void
  presentation: LedgerRowPresentation
  /** Rows switched apart from the ledger-wide presentation. */
  presentationOverrides: Readonly<Record<string, LedgerRowPresentation>>
  onToggleRow: (row: LedgerActivityRow) => void
  /** A row's double-click: open that entry's full view (FB-0016). */
  onOpen?: (id: string) => void
  /** A row's person was pressed: open their card (web patch 706). */
  onOpenPerson?: (userId: string, name: string) => void
  /** The entry whose new task is being written, and what ends it (the selected entry's + Task). */
  addingTaskTo?: string | null
  onAddingTaskEnd?: () => void
  loading: boolean
  /** The reason the list could not be read, or null. */
  error: string | null
  onRetry: () => void
  /** Older entries exist beyond the loaded ones. */
  hasMore: boolean
  loadingMore: boolean
  onLoadMore: () => void
  /** The help tour's flag, at the right of the header (web patch 706). */
  tourButton?: ReactNode
  /** What an empty list says. */
  emptyMessage?: string
  /** An expanded row's full view in place (web patch 596); left out, an expanded row shows its note as before. */
  renderExpanded?: (row: LedgerActivityRow) => ReactNode
  /** Shown in place of the rows (web patch 697: the WIP view of the billing entries made). */
  listView?: ReactNode
}

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  shell: 'rounded-[4px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface-elevated) text-(color:--kr-theme-communication-text)',
  rule: 'border-(--kr-theme-communication-line)',
  title: 'm-0 text-[14px] font-[800] leading-[1.2] text-(color:--kr-theme-communication-text)',
  subtitle: 'm-0 text-[11px] leading-[1.3] text-(color:--kr-theme-communication-text-muted)',
  context: 'm-0 text-[11px] font-[700] text-(color:--kr-theme-communication-accent)',
  count: 'rounded-[3px] bg-(--kr-theme-communication-reaction-surface) text-(color:--kr-theme-communication-text)',
  countNumber: 'text-[16px] font-[900] leading-none tabular-nums',
  countLabel: 'text-[10px] font-[800] uppercase tracking-[0.05em]',
  list: 'rounded-[3px] border border-(--kr-theme-communication-line)',
  empty: 'm-0 text-[12px] text-(color:--kr-theme-communication-text-muted)',
  error: 'm-0 text-[12px] font-[600] text-(color:--kr-theme-danger)',
  more: 'border-t border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface) text-[11px] text-(color:--kr-theme-communication-text-muted)',
  moreButton: 'min-h-[22px] cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface-elevated) text-[11px] font-[700] text-(color:--kr-theme-communication-text) hover:border-(--kr-theme-communication-accent-strong) disabled:cursor-not-allowed disabled:opacity-60',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  header: 'px-[8px] py-[6px] gap-[8px] flex items-start justify-between border-b',
  headerCopy: 'min-w-0 gap-[2px] grid',
  count: 'px-[6px] py-[3px] min-w-[42px] flex flex-col items-center',
  countLabel: 'mt-[2px]',
  headerEnd: 'gap-[6px] flex shrink-0 items-start',
  body: 'p-[6px]',
  list: 'min-w-0 overflow-hidden',
  status: 'p-[8px] gap-[6px] flex items-center',
  more: 'px-[6px] py-[3px] gap-[6px] flex flex-wrap items-center justify-between',
  moreButton: 'px-[8px] py-[1px] gap-[4px] inline-flex items-center',
} as const

/** Renders the client WorkStream ledger. */
export default function WorkstreamActivityLedger(props: WorkstreamActivityLedgerProps) {
  const { addingTaskTo = null, contextLabel, emptyMessage = 'No Workstream activity matches this filter.', error, hasMore, listView, loading, loadingMore, onAddingTaskEnd, onLoadMore, onOpen, onOpenPerson, onRetry, onSelect, onToggleRow, presentation, presentationOverrides, renderExpanded, rows, selectedId, subtitle, title, tourButton } = props

  return (
    <section className={STYLES.shell} data-kr-id="kr-workstream-activity-ledger">
      {/* Header: the client and its matters, the purpose, and how many rows show. */}
      <header className={`${LAYOUT_STYLES.header} ${STYLES.rule}`}>
        <div className={LAYOUT_STYLES.headerCopy}>
          <p className={STYLES.title}>{title}</p>
          {subtitle ? <p className={STYLES.subtitle}>{subtitle}</p> : null}
          {contextLabel ? <p className={STYLES.context}>{contextLabel}</p> : null}
        </div>
        <div className={LAYOUT_STYLES.headerEnd}>
          <div aria-label={`${rows.length} visible activities`} className={`${LAYOUT_STYLES.count} ${STYLES.count}`} data-kr-element="workstream-activity-ledger-visibility-summary">
            <strong className={STYLES.countNumber}>{rows.length}</strong>
            <span className={`${LAYOUT_STYLES.countLabel} ${STYLES.countLabel}`}>visible</span>
          </div>
          {tourButton}
        </div>
      </header>

      {/* Body: the rows, or the WIP view in their place. */}
      <div className={LAYOUT_STYLES.body} data-kr-id="workstream-activity-list">
        <div aria-label="Workstream activity entries" className={`${LAYOUT_STYLES.list} ${STYLES.list}`} role={listView ? undefined : "list"}>
          {listView ? (
            listView
          ) : loading ? (
            <div className={LAYOUT_STYLES.status} role="status">
              <RainbowBusySpinner busy hideWhenIdle={false} label="Loading WorkStream..." size={16} />
            </div>
          ) : error ? (
            <div className={LAYOUT_STYLES.status} role="alert">
              <p className={STYLES.error}>{error}</p>
              <button className={`${LAYOUT_STYLES.moreButton} ${STYLES.moreButton}`} type="button" onClick={onRetry}>
                Try again
              </button>
            </div>
          ) : rows.length ? (
            rows.map((row) => (
              <WorkstreamActivityCards
                // Web patch 596: an expanded row draws the entry's full view in place (built only while expanded).
                expandedContent={renderExpanded && (presentationOverrides[row.id] ?? presentation) === 'Expanded' ? renderExpanded(row) : undefined}
                addingTask={addingTaskTo === row.id}
                key={row.id}
                presentation={presentationOverrides[row.id] ?? presentation}
                row={row}
                selected={selectedId === row.id}
                onAddingTaskEnd={onAddingTaskEnd}
                onOpen={onOpen ? (chosen) => onOpen(chosen.id) : undefined}
                onOpenPerson={onOpenPerson}
                onSelect={(chosen) => onSelect(chosen.id)}
                onTogglePresentation={onToggleRow}
              />
            ))
          ) : (
            <p className={`${LAYOUT_STYLES.status} ${STYLES.empty}`}>{emptyMessage}</p>
          )}
          {/* D10: say when the list is not complete, and load the next page on request. */}
          {!listView && !loading && !error && hasMore ? (
            <div className={`${LAYOUT_STYLES.more} ${STYLES.more}`} data-kr-element="workstream-activity-more">
              <span>Showing the newest {rows.length}; older entries exist.</span>
              <button className={`${LAYOUT_STYLES.moreButton} ${STYLES.moreButton}`} disabled={loadingMore} type="button" onClick={onLoadMore}>
                {loadingMore ? <RainbowBusySpinner ariaLabel="Loading older entries" busy size={12} /> : null}
                {loadingMore ? 'Loading...' : 'Load older entries'}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  )
}
