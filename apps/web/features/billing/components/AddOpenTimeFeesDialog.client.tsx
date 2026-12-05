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

import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import PopOutBrowserWindow, { openPopoutBrowserWindow } from '@/components/shell/PopOutBrowserWindow.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { BILLING_STATUS_CLASSES } from '../billingStatusClasses'
import { formatAccountingAmount } from '../formatAccountingAmount'
import type { BillingStatus, BillingTimeEntry } from '../types'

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
  tableViewport: 'min-h-0 flex-1 overflow-auto rounded border border-[var(--kr-theme-line,#d7dee5)]',
  table: 'grid min-w-[810px] grid-cols-[34px_94px_minmax(250px,1fr)_112px_70px_90px] items-center',
  // The column headings stay at the top of the scrolling list.
  stickyHeader: 'sticky top-0 z-[1]',
  actions: 'px-3 py-2 flex shrink-0 items-center justify-between border-t border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#f7f9fb)]',
  actionGroup: 'gap-2 flex',
} as const

/** The smallest part of the header that must stay on screen when the dialog is dragged, in pixels. */
const KEEP_ON_SCREEN_PX = 80

/** Selects persisted unbilled Time & Fee entries for attachment to an invoice. */
export default function AddOpenTimeFeesDialog({ entries, onAdd, onCancel }: { entries: BillingTimeEntry[]; onAdd: (ids: string[]) => void; onCancel: () => void }) {
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [expanded, setExpanded] = useState(false)
  // Where the dialog was dragged to (an offset from its centered place), and the drag under way.
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; from: { x: number; y: number }; box: DOMRect } | null>(null)
  const formRef = useRef<HTMLFormElement | null>(null)
  const [popup, setPopup] = useState<Window | null>(null)
  // Which statuses are shown (all at first). A Billed entry is never offered here.
  const [shownStatuses, setShownStatuses] = useState<BillingStatus[]>(OPEN_STATUSES)
  const openEntries = useMemo(() => entries.filter((entry) => entry.billingStatus !== 'Billed'), [entries])
  const visibleEntries = useMemo(() => openEntries.filter((entry) => shownStatuses.includes(entry.billingStatus)), [openEntries, shownStatuses])
  const allSelected = visibleEntries.length > 0 && visibleEntries.every((entry) => selectedIds.includes(entry.id))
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
        <div><h2 className={STYLES.title}>Add Open Time &amp; Fees</h2><p className={STYLES.intro}>Select unbilled entries to attach to this invoice.</p></div>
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
        <div className={LAYOUT_STYLES.toolbar}><div className={LAYOUT_STYLES.toolbarStart}><button className={`${STYLES.field} font-semibold`} data-kr-action="open-time-fees-select-all" type="button" onClick={() => setSelectedIds(allSelected ? [] : visibleEntries.map((entry) => entry.id))}>{allSelected ? 'Unselect All' : 'Select All'}</button><span className={STYLES.filterLabel}>Show</span>{OPEN_STATUSES.map((status) => <label className={`${LAYOUT_STYLES.filterChoice} ${STYLES.filterChoice}`} data-kr-element="open-time-fees-status-filter" key={status}><input checked={shownStatuses.includes(status)} type="checkbox" onChange={() => toggleStatus(status)} /><span className={`${STYLES.status} ${BILLING_STATUS_CLASSES[status]}`}>{status}</span><span className={STYLES.count}>{openEntries.filter((entry) => entry.billingStatus === status).length}</span></label>)}</div><label className="flex items-center gap-2 text-[9pt]"><input checked={expanded} type="checkbox" onChange={(event) => setExpanded(event.target.checked)} />Multiline view</label></div>
        <div className={LAYOUT_STYLES.tableViewport} data-kr-element="open-time-fees-list"><div className={LAYOUT_STYLES.table}><div className={`${LAYOUT_STYLES.stickyHeader} ${STYLES.tableHeader} ${STYLES.cell}`}><span className="sr-only">Select</span></div><div className={`${LAYOUT_STYLES.stickyHeader} ${STYLES.tableHeader} ${STYLES.cell}`}>Date</div><div className={`${LAYOUT_STYLES.stickyHeader} ${STYLES.tableHeader} ${STYLES.cell}`}>Billing note</div><div className={`${LAYOUT_STYLES.stickyHeader} ${STYLES.tableHeader} ${STYLES.cell}`}>Status</div><div className={`${LAYOUT_STYLES.stickyHeader} ${STYLES.tableHeader} ${STYLES.cell} text-right`}>Time</div><div className={`${LAYOUT_STYLES.stickyHeader} ${STYLES.tableHeader} ${STYLES.cell} text-right`}>Amount</div>{visibleEntries.map((entry) => <label className={`${LAYOUT_STYLES.table} ${STYLES.tableRow} col-span-6`} key={entry.id} title={entry.description}><span className={STYLES.cell}><input checked={selectedIds.includes(entry.id)} type="checkbox" onChange={() => toggle(entry.id)} /></span><span className={STYLES.cell}>{entry.date}</span><span className={`${STYLES.cell} ${expanded ? 'whitespace-pre-line' : 'truncate'}`}>{entry.description}</span><span className={STYLES.cell} data-kr-element="open-time-fees-status"><span className={`${STYLES.status} ${BILLING_STATUS_CLASSES[entry.billingStatus]}`}>{entry.billingStatus}</span></span><span className={`${STYLES.cell} text-right tabular-nums`}>{entry.hours.toFixed(1)} h</span><span className={`${STYLES.cell} text-right font-semibold tabular-nums`}>{formatAccountingAmount(entry.amount)}</span></label>)}</div>{visibleEntries.length === 0 ? <p className="p-3 text-[9pt] text-[var(--kr-theme-text-muted,#526172)]">{openEntries.length ? 'No entries with the statuses ticked above.' : 'No unbilled Time & Fee entries are available.'}</p> : null}</div>
      </div>
      <footer className={LAYOUT_STYLES.actions}><span className="text-[9pt] text-[var(--kr-theme-text-muted,#526172)]">{selectedIds.length} selected</span><div className={LAYOUT_STYLES.actionGroup}><button className={STYLES.field} type="button" onClick={onCancel}>Cancel</button><button className={STYLES.primaryButton} disabled={!selectedIds.length} type="submit">Add to Invoice</button></div></footer>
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
