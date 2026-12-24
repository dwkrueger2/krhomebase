'use client'
// file: apps/web/features/billing/components/InvoiceEditDialog.client.tsx
// Ported from the old app (hb-components/KR-Billing/InvoiceEditDialog.client.tsx). Changes:
// - Web patch 719 (the requester, Dec 23, 2026): a No Charge or Pro Bono entry shows its chip and 0.00, and the provider
//   summary says how many of its hours are not billed.
// - Web patch 712 (the requester, Dec 22, 2026): a double-clicked entry opens in its own window (`openPoppedOut`;
//   over the page when the browser blocks it), no longer inside this dialog, and knows it is on this invoice.
//  - Print and Send are shown disabled until plan stage 5 (documents and email).
//    Billing part 7b (Nov 15, 2026): Print is back as in the old editor: it opens the print view with the current
//    draft (header fields and attached entries); a saved, unlocked invoice first asks whether the print goes to the
//    client (`InvoicePrintIntent`, which can lock it). Send stays disabled until part 7c.
//    Billing part 7c (Nov 16, 2026): Send is back as in the old editor: with the new `clientId` prop it opens
//    `SendInvoiceDialog`; a new, unsaved invoice cannot be sent ("Save the invoice before sending it."). The old
//    "mark ready to send" path without a client id is not ported, and there is no `onSend` prop: the API marks the
//    invoice sent and locks it when the email goes, and the send call reloads the record. The email carries the saved
//    invoice (the API builds it from the database), so unsaved changes in the editor are not in it; the title says so.
//    Print also hands the print view its send context when the client id is known.
//  - Status is shown, not chosen: the old select saved "Paid" or "Partially paid" on a draft without a payment. A
//    status now changes only through a payment, a void, or the lock.
//  - The four dashed layout-check borders (b1 to b4) were removed.
//  - Billing part 7f (Nov 16, 2026, `docs/API/Billing_Audit.md` section 5, item 5): `readOnly` (a billing reader, the
//    record's `viewer.canWrite` false) shows the invoice for review only: the lock shows its state as plain text, and
//    Delete, Send, Add Open Time & Fees, the entry wastebaskets, the entry editor and Save Invoice are left out. Print
//    opens the print view at once with no send context (no print-intent prompt, no Send, no pay link).
//  - Tax line (the requester, Nov 16, 2026: some jurisdictions may require tax): a Tax field beside Write Off
//    (`data-kr-element="invoice-tax"`), read-only like Write Off when the invoice is locked or the person only reads
//    billing. The Invoice Total and Amount due include it, and the save, the print and the email dialog carry it as
//    `taxAmount`. The old editor had no tax field (its save sent no tax).
//  - Bill to (the requester, Dec 2, 2026): a "Bill to" row under the details names who the bill is titled to
//    (`BillToField`); read-only when the invoice is locked or for a reader. While a new Bill to is not saved, Send
//    waits for the save and Print opens a plain view (no lock question, no send context, so no pay link), because the
//    API sends and links the saved invoice. Cancel, Close, Back and Log out now ask "Leave without saving?" while the
//    invoice holds changes, and Save Invoice turns Signal Orange then (Unsaved Changes Standard).
//  - Billing plans (the requester, Dec 4, 2026; web patch 651): an invoice that bills part of a plan shows its parts
//    after the entries (`InvoicePlanPartRows`): amounts may change and parts be removed while it is a draft, and
//    the save sends them as `planParts`. Plan entries are never offered in Add Open Time & Fees (their invoice is
//    made from the Billing Plans tab), and the total includes the parts.
//  - Web patch 653 (the requester, Dec 4, 2026): Invoice date is the one Billing date field (`AccountingDatePicker`:
//    T, M, H, Y, R keys; read and written as MM/DD/YYYY when left; a save waits for a real date), and the close X
//    stands 12px apart from Print and Send (`closeButton` margin), so the two buttons sit further left.
//  - Web patch 654 (the requester, Dec 4, 2026): an amount toward a plan as a whole shows as its own row
//    (`InvoicePlanAmountRows`; changed or removed while a draft) and is saved as `planAmounts`. **Preferred Invoice
//    State** (`data-kr-element="invoice-office"`, fifth in the details row) chooses the office the invoice prints and
//    emails with: "Client's office (Kansas)" follows the client (sent as null), or one office; it may change only while
//    the invoice is a draft. Print opens with that office's letterhead.
//  - Web patch 656 (the requester, Dec 4, 2026: "Invoice options should include Term Net 30 and Due upon Receipt.
//    Default should be due on receipt."): **Terms** (`invoice-terms`) beside Invoice date sets the due date from the
//    invoice date (`invoiceDueDateFor` in contracts): Due upon receipt (the same day) or Net 30. Changing the invoice
//    date keeps the chosen terms. An older invoice with another gap shows "Net n (as saved)" until a term is chosen.
//  - Web patch 710 (docs/26 stage A2; the requester, Dec 21, 2026): a flat fee with Flat Fee Work under it shows the
//    work's hours in its Time cell ("3.9 h work"), and **Client sees work** (`invoice-included-work-view`, in the details
//    row; a draft only) chooses what the client is shown of that work: the matter's choice (sent as null), Hidden,
//    Total hours or Work detail. Print uses it, with the matter's choice when it is null.
//  - Web patch 672 (the requester, Dec 6, 2026: "should allow selection of ... invoice-add-open-time-fees button when
//    ANY matters on the client have billable time"): Add Open Time & Fees offers the open entries of every matter of
//    the client (`openEntries`), grouped by matter in the pop-up. An invoice bills one matter (the API refuses another
//    matter's entry, `VALIDATION_INVOICE_ENTRY_MISMATCH`), so a new invoice with nothing on it yet takes the matter of
//    the entries added (`matterFree`; its Bill to follows that matter's usual payer when it was not changed by hand),
//    and once it holds entries or plan parts, or is saved, only its own matter's entries can be added. The header now
//    names the invoice's matter (`invoice-matter`), since it can change.
//  - Web patch 677 (the requester, Dec 7, 2026: the editor "has slipped behind the Top Bar"): the backdrop now really
//    starts below the title bar and right of the left panel (`KRHWorkspace` publishes `--kr-shell-work-top` and
//    `--kr-shell-work-left`; nothing set them before), and the editor is never taller than that area (`max-h-full`,
//    was the whole window less 1.5rem), so its header stays in view on a short window; the entry list scrolls instead.
//  - Web patch 678 (the requester, Dec 7, 2026): an unlocked invoice prints as a draft (DRAFT across the pages, no QR
//    code). Lock and print now hands the print view the locked invoice (`openPrintView(true)`); before, it passed the
//    copy read before the lock, which was harmless until the print view began to mark drafts.

import { INCLUDED_WORK_VIEW_LABELS, INCLUDED_WORK_VIEWS, includedWorkViewOf, INVOICE_TERMS, INVOICE_TERMS_LABELS, invoiceDueDateFor, invoiceTermsLabel, invoiceTermsOf, sameBillTo, type BillingPlan, type IncludedWorkView, type InvoiceTerms } from '@krhomebase/contracts'
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { addShellLeaveGuard } from '@/components/shell/shellHistory'
import { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import EditTimeAndFeeDialog from './EditTimeAndFeeDialog.client'
import AddOpenTimeFeesDialog from './AddOpenTimeFeesDialog.client'
import InvoiceWorkPicker from './InvoiceWorkPicker.client'
import AccountingDatePicker, { formatAccountingDate, parseAccountingDate } from './AccountingDatePicker.client'
import { formatAccountingAmount } from '../formatAccountingAmount'
import { chooseWorkLabel, invoiceFeeWork, shownWorkHours } from '../flatFeeWork'
import { noChargeReasonOf } from '../noCharge'
import NoChargeChip from './NoChargeChip'
import InvoiceLockConfirm, { type InvoiceConfirmMode } from './InvoiceLockConfirm.client'
import InvoicePrintIntent from './InvoicePrintIntent.client'
import SendInvoiceDialog from './SendInvoiceDialog.client'
import { printInvoiceFromBilling } from '../printDocuments.client'
import U6CurrencyInput from '@/components/ui/U6CurrencyInput.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import BillToField from './BillToField.client'
import InvoicePlanPartRows, { InvoicePlanAmountRows, editorPlanAmounts, planAmountProblem, planPartProblem } from './InvoicePlanPartRows.client'
import type { InvoiceRecordAction } from '../api.client'
import type { BillingInvoice, BillingPayment, BillingRecord, BillingTimeEntry } from '../types'
import type { BillingRatesForEntry } from './EditTimeAndFeeDialog.client'

const STYLES = {
  backdrop: 'bg-slate-950/40',
  dialog:
    'flex max-h-full min-h-0 w-full max-w-4xl flex-col overflow-hidden rounded border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) shadow-2xl',
  field:
    'px-1.5 py-1 w-full rounded border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) text-[9pt]',
  label: 'gap-1 grid text-[9pt] font-semibold text-[var(--kr-theme-text-muted,#526172)]',
  // Stage A7 (web patch 716): Choose work, as tall as the fields beside it; a teal edge while work is left out.
  chooseWork:
    'px-1.5 py-1 w-full rounded-[3px] border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) text-left text-[9pt] font-semibold text-[var(--kr-theme-text,#243142)] disabled:opacity-50',
  chooseWorkActive:
    'px-1.5 py-1 w-full rounded-[3px] border border-l-[3px] border-(--kr-theme-teal) bg-(--kr-theme-card-surface) text-left text-[9pt] font-semibold text-[var(--kr-theme-text,#243142)] disabled:opacity-50',
  mutedBox:
    'p-2 rounded border border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#f7f9fb)]',
  button:
    'px-2 py-1 rounded border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) text-[9pt] font-semibold',
  primaryButton:
    'px-2 py-1 rounded border border-[var(--kr-theme-brand-primary,#21394f)] bg-[var(--kr-theme-brand-primary,#21394f)] text-[9pt] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50',
  // Save Invoice while the invoice holds changes: the brightest button (Unsaved Changes Standard).
  saveButton:
    'px-2 py-1 rounded border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[9pt] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50',
  // Orange call-to-action so the entry-adding button is easy to find; dark lettering per Dan.
  accentButton:
    'px-2 py-1 rounded border border-[var(--kr-theme-orange,var(--kr-orange,#e45e25))] bg-[var(--kr-theme-orange,var(--kr-orange,#e45e25))] text-[9pt] font-semibold text-[var(--kr-theme-text-strong,#17212b)] hover:bg-[var(--kr-orange-dark,#b94a1e)] disabled:cursor-not-allowed disabled:opacity-50',
  headerTitle: 'text-[12pt] font-bold text-[var(--kr-theme-text,#243142)]',
  headerClient: 'text-[12pt] font-bold text-[var(--kr-theme-text,#243142)]',
  headerMatter: 'text-[10pt] font-semibold text-[var(--kr-theme-text-muted,#526172)] whitespace-nowrap',
  entryHeader:
    'border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#eef3f7)] text-[9pt] font-semibold',
  entryRow:
    'border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-table-row-background,#eaf4e7)] text-[9pt]',
  cell: 'p-[1px] leading-tight',
  trashButton: 'p-[1px] text-[12pt] text-red-700 disabled:opacity-40',
  lockStatus: 'gap-1 flex items-center text-[9pt] text-[var(--kr-theme-text-muted,#526172)]',
  lockButton:
    'gap-1 inline-flex items-center rounded px-1 hover:bg-[var(--kr-theme-muted-surface,#eef3f7)] disabled:cursor-default disabled:hover:bg-transparent',
  // Wastebasket beside the lock: void the invoice (Super Admin); greyed while locked/void/unsaved.
  deleteButton:
    'inline-flex items-center rounded p-1 text-[var(--kr-theme-text-muted,#526172)] hover:bg-red-50 hover:text-red-700 disabled:cursor-help disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-[var(--kr-theme-text-muted,#526172)]',
  deleteIcon: 'h-4 w-4',
  deliveryMessage: 'mt-1 text-[9pt] font-semibold text-[var(--kr-theme-brand-primary,#21394f)]',
  sectionTitle: 'text-[11pt] font-bold',
  summaryHeading: 'text-[10pt] font-bold',
  summaryLabel:
    'text-[9pt] font-bold uppercase tracking-[0.08em] text-[var(--kr-theme-text-muted,#526172)]',
  summaryTotal: 'mt-1 text-[16pt] leading-none text-[var(--kr-theme-text,#243142)]',
  statusError: 'px-2 py-1 border border-red-300 bg-red-50 text-[9pt] text-red-800',
  actionText: 'text-[9pt] text-[var(--kr-theme-text-muted,#526172)]',
  // Public record code: muted monospace, never competes with the surrounding text.
  publicCode:
    'font-mono text-[8.5pt] tracking-[0.04em] text-[var(--kr-theme-text-muted,#526172)] opacity-80',
  closeButton: 'text-[14pt] leading-none',
} as const

/** Why Send is disabled for a new invoice. */
const SAVE_BEFORE_SENDING = 'Save the invoice before sending it.'

/** Why Send waits while a new Bill to is not saved. */
const SAVE_BILL_TO_FIRST = 'Save the invoice before sending it: its Bill to has changed.'

const LAYOUT_STYLES = {
  // Centered over the working area (right of the left panel, below the title bar), not the whole viewport.
  backdrop: 'p-3 fixed right-0 bottom-0 left-[var(--kr-shell-work-left,0px)] top-[var(--kr-shell-work-top,0px)] z-50 flex items-center justify-center overflow-y-auto',
  header:
    'px-2 py-1 flex shrink-0 items-start justify-between gap-2 border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#eef3f7)] cursor-grab active:cursor-grabbing select-none',
  headerActions: 'gap-1 flex shrink-0',
  // Room between Send and the X, so a press meant for Send never closes the editor (web patch 653).
  closeButton: 'ml-3 px-1',
  headerIdentity: 'min-w-0',
  clientIdentity: 'gap-1 flex items-center',
  // Five details: date, amount due, days past due, status, Preferred Invoice State (web patch 654).
  headerGrid: 'p-2 gap-2 grid shrink-0 sm:grid-cols-6',
  billToRow: 'px-2 pb-2 shrink-0',
  middle: 'px-2 pb-2 gap-2 grid min-h-0 flex-1 overflow-y-auto',
  middleToolbar: 'gap-2 flex items-center justify-between',
  entryRows: 'max-h-[30vh] overflow-y-auto rounded border border-[var(--kr-theme-line,#d7dee5)]',
  entryGrid: 'grid grid-cols-[34px_94px_minmax(250px,1fr)_100px_110px] items-center',
  cellRight: 'p-[1px] text-right',
  summary:
    'px-2 py-2 gap-2 grid shrink-0 border-t border-[var(--kr-theme-line,#d7dee5)] sm:grid-cols-3',
  summaryProvider: 'max-h-24 overflow-y-auto',
  summaryProviderRow: 'gap-2 flex justify-between text-[9pt]',
  summaryTotal: 'flex min-h-[76px] flex-col justify-center',
  // Tax line: Tax and Write Off stacked in the summary's third column.
  summaryAdjustments: 'gap-[3px] grid content-start',
  footer:
    'px-2 py-2 flex shrink-0 items-center justify-between gap-2 border-t border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#f7f9fb)]',
  footerActions: 'gap-1 flex',
} as const

export interface InvoiceEditDialogProps {
  /** Client account id; with it, Send opens the email dialog (`data-kr-action="invoice-send"`). */
  clientId?: string
  allEntries: BillingTimeEntry[]
  payments: readonly BillingPayment[]
  clientNumber: string
  clientDisplayName?: string
  invoice: BillingInvoice
  matterNumbers: readonly string[]
  /** Each matter's title by its number, for the entry dialog's matter lists. */
  matterTitles?: Readonly<Record<string, string>>
  /** Each matter's usual payer by its number (Bill to): a new invoice that changes matter takes the new one's. */
  matterBillTo?: Readonly<Record<string, BillingInvoice['billTo']>>
  /** Flat Fee Work (docs/26 stage A2): each matter's choice of what the client sees, by matter number. */
  matterIncludedWork?: Readonly<Record<string, IncludedWorkView | undefined>>
  staffOptions: readonly { id: string; label: string; staffCode?: string | null; defaultRateClassId?: string | null }[]
  /** FB-0008: the rate classes and the signed-in person, for a new time entry's rate. */
  billingRates?: BillingRatesForEntry
  onCancel: () => void
  /** Closes the editor and opens the selected receipt on the Payments tab. */
  onOpenPayment: (paymentId: string) => void
  onSave: (invoice: BillingInvoice) => Promise<void>
  onSaveEntry: (entry: BillingTimeEntry) => Promise<void>
  /** True for super admins: the header lock icon can unlock a sent invoice. */
  canUnlock?: boolean
  /** Locks (`lock=true`) or unlocks this invoice. */
  onToggleLock?: (invoice: BillingInvoice, lock: boolean) => Promise<void>
  /** Super-admin record actions: void, detachPayments. */
  onInvoiceAction?: (invoice: BillingInvoice, action: InvoiceRecordAction, reason?: string) => Promise<void>
  /** Every invoice on the account (print shows prior open balances and payments received). */
  accountInvoices?: readonly BillingInvoice[]
  /** Part 7f: a billing reader; the invoice is shown for review only (see the header). Default false. */
  readOnly?: boolean
  /** Billing plans: the record's plans, for the printed invoice's plan progress table. */
  billingPlans?: readonly BillingPlan[]
  /** Office state (web patch 654): the firm offices, for Preferred Invoice State; left out, the field is not shown. */
  offices?: BillingRecord['offices']
  /** The office the client's documents carry (null: the primary office), named in "Client's office (...)". */
  clientOfficeId?: string | null
}

/** Shows whether the current invoice can be changed, with the accessible reason on its parent. */
function InvoiceStatusIcon({ locked }: { locked: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className={locked ? 'h-4 w-4 text-red-700' : 'h-4 w-4 text-emerald-700'}
      fill="none"
      viewBox="0 0 24 24"
    >
      <path
        d={
          locked
            ? 'M7 10V8a5 5 0 0 1 10 0v2M6 10h12a1 1 0 0 1 1 1v9H5v-9a1 1 0 0 1 1-1Z'
            : 'M7 10V8a5 5 0 0 1 9.5-2M6 10h12a1 1 0 0 1 1 1v9H5v-9a1 1 0 0 1 1-1Z'
        }
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
    </svg>
  )
}

/** Production invoice editor; line attachment and invoice updates are persisted by the parent panel. */
export default function InvoiceEditDialog({
  clientId,
  allEntries,
  payments,
  clientNumber,
  clientDisplayName,
  invoice,
  matterNumbers,
  matterTitles,
  matterBillTo,
  matterIncludedWork,
  billingRates,
  staffOptions,
  onCancel,
  onOpenPayment,
  onSave,
  onSaveEntry,
  canUnlock = false,
  onToggleLock,
  onInvoiceAction,
  accountInvoices,
  readOnly = false,
  billingPlans,
  offices,
  clientOfficeId = null,
}: InvoiceEditDialogProps) {
  const [draft, setDraft] = useState(invoice)
  /** The terms chosen (web patch 656): kept apart from the dates, so a date being typed does not lose them. Null: an older gap. */
  const [terms, setTerms] = useState<InvoiceTerms | null>(() => invoiceTermsOf(invoice.dateInvoiced, invoice.dueDate))
  const [entries, setEntries] = useState(() =>
    allEntries.filter((entry) => invoice.entryIds.includes(entry.id)),
  )
  /** Billing plans: the parts of plan lines this invoice bills (amounts change while it is a draft). */
  const [planParts, setPlanParts] = useState(() => invoice.planParts ?? [])
  const [planAmounts, setPlanAmounts] = useState(() => editorPlanAmounts(invoice.planAmounts))
  const [expanded, setExpanded] = useState(false)
  const [openTimeFees, setOpenTimeFees] = useState(false)
  const [editingEntry, setEditingEntry] = useState<BillingTimeEntry | null>(null)
  /** Stage A7: the Choose work pop-up is open. */
  const [choosingWork, setChoosingWork] = useState(false)
  // Write-off is held as a positive dollar amount for the currency input; it is saved as a negative adjustment.
  const [writeOff, setWriteOff] = useState(Math.abs(invoice.writeOff || 0))
  // Tax line: tax is held as a positive dollar amount and added to the invoice total.
  const [taxAmount, setTaxAmount] = useState(Math.max(0, invoice.taxAmount ?? 0))
  const [deliveryMessage, setDeliveryMessage] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [lockPrompt, setLockPrompt] = useState<InvoiceConfirmMode | null>(null)
  /** Print on an unlocked, saved invoice asks review vs. send first. */
  const [printIntent, setPrintIntent] = useState(false)
  /** The email dialog is open. */
  const [sending, setSending] = useState(false)
  /** "Leave without saving?": what happens on Leave, while it asks. */
  const [leaveTo, setLeaveTo] = useState<(() => void) | null>(null)
  const [dialogOffset, setDialogOffset] = useState({ x: 0, y: 0 })
  const dialogRef = useRef<HTMLElement>(null)
  const dragRef = useRef<{
    pointerX: number
    pointerY: number
    offsetX: number
    offsetY: number
    bounds: DOMRect
    dialog: DOMRect
  } | null>(null)
  const invoicePayments = useMemo(
    () => payments.filter((payment) => payment.invoiceId === draft.id && !payment.voided),
    [draft.id, payments],
  )
  function startDialogDrag(event: PointerEvent<HTMLElement>): void {
    if (event.button !== 0 || (event.target as HTMLElement).closest('button')) return
    const dialog = dialogRef.current
    const bounds = dialog?.parentElement?.getBoundingClientRect()
    const dialogBounds = dialog?.getBoundingClientRect()
    if (!bounds || !dialogBounds) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      offsetX: dialogOffset.x,
      offsetY: dialogOffset.y,
      bounds,
      dialog: dialogBounds,
    }
  }
  function moveDialog(event: PointerEvent<HTMLElement>): void {
    const drag = dragRef.current
    if (!drag) return
    const deltaX = event.clientX - drag.pointerX
    const deltaY = event.clientY - drag.pointerY
    const boundedDeltaX = Math.max(
      drag.bounds.left - drag.dialog.left,
      Math.min(drag.bounds.right - drag.dialog.right, deltaX),
    )
    const boundedDeltaY = Math.max(
      drag.bounds.top - drag.dialog.top,
      Math.min(drag.bounds.bottom - drag.dialog.bottom, deltaY),
    )
    setDialogOffset({ x: drag.offsetX + boundedDeltaX, y: drag.offsetY + boundedDeltaY })
  }
  function stopDialogDrag(): void {
    dragRef.current = null
  }
  // Web patch 672: the open entries of every matter of the client, not only the invoice's own matter.
  const openEntries = useMemo(
    () =>
      allEntries.filter(
        (entry) =>
          !entries.some((attached) => attached.id === entry.id) &&
          !entry.invoiceId &&
          // Billing plans: a plan's entry is billed in parts from the Billing Plans tab, never attached whole.
          !entry.plan &&
          // Web patch 709: Flat Fee Work is never billed on its own (the API refuses it on an invoice).
          !entry.includedIn &&
          entry.billingStatus !== 'Billed',
      ),
    [allEntries, entries],
  )
  const providerSummaries = useMemo(() => {
    const grouped = new Map<
      string,
      { staff: string; amount: number; hours: number; noChargeHours: number; hasFees: boolean; hasTime: boolean }
    >()
    entries.forEach((entry) => {
      const staff = staffOptions.find((option) => option.id === entry.staffId)?.label ?? entry.staff
      const groupKey = entry.staffId || staff
      const current = grouped.get(groupKey) ?? {
        staff,
        amount: 0,
        hours: 0,
        noChargeHours: 0,
        hasFees: false,
        hasTime: false,
      }
      grouped.set(groupKey, {
        staff,
        amount: current.amount + entry.amount,
        hours: current.hours + (entry.kind === 'Time' ? entry.hours : 0),
        // Web patch 719: the hours above that bill nothing (No Charge, Pro Bono).
        noChargeHours: current.noChargeHours + (noChargeReasonOf(entry) ? entry.hours : 0),
        hasFees: current.hasFees || entry.kind === 'Flat Fee Service',
        hasTime: current.hasTime || entry.kind === 'Time',
      })
    })
    return Array.from(grouped.values())
  }, [entries, staffOptions])
  const planTotal = planParts.reduce((sum, part) => sum + part.amount, 0) + planAmounts.reduce((sum, item) => sum + item.amount, 0)
  const entriesTotal = entries.reduce((sum, entry) => sum + entry.amount, 0) + planTotal
  /** A part billing nothing, or more than is left of its line: the save waits. */
  const planPartsInvalid = planParts.some(planPartProblem) || planAmounts.some(planAmountProblem)
  /** The parts as the print view and the save carry them (left after this invoice worked out again). */
  const planPartsNow = planParts.map((part) => ({ ...part, remainingAfter: Math.max(0, Math.round((part.fee - part.billedBefore - part.amount) * 100) / 100) }))
  const planPartsKey = (parts: readonly { planLineId: string; amount: number }[]) => parts.map((part) => `${part.planLineId}:${part.amount}`).join()
  const planAmountsKey = (items: readonly { planId: string; amount: number }[]) => items.map((item) => `${item.planId}:${item.amount}`).join()
  /** The whole-plan amounts as the print view and the save carry them (left after worked out again). */
  const planAmountsNow = planAmounts.map(({ maximum, ...item }) => ({ ...item, remainingAfter: Math.max(0, Math.round((maximum - item.amount) * 100) / 100) }))
  /**
   * Flat Fee Work (docs/26 stage A2): the hours of work included in this invoice's flat fees (its fee entries and the
   * fees its plan parts bill), and what the client is shown of it now (the invoice's own choice, else the matter's).
   */
  const includedHours = Math.round(
    [...entries.map((entry) => entry.id), ...planParts.map((part) => part.timeEntryId)]
      .reduce((sum, id) => sum + (allEntries.find((entry) => entry.id === id)?.includedHours ?? 0), 0) * 100,
  ) / 100
  const matterView: IncludedWorkView = includedWorkViewOf(null, matterIncludedWork?.[draft.matterNumber])
  /** Docs/26 stage A7 (web patch 716): this invoice's fees with work under them, and the pieces it leaves out. */
  const feeWork = invoiceFeeWork([...entries.map((entry) => entry.id), ...planParts.map((part) => part.timeEntryId)], allEntries)
  const omittedWork = draft.includedWorkOmitted ?? []
  const omittedKey = (ids: readonly string[] | undefined) => [...(ids ?? [])].sort().join()
  /** A fee's Time cell: "3.9 h work", or "2.5 of 3.9 h work" while this invoice leaves some of it out. */
  const includedHoursCell = (feeId: string, hours: number) => {
    const group = feeWork.find((item) => item.fee.id === feeId)
    const shown = group ? shownWorkHours(group.work, omittedWork) : hours
    return shown === hours ? `${hours.toFixed(1)} h work` : `${shown.toFixed(1)} of ${hours.toFixed(1)} h work`
  }
  /** Office state: the office the invoice prints with now (its own, else the client's). */
  const officeNow = draft.officeId ?? clientOfficeId ?? null
  const clientOfficeLabel = offices?.find((office) => office.id === clientOfficeId)?.label ?? offices?.find((office) => office.isPrimary)?.label ?? 'primary'
  const totalDue = Math.max(0, entriesTotal + Math.max(0, taxAmount || 0) - Math.abs(writeOff || 0))
  // Tax line: carried on the save, print and send copies. Left out when the record has no tax field and nothing was
  // typed, so a save never clears a tax the API kept but did not send.
  const taxField: Pick<BillingInvoice, 'taxAmount'> =
    invoice.taxAmount !== undefined || taxAmount ? { taxAmount: Math.max(0, taxAmount || 0) } : {}
  const hasPayments = draft.status === 'Paid' || draft.status === 'Partially paid'
  const isVoid = draft.status === 'Void'
  const locked = draft.locked
  /** Part 7f: nothing may change, because the invoice is locked or the person only reads billing. */
  const reviewOnly = locked || readOnly
  const isNew = draft.id.startsWith('new_')
  /** Web patch 672: a new invoice with nothing on it yet takes the matter of the first entries added. */
  const matterFree = isNew && entries.length === 0 && planParts.length === 0 && planAmounts.length === 0
  /** The entries that can be added now: any matter's while the matter is free, else only the invoice's own. */
  const addableEntries = matterFree ? openEntries : openEntries.filter((entry) => entry.matterNumber === draft.matterNumber)
  /** Bill to: the saved invoice still has another payer (or the client). */
  const billToUnsaved = !sameBillTo(draft.billTo, invoice.billTo)
  const savedEntryIds = allEntries.filter((entry) => invoice.entryIds.includes(entry.id)).map((entry) => entry.id)
  // Unsaved Changes Standard: dirty while any field differs from what was saved.
  const dirty =
    !readOnly &&
    (billToUnsaved ||
      draft.dateInvoiced !== invoice.dateInvoiced ||
      (draft.dueDate ?? '') !== (invoice.dueDate ?? '') ||
      writeOff !== Math.abs(invoice.writeOff || 0) ||
      taxAmount !== Math.max(0, invoice.taxAmount ?? 0) ||
      planPartsKey(planParts) !== planPartsKey(invoice.planParts ?? []) ||
      planAmountsKey(planAmounts) !== planAmountsKey(invoice.planAmounts ?? []) ||
      (draft.officeId ?? null) !== (invoice.officeId ?? null) ||
      // Flat Fee Work (stages A2 and A7): the client's view and the work left out count as changes.
      (draft.includedWorkView ?? null) !== (invoice.includedWorkView ?? null) ||
      omittedKey(draft.includedWorkOmitted) !== omittedKey(invoice.includedWorkOmitted) ||
      [...savedEntryIds].sort().join() !== entries.map((entry) => entry.id).sort().join())
  useReportUnsavedChanges('invoice-edit', dirty)
  /** Cancel, Close, Back or a link out: at once when nothing changed, else after "Leave without saving?". */
  function leave(then: () => void): void {
    if (dirty) setLeaveTo(() => then)
    else then()
  }
  // While the invoice is dirty, the browser's Back and Forward ask first too (the shell's leave guard).
  const leaveRef = useRef(leave)
  leaveRef.current = leave
  useEffect(() => {
    if (!dirty) return
    return addShellLeaveGuard({ blocks: () => true, ask: (proceed) => leaveRef.current(() => { onCancel(); proceed() }) })
  }, [dirty, onCancel])
  // Why the invoice is locked; the API sends the reason, this is the fallback for older payloads.
  const lockReason =
    draft.lockedReason ??
    (draft.status === 'Paid' || draft.status === 'Partially paid'
      ? 'Locked · payments attached (detach them before unlocking)'
      : 'Locked · sent to client')

  /**
   * Attaches the chosen entries. They are of one matter (the pop-up allows no other choice); a new, empty invoice takes
   * that matter (web patch 672), and its Bill to follows the matter's usual payer unless it was changed by hand.
   */
  function attach(ids: string[]): void {
    const chosen = openEntries.filter((entry) => ids.includes(entry.id))
    const matterNumber = matterFree ? (chosen[0]?.matterNumber ?? draft.matterNumber) : draft.matterNumber
    if (matterNumber !== draft.matterNumber) {
      setDraft((current) => ({
        ...current,
        matterNumber,
        matterId: '',
        billTo: sameBillTo(current.billTo, matterBillTo?.[current.matterNumber] ?? null) ? (matterBillTo?.[matterNumber] ?? null) : current.billTo,
      }))
    }
    setEntries((current) => [...current, ...chosen.filter((entry) => entry.matterNumber === matterNumber)])
    setOpenTimeFees(false)
  }

  function returnToTimeFees(id: string): void {
    if (!reviewOnly) setEntries((current) => current.filter((entry) => entry.id !== id))
  }

  /**
   * Opens the current draft (header fields plus attached entries) in the
   * session-gated print-view tab through the shared Billing print helper. The
   * print view carries its own Option 1 / Option 2 and letterhead switches,
   * so nothing about the template is decided here. Handoff or popup problems
   * surface as a delivery message.
   */
  function printInvoice(): void {
    if (!reviewOnly && !isNew && !isVoid && onToggleLock && !billToUnsaved) {
      setPrintIntent(true)
      return
    }
    openPrintView()
  }
  /**
   * Opens the print view for the current draft (no prompt). `locked` (web patch 678): Lock and print passes true, because
   * the draft in this closure was read before the lock and would print as a draft (DRAFT across the pages).
   */
  function openPrintView(locked: boolean = draft.locked): void {
    const problem = printInvoiceFromBilling({
      invoice: { ...draft, locked, ...taxField, writeOff: -Math.abs(writeOff || 0), amountDue: totalDue, entryIds: entries.map((entry) => entry.id), planParts: planPartsNow, planAmounts: planAmountsNow, letterheadOfficeId: officeNow },
      entries,
      clientNumber,
      staffOptions,
      accountInvoices,
      billingPlans,
      matterIncludedWork,
      // Bill to not saved yet: no send context, so the print view has no Send and issues no pay link.
      send: clientId && !readOnly && !billToUnsaved ? { clientId, clientDisplayName: clientDisplayName ?? draft.clientLabel } : undefined,
    })
    if (problem) setDeliveryMessage(problem)
  }

  /** Send: opens the email dialog when the client is known; a new invoice must be saved first. */
  function sendInvoice(): void {
    if (isNew) {
      setDeliveryMessage(SAVE_BEFORE_SENDING)
      return
    }
    if (billToUnsaved) {
      setDeliveryMessage(SAVE_BILL_TO_FIRST)
      return
    }
    if (clientId) setSending(true)
  }

  async function saveInvoice(): Promise<void> {
    // An existing invoice with every entry removed has nothing to bill: offer to void it instead of saving an empty record.
    if (!isNew && entries.length === 0 && planParts.length === 0 && planAmounts.length === 0) {
      if (canUnlock && onInvoiceAction) {
        setLockPrompt('void')
      } else {
        setSaveError('This invoice has no time or fee entries. Attach at least one entry, or ask a Super Admin to void the invoice.')
      }
      return
    }
    const invoiceDate = parseAccountingDate(draft.dateInvoiced)
    if (!invoiceDate) {
      setSaveError('The invoice date is not a date. Type it as MM/DD/YYYY, or press T for today.')
      return
    }
    if (planPartsInvalid) {
      setSaveError('A plan amount bills nothing or more than the plan has left. Fix the amount marked in red.')
      return
    }
    setBusy(true)
    setSaveError(null)
    try {
      await onSave({
        ...(invoice.planParts?.length || planParts.length ? { planParts: planPartsNow } : {}),
        ...(invoice.planAmounts?.length || planAmounts.length ? { planAmounts: planAmountsNow } : {}),
        ...draft,
        dateInvoiced: formatAccountingDate(invoiceDate),
        ...taxField,
        writeOff: -Math.abs(writeOff || 0),
        amountDue: totalDue,
        entryIds: entries.map((entry) => entry.id),
      })
    } catch (caught) {
      setSaveError(caught instanceof Error ? caught.message : 'The invoice could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className={`${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`}
      data-kr-element="invoice-edit-backdrop"
    >
      <section
        aria-label={`${isNew ? 'Create' : 'Edit'} Invoice ${draft.invoiceNumber || 'Draft'}`}
        className={STYLES.dialog}
        data-kr-id="invoice-edit-dialog"
        ref={dialogRef}
        style={{ transform: `translate(${dialogOffset.x}px, ${dialogOffset.y}px)` }}
      >
        {/* Invoice editor header: identity, lock state, and delivery affordance. */}
        <header
          className={LAYOUT_STYLES.header}
          data-kr-element="invoice-dialog-drag-handle"
          onPointerDown={startDialogDrag}
          onPointerMove={moveDialog}
          onPointerUp={stopDialogDrag}
          onPointerCancel={stopDialogDrag}
          title="Drag this header to move the invoice dialog"
        >
          <div className={LAYOUT_STYLES.headerIdentity}>
            <h2 className={STYLES.headerTitle}>
              {isNew ? 'Create Invoice' : `Edit Invoice #${draft.invoiceNumber}`}
            </h2>
            <div className={LAYOUT_STYLES.clientIdentity}>
              <span className={STYLES.headerClient}>
                [{clientNumber}] {draft.clientLabel}
              </span>
              {/* Web patch 672: the matter this invoice bills; a new, empty invoice takes the matter of the entries added. */}
              {draft.matterNumber ? (
                <span className={STYLES.headerMatter} data-kr-element="invoice-matter" title={matterFree ? 'Adding entries sets the matter' : undefined}>
                  · Matter {draft.matterNumber}
                </span>
              ) : null}
              {/* Lock icon: click to lock (any role) or unlock (super admin); paid invoices stay locked. */}
              {/* Part 7f: a reader sees the lock state only. */}
              {readOnly ? (
                <span className={STYLES.lockStatus} data-kr-element="invoice-lock-state" title={isVoid ? 'Voided invoice' : locked ? lockReason : 'Unlocked invoice'}>
                  <InvoiceStatusIcon locked={locked} />
                  {locked ? <span>{lockReason}</span> : null}
                </span>
              ) : (
              <button
                className={`${STYLES.lockStatus} ${STYLES.lockButton}`}
                data-kr-action="invoice-toggle-lock"
                disabled={!onToggleLock || isNew || busy || isVoid || (locked && !canUnlock)}
                title={
                  isVoid
                    ? 'Voided invoice'
                    : locked
                      ? canUnlock
                        ? hasPayments
                          ? 'Payments attached — click to detach them, then unlock (Super Admin)'
                          : `${lockReason} — click to unlock (Super Admin)`
                        : `${lockReason} — a Super Admin can unlock it`
                      : 'Unlocked — click to lock'
                }
                type="button"
                onClick={() =>
                  setLockPrompt(locked ? (hasPayments ? 'detachPayments' : 'unlock') : 'lock')
                }
              >
                <InvoiceStatusIcon locked={locked} />
                {locked ? <span>{lockReason}</span> : null}
              </button>
              )}
              {/* Delete (void): same flow as saving with no entries — Super Admin confirms; entries return to the open list. */}
              {readOnly ? null : (
              <button
                aria-label="Delete (void) this invoice"
                className={STYLES.deleteButton}
                data-kr-action="invoice-delete"
                disabled={isNew || busy || isVoid || locked || !canUnlock || !onInvoiceAction}
                title={
                  isVoid
                    ? 'Already voided'
                    : isNew
                      ? 'Save the invoice first'
                      : locked
                        ? 'Unlock the invoice before deleting it'
                        : !canUnlock || !onInvoiceAction
                          ? 'Only a Super Admin can delete (void) an invoice'
                          : 'Delete (void) this invoice — its time and fee entries return to the open list'
                }
                type="button"
                onClick={() => setLockPrompt('void')}
              >
                <KRHomebaseIcons.Trash className={STYLES.deleteIcon} />
              </button>
              )}
            </div>
            {saveError ? (
              <p className={STYLES.statusError} role="alert">
                {saveError}
              </p>
            ) : null}
            {deliveryMessage ? <p className={STYLES.deliveryMessage}>{deliveryMessage}</p> : null}
          </div>
          <div className={LAYOUT_STYLES.headerActions}>
            <button className={STYLES.button} data-kr-action="invoice-print" title="Open the invoice in the print view" type="button" onClick={printInvoice}>
              Print
            </button>
            {readOnly ? null : (
              <button
                className={STYLES.button}
                data-kr-action="invoice-send"
                disabled={busy || isNew || !clientId}
                title={isNew ? SAVE_BEFORE_SENDING : clientId ? 'Email the saved invoice to the client' : 'Sending is unavailable for this account'}
                type="button"
                onClick={sendInvoice}
              >
                Send
              </button>
            )}
            <button
              aria-label="Close"
              className={`${LAYOUT_STYLES.closeButton} ${STYLES.closeButton}`}
              type="button"
              onClick={() => leave(onCancel)}
            >
              ×
            </button>
          </div>
        </header>

        {/* Invoice details row: only editable or calculated invoice metadata remains in the grid. */}
        <div className={LAYOUT_STYLES.headerGrid} data-kr-element="invoice-details-row">
          <label className={STYLES.label}>
            Invoice date
            {/* The one Billing date field (web patch 653): T, M, H, Y, R keys; written as MM/DD/YYYY when left. */}
            <AccountingDatePicker
              className={STYLES.field}
              dataKrElement="invoice-date"
              readOnly={reviewOnly}
              value={draft.dateInvoiced}
              onChange={(value) => setDraft((current) => ({ ...current, dateInvoiced: value, dueDate: (terms && invoiceDueDateFor(value, terms)) || current.dueDate }))}
            />
          </label>
          {/* Terms (web patch 656): the due date follows the invoice date by the chosen terms. */}
          <label className={STYLES.label}>
            Terms
            <select
              className={STYLES.field}
              data-kr-element="invoice-terms"
              disabled={reviewOnly || busy}
              title={draft.dueDate ? `Due ${draft.dueDate}` : 'Due upon receipt or Net 30'}
              value={terms ?? 'saved'}
              onChange={(event) => {
                const chosen = INVOICE_TERMS.find((item) => item === event.target.value)
                if (!chosen) return
                setTerms(chosen)
                setDraft((current) => ({ ...current, dueDate: invoiceDueDateFor(current.dateInvoiced, chosen) ?? current.dueDate }))
              }}
            >
              {terms ? null : <option value="saved">{invoiceTermsLabel(invoice.dateInvoiced, invoice.dueDate)} (as saved)</option>}
              {INVOICE_TERMS.map((item) => (
                <option key={item} value={item}>
                  {INVOICE_TERMS_LABELS[item]}
                </option>
              ))}
            </select>
          </label>
          <label className={STYLES.label}>
            Amount due
            <input className={STYLES.field} readOnly value={formatAccountingAmount(totalDue)} />
          </label>
          <label className={STYLES.label}>
            Days past due
            <input
              className={STYLES.field}
              readOnly
              value={
                draft.dueDate
                  ? String(
                      Math.max(
                        0,
                        Math.floor((Date.now() - new Date(draft.dueDate).getTime()) / 86400000),
                      ),
                    )
                  : '0'
              }
            />
          </label>
          <label className={STYLES.label}>
            Status
            <input className={STYLES.field} data-kr-element="invoice-status" readOnly value={draft.status} />
          </label>
          {/* Office state (web patch 654): the office the invoice prints and emails with; a draft only. */}
          {offices?.length ? (
            <label className={STYLES.label}>
              Preferred Invoice State
              <select
                className={STYLES.field}
                data-kr-element="invoice-office"
                disabled={reviewOnly || isVoid || busy}
                title={reviewOnly ? 'The office of a locked invoice cannot change.' : "The letterhead this invoice prints and emails with. Client's office follows the client."}
                value={draft.officeId ?? ''}
                onChange={(event) => setDraft((current) => ({ ...current, officeId: event.target.value || null }))}
              >
                <option value="">Client&apos;s office ({clientOfficeLabel})</option>
                {offices.map((office) => (
                  <option key={office.id} value={office.id}>
                    {office.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {/* Flat Fee Work (docs/26 stage A2): what the client sees of the work under this invoice's flat fees; a draft
              only. Shown when a fee here has work under it, or the invoice already has a choice of its own. */}
          {includedHours > 0 || draft.includedWorkView ? (
            <label className={STYLES.label}>
              Client sees work
              <select
                className={STYLES.field}
                data-kr-element="invoice-included-work-view"
                disabled={reviewOnly || isVoid || busy}
                title={`Work included in this invoice's flat fees: ${includedHours} hours. Hidden prints nothing; Total hours prints the hours under the fee; Work detail lists each piece of work and its hours, never rates or amounts. The total does not change.`}
                value={draft.includedWorkView ?? ''}
                onChange={(event) => setDraft((current) => ({ ...current, includedWorkView: (event.target.value || null) as IncludedWorkView | null }))}
              >
                <option value="">Matter&apos;s choice ({INCLUDED_WORK_VIEW_LABELS[matterView]})</option>
                {INCLUDED_WORK_VIEWS.map((view) => (
                  <option key={view} value={view}>
                    {INCLUDED_WORK_VIEW_LABELS[view]}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {/* Stage A7 (web patch 716): choose which pieces of the fees' work this invoice prints. */}
          {feeWork.length ? (
            <div className={STYLES.label}>
              Work shown
              <button
              className={omittedWork.length ? STYLES.chooseWorkActive : STYLES.chooseWork}
              data-kr-element="invoice-included-work-choose"
              disabled={busy}
              title="Choose which pieces of the work under this invoice's fees print on it (Total hours and Work detail). The work is not changed and is never billed."
              type="button"
              onClick={() => setChoosingWork(true)}
            >
              {chooseWorkLabel(feeWork, omittedWork)}
              </button>
            </div>
          ) : null}
        </div>

        {/* Bill to row: who the bill is titled to and who pays it; the client unless someone else is named. */}
        <div className={LAYOUT_STYLES.billToRow}>
          <BillToField
            clientName={clientDisplayName ?? draft.clientLabel}
            dataKrElement="invoice-bill-to-row"
            disabled={busy}
            readOnly={reviewOnly || isVoid}
            subject={isNew ? 'New invoice' : `Invoice #${draft.invoiceNumber}`}
            value={draft.billTo ?? null}
            onChange={(billTo) => setDraft((current) => ({ ...current, billTo }))}
          />
        </div>

        {/* Invoice entries: attach open work, expand notes, or return a line to Time & Fees. */}
        <div className={LAYOUT_STYLES.middle}>
          <div className={LAYOUT_STYLES.middleToolbar}>
            <h3 className={STYLES.sectionTitle}>Time &amp; Fee entries on invoice</h3>
            <div className={LAYOUT_STYLES.headerActions}>
              {readOnly ? null : (
                <button
                  className={STYLES.accentButton}
                  data-kr-element="invoice-add-open-time-fees"
                  disabled={locked || !openEntries.length}
                  title={
                    locked
                      ? lockReason
                      : !openEntries.length
                        ? 'No open entries to add on any matter'
                        : addableEntries.length
                          ? 'Attach unbilled time and fee entries to this invoice'
                          : `Open entries are on other matters; this invoice bills matter ${draft.matterNumber}`
                  }
                  type="button"
                  onClick={() => setOpenTimeFees(true)}
                >
                  Add Open Time &amp; Fees
                </button>
              )}
              <button
                className={STYLES.button}
                type="button"
                onClick={() => setExpanded((current) => !current)}
              >
                {expanded ? 'Collapse rows' : 'Expand rows'}
              </button>
            </div>
          </div>
          <div className={LAYOUT_STYLES.entryRows}>
            <div className={`${LAYOUT_STYLES.entryGrid} ${STYLES.entryHeader}`}>
              <span />
              <span className={STYLES.cell}>Date</span>
              <span className={STYLES.cell}>Billing note</span>
              <span className={LAYOUT_STYLES.cellRight}>Time</span>
              <span className={LAYOUT_STYLES.cellRight}>Amount</span>
            </div>
            {entries.map((entry) => (
              <div
                className={`${LAYOUT_STYLES.entryGrid} ${STYLES.entryRow}`}
                key={entry.id}
                onDoubleClick={() => {
                  if (!reviewOnly) setEditingEntry(entry)
                }}
                title={entry.description}
              >
                {readOnly ? (
                  <span />
                ) : (
                  <button
                    aria-label={`Return ${entry.id} to Time & Fees`}
                    className={STYLES.trashButton}
                    disabled={locked}
                    type="button"
                    onClick={() => returnToTimeFees(entry.id)}
                  >
                    🗑️
                  </button>
                )}
                <span className={STYLES.cell}>{entry.date}</span>
                <span
                  className={`${STYLES.cell} ${expanded ? 'whitespace-pre-line break-words' : 'truncate'}`}
                >
                  {/* Web patch 719: No Charge or Pro Bono, billed at 0.00 */}
                  <NoChargeChip entry={entry} />
                  {entry.description}
                </span>
                {/* Flat Fee Work (docs/26 stage A2): a fee with work under it shows that work's hours, not billed. */}
                <span
                  className={`${LAYOUT_STYLES.cellRight} tabular-nums`}
                  data-kr-element={entry.includedHours ? 'invoice-entry-included-hours' : undefined}
                  title={entry.includedHours ? `${entry.includedHours.toFixed(1)} hours of work included in this fee, not billed` : undefined}
                >
                  {entry.includedHours ? includedHoursCell(entry.id, entry.includedHours) : `${entry.hours.toFixed(1)} h`}
                </span>
                <span className={`${LAYOUT_STYLES.cellRight} font-semibold tabular-nums`}>
                  {formatAccountingAmount(entry.amount)}
                </span>
              </div>
            ))}
            {/* Billing plans: the parts of plan lines this invoice bills. */}
            <InvoicePlanPartRows
              editable={!reviewOnly && !isVoid}
              parts={planParts}
              showActions={!readOnly}
              onChange={(planLineId, amount) => setPlanParts((current) => current.map((part) => (part.planLineId === planLineId ? { ...part, amount } : part)))}
              onRemove={(planLineId) => setPlanParts((current) => current.filter((part) => part.planLineId !== planLineId))}
            />
            {/* Plan invoices (web patch 654): amounts toward a plan as a whole. */}
            <InvoicePlanAmountRows
              amounts={planAmounts}
              date={draft.dateInvoiced}
              editable={!reviewOnly && !isVoid}
              showActions={!readOnly}
              onChange={(planId, amount) => setPlanAmounts((current) => current.map((item) => (item.planId === planId ? { ...item, amount } : item)))}
              onRemove={(planId) => setPlanAmounts((current) => current.filter((item) => item.planId !== planId))}
            />
            <div className="min-h-1.5"></div>
            <div className={`${LAYOUT_STYLES.entryGrid} ${STYLES.entryHeader}`}>
              <span />
              <span className={STYLES.cell}>Date</span>
              <span className={STYLES.cell}>Payments Made</span>
              <span className={LAYOUT_STYLES.cellRight}></span>
              <span className={LAYOUT_STYLES.cellRight}>Amount</span>
            </div>
            {invoicePayments.map((payment) => (
              <div
                className={`${LAYOUT_STYLES.entryGrid} ${STYLES.entryRow}`}
                data-kr-element="invoice-payment-row"
                data-kr-payment-id={payment.id}
                key={payment.id}
                title={payment.invoiceIvid ? `Applied to invoice #${payment.invoiceIvid}` : undefined}
              >
                <button
                  aria-label={`View payment ${payment.paymentNumber} in Payments`}
                  className={STYLES.trashButton}
                  data-kr-action="invoice-view-payment"
                  title="Open this receipt in the Payments tab"
                  type="button"
                  onClick={() =>
                    leave(() => {
                      onCancel()
                      onOpenPayment(payment.id)
                    })
                  }
                >
                  <KRHomebaseIcons.Preview />
                </button>
                <span className={STYLES.cell}>{payment.receivedDate}</span>
                <span className={`${STYLES.cell} truncate`}>
                  {payment.paymentNumber}{payment.paymentType ? ` · ${payment.paymentType}` : ''}
                </span>
                <span className={LAYOUT_STYLES.cellRight}></span>
                <span className={`${LAYOUT_STYLES.cellRight} font-semibold tabular-nums`}>
                  {formatAccountingAmount(payment.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Invoice summary: provider totals, invoice total, and draft tax and write-off. */}
        <div className={LAYOUT_STYLES.summary}>
          <div className={`${STYLES.mutedBox} ${LAYOUT_STYLES.summaryProvider}`}>
            <h3 className={STYLES.summaryHeading}>Provider time and fees</h3>
            {providerSummaries.length ? (
              providerSummaries.map((provider) => (
                <div className={LAYOUT_STYLES.summaryProviderRow} key={provider.staff}>
                  <span>
                    {provider.staff} -{' '}
                    {provider.hasTime ? `Time (${provider.hours.toFixed(1)} hr${provider.noChargeHours ? `, ${provider.noChargeHours.toFixed(1)} not billed` : ''})` : ''}
                    {provider.hasTime && provider.hasFees ? ' & ' : ''}
                    {provider.hasFees ? 'Fees' : ''}
                  </span>
                  <span>{formatAccountingAmount(provider.amount)}</span>
                </div>
              ))
            ) : (
              <p className={STYLES.actionText}>No entries attached.</p>
            )}
          </div>
          <div
            className={`${STYLES.mutedBox} ${LAYOUT_STYLES.summaryTotal}`}
            data-kr-element="invoice-total-summary"
          >
            <span className={STYLES.summaryLabel}>Invoice Total</span>
            <strong className={STYLES.summaryTotal}>{formatAccountingAmount(totalDue)}</strong>
          </div>
          {/* Invoice adjustments: tax (added to the total) and write-off (taken off it); read-only when locked or for readers. */}
          <div className={LAYOUT_STYLES.summaryAdjustments} data-kr-element="invoice-adjustments">
            <label className={STYLES.label}>
              Tax
              <U6CurrencyInput
                aria-label="Tax"
                className={STYLES.field}
                data-kr-element="invoice-tax"
                disabled={reviewOnly}
                title="Tax charged on this invoice; added to the invoice total"
                value={taxAmount}
                onChange={(dollars) => setTaxAmount(Math.max(0, dollars))}
              />
            </label>
            <label className={STYLES.label}>
              Write Off
              <U6CurrencyInput
                aria-label="Write Off"
                className={STYLES.field}
                data-kr-element="invoice-write-off"
                disabled={reviewOnly}
                value={writeOff}
                onChange={(dollars) => setWriteOff(dollars)}
              />
            </label>
          </div>
        </div>

        {/* Invoice actions: only unlocked drafts can be persisted or sent. */}
        <footer className={LAYOUT_STYLES.footer}>
          <span className={STYLES.actionText}>
            {readOnly ? 'Review only · your role may read billing but not change it' : locked ? 'Locked invoice · review only' : 'Changes save to the Billing API.'}
            {draft.ivid ? (
              <span
                className={STYLES.publicCode}
                data-kr-element="invoice-ivid"
                title="Invoice ID (ivid)"
              >
                {' '}
                · #{draft.ivid}
              </span>
            ) : null}
          </span>
          <div className={LAYOUT_STYLES.footerActions}>
            <button className={STYLES.button} type="button" onClick={() => leave(onCancel)}>
              {readOnly ? 'Close' : 'Cancel'}
            </button>
            {readOnly ? null : (
              <button
                className={dirty ? STYLES.saveButton : STYLES.primaryButton}
                disabled={locked || busy}
                type="button"
                onClick={() => void saveInvoice()}
              >
                {busy ? 'Saving…' : 'Save Invoice'}
              </button>
            )}
          </div>
        </footer>
        {openTimeFees ? (
          <AddOpenTimeFeesDialog
            entries={openEntries}
            invoiceMatter={draft.matterNumber}
            matterFree={matterFree}
            matterTitles={matterTitles}
            onAdd={attach}
            onCancel={() => setOpenTimeFees(false)}
          />
        ) : null}
        {/* Stage A7 (web patch 716): which pieces of the fees' work this invoice prints. */}
        {choosingWork ? (
          <InvoiceWorkPicker
            groups={feeWork}
            omitted={omittedWork}
            readOnly={reviewOnly || isVoid}
            onCancel={() => setChoosingWork(false)}
            onDone={(ids) => {
              setDraft((current) => ({ ...current, includedWorkOmitted: ids }))
              setChoosingWork(false)
            }}
          />
        ) : null}
        {editingEntry ? (
          <EditTimeAndFeeDialog
            entry={editingEntry}
            // Web patch 712: the entry is on this invoice (so it shows the lock, and is read only once the invoice is
            // locked), and it opens in its own window, never inside this dialog.
            attachedInvoice={invoice}
            openPoppedOut
            matterNumbers={matterNumbers}
            matterTitles={matterTitles}
            billingRates={billingRates}
            flatFees={allEntries}
            staffOptions={staffOptions}
            onCancel={() => setEditingEntry(null)}
            onSave={async (next) => {
              await onSaveEntry(next)
              setEntries((current) => current.map((item) => (item.id === next.id ? next : item)))
              setEditingEntry(null)
            }}
          />
        ) : null}
        {printIntent && onToggleLock ? (
          <InvoicePrintIntent
            clientDisplayName={clientDisplayName ?? draft.clientLabel}
            clientNumber={clientNumber}
            invoice={draft}
            onCancel={() => setPrintIntent(false)}
            onLockAndPrint={async () => {
              await onToggleLock(draft, true)
              setDraft((current) => ({
                ...current,
                locked: true,
                lockedReason: 'Invoice is locked',
              }))
              setDeliveryMessage(`Invoice #${draft.invoiceNumber || 'draft'} locked for sending.`)
              setPrintIntent(false)
              openPrintView(true)
            }}
            onPreview={() => {
              setPrintIntent(false)
              openPrintView()
            }}
          />
        ) : null}
        {lockPrompt && onToggleLock ? (
          <InvoiceLockConfirm
            clientDisplayName={clientDisplayName ?? draft.clientLabel}
            clientNumber={clientNumber}
            invoice={draft}
            mode={lockPrompt}
            onCancel={() => setLockPrompt(null)}
            onConfirm={async () => {
              const mode = lockPrompt
              if (mode === 'lock' || mode === 'unlock') {
                const lock = mode === 'lock'
                await onToggleLock(draft, lock)
                setDraft((current) => ({
                  ...current,
                  locked: lock,
                  lockedReason: lock ? 'Invoice is locked' : undefined,
                }))
                setDeliveryMessage(
                  `Invoice #${draft.invoiceNumber || 'draft'} ${lock ? 'locked' : 'unlocked'}.`,
                )
              } else if (mode === 'detachPayments' && onInvoiceAction) {
                await onInvoiceAction(draft, 'detachPayments')
                setDraft((current) => ({
                  ...current,
                  status: 'Unpaid',
                  lockedReason: 'Invoice is locked',
                }))
                setDeliveryMessage(
                  `Payments detached from invoice #${draft.invoiceNumber}. Click the lock again to unlock it.`,
                )
              } else if (mode === 'void' && onInvoiceAction) {
                await onInvoiceAction(draft, 'void')
                setLockPrompt(null)
                onCancel()
                return
              }
              setLockPrompt(null)
            }}
          />
        ) : null}
        {/* Email dialog: the API marks the invoice sent and locks it when the email goes; the record reloads. */}
        {sending && clientId ? (
          <SendInvoiceDialog
            accountInvoices={accountInvoices}
            clientDisplayName={clientDisplayName ?? draft.clientLabel}
            clientId={clientId}
            clientNumber={clientNumber}
            entries={entries}
            invoice={{ ...draft, ...taxField, writeOff: -Math.abs(writeOff || 0), amountDue: totalDue, entryIds: entries.map((entry) => entry.id) }}
            staffOptions={staffOptions}
            onCancel={() => setSending(false)}
            onSent={() => {
              setSending(false)
              setDraft((current) => ({ ...current, locked: true, lockedReason: current.lockedReason ?? 'Locked · sent to client' }))
              setDeliveryMessage(`Invoice #${draft.invoiceNumber || 'draft'} was emailed and marked sent.`)
            }}
          />
        ) : null}
      </section>
      {/* Leave without saving? Outside the panel, whose drag transform would hold a fixed dialog inside it. */}
      <U6ConfirmationDialog
        cancelLabel="Stay"
        confirmLabel="Leave"
        description="This invoice has changes that are not saved. Leave throws them away."
        onCancel={() => setLeaveTo(null)}
        onConfirm={() => {
          const go = leaveTo
          setLeaveTo(null)
          go?.()
        }}
        open={leaveTo !== null}
        title="Leave without saving?"
      />
    </div>
  )
}
