'use client'
// file: apps/web/features/billing/components/AddOpenTimeFeesDialog.client.tsx
// Ported unchanged from the old app (hb-components/KR-Billing/AddOpenTimeFeesDialog.client.tsx) with Billing (plan stages 2 to 4).
//
// FB-0034 (Inger Richard, Dec 4, 2026; the requester: critical, web patch 653): with 39 open entries the dialog could not
// scroll, and Select All was out of reach. The dialog was drawn inside the invoice editor, whose drag transform holds a
// fixed child inside it and whose frame clips it. Now:
//  - It is drawn on the page itself (a portal to `document.body`), above the invoice editor (z 60 over its 50), so
//    nothing clips it. It stays modal.
//  - It is never taller than the window: the header, Select All and the footer stay in place and only the entry list
//    scrolls.
//  - It can be dragged by its header, and always keeps part of the header on screen.
//  - **Pop out** moves it into its own browser window (`PopOutBrowserWindow`), as the time entry dialog does (FB-0009);
//    closing that window brings it back over the page.
//  - The requester, Dec 4, 2026 (same patch): the backdrop carries `data-kr-theme-scope`, without which a portal has no
//    `--kr-theme-*` values and the dialog's body was see-through over the invoice editor. Each entry shows its billing
//    status as a chip, and tick boxes beside Select All show or hide Bill Next Invoice, Delay Bill and Not Billable
//    (with their counts). A Billed entry is never offered. Select All, and the count, work on the entries shown; an
//    entry hidden by a tick box is no longer selected.
//
// Web patch 672 (the requester, Dec 6, 2026): the invoice editor offers the open entries of every matter of the client
// (before, only the invoice's own matter's, so a new invoice made with the Invoices tab on ALL found nothing when the
// work was on another matter). To keep the dialog from growing wider, the list is grouped by matter (`Matter 307.0`,
// its entries, `Matter 307.1`, its entries), each group folding under its heading (the `chevron`, down when folded),
// with **Collapse all** / **Expand all**. A **Matter** list beside the status tick boxes shows one matter or all.
// An invoice bills one matter (the API refuses another matter's entry): while the invoice is new and empty
// (`matterFree`) the first entry ticked chooses the matter and the other matters' entries cannot be ticked until it is
// cleared; otherwise only the invoice's own matter (`invoiceMatter`) can be ticked. Each heading's Select all selects its
// whole matter; Select All selects the matter that can be ticked, and waits for one when several are shown.
// The requester, same day: each matter is a line of its own (Select all, "Matter 307.1 · title", its totals) over a
// table of its own with its own column headings, not a row inside one shared table.
// Web patch 719 (the requester, Dec 23, 2026): No Charge and Pro Bono time is offered like any open entry, at 0.00 with its
// chip before the note (`NoChargeChip`).

import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import PopOutBrowserWindow, { openPopoutBrowserWindow } from '@/components/shell/PopOutBrowserWindow.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { BILLING_STATUS_CLASSES } from '../billingStatusClasses'
import { formatAccountingAmount } from '../formatAccountingAmount'
import type { BillingStatus, BillingTimeEntry } from '../types'
import NoChargeChip from './NoChargeChip'

/** The statuses an open entry may have, in the order of their tick boxes. A Billed entry is never offered. */
const OPEN_STATUSES: BillingStatus[] = ['Bill Next Invoice', 'Delay Bill', 'Not Billable']

const STYLES = {
  backdrop: 'bg-slate-950/40',
  dialog: 'w-full max-w-4xl overflow-hidden rounded border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) shadow-2xl',
  // In its own window: the whole window, no frame or shadow.
  dialogPopped: 'w-full h-full bg-(--kr-theme-card-surface)',
  field: 'px-1.5 py-1 rounded border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) text-[10pt]',
  primaryButton: 'px-2 py-1 rounded border border-[var(--kr-theme-brand-primary,#21394f)] bg-[var(--kr-theme-brand-primary,#21394f)] text-[10pt] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50',
  popOutButton:
    'px-[6px] py-[2px] gap-[4px] inline-flex shrink-0 items-center rounded-[2px] border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) text-[9pt] font-semibold text-[var(--kr-theme-text,#243142)] cursor-pointer hover:border-(--kr-theme-accent)',
  popOutIcon: 'size-[12px]',
  closeButton: 'px-1 text-[16pt] leading-none',
  // The header is the drag handle while the dialog is over the page.
  dragHandle: 'cursor-move select-none touch-none',
  title: 'text-[12pt] font-bold text-[var(--kr-theme-text,#243142)]',
  intro: 'mt-1 text-[9pt] text-[var(--kr-theme-text-muted,#526172)]',
  tableHeader: 'border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#eef3f7)] text-[9pt] font-semibold',
  status: 'px-1 py-[1px] rounded-full border text-[8.5pt] leading-none whitespace-nowrap',
  filterLabel: 'text-[9pt] font-semibold text-[var(--kr-theme-text-muted,#526172)]',
  filterChoice: 'text-[9pt] text-[var(--kr-theme-text,#243142)] cursor-pointer select-none',
  count: 'text-[8.5pt] tabular-nums text-[var(--kr-theme-text-muted,#526172)]',
  // Web patch 672: a matter's heading row in the list (folds its entries), and a row of a matter that cannot be ticked.
  groupRow: 'rounded-[3px] border border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#eef3f7)] text-[10pt] font-semibold text-[var(--kr-theme-text,#243142)]',
  // A matter's own Select all, on its heading line.
  groupSelect: 'px-[6px] py-[1px] min-h-[22px] shrink-0 rounded-[3px] border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) text-[9pt] font-semibold text-[var(--kr-theme-text,#243142)] cursor-pointer hover:border-(--kr-theme-accent) disabled:cursor-not-allowed disabled:opacity-50',
  groupTotals: 'text-[9.5pt] tabular-nums',
  groupButton: 'cursor-pointer text-left hover:text-(--kr-theme-accent) disabled:cursor-default',
  groupTitle: 'font-normal text-[var(--kr-theme-text-muted,#526172)]',
  groupIcon: 'size-[10px] shrink-0',
  rowBlocked: 'cursor-not-allowed opacity-50',
  matterSelect: 'max-w-[220px] cursor-pointer',
  tableRow: 'cursor-pointer border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-table-row-background,#eaf4e7)] text-[10pt] hover:bg-[var(--kr-theme-table-row-hover,#f0f6fb)]',
  cell: 'p-[1px] leading-tight',
} as const

const LAYOUT_STYLES = {
  // Centered over the working area (right of the left panel, below the title bar), not the whole viewport. z 60: over
  // the invoice editor (z 50) that opens it.
  backdrop: 'p-3 fixed right-0 bottom-0 left-[var(--kr-shell-work-left,0px)] top-[var(--kr-shell-work-top,0px)] z-[60] flex items-center justify-center',
  // Never taller than the working area: the list scrolls, the header and footer stay (FB-0034).
  // At least 420px (or the whole area when smaller), so ticking a status box never moves the tick boxes under the pointer.
  dialog: 'flex max-h-full min-h-[min(420px,100%)] flex-col',
  dialogPopped: 'flex h-screen min-h-0 flex-col',
  header: 'px-3 py-2 gap-2 flex shrink-0 items-start justify-between border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#eef3f7)]',
  headerActions: 'gap-2 flex shrink-0 items-center',
  body: 'p-3 gap-2 flex min-h-0 flex-1 flex-col',
  toolbar: 'gap-2 flex shrink-0 flex-wrap items-center justify-between',
  // Select All and the status tick boxes, on one line.
  toolbarStart: 'gap-x-3 gap-y-1 flex flex-wrap items-center',
  filterChoice: 'gap-1 inline-flex items-center',
  // Web patch 672: the Matter label and its list, beside the status tick boxes.
  matterFilter: 'gap-[3px] inline-flex items-center',
  // The matters, one under another, each a heading line over its own table (the requester, Dec 6, 2026).
  sections: 'p-[3px] gap-[6px] flex min-w-[816px] flex-col',
  // A matter's heading line: Select all, the name that folds the table, then the totals at the right.
  groupLine: 'px-[4px] py-[2px] gap-[6px] flex items-center',
  groupHeading: 'gap-1 flex min-w-0 flex-1 items-center',
  groupTotals: 'gap-[10px] flex shrink-0 items-center',
  tableViewport: 'min-h-0 flex-1 overflow-auto rounded border border-[var(--kr-theme-line,#d7dee5)]',
  table: 'grid min-w-[810px] grid-cols-[34px_94px_minmax(250px,1fr)_112px_70px_90px] items-center',
  // The column headings stay at the top of the scrolling list.
  stickyHeader: 'sticky top-0 z-[1]',
  actions: 'px-3 py-2 flex shrink-0 items-center justify-between border-t border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#f7f9fb)]',
  actionGroup: 'gap-2 flex',
} as const

/** The smallest part of the header that must stay on screen when the dialog is dragged, in pixels. */
const KEEP_ON_SCREEN_PX = 80

/** The Matter list's choice that shows every matter. */
const ALL_MATTERS = 'ALL'

/** Matter numbers in order (307.0, 307.1, 307.10). */
function byMatterNumber(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true })
}

export interface AddOpenTimeFeesDialogProps {
  /** The open entries of every matter of the client. */
  entries: BillingTimeEntry[]
  /** The matter the invoice bills now. */
  invoiceMatter: string
  /** True while the invoice is new and empty: the entries ticked choose its matter. Default false. */
  matterFree?: boolean
  /** Each matter's title by its number, shown in the Matter list and the group headings. */
  matterTitles?: Readonly<Record<string, string>>
  onAdd: (ids: string[]) => void
  onCancel: () => void
}

/** Selects persisted unbilled Time & Fee entries for attachment to an invoice, grouped by matter. */
export default function AddOpenTimeFeesDialog({ entries, invoiceMatter, matterFree = false, matterTitles, onAdd, onCancel }: AddOpenTimeFeesDialogProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [expanded, setExpanded] = useState(false)
  // Where the dialog was dragged to (an offset from its centered place), and the drag under way.
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; from: { x: number; y: number }; box: DOMRect } | null>(null)
  const formRef = useRef<HTMLFormElement | null>(null)
  const [popup, setPopup] = useState<Window | null>(null)
  // Which statuses are shown (all at first). A Billed entry is never offered here.
  const [shownStatuses, setShownStatuses] = useState<BillingStatus[]>(OPEN_STATUSES)
  // Web patch 709: Flat Fee Work is never billed on its own, so it is never offered (its fee is).
  const openEntries = useMemo(() => entries.filter((entry) => entry.billingStatus !== 'Billed' && !entry.includedIn), [entries])
  // Web patch 672: the matters with open entries, in order, and the one shown (all at first, or the invoice's own when
  // the matter is fixed and it has open entries).
  const matters = useMemo(() => Array.from(new Set(openEntries.map((entry) => entry.matterNumber))).sort(byMatterNumber), [openEntries])
  const [matterFilter, setMatterFilter] = useState(() => (!matterFree && matters.includes(invoiceMatter) && matters.length > 1 ? invoiceMatter : ALL_MATTERS))
  // Folded matters: while the matter is fixed, the other matters start folded.
  const [collapsed, setCollapsed] = useState<string[]>(() => (matterFree ? [] : matters.filter((matter) => matter !== invoiceMatter)))
  const matterEntries = useMemo(() => (matterFilter === ALL_MATTERS ? openEntries : openEntries.filter((entry) => entry.matterNumber === matterFilter)), [openEntries, matterFilter])
  const visibleEntries = useMemo(() => matterEntries.filter((entry) => shownStatuses.includes(entry.billingStatus)), [matterEntries, shownStatuses])
  /** The groups drawn: each matter shown with the entries its statuses show. */
  const groups = useMemo(
    () => matters.map((matter) => ({ matter, entries: visibleEntries.filter((entry) => entry.matterNumber === matter) })).filter((group) => group.entries.length > 0),
    [matters, visibleEntries],
  )
  /** One matter an invoice: the matter that may be ticked (the invoice's, or the selection's while free); null: any. */
  const selectedMatter = openEntries.find((entry) => selectedIds.includes(entry.id))?.matterNumber ?? null
  const allowedMatter = matterFree ? selectedMatter : invoiceMatter
  const canPick = (matter: string) => allowedMatter === null || matter === allowedMatter
  /** Select All works on one matter: the one allowed, else the only one shown. */
  const selectAllMatter = allowedMatter ?? (groups.length === 1 ? (groups[0]?.matter ?? null) : null)
  const selectAllEntries = selectAllMatter ? visibleEntries.filter((entry) => entry.matterNumber === selectAllMatter) : []
  const allSelected = selectAllEntries.length > 0 && selectAllEntries.every((entry) => selectedIds.includes(entry.id))
  const allCollapsed = groups.length > 0 && groups.every((group) => collapsed.includes(group.matter))
  /** A matter's name in the list and its heading: the number and, when known, the title. */
  const matterLabel = (matter: string) => (matterTitles?.[matter] ? `${matter} · ${matterTitles[matter]}` : matter)
  /** Shows one matter or all; entries it hides are no longer selected. */
  function chooseMatter(matter: string): void {
    setMatterFilter(matter)
    if (matter !== ALL_MATTERS) setSelectedIds((current) => current.filter((id) => openEntries.find((entry) => entry.id === id)?.matterNumber === matter))
  }
  /** Folds or opens one matter's group. */
  function toggleGroup(matter: string): void {
    setCollapsed((current) => (current.includes(matter) ? current.filter((item) => item !== matter) : [...current, matter]))
  }
  /** A heading's tick box: selects every shown entry of its matter, or clears them. */
  function toggleGroupSelection(groupEntries: BillingTimeEntry[], all: boolean): void {
    const ids = groupEntries.map((entry) => entry.id)
    setSelectedIds((current) => (all ? current.filter((id) => !ids.includes(id)) : [...current.filter((id) => !ids.includes(id)), ...ids]))
  }
  /** Shows or hides one status; entries it hides are no longer selected. */
  function toggleStatus(status: BillingStatus): void {
    const showing = shownStatuses.includes(status)
    setShownStatuses((current) => (showing ? current.filter((item) => item !== status) : [...current, status]))
    if (showing) setSelectedIds((current) => current.filter((id) => openEntries.find((entry) => entry.id === id)?.billingStatus !== status))
  }
  function toggle(id: string): void { setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]) }

  /** Starts a drag from the header (not from its buttons). */
  function startDrag(event: ReactPointerEvent<HTMLElement>): void {
    if (popup || event.button !== 0 || (event.target as Element).closest('button')) return
    const box = formRef.current?.getBoundingClientRect()
    if (!box) return
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, from: offset, box }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  /** Moves the dialog with the pointer, keeping part of the header on screen. */
  function moveDrag(event: ReactPointerEvent<HTMLElement>): void {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const dx = Math.min(Math.max(event.clientX - drag.startX, KEEP_ON_SCREEN_PX - drag.box.right), window.innerWidth - KEEP_ON_SCREEN_PX - drag.box.left)
    const dy = Math.min(Math.max(event.clientY - drag.startY, -drag.box.top), window.innerHeight - 40 - drag.box.top)
    setOffset({ x: drag.from.x + dx, y: drag.from.y + dy })
  }
  function endDrag(event: ReactPointerEvent<HTMLElement>): void {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null
  }
  /** Pops the dialog out into its own window beside the main one. Opened here, in the click, or the browser blocks it. */
  function popOut(): void {
    const rect = formRef.current?.getBoundingClientRect()
    const opened = openPopoutBrowserWindow(0, { width: Math.round(rect?.width ?? 900) + 24, height: 'match', side: 'beside' })
    if (opened) setPopup(opened)
  }

  const form = (
    <form
      className={popup ? `${LAYOUT_STYLES.dialogPopped} ${STYLES.dialogPopped}` : `${LAYOUT_STYLES.dialog} ${STYLES.dialog}`}
      data-kr-id="add-open-time-fees-dialog"
      ref={formRef}
      // Dragged place: inline because it changes with every pointer move.
      style={popup ? undefined : { transform: `translate(${offset.x}px, ${offset.y}px)` }}
      onSubmit={(event) => { event.preventDefault(); onAdd(selectedIds.filter((id) => visibleEntries.some((entry) => entry.id === id))) }}
    >
      {/* Open-entry dialog header: make the invoice attachment operation explicit. Drag it to move the dialog. */}
      <header className={`${LAYOUT_STYLES.header} ${popup ? '' : STYLES.dragHandle}`} data-kr-element="open-time-fees-header" onPointerCancel={endDrag} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag}>
        <div><h2 className={STYLES.title}>Add Open Time &amp; Fees</h2><p className={STYLES.intro}>Select unbilled entries to attach to this invoice. An invoice bills one matter.</p></div>
        <div className={LAYOUT_STYLES.headerActions}>
          {popup ? null : (
            <button className={STYLES.popOutButton} data-kr-action="open-time-fees-pop-out" title="Pop out into its own window (beside this one; resize it as you like)" type="button" onClick={popOut}>
              <KRHomebaseIcon className={STYLES.popOutIcon} name="external-link" />
              Pop out
            </button>
          )}
          <button aria-label="Close" className={STYLES.closeButton} type="button" onClick={onCancel}>×</button>
        </div>
      </header>
      <div className={LAYOUT_STYLES.body}>
        <div className={LAYOUT_STYLES.toolbar}><div className={LAYOUT_STYLES.toolbarStart}><button className={`${STYLES.field} font-semibold`} data-kr-action="open-time-fees-select-all" disabled={!selectAllEntries.length} title={selectAllMatter ? `Every entry shown of matter ${selectAllMatter}` : 'An invoice bills one matter: choose one in the Matter list, or press a matter\'s Select all'} type="button" onClick={() => setSelectedIds(allSelected ? [] : selectAllEntries.map((entry) => entry.id))}>{allSelected ? 'Unselect All' : 'Select All'}</button><span className={STYLES.filterLabel}>Show</span>{OPEN_STATUSES.map((status) => <label className={`${LAYOUT_STYLES.filterChoice} ${STYLES.filterChoice}`} data-kr-element="open-time-fees-status-filter" key={status}><input checked={shownStatuses.includes(status)} type="checkbox" onChange={() => toggleStatus(status)} /><span className={`${STYLES.status} ${BILLING_STATUS_CLASSES[status]}`}>{status}</span><span className={STYLES.count}>{matterEntries.filter((entry) => entry.billingStatus === status).length}</span></label>)}{/* Web patch 672: the Matter list, then fold or open every group. */}<label className={`${LAYOUT_STYLES.matterFilter} ${STYLES.filterLabel}`}>Matter<select className={`${STYLES.field} ${STYLES.matterSelect}`} data-kr-element="open-time-fees-matter-filter" value={matterFilter} onChange={(event) => chooseMatter(event.target.value)}><option value={ALL_MATTERS}>All matters ({openEntries.length})</option>{matters.map((matter) => <option key={matter} value={matter}>{matterLabel(matter)} ({openEntries.filter((entry) => entry.matterNumber === matter).length})</option>)}</select></label><button className={STYLES.field} data-kr-action="open-time-fees-collapse-all" disabled={!groups.length} type="button" onClick={() => setCollapsed(allCollapsed ? [] : groups.map((group) => group.matter))}>{allCollapsed ? 'Expand all' : 'Collapse all'}</button></div><label className="flex items-center gap-2 text-[9pt]"><input checked={expanded} type="checkbox" onChange={(event) => setExpanded(event.target.checked)} />Multiline view</label></div>
        <div className={LAYOUT_STYLES.tableViewport} data-kr-element="open-time-fees-list"><div className={LAYOUT_STYLES.sections}>{groups.map((group) => {
          const open = !collapsed.includes(group.matter)
          const pickable = canPick(group.matter)
          const chosen = group.entries.filter((entry) => selectedIds.includes(entry.id)).length
          const all = chosen === group.entries.length
          const blockedTip = matterFree ? `An invoice bills one matter: clear the matter ${allowedMatter} entries to choose these` : `This invoice bills matter ${invoiceMatter}; these entries go on an invoice of matter ${group.matter}`
          return (
            <section data-kr-element="open-time-fees-matter-group" key={group.matter}>
              {/* Matter heading, a line of its own (the requester, Dec 6, 2026): Select all for the matter, the name that folds
                  or opens its table, and the matter's count, hours and total. */}
              <div className={`${LAYOUT_STYLES.groupLine} ${STYLES.groupRow}`} title={pickable ? undefined : blockedTip}>
                <button className={STYLES.groupSelect} data-kr-action="open-time-fees-matter-select-all" disabled={!pickable} title={pickable ? `Every entry shown of matter ${group.matter}` : blockedTip} type="button" onClick={() => toggleGroupSelection(group.entries, all)}>{all ? 'Unselect all' : 'Select all'}</button>
                <button aria-expanded={open} className={`${LAYOUT_STYLES.groupHeading} ${STYLES.groupButton}`} data-kr-action="open-time-fees-matter-toggle" title={open ? 'Fold this matter' : 'Show this matter\'s entries'} type="button" onClick={() => toggleGroup(group.matter)}>
                  <KRHomebaseIcon className={`${STYLES.groupIcon} ${open ? 'rotate-180' : ''}`} name="chevron" />
                  <span className="truncate">Matter {group.matter}{matterTitles?.[group.matter] ? <span className={STYLES.groupTitle}> · {matterTitles[group.matter]}</span> : null}</span>
                </button>
                <span className={`${LAYOUT_STYLES.groupTotals} ${STYLES.groupTotals}`}><span className={STYLES.count}>{chosen ? `${chosen} of ${group.entries.length} selected` : `${group.entries.length} ${group.entries.length === 1 ? 'entry' : 'entries'}`}</span><span>{group.entries.reduce((sum, entry) => sum + entry.hours, 0).toFixed(1)} h</span><span>{formatAccountingAmount(group.entries.reduce((sum, entry) => sum + entry.amount, 0))}</span></span>
              </div>
              {/* The matter's own table, under its heading; its column headings stay at the top while it scrolls. */}
              {open ? (
                <div className={LAYOUT_STYLES.table} data-kr-element="open-time-fees-matter-table">
                  <div className={`${LAYOUT_STYLES.stickyHeader} ${STYLES.tableHeader} ${STYLES.cell}`}><span className="sr-only">Select</span></div><div className={`${LAYOUT_STYLES.stickyHeader} ${STYLES.tableHeader} ${STYLES.cell}`}>Date</div><div className={`${LAYOUT_STYLES.stickyHeader} ${STYLES.tableHeader} ${STYLES.cell}`}>Billing note</div><div className={`${LAYOUT_STYLES.stickyHeader} ${STYLES.tableHeader} ${STYLES.cell}`}>Status</div><div className={`${LAYOUT_STYLES.stickyHeader} ${STYLES.tableHeader} ${STYLES.cell} text-right`}>Time</div><div className={`${LAYOUT_STYLES.stickyHeader} ${STYLES.tableHeader} ${STYLES.cell} text-right`}>Amount</div>
                  {group.entries.map((entry) => <label className={`${LAYOUT_STYLES.table} ${STYLES.tableRow} col-span-6 ${pickable ? '' : STYLES.rowBlocked}`} key={entry.id} title={pickable ? entry.description : blockedTip}><span className={STYLES.cell}><input checked={selectedIds.includes(entry.id)} disabled={!pickable} type="checkbox" onChange={() => toggle(entry.id)} /></span><span className={STYLES.cell}>{entry.date}</span><span className={`${STYLES.cell} ${expanded ? 'whitespace-pre-line' : 'truncate'}`}><NoChargeChip entry={entry} />{entry.description}</span><span className={STYLES.cell} data-kr-element="open-time-fees-status"><span className={`${STYLES.status} ${BILLING_STATUS_CLASSES[entry.billingStatus]}`}>{entry.billingStatus}</span></span><span className={`${STYLES.cell} text-right tabular-nums`}>{entry.hours.toFixed(1)} h</span><span className={`${STYLES.cell} text-right font-semibold tabular-nums`}>{formatAccountingAmount(entry.amount)}</span></label>)}
                </div>
              ) : null}
            </section>
          )
        })}</div>{visibleEntries.length === 0 ? <p className="p-3 text-[9pt] text-[var(--kr-theme-text-muted,#526172)]">{openEntries.length ? matterEntries.length ? 'No entries with the statuses ticked above.' : 'No open entries on this matter.' : 'No unbilled Time & Fee entries are available.'}</p> : null}</div>
      </div>
      <footer className={LAYOUT_STYLES.actions}><span className="text-[9pt] text-[var(--kr-theme-text-muted,#526172)]" data-kr-element="open-time-fees-selected">{selectedIds.length} selected{allowedMatter ? ` · bills matter ${allowedMatter}` : ' · one matter per invoice'}</span><div className={LAYOUT_STYLES.actionGroup}><button className={STYLES.field} type="button" onClick={onCancel}>Cancel</button><button className={STYLES.primaryButton} disabled={!selectedIds.length} type="submit">Add to Invoice</button></div></footer>
    </form>
  )

  // In its own window: the form alone fills it. Closing the window brings the dialog back over the page.
  if (popup) {
    return (
      <PopOutBrowserWindow popupWindow={popup} title="Add Open Time & Fees" onClose={() => setPopup(null)}>
        {form}
      </PopOutBrowserWindow>
    )
  }
  const dialog = <div className={`${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`} data-kr-element="open-time-fees-backdrop" data-kr-theme-scope="krhomebase">{form}</div>
  // On the page itself, so the invoice editor's frame and drag transform cannot clip or hold it (FB-0034).
  return typeof document === 'undefined' ? dialog : createPortal(dialog, document.body)
}
