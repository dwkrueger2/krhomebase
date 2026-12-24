'use client'
// file: apps/web/features/billing/components/TimeAndFeesLedger.client.tsx
// Ported unchanged from the old app (hb-components/KR-Billing/TimeAndFeesLedger.client.tsx) with Billing (plan stages 2 to 4).
// Billing part 7f (Nov 16, 2026, `docs/API/Billing_Audit.md` section 5, item 5): `canWrite` (the record's
// `viewer.canWrite`) hides "Add billing entry" from a billing reader and opens an entry read only (no Save, Move, Copy
// or Delete); the old tab showed them and the API refused the save with 403.
// Billing plans (the requester, Dec 4, 2026; web patch 651): an entry on a billing plan shows a "Plan" chip with what
// is billed and left in its tip, and opens read only once the plan is locked (the API refuses a change then).
// Flat fees (the requester, Dec 4, 2026; web patch 653): a flat fee's Rate shows a dash, and its Hours too unless its
// time is tracked; the leftover hourly rate it was saved with is not a charge.
// Web patch 697 (docs/21 stage B; B002, the requester, Dec 9, 2026): an entry made from a WorkStream note shows a "WS"
// chip with its WSID (the row is a button, so the chip is not a link; the dialog's WSID opens the note), and the
// dialog offers Tidy (`tidy`).
// Flat Fee Work (docs/26 stage A1, the requester, Dec 21, 2026; web patch 709): a Time entry included in a flat fee
// shows a "Flat Fee Work" chip in place of its stored status (Not Billable) with its fee in the tip, its standard rate
// muted ("value, not billed") and 0.00; a fee with work under it shows "3.8 h work" after its status. The dialog gets
// the client's entries (`flatFees`) for its Fee list.
// + Work (docs/26 stage A3, the requester, Dec 21, 2026; web patch 714): a fee's row ends with **+ Work**, in a narrow
// column of its own (`rowLine`). It opens the entry dialog as Flat Fee Work with that fee chosen (`prefill`), for billing
// writers only (`canWrite`).
// Web patch 719 (the requester, Dec 23, 2026): a No Charge or Pro Bono entry shows its chip before the description
// (`NoChargeChip`), keeps its billing status, and has its standard rate muted beside 0.00.
// Web patch 720 (the requester, Dec 23, 2026; plan approved): rows select as files do in Windows Explorer
// (`useRowSelection`: click, Ctrl, Shift, drag), and a double-click or Enter opens the entry. **Reclassify Selected**
// replaced Move under a fee: it shows only while the client has a flat fee and an entry that could go in or out of one,
// waits for such an entry to be selected, and opens `ReclassifyDialog`. A row is a grid row now, not a button.
// Web patch 722 (the requester, Dec 24, 2026): the tab has a help tour (`../trainer/timeFeesTour.tsx`), its flag at the end
// of the header. It greys only this tab, and does not open by itself while an entry or Reclassify Selected is open.

import { useMemo, useState } from 'react'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import EditTimeAndFeeDialog from './EditTimeAndFeeDialog.client'
import ReclassifyDialog from './ReclassifyDialog.client'
import NoChargeChip from './NoChargeChip'
import BillingTabHeader from './BillingTabHeader.client'
import { formatAccountingAmount } from '../formatAccountingAmount'
import type { BillingInvoice, BillingStatus, BillingTimeEntry } from '../types'
import { BILLING_STATUS_CLASSES } from '../billingStatusClasses'
import type { BillingRatesForEntry } from './EditTimeAndFeeDialog.client'
import type { BillingTidyTarget } from './BillingDescriptionTools.client'
import { includedWorkLabel, includedWorkTip, isCoveredExpense, isFlatFeeWork, reclassifiable, type RemoveFromFeeChoice } from '../flatFeeWork'
import { ROW_CONTROL_PROPS, useRowSelection } from '../useRowSelection.client'
import { noChargeReasonOf } from '../noCharge'
import { TIME_FEES_TOUR_ID } from '../trainer/timeFeesTour'
import { useBillingTour } from '../useBillingTour.client'

// The chip colors live in `../billingStatusClasses.ts` since web patch 653 (Add Open Time & Fees uses them too).
const STATUS_CLASSES = BILLING_STATUS_CLASSES
const ALL_STATUSES: BillingStatus[] = ['Delay Bill', 'Bill Next Invoice', 'Billed', 'Not Billable']

const STYLES = {
  shell: 'text-[10pt] leading-tight text-[var(--kr-theme-text,#243142)]',
  panel: 'overflow-hidden border border-[var(--kr-theme-line,#d7dee5)] bg-(--kr-theme-card-surface) shadow-sm',
  toolbar: 'border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#eef3f7)]',
  field: 'px-1.5 py-0.5 rounded border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) text-[10pt]',
  button: 'px-2 py-1 rounded border border-[var(--kr-theme-brand-primary,#21394f)] bg-[var(--kr-theme-brand-primary,#21394f)] text-[10pt] font-semibold text-white',
  header: 'border-b border-[var(--kr-theme-line,#b8c3cd)] bg-[var(--kr-theme-table-header-background,#f4f6f8)] text-[9pt] font-semibold uppercase text-[var(--kr-theme-text-muted,#526172)]',
  // Web patch 720: the row's line and focus ring, then exactly one of the two looks (their backgrounds must not meet).
  row: 'cursor-default select-none border-b border-[var(--kr-theme-table-border,#d7dee5)] text-left focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--kr-theme-brand-primary-active)',
  rowPlain: 'bg-[var(--kr-theme-table-row-background,#eaf4e7)] hover:bg-[var(--kr-theme-table-row-hover,#f0f6fb)]',
  rowSelected: 'bg-[color-mix(in_srgb,var(--kr-theme-brand-primary-active)_22%,var(--kr-theme-card-surface))] shadow-[inset_3px_0_0_var(--kr-theme-brand-primary-active)]',
  cell: 'p-[1px] text-[10pt] leading-tight',
  status: 'px-1 py-0.5 rounded-full border text-[9pt] leading-none',
  // Billing plans: the entry is a line of a plan (billed in parts); a padlock once part of the plan is billed.
  // The WorkStream note an entry was made from (web patch 697)
  // Web patch 697: "WS" at the start of the description (the WSID in its tip); the Status column has no room for it.
  wsidChip: 'mr-[4px] px-1 whitespace-nowrap rounded-[2px] border border-(--kr-theme-workstream-wip-line) bg-(--kr-theme-workstream-wip-fill) font-mono text-[8pt] font-semibold leading-none text-(color:--kr-theme-workstream-wip-text)',
  // Web patch 709: Flat Fee Work in place of its status, a fee's hours of work, and the work's rate (a value only).
  // Web patch 713: Expense Recovery, beside its status; the same color as the dialog's Expense banner.
  expenseChip: 'mr-1 px-1 rounded-[2px] border border-(--kr-theme-accent2) text-[9pt] leading-none text-(--kr-theme-accent2)',
  workChip: 'px-1 rounded-[2px] border border-dashed border-[var(--kr-theme-brand-primary,#21394f)] text-[9pt] leading-none text-[var(--kr-theme-brand-primary,#21394f)]',
  workHours: 'ml-[3px] px-1 rounded-[2px] bg-[var(--kr-theme-muted-surface,#eef3f7)] text-[8pt] font-semibold leading-none text-[var(--kr-theme-brand-primary,#21394f)]',
  workRate: 'text-[var(--kr-theme-text-muted,#526172)]',
  planChip: 'ml-[3px] px-1 rounded-[2px] border border-[var(--kr-theme-brand-primary,#21394f)] text-[8pt] font-semibold leading-none text-[var(--kr-theme-brand-primary,#21394f)]',
  allPill: 'px-1.5 py-0.5 rounded-full border border-[var(--kr-theme-brand-primary,#21394f)] bg-(--kr-theme-card-surface) text-[9pt] text-[var(--kr-theme-brand-primary,#21394f)]',
  footer: 'border-t border-[var(--kr-theme-line,#d7dee5)] font-semibold tabular-nums',
  singleLineLabel: 'whitespace-nowrap text-[9pt] font-semibold text-[var(--kr-theme-text-muted,#526172)]',
  // Web patch 714: the toolbar's second button, and the cell after a row that holds a fee's + Work.
  secondaryButton: 'px-2 py-1 rounded border border-[var(--kr-theme-brand-primary,#21394f)] bg-(--kr-theme-card-surface) text-[10pt] font-semibold text-[var(--kr-theme-brand-primary,#21394f)] disabled:cursor-not-allowed disabled:opacity-50',
  addWork: 'px-1 rounded-[2px] border border-dashed border-[var(--kr-theme-brand-primary,#21394f)] bg-(--kr-theme-card-surface) text-[8.5pt] font-semibold leading-tight text-[var(--kr-theme-brand-primary,#21394f)] hover:border-solid',
} as const
const LAYOUT_STYLES = {
  toolbar: 'px-2 py-1 flex items-center justify-between gap-2',
  toolbarGroup: 'flex items-center gap-1',
  filters: 'px-2 py-1 flex items-center gap-1 border-b border-[var(--kr-theme-line,#d7dee5)]',
  filterLabel: 'mr-1 text-[9pt] font-semibold text-[var(--kr-theme-text-muted,#526172)]',
  tableViewport: 'overflow-x-auto',
  table: 'min-w-[900px]',
  grid: 'grid grid-cols-[92px_78px_minmax(240px,1fr)_110px_95px_105px_110px] items-center',
  // Web patch 714: a row (the button above) and its + Work cell after it.
  rowLine: 'grid grid-cols-[minmax(0,1fr)_52px] items-stretch',
  rowAction: 'p-[1px] flex items-center justify-center',
  footer: 'px-2 py-1 gap-2 flex items-center justify-between',
  cellRight: 'p-[1px] text-right',
  headerActions: 'gap-2 flex items-center',
  singleLineLabel: 'gap-1 flex items-center',
} as const

export interface TimeAndFeesLedgerProps {
  clientNumber: string
  clientDisplayName: string
  entries: BillingTimeEntry[]
  matterNumbers: readonly string[]
  /** Each matter's title by its number, for the entry dialog's matter lists. */
  matterTitles?: Readonly<Record<string, string>>
  staffOptions: readonly { id: string; label: string; defaultRateClassId?: string | null }[]
  /** FB-0008: the rate classes and the signed-in person, for a new time entry's rate. */
  billingRates?: BillingRatesForEntry
  /** Client invoices, so the editor can show and lock entries attached to a locked invoice. */
  invoices?: readonly BillingInvoice[]
  /** Opens the invoice editor for an attached invoice (the entry dialog closes first). */
  onOpenInvoice?: (invoiceId: string) => void
  onSave: (entry: BillingTimeEntry) => Promise<void>
  onDelete: (id: string) => Promise<void>
  /** Part 7f: the person may add and change entries (`viewer.canWrite`). False: no Add, entries open read only. Default true. */
  canWrite?: boolean
  /** Web patch 697: the client, for the dialog's Tidy. */
  tidy?: BillingTidyTarget
  /** Web patch 714 (docs/26 stage A3): includes entries in a flat fee; throws with the API's sentence. */
  onIncludeInFee?: (feeId: string, entryIds: string[]) => Promise<void>
  /** Web patch 720: takes entries out of their flat fee; throws with the API's sentence. Either one left out: no Reclassify Selected. */
  onRemoveFromFee?: (change: RemoveFromFeeChoice, entryIds: string[]) => Promise<void>
}

/** Renders persisted time and flat-fee entries with the billing filters and edit workflow. */
export default function TimeAndFeesLedger({ clientDisplayName, clientNumber, entries, matterNumbers, matterTitles, staffOptions, billingRates, invoices = [], onOpenInvoice, onSave, onDelete, canWrite = true, tidy, onIncludeInFee, onRemoveFromFee }: TimeAndFeesLedgerProps) {
  const [matter, setMatter] = useState('ALL')
  const [statuses, setStatuses] = useState<BillingStatus[]>([])
  const [editing, setEditing] = useState<BillingTimeEntry | null>(null)
  const [adding, setAdding] = useState(false)
  // Web patch 714: + Work's fee (the entry dialog opens as Flat Fee Work). Web patch 720: the entries Reclassify Selected opened with.
  const [workFee, setWorkFee] = useState<BillingTimeEntry | null>(null)
  const [reclassifying, setReclassifying] = useState<BillingTimeEntry[] | null>(null)
  const hasFees = entries.some((entry) => entry.kind === 'Flat Fee Service' && !entry.isEmpty)
  const [singleLineView, setSingleLineView] = useState(true)
  const visible = useMemo(() => entries.filter((entry) => (matter === 'ALL' || entry.matterNumber === matter) && (!statuses.length || statuses.includes(entry.billingStatus))), [entries, matter, statuses])
  const visibleEntries = visible.length ? visible : [{ id: 'empty-time-fee-row', matterId: '', date: 'March 23, 2026', matterNumber: matter === 'ALL' ? '' : matter, description: 'Sample Row - No Entries Found', activityCategory: '', kind: 'Time' as const, hours: 0, rate: 0, amount: 0, billingStatus: 'Not Billable' as const, staffId: '', staff: '', invoiceId: null, isEmpty: true }]
  const shownIds = useMemo(() => visible.map((entry) => entry.id), [visible])
  const { selectedIds, rowProps } = useRowSelection(shownIds, (id) => setEditing(visible.find((entry) => entry.id === id) ?? null))
  const selected = visible.filter((entry) => selectedIds.has(entry.id))
  const canReclassify = Boolean(canWrite && onIncludeInFee && onRemoveFromFee && hasFees && reclassifiable(entries, entries).length)
  const ready = canReclassify ? reclassifiable(selected, entries).length : 0
  // Web patch 722: the tab's help tour.
  const [tourHost, setTourHost] = useState<HTMLElement | null>(null)
  const tour = useBillingTour(TIME_FEES_TOUR_ID, tourHost, true, !adding && !editing && !workFee && !reclassifying)
  /** A fee's name in a tip: its BCID, else its date. */
  function feeName(feeId: string | null | undefined): string {
    const fee = entries.find((entry) => entry.id === feeId)
    return fee ? (fee.bcid ? `#${fee.bcid}` : fee.date) : '(not found)'
  }
  function toggleStatus(status: BillingStatus): void { setStatuses((current) => current.includes(status) ? current.filter((item) => item !== status) : [...current, status]) }
  function toggleAll(): void { setStatuses((current) => current.length === ALL_STATUSES.length ? [] : ALL_STATUSES) }
  return <section className={STYLES.shell} data-kr-id="time-and-fees-ledger" data-kr-component="TimeAndFeesLedger" ref={setTourHost}><div className={STYLES.panel}>
     {/* Time & Fees toolbar: select a matter, choose the row density, and open the entry editor. */}
     <BillingTabHeader actions={<div className={LAYOUT_STYLES.headerActions}><label className={`${LAYOUT_STYLES.singleLineLabel} ${STYLES.singleLineLabel}`}><input checked={singleLineView} type="checkbox" onChange={(event) => setSingleLineView(event.target.checked)} />Single Line View</label>{canReclassify ? <button className={STYLES.secondaryButton} data-kr-element="time-fee-reclassify" data-kr-action="time-fee-reclassify-selected" disabled={!ready} title={ready ? 'Include the selected time in a flat fee, or remove it from one' : selected.length ? 'None of the selected entries can go in or out of a flat fee' : 'Select time entries first: click, Ctrl+click, Shift+click or drag'} type="button" onClick={() => setReclassifying(selected)}>{`Reclassify Selected${ready ? ` (${ready})` : ''}`}</button> : null}{canWrite ? <button className={STYLES.button} data-kr-element="time-fee-add-entry" type="button" onClick={() => setAdding(true)}>Add billing entry</button> : null}{tour.button}</div>} clientDisplayName={clientDisplayName} clientNumber={clientNumber} matterNumbers={matterNumbers} onMatterChange={setMatter} selectedMatter={matter} />
    <div className={LAYOUT_STYLES.filters} data-kr-element="billing-status-filters"><span className={LAYOUT_STYLES.filterLabel}>Billing status</span><button className={`${STYLES.allPill} ${statuses.length === 0 || statuses.length === ALL_STATUSES.length ? 'ring-2 ring-[var(--kr-theme-brand-primary,#21394f)]' : ''}`} aria-pressed={statuses.length === 0 || statuses.length === ALL_STATUSES.length} type="button" onClick={toggleAll}>All</button>{ALL_STATUSES.map((status) => <button className={`${STYLES.status} ${STATUS_CLASSES[status]} ${statuses.includes(status) ? 'ring-2 ring-[var(--kr-theme-brand-primary,#21394f)]' : ''}`} aria-pressed={statuses.includes(status)} key={status} type="button" onClick={() => toggleStatus(status)}>{status}</button>)}</div>
     <div className={LAYOUT_STYLES.tableViewport}><div aria-label="Time and fee entries" aria-multiselectable="true" className={LAYOUT_STYLES.table} role="grid"><div className={`${LAYOUT_STYLES.rowLine} ${STYLES.header}`} role="row"><div className={`${LAYOUT_STYLES.grid}`} role="presentation"><div role="columnheader" className={STYLES.cell}>Date</div><div role="columnheader" className={STYLES.cell}>Matter #</div><div role="columnheader" className={STYLES.cell}>Description</div><div role="columnheader" className={STYLES.cell}>Status</div><div role="columnheader" className={LAYOUT_STYLES.cellRight}>Hours</div><div role="columnheader" className={LAYOUT_STYLES.cellRight}>Rate</div><div role="columnheader" className={LAYOUT_STYLES.cellRight}>Amount</div></div><div /></div><div data-kr-element="time-fee-rows-container" role="rowgroup">{visibleEntries.map((entry) => <div className={`${LAYOUT_STYLES.rowLine} ${STYLES.row} ${selectedIds.has(entry.id) ? STYLES.rowSelected : STYLES.rowPlain} ${entry.isEmpty ? 'text-[var(--kr-theme-text-muted,#526172)]' : ''}`} data-kr-element="time-fee-row" key={entry.id} {...(entry.isEmpty ? { role: 'row' } : rowProps(entry.id))}><div className={LAYOUT_STYLES.grid} data-kr-element="time-fee-row-cells" role="presentation"><span role="gridcell" className={STYLES.cell}>{entry.date}</span><span role="gridcell" className={STYLES.cell}>{entry.matterNumber}</span><span role="gridcell" className={`${STYLES.cell} ${singleLineView ? 'truncate' : 'whitespace-pre-line break-words'}`} title={entry.description}>{entry.wsid ? <span className={STYLES.wsidChip} data-kr-element="time-fee-wsid-chip" title={`Made from WorkStream entry ${entry.wsid}; open the entry to read the note`}>WS</span> : null}<NoChargeChip entry={entry} />{entry.description}</span><span role="gridcell" className={STYLES.cell}>{isFlatFeeWork(entry) ? <span className={STYLES.workChip} data-kr-element="time-fee-work-chip" title={`Included in flat fee ${feeName(entry.includedIn)}: worth ${formatAccountingAmount(entry.hours * entry.rate)} at standard rates, not billed`}>Flat Fee Work</span> : <>{entry.kind === 'Expense Recovery' ? <span className={STYLES.expenseChip} data-kr-element="time-fee-expense-chip" title="Expense Recovery: a cost the client repays (quantity × unit cost)">Expense</span> : null}{isCoveredExpense(entry) ? <span className={STYLES.workChip} data-kr-element="time-fee-covered-chip" title={`Covered by flat fee ${feeName(entry.includedIn)}: costs ${formatAccountingAmount(entry.hours * entry.rate)}, not billed`}>Covered</span> : <span className={`${STYLES.status} ${STATUS_CLASSES[entry.billingStatus]}`}>{entry.billingStatus}</span>}</>}{includedWorkLabel(entry) ? <span className={STYLES.workHours} data-kr-element="time-fee-included-hours" title={includedWorkTip(entry)}>{includedWorkLabel(entry)}</span> : null}{entry.plan ? <span className={STYLES.planChip} data-kr-element="time-fee-plan-chip" title={`On a billing plan as ${entry.plan.label}: billed ${formatAccountingAmount(entry.plan.billed)}, left ${formatAccountingAmount(entry.plan.remaining)}${entry.plan.locked ? '. Locked: part of it is billed.' : ''}`}>Plan{entry.plan.locked ? <KRHomebaseIcon className="ml-[2px] inline size-[9px] align-[-1px]" name="lock" /> : null}</span> : null}</span><span role="gridcell" className={`${LAYOUT_STYLES.cellRight} tabular-nums`}>{entry.kind === 'Time' || entry.internalTimeTracked ? entry.hours.toFixed(1) : '—'}</span><span role="gridcell" className={`${LAYOUT_STYLES.cellRight} tabular-nums`} title={isFlatFeeWork(entry) || noChargeReasonOf(entry) ? 'The standard rate of this work, a value only: it is not billed' : entry.kind === 'Time' ? undefined : entry.kind === 'Expense Recovery' ? 'Unit cost' : 'A flat fee has no hourly rate'}>{entry.kind === 'Time' || entry.kind === 'Expense Recovery' ? <span className={isFlatFeeWork(entry) || noChargeReasonOf(entry) ? STYLES.workRate : undefined}>{formatAccountingAmount(entry.rate)}</span> : '—'}</span><span role="gridcell" className={`${LAYOUT_STYLES.cellRight} font-semibold tabular-nums`}>{formatAccountingAmount(entry.amount)}</span></div>{/* Web patch 714: a fee's + Work, a single click of its own. */}<span className={LAYOUT_STYLES.rowAction} role="gridcell">{canWrite && entry.kind === 'Flat Fee Service' && !entry.isEmpty ? <button className={STYLES.addWork} data-kr-action="time-fee-add-work" data-kr-element="time-fee-add-work" title="Add Flat Fee Work under this fee" type="button" {...ROW_CONTROL_PROPS} onClick={(event) => { event.stopPropagation(); setWorkFee(entry) }}>+ Work</button> : null}</span></div>)}</div></div></div>
    <footer className={`${LAYOUT_STYLES.footer} ${STYLES.footer}`} data-kr-element="time-fee-footer"><span aria-live="polite" data-kr-element="time-fee-selection-totals">{selected.length ? `${selected.length} selected · ${selected.reduce((sum, entry) => sum + (entry.kind === 'Time' ? entry.hours : 0), 0).toFixed(1)} h · ${formatAccountingAmount(selected.reduce((sum, entry) => sum + entry.amount, 0))}` : ''}</span><span>Visible amount: {formatAccountingAmount(visible.reduce((sum, entry) => sum + entry.amount, 0))}</span></footer>
  </div>{adding || editing || workFee ? <EditTimeAndFeeDialog prefill={workFee && !editing ? { kind: 'Time', includedIn: workFee.id, matterNumber: workFee.matterNumber } : undefined} readOnly={!canWrite || Boolean(editing?.plan?.locked)} entry={editing ?? undefined} attachedInvoice={editing?.invoiceId ? invoices.find((invoice) => invoice.id === editing.invoiceId) ?? null : null} invoices={invoices} onOpenInvoice={onOpenInvoice ? (invoiceId) => { setEditing(null); onOpenInvoice(invoiceId) } : undefined} matterNumbers={matterNumbers} matterTitles={matterTitles} staffOptions={staffOptions} billingRates={billingRates} tidy={tidy} flatFees={entries} onCancel={() => { setAdding(false); setEditing(null); setWorkFee(null) }} onDelete={editing ? async (id) => { await onDelete(id); setEditing(null) } : undefined} onSave={async (entry) => { await onSave(entry); setAdding(false); setEditing(null); setWorkFee(null) }} /> : null}{reclassifying && onIncludeInFee && onRemoveFromFee ? <ReclassifyDialog entries={entries} selected={reclassifying} onClose={() => setReclassifying(null)} onInclude={async (feeId, entryIds) => { await onIncludeInFee(feeId, entryIds); setReclassifying(null) }} onRemove={async (change, entryIds) => { await onRemoveFromFee(change, entryIds); setReclassifying(null) }} /> : null}{/* Web patch 722: the open help tour */}{tour.overlay}</section>
}
