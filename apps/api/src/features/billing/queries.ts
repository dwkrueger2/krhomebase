// file: apps/api/src/features/billing/queries.ts
/**
 * The only file in the billing area that talks to D1. It replaces the crud Worker calls of the old
 * `kr-api-v1/billing` route (plan stages 3 and 4).
 *
 * Shape (as in contact-edits): the readers return rows; the writers return prepared statements and run nothing.
 * `rules.ts` gathers every statement of one write, adds `audit(...)` for each changed row, and calls
 * `run(statements)` once, so a write is one `db.batch`: all of it is kept or none of it.
 *
 * Every statement is fixed SQL with bound values. Id lists go through `json_each`. Lists select named columns.
 *
 * Decision C2 (the requester, Nov 16, 2026): `applyUnapplied` applies a payment's unapplied money to open invoices. It
 * runs its own batch and re-reads inside the write, as the pay links post does (audit finding 8): its first statement
 * is the payment's audit row, inserted only while the payment is not void and still has the unapplied amount read
 * before, every unapplied register row drawn from is still unvoided, unattached and of the amount read, and every
 * invoice still has the status, paid amount and balance read. Every later statement runs only if that audit row
 * exists (the contact-maintenance guard), so a change made between the read and the write leaves nothing written.
 */

import { auditStatement, type AuditEntry } from '../../platform/queries.ts'
import { createFirmQueries, readBillingRatesRow } from '../firm/queries.ts'

/** Office state (migration 118): `office_location_id`, the firm office chosen for the client's documents. */
/** Practice accounts (migration 155; docs/19): `is_practice` and `practice_owner_user_id`. */
export type ClientRow = { id: string; client_number: string; display_name: string; office_location_id: string | null; is_practice?: number | null; practice_owner_user_id?: string | null }
/** Bill to (Dec 2, 2026, migration 096): `bill_to_json` is the matter's usual payer, when that is not the client. */
export type MatterRow = { id: string; matter_number: string; title: string; description: string | null; bill_to_json: string | null; included_work_view?: string | null }
export type StaffRow = { id: string; email: string; account_status: string | null; is_active: number | null; person_name: string | null; staff_code: string | null }
export type TimeEntryRow = {
  id: string
  matter_id: string
  user_id: string
  activity_code: string | null
  activity_description: string | null
  entry_date: string
  hours: number
  rate: number
  amount_ex_tax: number
  amount_inc_tax: number
  billing_mode: string
  billing_status: string
  description: string
  is_billed: number
  invoice_id: string | null
  bcid: string | null
  /** The outside tool that saved it (`tool:<client id>`), and its batch; null for a person's entry. */
  source_system: string | null
  source_record_id: string | null
  import_batch_id: string | null
  source_row_number: number | null
  /** The WorkStream entry it was made from (migration 154; docs/21 stage B), or null. */
  workstream_activity_id: string | null
  /** Flat Fee Work (migration 169; docs/26 stage A1): 1 with the fee it is included in, else 0 and null. */
  included_in_flat_fee: number
  included_in_entry_id: string | null
  /** Migration 171 (API patch 144): 'service' (time and flat fees) or 'expense_recovery'. */
  entry_kind?: string | null
  created_at: string
  updated_at: string | null
}
/** One outside tool's batch of time entries (`import_batch`), with its counts. */
export type EntryBatchRow = {
  id: string
  source_system: string
  source_file_name: string
  file_sha256: string | null
  row_count: number | null
  imported_at: string
  /** JSON: `clientId`, `batchKey`, `saved`, `deleted`. Never the file. */
  notes: string | null
  person_name: string | null
  client_number: string | null
  client_name: string | null
  remaining: number
  on_invoice: number
}
export type InvoiceRow = {
  id: string
  matter_id: string
  billed_to_client_id: string
  invoice_number: string
  invoice_date: string
  due_date: string | null
  subtotal_amount: number
  discount_amount: number
  tax_amount: number
  total_amount: number
  amount_paid: number
  balance_due: number
  status: string
  notes: string | null
  ivid: string | null
  /** Bill to (Dec 2, 2026, migration 096): the payer the bill is titled to; null, the client. */
  bill_to_json: string | null
  /** Office state (migration 118): the office chosen for this invoice; null, the client's. */
  office_location_id: string | null
  /** Flat Fee Work on invoices (migration 170): this invoice's own choice; null, its matter's. */
  included_work_view?: string | null
  /** Work left off this invoice (migration 174, docs/26 stage A7): a JSON list of time entry ids; null, none. */
  included_work_omitted_json?: string | null
}
/** `billing_plan_id` (migration 118): set on a line that bills a plan as a whole (no time entry). */
export type InvoiceLineRow = { id: string; invoice_id: string; time_entry_id: string | null; display_on_invoice: number | null; total_amount: number | null; billing_plan_id: string | null }
/** Billing plans (migration 116; `allotment` migration 118). */
export type BillingPlanRow = { id: string; client_id: string; matter_id: string; title: string; notes: string | null; created_at: string; updated_at: string; allotment: string }
export type BillingPlanLineRow = { id: string; billing_plan_id: string; time_entry_id: string; label: string; sort_order: number }
/** A plan line with its plan's client and matter. */
export type BillingPlanLineWithPlanRow = BillingPlanLineRow & { client_id: string; matter_id: string; plan_title: string }
/** A visible invoice line of a time entry on an invoice that is not void: one billed part of a plan line. */
export type BilledPartRow = { line_id: string; invoice_id: string; time_entry_id: string; amount: number; invoice_number: string; invoice_date: string; status: string; invoice_created_at: string }
/** A visible invoice line that bills a plan as a whole, on an invoice that is not void (migration 118). */
export type WholePartRow = { line_id: string; invoice_id: string; billing_plan_id: string; amount: number; invoice_number: string; invoice_date: string; status: string; invoice_created_at: string }
export type PaymentRow = {
  id: string
  payment_number: string | null
  matter_id: string | null
  client_id: string | null
  received_date: string
  amount: number
  /** Decision C2: money of the payment not applied to an invoice. */
  unapplied_amount: number | null
  payment_type_lookup_id: string | null
  reference_number: string | null
  memo: string | null
  voided_at: string | null
  void_reason: string | null
  source_system: string | null
  source_record_id: string | null
  refund_provider_id: string | null
  refund_status: string | null
  refund_amount: number | null
  refund_reference: string | null
  refund_reference_type: string | null
  refund_reference_status: string | null
  refunded_at: string | null
  /** Bill to (Dec 2, 2026, migration 096): who paid, when that is not the client. */
  payer_name: string | null
}
export type PaymentApplicationRow = { id: string; payment_id: string; invoice_id: string | null; amount: number; notes: string | null }
export type LedgerEntryRow = {
  id: string
  invoice_id: string | null
  matter_id: string
  client_id: string | null
  payment_id: string | null
  ledger_bucket: string
  entry_type: string
  entry_direction: string
  amount: number
  entry_date: string
  reference_number: string | null
  memo: string | null
  notes: string | null
  voided_at: string | null
  void_reason: string | null
}
export type TrustRequestRow = {
  id: string
  matter_id: string
  client_id: string | null
  request_number: string
  requested_amount: number
  request_date: string
  status: string
  memo: string | null
}
export type AccountTotalsRow = {
  open_balance: number | null
  open_count: number | null
  receivable_debits: number | null
  receivable_credits: number | null
  trust_credits: number | null
  trust_debits: number | null
  unapplied: number | null
}

const TIME_ENTRY_COLUMNS =
  'id, matter_id, user_id, activity_code, activity_description, entry_date, hours, rate, amount_ex_tax, amount_inc_tax, billing_mode, billing_status, description, is_billed, invoice_id, bcid, source_system, source_record_id, import_batch_id, source_row_number, workstream_activity_id, included_in_flat_fee, included_in_entry_id, entry_kind, created_at, updated_at'
/** A batch with its person, its client and its counts (the entries are found through `idx_time_entry_source`). */
const ENTRY_BATCH_SELECT = `SELECT b.id, b.source_system, b.source_file_name, b.file_sha256, b.row_count, b.imported_at, b.notes,
    COALESCE(NULLIF(TRIM(i.preferred_name), ''), NULLIF(TRIM(COALESCE(i.first_name, '') || ' ' || COALESCE(i.last_name, '')), ''), u.email) AS person_name,
    cl.client_number, cl.display_name AS client_name,
    (SELECT COUNT(*) FROM time_entry t WHERE t.source_system = b.source_system AND t.import_batch_id = b.id) AS remaining,
    (SELECT COUNT(*) FROM time_entry t WHERE t.source_system = b.source_system AND t.import_batch_id = b.id AND (t.is_billed = 1 OR t.invoice_id IS NOT NULL)) AS on_invoice
  FROM import_batch b
  LEFT JOIN user u ON u.id = b.imported_by_user_id
  LEFT JOIN individual i ON i.id = u.individual_id
  LEFT JOIN client cl ON cl.id = json_extract(b.notes, '$.clientId')`
const INVOICE_COLUMNS =
  'id, matter_id, billed_to_client_id, invoice_number, invoice_date, due_date, subtotal_amount, discount_amount, tax_amount, total_amount, amount_paid, balance_due, status, notes, ivid, bill_to_json, office_location_id, included_work_view, included_work_omitted_json'
const INVOICE_LINE_COLUMNS = 'id, invoice_id, time_entry_id, display_on_invoice, total_amount, billing_plan_id'
const PLAN_COLUMNS = 'id, client_id, matter_id, title, notes, created_at, updated_at, allotment'
const PAYMENT_COLUMNS =
  'id, payment_number, matter_id, client_id, received_date, amount, unapplied_amount, payment_type_lookup_id, reference_number, memo, voided_at, void_reason, source_system, source_record_id, refund_provider_id, refund_status, refund_amount, refund_reference, refund_reference_type, refund_reference_status, refunded_at, payer_name'
const LEDGER_COLUMNS =
  'id, invoice_id, matter_id, client_id, payment_id, ledger_bucket, entry_type, entry_direction, amount, entry_date, reference_number, memo, notes, voided_at, void_reason'
const MATTER_COLUMNS = 'id, matter_number, title, description, bill_to_json, included_work_view'

/** Values for a new or changed time entry. */
export type TimeEntryValues = {
  matterId: string
  userId: string
  activityCode: string | null
  activityDescription: string | null
  entryDate: string
  hours: number
  rate: number
  amount: number
  /** `no_charge` with `includedInEntryId` is Flat Fee Work; without it, No Charge time (API patch 150). */
  billingMode: 'hourly_billable' | 'flat_fee_tracked' | 'flat_fee_billable' | 'no_charge' | 'pro_bono'
  billingStatus: string
  feeArrangement: 'hourly' | 'flat_fee'
  description: string
  /** The WorkStream entry it is made from (docs/21 stage B), or null. */
  workstreamActivityId: string | null
  /** Flat Fee Work (docs/26 stage A1): the flat-fee entry it is included in, or null. */
  includedInEntryId: string | null
  /** Migration 171 (API patch 144): 'service' or 'expense_recovery'. */
  entryKind: 'service' | 'expense_recovery'
  now: string
}

/** A WorkStream entry a time entry may be linked to: its row id and its owner. */
export type LinkableActivityRow = { id: string; wsid: string; client_id: string | null }
/** One billing entry of the WIP view, with its person and client (docs/21 stage B). */
export type WipEntryRow = {
  user_id: string
  client_id: string
  client_number: string
  client_name: string | null
  hours: number
  rate: number
  amount_inc_tax: number
  amount_ex_tax: number
  billing_mode: string
  linked: number
  created_at: string
}

/** Where an outside tool's entry came from (contracts `toolBilling.ts`). */
export type TimeEntrySource = { sourceSystem: string; sourceRecordId: string; batchId: string; rowNumber: number }

/** Values for a new batch row. */
export type NewEntryBatch = { id: string; sourceSystem: string; fileName: string; fileSha256: string; rowCount: number; userId: string; notesJson: string; now: string }

/** Values for a new invoice. */
export type NewInvoice = {
  id: string
  ivid: string
  matterId: string
  clientId: string
  invoiceNumber: string
  invoiceDate: string
  dueDate: string
  subtotal: number
  discount: number
  tax: number
  total: number
  notes: string | null
  /** Bill to (Dec 2, 2026): the saved payer JSON, or null for the client. */
  billToJson: string | null
  /** Office state (migration 118): the office chosen for the invoice, or null for the client's. */
  officeId: string | null
  /** Flat Fee Work on invoices (migration 170): the invoice's own choice, or null for its matter's. */
  includedWorkView: string | null
  /** Work left off the invoice (migration 174): the JSON list of time entry ids, or null for none. */
  includedWorkOmittedJson: string | null
  now: string
}

/** Values for an invoice line made from a time entry, or (`billingPlanId`, no time entry) a plan billed as a whole. */
export type InvoiceLineValues = {
  invoiceId: string
  matterId: string
  timeEntryId: string | null
  /** Migration 118: the plan a whole-plan line bills; null on every other line. */
  billingPlanId: string | null
  lineType: 'time' | 'flat_fee' | 'expense_recovery'
  activityCode: string | null
  description: string
  quantity: number
  unitRate: number
  amount: number
  sortOrder: number
  now: string
}

/** Values for a new ledger entry. */
export type NewLedgerEntry = {
  id: string
  invoiceId: string | null
  matterId: string
  clientId: string
  paymentId: string | null
  bucket: 'receivable' | 'trust'
  entryType: 'invoice' | 'payment' | 'write_off' | 'trust_deposit' | 'trust_disbursement'
  direction: 'credit' | 'debit'
  paymentTypeLookupId: string | null
  amount: number
  amountExTax: number | null
  entryDate: string
  referenceNumber: string | null
  memo: string
  /** Billing part 7e: `stripe_sandbox` / `stripe_live` and the PaymentIntent, on a card payment's credits. */
  sourceSystem?: string | null
  sourceRecordId?: string | null
  createdByUserId: string
  now: string
}

/** Values for a new payment. */
export type NewPayment = {
  id: string
  paymentNumber: string
  matterId: string | null
  clientId: string
  receivedDate: string
  amount: number
  unappliedAmount: number
  paymentTypeLookupId: string | null
  referenceNumber: string | null
  memo: string | null
  /** Billing part 7e: `stripe_sandbox` / `stripe_live` and the PaymentIntent (`pi_…`) of a card payment; null otherwise. */
  sourceSystem?: string | null
  sourceRecordId?: string | null
  /** Bill to (Dec 2, 2026): who paid, when that is not the client. */
  payerName?: string | null
  userId: string
  now: string
}

/** A Stripe refund recorded on a payment row (part 7e; `rules.ts` `StripeRefundDetails`). */
export type PaymentRefundValues = {
  refundId: string
  status: string | null
  amount: number | null
  reference: string | null
  referenceType: string | null
  referenceStatus: string | null
}

/** One invoice's share of an apply of unapplied money (decision C2), worked out by `rules.ts`. */
export interface ApplyAllocation {
  invoiceId: string
  matterId: string
  amount: number
  /** The invoice as read (status, and cents), checked again inside the write. */
  readStatus: string
  readPaidCents: number
  readBalanceCents: number
  /** The invoice after this apply. */
  amountPaid: number
  discount: number
  total: number
  balance: number
  status: string
  paidAt: string | null
  /** The receivable credit attached to the invoice (it replaces part of the unapplied credit). */
  ledger: NewLedgerEntry
  applicationId: string
  appliedDate: string
  applicationNote: string
  /** The invoice's own audit row. */
  audit: AuditEntry
}

/** Everything one apply of unapplied money writes (decision C2; see the file header). */
export interface ApplyPlan {
  /** The id of the guarding audit row (the payment's APPLY_UNAPPLIED row). */
  gateAuditId: string
  /** The payment's audit row, inserted only while nothing changed since the read. */
  audit: AuditEntry
  paymentId: string
  clientId: string
  /** The payment's unapplied money as read (cents), and after this apply (dollars). */
  readUnappliedCents: number
  unappliedAfter: number
  /** The unapplied register credits drawn from, with their amount as read (cents); each is voided. */
  drawnRows: Array<{ id: string; readAmountCents: number }>
  voidReason: string
  /** What is left of the last row drawn from, as a new unapplied credit; null when the rows were used up. */
  remainder: NewLedgerEntry | null
  allocations: ApplyAllocation[]
  userId: string
  now: string
}

export interface BillingQueries {
  /** Runs the statements of one write as one batch. */
  run(statements: D1PreparedStatement[]): Promise<void>
  /** The `audit_log` insert for one write (platform `auditStatement`), to put in the same batch. */
  audit(entry: AuditEntry): D1PreparedStatement

  // ---- reads: the client and its matters
  clientById(clientId: string): Promise<ClientRow | null>
  matterById(matterId: string): Promise<MatterRow | null>
  /** Matters linked to the client through `matter_party`. */
  mattersOfClient(clientId: string): Promise<MatterRow[]>
  /** Matters numbered `<clientNumber>.<n>` (imported matters with no `matter_party` row). */
  mattersByNumberPrefix(clientNumber: string): Promise<MatterRow[]>
  matterPartyExists(matterId: string, clientId: string): Promise<boolean>

  // ---- reads: the billing record
  timeEntriesOfMatters(matterIds: string[]): Promise<TimeEntryRow[]>
  invoicesOfClient(clientId: string): Promise<InvoiceRow[]>
  paymentsOfClient(clientId: string): Promise<PaymentRow[]>
  /** Ledger entries of the client, or of any of its matters. */
  ledgerOfClient(clientId: string, matterIds: string[]): Promise<LedgerEntryRow[]>
  trustRequestsOfClient(clientId: string): Promise<TrustRequestRow[]>
  linesOfInvoices(invoiceIds: string[]): Promise<InvoiceLineRow[]>
  /** Every login with its person's name and staff code (the staff list and the `CODE - Name` labels). */
  staff(): Promise<StaffRow[]>
  /** The billing rates settings row's JSON (FB-0008: the rate classes and each person's default), or null. */
  billingRates(): Promise<string | null>
  /** The firm profile row's JSON (the offices), or null (office state, migration 118). */
  firmProfile(): Promise<string | null>
  accountTotals(clientId: string): Promise<AccountTotalsRow>

  // ---- reads: for writes
  timeEntryById(entryId: string): Promise<TimeEntryRow | null>
  /** Docs/26 stage A4: the entry with this BCID (a tool names its Flat Fee Work's fee by BCID). */
  timeEntryByBcid(bcid: string): Promise<TimeEntryRow | null>
  timeEntriesByIds(entryIds: string[]): Promise<TimeEntryRow[]>
  timeEntriesOfInvoice(invoiceId: string): Promise<TimeEntryRow[]>
  invoiceById(invoiceId: string): Promise<InvoiceRow | null>
  invoicesByIds(invoiceIds: string[]): Promise<InvoiceRow[]>
  linesOfInvoice(invoiceId: string): Promise<InvoiceLineRow[]>
  /** Visible line items listing this time entry (an older save may not have set `time_entry.invoice_id`). */
  visibleLinesOfTimeEntry(entryId: string): Promise<InvoiceLineRow[]>
  ledgerOfInvoice(invoiceId: string): Promise<LedgerEntryRow[]>
  ledgerOfPayment(paymentId: string): Promise<LedgerEntryRow[]>
  ledgerEntryById(entryId: string): Promise<LedgerEntryRow | null>
  paymentById(paymentId: string): Promise<PaymentRow | null>
  applicationsOfPayment(paymentId: string): Promise<PaymentApplicationRow[]>
  trustRequestById(requestId: string): Promise<TrustRequestRow | null>
  /** The active (not voided) payment recorded for a Stripe PaymentIntent, if any (part 7e: one payment per intent). */
  activePaymentForIntent(intentId: string): Promise<{ id: string; payment_number: string | null } | null>
  /** Highest all-digit invoice number in the firm (invoice numbers are unique firm-wide). */
  highestInvoiceNumber(): Promise<number>
  /** Every practice invoice number (`P1`, `P2`, ...; docs/19, decision 4). */
  practiceInvoiceNumbers(): Promise<string[]>

  // ---- billing plans (migration 116)
  /** The client's plans, newest first. */
  plansOfClient(clientId: string): Promise<BillingPlanRow[]>
  planById(planId: string): Promise<BillingPlanRow | null>
  /** The lines of these plans, in plan order. */
  linesOfPlans(planIds: string[]): Promise<BillingPlanLineRow[]>
  /** These plan lines with their plan's client, matter and title. */
  planLinesByIds(lineIds: string[]): Promise<BillingPlanLineWithPlanRow[]>
  /** The plan lines (on any plan) of these time entries. */
  planLinesOfEntries(entryIds: string[]): Promise<BillingPlanLineRow[]>
  /** The visible invoice lines of these time entries on invoices that are not void: what is billed of each. */
  billedPartsOfEntries(entryIds: string[]): Promise<BilledPartRow[]>
  /** The visible lines that bill these plans as a whole, on invoices that are not void, oldest invoice first (migration 118). */
  wholePartsOfPlans(planIds: string[]): Promise<WholePartRow[]>
  /** The two-letter state of the client's billing address, else its primary, else any (office state, migration 118). */
  clientAddressState(clientId: string): Promise<string | null>

  // ---- outside tools' batches
  entryBatch(batchId: string, sourceSystem: string): Promise<EntryBatchRow | null>
  entryBatches(sourceSystem: string, filter: { clientId: string | null; fileSha256: string | null }, limit: number): Promise<EntryBatchRow[]>
  /** A batch's entries that still exist, with their matter numbers, in file order. */
  entriesOfBatch(batchId: string, sourceSystem: string): Promise<(TimeEntryRow & { matter_number: string | null })[]>

  // ---- writes (statements only)
  insertTimeEntry(id: string, bcid: string, values: TimeEntryValues, source?: TimeEntrySource): D1PreparedStatement
  /** Makes the batch row of an outside tool's first entry; later entries of the batch leave it as it is. */
  insertEntryBatch(row: NewEntryBatch): D1PreparedStatement
  /** Adds one to a batch's count of saved or deleted entries. */
  countBatchEntry(batchId: string, what: 'saved' | 'deleted', now: string): D1PreparedStatement
  updateTimeEntry(id: string, values: TimeEntryValues): D1PreparedStatement
  deleteTimeEntry(id: string): D1PreparedStatement
  /** Flat Fee Work (docs/26 stage A1): the entries included in any of these flat fees. */
  includedWorkOfFees(feeIds: string[]): Promise<TimeEntryRow[]>
  /**
   * Move under a fee (docs/26 stage A3): makes an entry Flat Fee Work under `feeId` at 0.00 with `rate` kept as its value,
   * and its description without the interim "[Flat fee: ...]" tag. Only while it is on no invoice and not billed.
   */
  moveUnderFee(id: string, feeId: string, rate: number, description: string, now: string): D1PreparedStatement
  /** Takes Flat Fee Work out of its fee (API patch 152). Only while it is under a fee, on no invoice and not billed. */
  removeFromFee(id: string, values: { rate: number; amount: number; billingMode: string; billingStatus: string; now: string }): D1PreparedStatement
  /** A WorkStream entry by its WSID, to link a time entry to it (docs/21 stage B). */
  activityByWsid(wsid: string): Promise<LinkableActivityRow | null>
  /** The WSIDs of WorkStream entries by row id. */
  wsidsOfActivities(activityIds: string[]): Promise<{ id: string; wsid: string }[]>
  /**
   * The WIP type follows the link (the requester's answer 2): gives the entry the WIP type unless it has it, and marks
   * the entry changed so other screens read it again.
   */
  addWipType(activityId: string, now: string): D1PreparedStatement[]
  /** Takes the WIP type away again once no time entry is linked (run after the unlink in the same batch). */
  removeWipTypeIfUnlinked(activityId: string, now: string): D1PreparedStatement[]
  /** The billing entries made since `since` (ISO), newest first, at most `limit`; one client or all. */
  wipEntries(since: string, clientId: string | null, limit: number): Promise<WipEntryRow[]>
  markTimeEntryBilled(id: string, invoiceId: string, now: string): D1PreparedStatement
  releaseTimeEntries(entryIds: string[], now: string): D1PreparedStatement
  insertInvoice(row: NewInvoice): D1PreparedStatement
  updateInvoiceDraft(id: string, values: { matterId: string; invoiceDate: string; dueDate: string; subtotal: number; discount: number; tax: number; total: number; balance: number; notes: string | null; billToJson: string | null; officeId: string | null; includedWorkView: string | null; includedWorkOmittedJson: string | null; now: string }): D1PreparedStatement
  /** Office state (migration 118): the office chosen for a client's documents, or null. */
  setClientOffice(clientId: string, officeId: string | null, now: string): D1PreparedStatement
  setInvoiceStatus(id: string, status: string, now: string): D1PreparedStatement
  setInvoicePayments(id: string, values: { amountPaid: number; discount: number; total: number; balance: number; status: string; paidAt: string | null; now: string }): D1PreparedStatement
  voidInvoice(id: string, notes: string, now: string): D1PreparedStatement
  insertInvoiceLine(id: string, values: InvoiceLineValues): D1PreparedStatement
  updateInvoiceLine(id: string, values: InvoiceLineValues): D1PreparedStatement
  /** Lines are never deleted: a removed entry's line is hidden with zero amounts, so its history stays. */
  hideInvoiceLines(lineIds: string[], zeroAmounts: boolean, now: string): D1PreparedStatement
  insertLedgerEntry(row: NewLedgerEntry): D1PreparedStatement
  /** Billing plans: the plan row and its lines. */
  insertPlan(row: { id: string; clientId: string; matterId: string; title: string; notes: string | null; allotment: string; userId: string; now: string }): D1PreparedStatement
  updatePlan(id: string, values: { matterId: string; title: string; notes: string | null; allotment: string; userId: string; now: string }): D1PreparedStatement
  /** Lets go of a plan on lines of void invoices and hidden lines, so a plan that bills nothing can be removed. */
  releasePlanFromInvoiceLines(planId: string): D1PreparedStatement
  deletePlan(id: string): D1PreparedStatement
  insertPlanLine(row: { id: string; planId: string; timeEntryId: string; label: string; sortOrder: number; now: string }): D1PreparedStatement
  updatePlanLine(id: string, values: { label: string; sortOrder: number; now: string }): D1PreparedStatement
  deletePlanLines(lineIds: string[]): D1PreparedStatement
  setLedgerAmount(id: string, amount: number): D1PreparedStatement
  voidLedgerEntries(entryIds: string[], userId: string, reason: string, now: string): D1PreparedStatement
  detachLedgerEntry(id: string, memo: string): D1PreparedStatement
  updateManualLedgerEntry(id: string, values: { matterId: string; entryDate: string; memo: string; amount: number }): D1PreparedStatement
  insertPayment(row: NewPayment): D1PreparedStatement
  insertPaymentApplication(id: string, values: { paymentId: string; invoiceId: string; matterId: string; amount: number; appliedDate: string; notes: string | null; userId: string; now: string }): D1PreparedStatement
  markApplicationsVoided(applicationIds: string[], note: string, now: string): D1PreparedStatement
  /** Adds a note to applications (the same text join as `markApplicationsVoided`); detach marks them `DETACHED`. */
  noteApplications(applicationIds: string[], note: string, now: string): D1PreparedStatement
  /** Sets a live payment's unapplied money (detach returns the detached credits to it). */
  setPaymentUnapplied(id: string, unappliedAmount: number, now: string): D1PreparedStatement
  /** Voids the payment; with `refund` (part 7e) the Stripe refund's columns and `refunded_at` are written too. */
  voidPayment(id: string, userId: string, reason: string, now: string, refund?: PaymentRefundValues | null): D1PreparedStatement
  /** Stores a refund read again from Stripe (status and ARN; `refunded_at` is kept). */
  setPaymentRefund(id: string, refund: PaymentRefundValues, now: string): D1PreparedStatement
  /**
   * Decision C2: applies a payment's unapplied money to invoices in one guarded batch (see the file header). Runs the
   * batch itself. True when this call wrote it; false when something changed since the read (nothing was written).
   */
  applyUnapplied(plan: ApplyPlan): Promise<boolean>
  insertTrustRequest(id: string, values: { matterId: string; clientId: string; requestNumber: string; amount: number; requestDate: string; memo: string | null; userId: string; now: string }): D1PreparedStatement
  updateTrustRequest(id: string, values: { amount: number; requestDate: string; memo: string | null; now: string }): D1PreparedStatement
}

/** The `audit_log` insert of `entry`, written only when `guard` (SQL with `?` values `guardValues`) holds (decision C2). */
function guardedAudit(db: D1Database, id: string, entry: AuditEntry, now: string, guard: string, guardValues: Array<string | number | null>): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO audit_log (id, request_id, actor_user_id, actor_email, actor_role, source, resource, action, target_table, target_id,
         matter_id, client_id, previous_json, new_json, idempotency_key, success, error_message, created_at)
       SELECT ?, ?, ?, ?, ?, 'krhomebase-api', ?, ?, ?, ?, ?, ?, NULL, ?, ?, 1, NULL, ? WHERE ${guard}`,
    )
    .bind(
      id,
      entry.requestId,
      entry.actorUserId,
      entry.actorEmail,
      entry.actorRole,
      entry.resource,
      entry.action,
      entry.targetTable,
      entry.targetId,
      entry.matterId ?? null,
      entry.clientId ?? null,
      entry.newJson === undefined ? null : JSON.stringify(entry.newJson),
      entry.idempotencyKey ?? null,
      now,
      ...guardValues,
    )
}

/** The guard every later statement of an apply carries: the gate audit row exists (its id bound last). */
const APPLY_GATE = 'EXISTS (SELECT 1 FROM audit_log WHERE id = ?)'

export function createBillingQueries(db: D1Database): BillingQueries {
  const all = async <T,>(statement: D1PreparedStatement): Promise<T[]> => (await statement.all<T>()).results ?? []
  const ids = (list: string[]) => JSON.stringify([...new Set(list)])
  /** Appends a note to payment applications (void marks them `VOIDED …`, detach `DETACHED …`). */
  const noteApplications = (applicationIds: string[], note: string, now: string) =>
    db
      .prepare(
        "UPDATE payment_application SET notes = CASE WHEN notes IS NULL OR notes = '' THEN ?2 ELSE notes || ' · ' || ?2 END, updated_at = ?3 WHERE id IN (SELECT value FROM json_each(?1))",
      )
      .bind(ids(applicationIds), note, now)
  /** `insertLedgerEntry`, run only while the apply's gate row exists (decision C2). */
  const gatedLedgerInsert = (r: NewLedgerEntry, gateAuditId: string) =>
    db
      .prepare(
        `INSERT INTO ledger_entry (id, invoice_id, matter_id, client_id, payment_id, ledger_bucket, entry_type, entry_direction, payment_type_lookup_id, amount, amount_ex_tax,
           tax_amount, amount_inc_tax, entry_date, reference_number, memo, created_by_user_id, created_at, source_system, source_record_id)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${APPLY_GATE}`,
      )
      .bind(
        r.id,
        r.invoiceId,
        r.matterId,
        r.clientId,
        r.paymentId,
        r.bucket,
        r.entryType,
        r.direction,
        r.paymentTypeLookupId,
        r.amount,
        r.amountExTax,
        r.amount,
        r.entryDate,
        r.referenceNumber,
        r.memo,
        r.createdByUserId,
        r.now,
        r.sourceSystem ?? null,
        r.sourceRecordId ?? null,
        gateAuditId,
      )

  return {
    async run(statements) {
      if (statements.length) await db.batch(statements)
    },
    audit(entry) {
      return auditStatement(db, entry)
    },

    // ---- the client and its matters
    clientById(clientId) {
      // Migration 155 goes before this API: the practice mark is read with every billing client.
      return db.prepare('SELECT id, client_number, display_name, office_location_id, is_practice, practice_owner_user_id FROM client WHERE id = ?1').bind(clientId).first<ClientRow>()
    },
    matterById(matterId) {
      return db.prepare(`SELECT ${MATTER_COLUMNS} FROM matter WHERE id = ?1`).bind(matterId).first<MatterRow>()
    },
    mattersOfClient(clientId) {
      return all<MatterRow>(
        db
          .prepare(`SELECT ${MATTER_COLUMNS} FROM matter WHERE id IN (SELECT matter_id FROM matter_party WHERE client_id = ?1) ORDER BY matter_number`)
          .bind(clientId),
      )
    },
    mattersByNumberPrefix(clientNumber) {
      return all<MatterRow>(db.prepare(`SELECT ${MATTER_COLUMNS} FROM matter WHERE substr(matter_number, 1, length(?1) + 1) = ?1 || '.' ORDER BY matter_number`).bind(clientNumber))
    },
    async matterPartyExists(matterId, clientId) {
      return Boolean(await db.prepare('SELECT id FROM matter_party WHERE matter_id = ?1 AND client_id = ?2 LIMIT 1').bind(matterId, clientId).first())
    },

    // ---- the billing record
    timeEntriesOfMatters(matterIds) {
      if (!matterIds.length) return Promise.resolve([])
      return all<TimeEntryRow>(
        db.prepare(`SELECT ${TIME_ENTRY_COLUMNS} FROM time_entry WHERE matter_id IN (SELECT value FROM json_each(?1)) ORDER BY entry_date, id`).bind(ids(matterIds)),
      )
    },
    invoicesOfClient(clientId) {
      return all<InvoiceRow>(db.prepare(`SELECT ${INVOICE_COLUMNS} FROM invoice WHERE billed_to_client_id = ?1 ORDER BY invoice_date, id`).bind(clientId))
    },
    paymentsOfClient(clientId) {
      return all<PaymentRow>(db.prepare(`SELECT ${PAYMENT_COLUMNS} FROM payment WHERE client_id = ?1 ORDER BY received_date, id`).bind(clientId))
    },
    ledgerOfClient(clientId, matterIds) {
      return all<LedgerEntryRow>(
        db
          .prepare(`SELECT ${LEDGER_COLUMNS} FROM ledger_entry WHERE client_id = ?1 OR matter_id IN (SELECT value FROM json_each(?2)) ORDER BY entry_date, id`)
          .bind(clientId, ids(matterIds)),
      )
    },
    trustRequestsOfClient(clientId) {
      return all<TrustRequestRow>(
        db
          .prepare('SELECT id, matter_id, client_id, request_number, requested_amount, request_date, status, memo FROM trust_request WHERE client_id = ?1 ORDER BY request_date, id')
          .bind(clientId),
      )
    },
    linesOfInvoices(invoiceIds) {
      if (!invoiceIds.length) return Promise.resolve([])
      return all<InvoiceLineRow>(
        db
          .prepare(`SELECT ${INVOICE_LINE_COLUMNS} FROM invoice_line_item WHERE invoice_id IN (SELECT value FROM json_each(?1)) ORDER BY invoice_id, sort_order`)
          .bind(ids(invoiceIds)),
      )
    },
    async firmProfile() {
      // See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").
      return (await createFirmQueries(db).profileRow().catch(() => null))?.description ?? null
    },
    async billingRates() {
      // See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").
      return (await readBillingRatesRow(db))?.description ?? null
    },
    staff() {
      return all<StaffRow>(
        db.prepare(
          `SELECT u.id, u.email, u.account_status, u.is_active,
                  COALESCE(NULLIF(TRIM(i.preferred_name), ''), NULLIF(TRIM(COALESCE(i.first_name, '') || ' ' || COALESCE(i.last_name, '')), '')) AS person_name,
                  e.staff_code
             FROM user u
             LEFT JOIN individual i ON i.id = u.individual_id
             LEFT JOIN employee e ON e.user_id = u.id
            ORDER BY u.email`,
        ),
      )
    },
    async accountTotals(clientId) {
      const row = await db
        .prepare(
          `SELECT
             (SELECT SUM(balance_due) FROM invoice WHERE billed_to_client_id = ?1 AND status IN ('sent', 'partially_paid', 'overdue')) AS open_balance,
             (SELECT COUNT(*) FROM invoice WHERE billed_to_client_id = ?1 AND status IN ('sent', 'partially_paid', 'overdue')) AS open_count,
             (SELECT SUM(amount) FROM ledger_entry WHERE client_id = ?1 AND voided_at IS NULL AND ledger_bucket = 'receivable' AND entry_direction = 'debit') AS receivable_debits,
             (SELECT SUM(amount) FROM ledger_entry WHERE client_id = ?1 AND voided_at IS NULL AND ledger_bucket = 'receivable' AND entry_direction = 'credit') AS receivable_credits,
             (SELECT SUM(amount) FROM ledger_entry WHERE client_id = ?1 AND voided_at IS NULL AND ledger_bucket = 'trust' AND entry_direction = 'credit') AS trust_credits,
             (SELECT SUM(amount) FROM ledger_entry WHERE client_id = ?1 AND voided_at IS NULL AND ledger_bucket = 'trust' AND entry_direction = 'debit') AS trust_debits,
             (SELECT SUM(unapplied_amount) FROM payment WHERE client_id = ?1 AND voided_at IS NULL) AS unapplied`,
        )
        .bind(clientId)
        .first<AccountTotalsRow>()
      return row ?? { open_balance: 0, open_count: 0, receivable_debits: 0, receivable_credits: 0, trust_credits: 0, trust_debits: 0, unapplied: 0 }
    },

    // ---- outside tools' batches
    entryBatch(batchId, sourceSystem) {
      return db.prepare(`${ENTRY_BATCH_SELECT} WHERE b.id = ?1 AND b.source_system = ?2`).bind(batchId, sourceSystem).first<EntryBatchRow>()
    },
    entryBatches(sourceSystem, filter, limit) {
      return all<EntryBatchRow>(
        db
          .prepare(
            `${ENTRY_BATCH_SELECT} WHERE b.source_system = ?1 AND (?2 IS NULL OR json_extract(b.notes, '$.clientId') = ?2) AND (?3 IS NULL OR b.file_sha256 = ?3)
             ORDER BY b.imported_at DESC, b.id DESC LIMIT ?4`,
          )
          .bind(sourceSystem, filter.clientId, filter.fileSha256, limit),
      )
    },
    entriesOfBatch(batchId, sourceSystem) {
      const columns = TIME_ENTRY_COLUMNS.split(', ').map((name) => `t.${name}`).join(', ')
      return all<TimeEntryRow & { matter_number: string | null }>(
        db
          .prepare(`SELECT ${columns}, m.matter_number FROM time_entry t LEFT JOIN matter m ON m.id = t.matter_id WHERE t.source_system = ?2 AND t.import_batch_id = ?1 ORDER BY t.source_row_number, t.id`)
          .bind(batchId, sourceSystem),
      )
    },

    // ---- for writes
    timeEntryById(entryId) {
      return db.prepare(`SELECT ${TIME_ENTRY_COLUMNS} FROM time_entry WHERE id = ?1`).bind(entryId).first<TimeEntryRow>()
    },
    timeEntryByBcid(bcid) {
      return db.prepare(`SELECT ${TIME_ENTRY_COLUMNS} FROM time_entry WHERE bcid = ?1`).bind(bcid).first<TimeEntryRow>()
    },
    timeEntriesByIds(entryIds) {
      if (!entryIds.length) return Promise.resolve([])
      return all<TimeEntryRow>(db.prepare(`SELECT ${TIME_ENTRY_COLUMNS} FROM time_entry WHERE id IN (SELECT value FROM json_each(?1))`).bind(ids(entryIds)))
    },
    timeEntriesOfInvoice(invoiceId) {
      return all<TimeEntryRow>(db.prepare(`SELECT ${TIME_ENTRY_COLUMNS} FROM time_entry WHERE invoice_id = ?1`).bind(invoiceId))
    },
    invoiceById(invoiceId) {
      return db.prepare(`SELECT ${INVOICE_COLUMNS} FROM invoice WHERE id = ?1`).bind(invoiceId).first<InvoiceRow>()
    },
    invoicesByIds(invoiceIds) {
      if (!invoiceIds.length) return Promise.resolve([])
      return all<InvoiceRow>(db.prepare(`SELECT ${INVOICE_COLUMNS} FROM invoice WHERE id IN (SELECT value FROM json_each(?1))`).bind(ids(invoiceIds)))
    },
    linesOfInvoice(invoiceId) {
      return all<InvoiceLineRow>(db.prepare(`SELECT ${INVOICE_LINE_COLUMNS} FROM invoice_line_item WHERE invoice_id = ?1 ORDER BY sort_order`).bind(invoiceId))
    },
    visibleLinesOfTimeEntry(entryId) {
      return all<InvoiceLineRow>(
        db.prepare(`SELECT ${INVOICE_LINE_COLUMNS} FROM invoice_line_item WHERE time_entry_id = ?1 AND display_on_invoice <> 0`).bind(entryId),
      )
    },
    ledgerOfInvoice(invoiceId) {
      return all<LedgerEntryRow>(db.prepare(`SELECT ${LEDGER_COLUMNS} FROM ledger_entry WHERE invoice_id = ?1`).bind(invoiceId))
    },
    ledgerOfPayment(paymentId) {
      return all<LedgerEntryRow>(db.prepare(`SELECT ${LEDGER_COLUMNS} FROM ledger_entry WHERE payment_id = ?1`).bind(paymentId))
    },
    ledgerEntryById(entryId) {
      return db.prepare(`SELECT ${LEDGER_COLUMNS} FROM ledger_entry WHERE id = ?1`).bind(entryId).first<LedgerEntryRow>()
    },
    paymentById(paymentId) {
      return db.prepare(`SELECT ${PAYMENT_COLUMNS} FROM payment WHERE id = ?1`).bind(paymentId).first<PaymentRow>()
    },
    applicationsOfPayment(paymentId) {
      return all<PaymentApplicationRow>(db.prepare('SELECT id, payment_id, invoice_id, amount, notes FROM payment_application WHERE payment_id = ?1').bind(paymentId))
    },
    trustRequestById(requestId) {
      return db
        .prepare('SELECT id, matter_id, client_id, request_number, requested_amount, request_date, status, memo FROM trust_request WHERE id = ?1')
        .bind(requestId)
        .first<TrustRequestRow>()
    },
    activePaymentForIntent(intentId) {
      return db.prepare('SELECT id, payment_number FROM payment WHERE source_record_id = ?1 AND voided_at IS NULL LIMIT 1').bind(intentId).first<{ id: string; payment_number: string | null }>()
    },
    async highestInvoiceNumber() {
      // invoice_number is TEXT, so MAX() over the text would rank '99' above '100': cast the all-digit numbers.
      const row = await db
        .prepare("SELECT MAX(CAST(invoice_number AS INTEGER)) AS highest FROM invoice WHERE invoice_number <> '' AND invoice_number NOT GLOB '*[^0-9]*'")
        .first<{ highest: number | null }>()
      return Number(row?.highest ?? 0)
    },
    async practiceInvoiceNumbers() {
      const rows = await db.prepare("SELECT invoice_number FROM invoice WHERE invoice_number GLOB 'P[0-9]*'").all<{ invoice_number: string }>()
      return (rows.results ?? []).map((row) => row.invoice_number)
    },

    // ---- writes
    insertTimeEntry(id, bcid, v, source) {
      return db
        .prepare(
          `INSERT INTO time_entry (id, matter_id, user_id, employee_id, activity_code, activity_description, entry_date, hours, rate, amount_ex_tax, tax_amount, amount_inc_tax,
             billing_mode, billing_status, fee_arrangement, display_on_invoice, included_in_flat_fee, flat_fee_component_id, description, is_billed, invoice_id, bcid, created_at, updated_at,
             source_system, source_record_id, import_batch_id, source_row_number, workstream_activity_id, included_in_entry_id, entry_kind)
           VALUES (?1, ?2, ?3, NULL, ?4, ?5, ?6, ?7, ?8, ?9, 0, ?9, ?10, ?11, ?12, 1, CASE WHEN ?21 IS NULL THEN 0 ELSE 1 END, NULL, ?13, 0, NULL, ?14, ?15, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22)`,
        )
        .bind(
          id, v.matterId, v.userId, v.activityCode, v.activityDescription, v.entryDate, v.hours, v.rate, v.amount, v.billingMode, v.billingStatus, v.feeArrangement, v.description, bcid, v.now,
          source?.sourceSystem ?? null, source?.sourceRecordId ?? null, source?.batchId ?? null, source?.rowNumber ?? null, v.workstreamActivityId, v.includedInEntryId, v.entryKind,
        )
    },
    insertEntryBatch(row) {
      return db
        .prepare(
          `INSERT OR IGNORE INTO import_batch (id, source_system, source_file_name, source_file_type, file_sha256, row_count, imported_by_user_id, imported_at, status, notes, created_at, updated_at)
           VALUES (?1, ?2, ?3, 'application/json', ?4, ?5, ?6, ?7, 'imported', ?8, ?7, ?7)`,
        )
        .bind(row.id, row.sourceSystem, row.fileName, row.fileSha256, row.rowCount, row.userId, row.now, row.notesJson)
    },
    countBatchEntry(batchId, what, now) {
      // Both paths are fixed text; nothing from a request reaches the SQL.
      const path = what === 'saved' ? '$.saved' : '$.deleted'
      return db.prepare(`UPDATE import_batch SET notes = json_set(notes, '${path}', COALESCE(json_extract(notes, '${path}'), 0) + 1), updated_at = ?2 WHERE id = ?1`).bind(batchId, now)
    },
    updateTimeEntry(id, v) {
      return db
        .prepare(
          `UPDATE time_entry SET matter_id = ?2, user_id = ?3, activity_code = ?4, entry_date = ?5, hours = ?6, rate = ?7, amount_ex_tax = ?8, amount_inc_tax = ?8,
             billing_mode = ?9, billing_status = ?10, description = ?11, updated_at = ?12, workstream_activity_id = ?13,
             included_in_entry_id = ?14, included_in_flat_fee = CASE WHEN ?14 IS NULL THEN 0 ELSE 1 END, entry_kind = ?15 WHERE id = ?1`,
        )
        .bind(id, v.matterId, v.userId, v.activityCode, v.entryDate, v.hours, v.rate, v.amount, v.billingMode, v.billingStatus, v.description, v.now, v.workstreamActivityId, v.includedInEntryId, v.entryKind)
    },
    moveUnderFee(id, feeId, rate, description, now) {
      return db
        .prepare(
          `UPDATE time_entry SET included_in_entry_id = ?2, included_in_flat_fee = 1, billing_mode = 'no_charge', billing_status = 'not_billable', fee_arrangement = 'flat_fee',
             rate = ?3, amount_ex_tax = 0, amount_inc_tax = 0, description = ?4, activity_description = ?4, updated_at = ?5
           WHERE id = ?1 AND invoice_id IS NULL AND COALESCE(is_billed, 0) = 0`,
        )
        .bind(id, feeId, rate, description, now)
    },
    removeFromFee(id, v) {
      return db
        .prepare(
          `UPDATE time_entry SET included_in_entry_id = NULL, included_in_flat_fee = 0, fee_arrangement = 'hourly', rate = ?2, amount_ex_tax = ?3, amount_inc_tax = ?3,
             billing_mode = ?4, billing_status = ?5, updated_at = ?6
           WHERE id = ?1 AND included_in_entry_id IS NOT NULL AND invoice_id IS NULL AND COALESCE(is_billed, 0) = 0`,
        )
        .bind(id, v.rate, v.amount, v.billingMode, v.billingStatus, v.now)
    },
    includedWorkOfFees(feeIds) {
      if (!feeIds.length) return Promise.resolve([])
      return all<TimeEntryRow>(db.prepare(`SELECT ${TIME_ENTRY_COLUMNS} FROM time_entry WHERE included_in_entry_id IN (SELECT value FROM json_each(?1)) ORDER BY entry_date, id`).bind(ids(feeIds)))
    },
    activityByWsid(wsid) {
      return db.prepare('SELECT id, wsid, client_id FROM workstream_activity WHERE wsid = ?1').bind(wsid).first<LinkableActivityRow>()
    },
    wsidsOfActivities(activityIds) {
      if (!activityIds.length) return Promise.resolve([])
      return all<{ id: string; wsid: string }>(db.prepare('SELECT id, wsid FROM workstream_activity WHERE id IN (SELECT value FROM json_each(?1))').bind(ids(activityIds)))
    },
    addWipType(activityId, now) {
      return [
        db
          .prepare(
            `INSERT INTO workstream_activity_type (activity_id, subgroup, created_at)
             SELECT ?1, 'WIP', ?2 WHERE EXISTS (SELECT 1 FROM workstream_activity WHERE id = ?1 AND subgroup <> 'WIP')
               AND NOT EXISTS (SELECT 1 FROM workstream_activity_type WHERE activity_id = ?1 AND subgroup = 'WIP')`,
          )
          .bind(activityId, now),
        db.prepare('UPDATE workstream_activity SET updated_at = ?2 WHERE id = ?1').bind(activityId, now),
      ]
    },
    removeWipTypeIfUnlinked(activityId, now) {
      return [
        db
          .prepare("DELETE FROM workstream_activity_type WHERE activity_id = ?1 AND subgroup = 'WIP' AND NOT EXISTS (SELECT 1 FROM time_entry WHERE workstream_activity_id = ?1)")
          .bind(activityId),
        db.prepare('UPDATE workstream_activity SET updated_at = ?2 WHERE id = ?1').bind(activityId, now),
      ]
    },
    wipEntries(since, clientId, limit) {
      // A matter's client is its primary-client party; an imported matter with no party row is left out. Newest first.
      return all<WipEntryRow>(
        db
          .prepare(
            `SELECT t.user_id, c.id AS client_id, c.client_number, c.display_name AS client_name, t.hours, t.rate, t.amount_inc_tax, t.amount_ex_tax, t.billing_mode,
                    CASE WHEN t.workstream_activity_id IS NULL THEN 0 ELSE 1 END AS linked, t.created_at
               FROM time_entry t
               JOIN client c ON c.id = (SELECT mp.client_id FROM matter_party mp WHERE mp.matter_id = t.matter_id AND mp.is_primary_client = 1 AND mp.client_id IS NOT NULL LIMIT 1)
              WHERE t.created_at >= ?1 AND (?2 IS NULL OR c.id = ?2)
                -- Practice accounts (docs/19, 4.6) count in no firm figure: left out of the firm-wide view, shown when
                -- their own client is asked for.
                AND (?2 IS NOT NULL OR COALESCE(c.is_practice, 0) = 0)
              ORDER BY t.created_at DESC, t.id DESC
              LIMIT ?3`,
          )
          .bind(since, clientId, limit),
      )
    },
    deleteTimeEntry(id) {
      return db.prepare('DELETE FROM time_entry WHERE id = ?1 AND invoice_id IS NULL AND is_billed = 0').bind(id)
    },
    markTimeEntryBilled(id, invoiceId, now) {
      return db.prepare("UPDATE time_entry SET invoice_id = ?2, is_billed = 1, billing_status = 'billed', updated_at = ?3 WHERE id = ?1").bind(id, invoiceId, now)
    },
    releaseTimeEntries(entryIds, now) {
      return db
        .prepare("UPDATE time_entry SET invoice_id = NULL, is_billed = 0, billing_status = 'billable', updated_at = ?2 WHERE id IN (SELECT value FROM json_each(?1))")
        .bind(ids(entryIds), now)
    },
    insertInvoice(r) {
      return db
        .prepare(
          `INSERT INTO invoice (id, matter_id, billed_to_client_id, invoice_number, invoice_date, due_date, subtotal_amount, discount_amount, tax_amount, total_amount,
             amount_paid, balance_due, status, notes, ivid, bill_to_json, office_location_id, included_work_view, included_work_omitted_json, created_at, updated_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 0, ?10, 'draft', ?11, ?12, ?14, ?15, ?16, ?17, ?13, ?13)`,
        )
        .bind(r.id, r.matterId, r.clientId, r.invoiceNumber, r.invoiceDate, r.dueDate, r.subtotal, r.discount, r.tax, r.total, r.notes, r.ivid, r.now, r.billToJson, r.officeId, r.includedWorkView, r.includedWorkOmittedJson)
    },
    updateInvoiceDraft(id, v) {
      return db
        .prepare(
          `UPDATE invoice SET matter_id = ?2, invoice_date = ?3, due_date = ?4, subtotal_amount = ?5, discount_amount = ?6, total_amount = ?7, balance_due = ?8, updated_at = ?9,
             tax_amount = ?10, notes = ?11, bill_to_json = ?12, office_location_id = ?13, included_work_view = ?14, included_work_omitted_json = ?15
            WHERE id = ?1 AND status = 'draft'`,
        )
        .bind(id, v.matterId, v.invoiceDate, v.dueDate, v.subtotal, v.discount, v.total, v.balance, v.now, v.tax, v.notes, v.billToJson, v.officeId, v.includedWorkView, v.includedWorkOmittedJson)
    },
    setClientOffice(clientId, officeId, now) {
      return db.prepare('UPDATE client SET office_location_id = ?2, updated_at = ?3 WHERE id = ?1').bind(clientId, officeId, now)
    },
    setInvoiceStatus(id, status, now) {
      return db.prepare('UPDATE invoice SET status = ?2, updated_at = ?3 WHERE id = ?1').bind(id, status, now)
    },
    setInvoicePayments(id, v) {
      return db
        .prepare('UPDATE invoice SET amount_paid = ?2, discount_amount = ?3, total_amount = ?4, balance_due = ?5, status = ?6, paid_at = ?7, updated_at = ?8 WHERE id = ?1')
        .bind(id, v.amountPaid, v.discount, v.total, v.balance, v.status, v.paidAt, v.now)
    },
    voidInvoice(id, notes, now) {
      return db.prepare("UPDATE invoice SET status = 'void', balance_due = 0, notes = ?2, updated_at = ?3 WHERE id = ?1").bind(id, notes, now)
    },
    insertInvoiceLine(id, v) {
      return db
        .prepare(
          `INSERT INTO invoice_line_item (id, invoice_id, matter_id, time_entry_id, line_type, activity_code, description, quantity, unit_rate, subtotal_amount, tax_amount, total_amount,
             display_on_invoice, sort_order, created_at, updated_at, billing_plan_id)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 0, ?10, 1, ?11, ?12, ?12, ?13)`,
        )
        .bind(id, v.invoiceId, v.matterId, v.timeEntryId, v.lineType, v.activityCode, v.description, v.quantity, v.unitRate, v.amount, v.sortOrder, v.now, v.billingPlanId)
    },
    updateInvoiceLine(id, v) {
      return db
        .prepare(
          `UPDATE invoice_line_item SET matter_id = ?2, line_type = ?3, activity_code = ?4, description = ?5, quantity = ?6, unit_rate = ?7, subtotal_amount = ?8, tax_amount = 0,
             total_amount = ?8, display_on_invoice = 1, sort_order = ?9, updated_at = ?10, billing_plan_id = ?11 WHERE id = ?1`,
        )
        .bind(id, v.matterId, v.lineType, v.activityCode, v.description, v.quantity, v.unitRate, v.amount, v.sortOrder, v.now, v.billingPlanId)
    },
    hideInvoiceLines(lineIds, zeroAmounts, now) {
      return zeroAmounts
        ? db
            .prepare(
              'UPDATE invoice_line_item SET display_on_invoice = 0, quantity = 0, subtotal_amount = 0, tax_amount = 0, total_amount = 0, updated_at = ?2 WHERE id IN (SELECT value FROM json_each(?1))',
            )
            .bind(ids(lineIds), now)
        : db.prepare('UPDATE invoice_line_item SET display_on_invoice = 0, updated_at = ?2 WHERE id IN (SELECT value FROM json_each(?1))').bind(ids(lineIds), now)
    },
    plansOfClient(clientId) {
      return all<BillingPlanRow>(
        db.prepare(`SELECT ${PLAN_COLUMNS} FROM billing_plan WHERE client_id = ?1 ORDER BY created_at DESC, id`).bind(clientId),
      )
    },
    planById(planId) {
      return db.prepare(`SELECT ${PLAN_COLUMNS} FROM billing_plan WHERE id = ?1`).bind(planId).first<BillingPlanRow>()
    },
    linesOfPlans(planIds) {
      if (!planIds.length) return Promise.resolve([])
      return all<BillingPlanLineRow>(
        db
          .prepare('SELECT id, billing_plan_id, time_entry_id, label, sort_order FROM billing_plan_line WHERE billing_plan_id IN (SELECT value FROM json_each(?1)) ORDER BY billing_plan_id, sort_order, id')
          .bind(ids(planIds)),
      )
    },
    planLinesByIds(lineIds) {
      if (!lineIds.length) return Promise.resolve([])
      return all<BillingPlanLineWithPlanRow>(
        db
          .prepare(
            `SELECT l.id, l.billing_plan_id, l.time_entry_id, l.label, l.sort_order, p.client_id, p.matter_id, p.title AS plan_title
               FROM billing_plan_line l JOIN billing_plan p ON p.id = l.billing_plan_id WHERE l.id IN (SELECT value FROM json_each(?1))`,
          )
          .bind(ids(lineIds)),
      )
    },
    planLinesOfEntries(entryIds) {
      if (!entryIds.length) return Promise.resolve([])
      return all<BillingPlanLineRow>(
        db.prepare('SELECT id, billing_plan_id, time_entry_id, label, sort_order FROM billing_plan_line WHERE time_entry_id IN (SELECT value FROM json_each(?1))').bind(ids(entryIds)),
      )
    },
    billedPartsOfEntries(entryIds) {
      if (!entryIds.length) return Promise.resolve([])
      return all<BilledPartRow>(
        db
          .prepare(
            `SELECT l.id AS line_id, l.invoice_id, l.time_entry_id, COALESCE(l.total_amount, 0) AS amount, i.invoice_number, i.invoice_date, i.status, i.created_at AS invoice_created_at
               FROM invoice_line_item l JOIN invoice i ON i.id = l.invoice_id
              WHERE l.time_entry_id IN (SELECT value FROM json_each(?1)) AND COALESCE(l.display_on_invoice, 1) <> 0 AND i.status NOT IN ('void', 'voided')
              ORDER BY i.invoice_date, i.created_at, i.id`,
          )
          .bind(ids(entryIds)),
      )
    },
    wholePartsOfPlans(planIds) {
      if (!planIds.length) return Promise.resolve([])
      return all<WholePartRow>(
        db
          .prepare(
            `SELECT l.id AS line_id, l.invoice_id, l.billing_plan_id, COALESCE(l.total_amount, 0) AS amount, i.invoice_number, i.invoice_date, i.status, i.created_at AS invoice_created_at
               FROM invoice_line_item l JOIN invoice i ON i.id = l.invoice_id
              WHERE l.billing_plan_id IN (SELECT value FROM json_each(?1)) AND l.time_entry_id IS NULL AND COALESCE(l.display_on_invoice, 1) <> 0 AND i.status NOT IN ('void', 'voided')
              ORDER BY i.invoice_date, i.created_at, i.id`,
          )
          .bind(ids(planIds)),
      )
    },
    async clientAddressState(clientId) {
      // The client's person or business addresses: billing first, then the primary, then any (office state, migration 118).
      const row = await db
        .prepare(
          `SELECT UPPER(TRIM(a.state)) AS state FROM (
             SELECT ia.address_id, ia.use_context, ia.is_primary FROM individual_address ia JOIN client c ON c.individual_id = ia.individual_id WHERE c.id = ?1
             UNION ALL
             SELECT ea.address_id, ea.use_context, ea.is_primary FROM entity_address ea JOIN client c ON c.entity_id = ea.entity_id WHERE c.id = ?1
           ) links JOIN address a ON a.id = links.address_id
           WHERE COALESCE(TRIM(a.state), '') <> ''
           ORDER BY CASE WHEN links.use_context = 'billing' THEN 0 WHEN links.is_primary = 1 THEN 1 ELSE 2 END
           LIMIT 1`,
        )
        .bind(clientId)
        .first<{ state: string | null }>()
      return row?.state || null
    },
    insertPlan(r) {
      return db
        .prepare(
          `INSERT INTO billing_plan (id, client_id, matter_id, title, notes, created_by_user_id, created_at, updated_at, updated_by_user_id, allotment)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7, ?6, ?8)`,
        )
        .bind(r.id, r.clientId, r.matterId, r.title, r.notes, r.userId, r.now, r.allotment)
    },
    updatePlan(id, v) {
      return db
        .prepare('UPDATE billing_plan SET matter_id = ?2, title = ?3, notes = ?4, updated_by_user_id = ?5, updated_at = ?6, allotment = ?7 WHERE id = ?1')
        .bind(id, v.matterId, v.title, v.notes, v.userId, v.now, v.allotment)
    },
    releasePlanFromInvoiceLines(planId) {
      return db.prepare('UPDATE invoice_line_item SET billing_plan_id = NULL WHERE billing_plan_id = ?1').bind(planId)
    },
    deletePlan(id) {
      return db.prepare('DELETE FROM billing_plan WHERE id = ?1').bind(id)
    },
    insertPlanLine(r) {
      return db
        .prepare('INSERT INTO billing_plan_line (id, billing_plan_id, time_entry_id, label, sort_order, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)')
        .bind(r.id, r.planId, r.timeEntryId, r.label, r.sortOrder, r.now)
    },
    updatePlanLine(id, v) {
      return db.prepare('UPDATE billing_plan_line SET label = ?2, sort_order = ?3, updated_at = ?4 WHERE id = ?1').bind(id, v.label, v.sortOrder, v.now)
    },
    deletePlanLines(lineIds) {
      return db.prepare('DELETE FROM billing_plan_line WHERE id IN (SELECT value FROM json_each(?1))').bind(ids(lineIds))
    },
    insertLedgerEntry(r) {
      return db
        .prepare(
          `INSERT INTO ledger_entry (id, invoice_id, matter_id, client_id, payment_id, ledger_bucket, entry_type, entry_direction, payment_type_lookup_id, amount, amount_ex_tax,
             tax_amount, amount_inc_tax, entry_date, reference_number, memo, created_by_user_id, created_at, source_system, source_record_id)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 0, ?10, ?12, ?13, ?14, ?15, ?16, ?17, ?18)`,
        )
        .bind(
          r.id,
          r.invoiceId,
          r.matterId,
          r.clientId,
          r.paymentId,
          r.bucket,
          r.entryType,
          r.direction,
          r.paymentTypeLookupId,
          r.amount,
          r.amountExTax,
          r.entryDate,
          r.referenceNumber,
          r.memo,
          r.createdByUserId,
          r.now,
          r.sourceSystem ?? null,
          r.sourceRecordId ?? null,
        )
    },
    setLedgerAmount(id, amount) {
      // ledger_entry has no updated_at column.
      return db.prepare('UPDATE ledger_entry SET amount = ?2, amount_inc_tax = ?2 WHERE id = ?1').bind(id, amount)
    },
    voidLedgerEntries(entryIds, userId, reason, now) {
      return db
        .prepare('UPDATE ledger_entry SET voided_at = ?2, voided_by_user_id = ?3, void_reason = ?4 WHERE id IN (SELECT value FROM json_each(?1)) AND voided_at IS NULL')
        .bind(ids(entryIds), now, userId, reason)
    },
    detachLedgerEntry(id, memo) {
      return db.prepare('UPDATE ledger_entry SET invoice_id = NULL, memo = ?2 WHERE id = ?1').bind(id, memo)
    },
    updateManualLedgerEntry(id, v) {
      return db
        .prepare('UPDATE ledger_entry SET matter_id = ?2, entry_date = ?3, memo = ?4, amount = ?5 WHERE id = ?1 AND invoice_id IS NULL AND payment_id IS NULL')
        .bind(id, v.matterId, v.entryDate, v.memo, v.amount)
    },
    insertPayment(r) {
      return db
        .prepare(
          `INSERT INTO payment (id, payment_number, matter_id, client_id, received_date, amount, unapplied_amount, payment_type_lookup_id, reference_number, memo,
             source_system, source_record_id, payer_name, created_by_user_id, received_by_user_id, created_at, updated_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?13, ?14, ?15, ?11, ?11, ?12, ?12)`,
        )
        .bind(r.id, r.paymentNumber, r.matterId, r.clientId, r.receivedDate, r.amount, r.unappliedAmount, r.paymentTypeLookupId, r.referenceNumber, r.memo, r.userId, r.now, r.sourceSystem ?? null, r.sourceRecordId ?? null, r.payerName ?? null)
    },
    insertPaymentApplication(id, v) {
      return db
        .prepare(
          `INSERT INTO payment_application (id, payment_id, invoice_id, matter_id, amount, applied_date, notes, created_by_user_id, created_at, updated_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9)`,
        )
        .bind(id, v.paymentId, v.invoiceId, v.matterId, v.amount, v.appliedDate, v.notes, v.userId, v.now)
    },
    markApplicationsVoided(applicationIds, note, now) {
      return noteApplications(applicationIds, note, now)
    },
    noteApplications(applicationIds, note, now) {
      return noteApplications(applicationIds, note, now)
    },
    setPaymentUnapplied(id, unappliedAmount, now) {
      return db.prepare('UPDATE payment SET unapplied_amount = ?2, updated_at = ?3 WHERE id = ?1 AND voided_at IS NULL').bind(id, unappliedAmount, now)
    },
    voidPayment(id, userId, reason, now, refund) {
      if (!refund) return db.prepare('UPDATE payment SET voided_at = ?2, voided_by_user_id = ?3, void_reason = ?4, updated_at = ?2 WHERE id = ?1 AND voided_at IS NULL').bind(id, now, userId, reason)
      return db
        .prepare(
          `UPDATE payment SET voided_at = ?2, voided_by_user_id = ?3, void_reason = ?4, updated_at = ?2, refund_provider_id = ?5, refund_status = ?6, refund_amount = ?7,
             refund_reference = ?8, refund_reference_type = ?9, refund_reference_status = ?10, refunded_at = ?2
            WHERE id = ?1 AND voided_at IS NULL`,
        )
        .bind(id, now, userId, reason, refund.refundId, refund.status, refund.amount, refund.reference, refund.referenceType, refund.referenceStatus)
    },
    setPaymentRefund(id, refund, now) {
      return db
        .prepare(
          `UPDATE payment SET refund_provider_id = ?2, refund_status = ?3, refund_amount = ?4, refund_reference = ?5, refund_reference_type = ?6, refund_reference_status = ?7,
             updated_at = ?8 WHERE id = ?1`,
        )
        .bind(id, refund.refundId, refund.status, refund.amount, refund.reference, refund.referenceType, refund.referenceStatus, now)
    },
    async applyUnapplied(plan) {
      const gate = plan.gateAuditId
      const rowsRead = JSON.stringify(plan.drawnRows.map((row) => ({ id: row.id, amount: row.readAmountCents })))
      const invoicesRead = JSON.stringify(plan.allocations.map((item) => ({ id: item.invoiceId, status: item.readStatus, paid: item.readPaidCents, balance: item.readBalanceCents })))
      const statements: D1PreparedStatement[] = [
        // The guard: the payment's own audit row, only while nothing changed since the read.
        guardedAudit(
          db,
          gate,
          plan.audit,
          plan.now,
          `EXISTS (SELECT 1 FROM payment WHERE id = ? AND client_id = ? AND voided_at IS NULL AND CAST(ROUND(unapplied_amount * 100) AS INTEGER) = ?)
           AND NOT EXISTS (
             SELECT 1 FROM json_each(?) AS e LEFT JOIN ledger_entry AS l ON l.id = json_extract(e.value, '$.id')
             WHERE l.id IS NULL OR l.voided_at IS NOT NULL OR l.invoice_id IS NOT NULL OR l.payment_id IS NOT ?
               OR CAST(ROUND(l.amount * 100) AS INTEGER) <> json_extract(e.value, '$.amount'))
           AND NOT EXISTS (
             SELECT 1 FROM json_each(?) AS e LEFT JOIN invoice AS i ON i.id = json_extract(e.value, '$.id')
             WHERE i.id IS NULL OR i.status <> json_extract(e.value, '$.status')
               OR CAST(ROUND(i.amount_paid * 100) AS INTEGER) <> json_extract(e.value, '$.paid')
               OR CAST(ROUND(i.balance_due * 100) AS INTEGER) <> json_extract(e.value, '$.balance'))`,
          [plan.paymentId, plan.clientId, plan.readUnappliedCents, rowsRead, plan.paymentId, invoicesRead],
        ),
        db.prepare(`UPDATE payment SET unapplied_amount = ?2, updated_at = ?3 WHERE id = ?1 AND ${APPLY_GATE.replace('?', '?4')}`).bind(plan.paymentId, plan.unappliedAfter, plan.now, gate),
        db
          .prepare(
            `UPDATE ledger_entry SET voided_at = ?2, voided_by_user_id = ?3, void_reason = ?4
              WHERE id IN (SELECT json_extract(value, '$.id') FROM json_each(?1)) AND voided_at IS NULL AND ${APPLY_GATE.replace('?', '?5')}`,
          )
          .bind(rowsRead, plan.now, plan.userId, plan.voidReason, gate),
      ]
      if (plan.remainder) statements.push(gatedLedgerInsert(plan.remainder, gate))
      for (const item of plan.allocations) {
        statements.push(
          gatedLedgerInsert(item.ledger, gate),
          db
            .prepare(`UPDATE invoice SET amount_paid = ?2, discount_amount = ?3, total_amount = ?4, balance_due = ?5, status = ?6, paid_at = ?7, updated_at = ?8 WHERE id = ?1 AND ${APPLY_GATE.replace('?', '?9')}`)
            .bind(item.invoiceId, item.amountPaid, item.discount, item.total, item.balance, item.status, item.paidAt, plan.now, gate),
          db
            .prepare(
              `INSERT INTO payment_application (id, payment_id, invoice_id, matter_id, ledger_entry_id, amount, applied_date, notes, created_by_user_id, created_at, updated_at)
               SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${APPLY_GATE}`,
            )
            .bind(item.applicationId, plan.paymentId, item.invoiceId, item.matterId, item.ledger.id, item.amount, item.appliedDate, item.applicationNote, plan.userId, plan.now, plan.now, gate),
          guardedAudit(db, crypto.randomUUID(), item.audit, plan.now, APPLY_GATE, [gate]),
        )
      }
      const results = await db.batch(statements)
      return Number(results[0]?.meta?.changes ?? 0) === 1
    },
    insertTrustRequest(id, v) {
      return db
        .prepare(
          `INSERT INTO trust_request (id, matter_id, client_id, request_number, requested_amount, request_date, due_date, status, memo, created_by_user_id, created_at, updated_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL, 'draft', ?7, ?8, ?9, ?9)`,
        )
        .bind(id, v.matterId, v.clientId, v.requestNumber, v.amount, v.requestDate, v.memo, v.userId, v.now)
    },
    updateTrustRequest(id, v) {
      return db.prepare('UPDATE trust_request SET requested_amount = ?2, request_date = ?3, memo = ?4, updated_at = ?5 WHERE id = ?1').bind(id, v.amount, v.requestDate, v.memo, v.now)
    },
  }
}

export function billingQueriesFor(env: { krhomebase?: D1Database } | undefined): BillingQueries | null {
  return env?.krhomebase ? createBillingQueries(env.krhomebase) : null
}
