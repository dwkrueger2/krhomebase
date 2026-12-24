// file: packages/contracts/src/billing.ts
/**
 * Billing (plan stages 2 to 4): one client's billing record, and the writes Billing's tabs make. Ported from the
 * old `kr-api-v1/billing` GET, POST, PATCH and DELETE (one address and a `resource` field for every write).
 *
 * Changes from the old API:
 *  - One route per action (plan difference 1). Every route sits under `/v1/billing/clients/{clientId}`, so the
 *    client is part of the address and the server checks that each record belongs to it.
 *  - Every write is one database batch with its audit rows (plan section 7); the old route made one crud Worker
 *    call per row, and a failure half-way left half a save.
 *  - Request bodies are checked against these shapes; unknown keys are refused. The old route also accepted
 *    snake_case duplicates (`matter_id`); the browser never sent them, so they are gone.
 *  - Not here yet: card payments, refunds and pay links (stage 6), and invoice and statement email and print
 *    (stage 5). A credit-card or ACH payment is refused until stage 6, as the old route refused one without a
 *    Stripe payment.
 *  - Billing part 7e (Nov 16, 2026, `docs/API/Billing_Audit.md` 6.4): card payments and refunds are back. A credit-card
 *    payment carries the Stripe PaymentIntent it was charged with (`stripePaymentIntentId`, `stripeEnvironment`); the
 *    API re-reads it from Stripe before writing anything. A payment void may refund the card (`refund`), and a voided
 *    payment's refund can be read again from Stripe (`POST .../refresh-refund`, the old PATCH action `refreshRefund`).
 *    ACH stays closed, as it was: an ACH payment is refused (`VALIDATION_STRIPE_ACH_NOT_IMPLEMENTED` with an intent,
 *    `VALIDATION_STRIPE_PAYMENT_INTENT_REQUIRED` without). The card routes are in `cardPayments.ts`.
 *  - Billing part 7f (Nov 16, 2026, `docs/API/Billing_Audit.md` section 5): the invoice body takes `taxAmount` and
 *    `notes` again (item 1), and every register row also carries `matterBalance`, the running balance of its own
 *    matter (item 4), so the Overview's Ending balance is the chosen matter's balance.
 *  - Tax line (the requester, Nov 16, 2026): an invoice on the record also carries its saved `taxAmount` (optional, so
 *    a reply without it still parses), which the invoice editor and the printed and emailed invoice show.
 *  - Bill to (the requester, Dec 2, 2026): an invoice and a matter may name a payer who is not the client (billTo.ts), and
 *    a payment may name who paid (payerName). All optional; left out means the client.
 *  - Billing plans (the requester, Dec 4, 2026; billingPlans.ts): the record may carry `billingPlans`, a time entry its
 *    `plan`, and an invoice its `planParts` (part of a flat fee billed). An invoice body may send `planParts`. All
 *    optional: an older reply still parses, and an invoice without plan parts works as before. A plan entry is never in
 *    an invoice's `entryIds`; its part is in `planParts`.
 *  - Plan invoices and the office state (repository patch 118, migration 118; the requester, Dec 4, 2026): an invoice may
 *    bill a plan as a whole (`planAmounts`), and carries the office it prints with (`officeId`, its own choice, and
 *    `letterheadOfficeId`, the one in use). The record's client carries its chosen office and the one in use. All
 *    optional, as above.
 *
 * Dates go out as `MM/DD/YYYY` (as the old projection did) and come in as `MM/DD/YYYY` or `YYYY-MM-DD`.
 */

import { z } from 'zod'
import { BillingRateClass } from './billingRates.ts'
import { BillTo } from './billTo.ts'
import { INCLUDED_WORK_OMITTED_MAX, IncludedWorkView, MOVE_UNDER_FEE_MAX } from './includedWork.ts'
import { BillingInvoicePlanAmount, BillingInvoicePlanPart, BillingPlan, BillingTimeEntryPlan, InvoicePlanAmount, InvoicePlanPart } from './billingPlans.ts'

const text = (max: number) => z.string().trim().max(max)
const id = z.string().trim().min(1).max(120)
const money = z.number().finite()
/** `MM/DD/YYYY` or `YYYY-MM-DD`. */
const dateText = z
  .string()
  .trim()
  .regex(/^(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})$/, 'Use MM/DD/YYYY or YYYY-MM-DD.')

export const BillingStatus = z.enum(['Delay Bill', 'Bill Next Invoice', 'Billed', 'Not Billable'])
export type BillingStatus = z.infer<typeof BillingStatus>
// API patch 144 (the requester, Dec 22, 2026): Expense Recovery, a cost the client repays (quantity x unit cost).
export const BillingEntryKind = z.enum(['Time', 'Flat Fee Service', 'Expense Recovery'])
export type BillingEntryKind = z.infer<typeof BillingEntryKind>
/**
 * Why a Time entry bills 0.00 while it keeps its real hours and standard rate (API patch 150; the requester, Dec 23,
 * 2026): `No Charge` is a courtesy on a paying matter; `Pro Bono` behaves the same and is stored apart, so those hours
 * can be totaled on their own. Not a kind and not an activity category: the category still says what the work was.
 * Flat Fee Work (`includedIn`) is something else: it needs a flat fee and never goes on an invoice by itself.
 */
export const NoChargeReason = z.enum(['No Charge', 'Pro Bono'])
export type NoChargeReason = z.infer<typeof NoChargeReason>
export const BillingInvoiceStatus = z.enum(['Paid', 'Unpaid', 'Partially paid', 'Void'])
export type BillingInvoiceStatus = z.infer<typeof BillingInvoiceStatus>
/** Payment types. Credit card needs a Stripe PaymentIntent (part 7e); ACH is listed but not posted yet. */
export const BillingPaymentType = z.enum(['Credit card', 'ACH', 'Check', 'Cash', 'Wire'])
export type BillingPaymentType = z.infer<typeof BillingPaymentType>

// ----------------------------------------------------------------------------------------------------------
// The record (GET)

export const BillingTimeEntry = z.object({
  id: z.string(),
  matterId: z.string(),
  date: z.string(),
  matterNumber: z.string(),
  description: z.string(),
  activityCategory: z.string(),
  kind: BillingEntryKind,
  hours: z.number(),
  rate: z.number(),
  amount: z.number(),
  billingStatus: BillingStatus,
  staffId: z.string(),
  /** `CODE - Name`. */
  staff: z.string(),
  /** The bare staff code (initials), for printed documents; null when the person has none. */
  staffCode: z.string().nullable(),
  internalTimeTracked: z.boolean(),
  invoiceId: z.string().nullable(),
  /** Public seven-character Billing Code ID; null on a row that never got one. */
  bcid: z.string().nullable(),
  /** Billing plans (Dec 4, 2026). */
  plan: BillingTimeEntryPlan.nullable()
    .optional()
    .describe('The billing plan this flat fee is on, with what is billed and left; null or left out when it is on none. A plan entry goes on invoices only as a plan part.'),
  wsid: z
    .string()
    .nullable()
    .optional()
    .describe('The WorkStream entry this time entry was made from (its WSID; docs/21 stage B, API patch 131); null or left out when it was made in Billing.'),
  /** Flat Fee Work (docs/26 stage A1, migration 169). */
  includedIn: z
    .string()
    .nullable()
    .optional()
    .describe('Flat Fee Work, or an Expense Recovery included in a fee (docs/26 stage A5): the flat-fee entry (its id) whose fee includes it. Such an entry is always 0.00, keeps its hours and rate (an expense: its quantity and unit cost) as its value, and is never on an invoice; its billing status is its fee\'s. Null or left out: an ordinary entry.'),
  includedHours: z
    .number()
    .optional()
    .describe('On a flat-fee entry: the hours of the Flat Fee Work included in it. Left out on other entries and by an older API.'),
  includedValue: z
    .number()
    .optional()
    .describe('On a flat-fee entry: the value of its Flat Fee Work (hours times the rate saved on each), never billed. Left out on other entries and by an older API.'),
  /** Docs/26 stage A5: expenses included in a flat fee. */
  includedExpenses: z
    .number()
    .optional()
    .describe('On a flat-fee entry: the cost of the Expense Recovery entries included in it (quantity times unit cost on each), never billed; their quantity is not counted in includedHours. Left out when it has none and by an older API.'),
  /** API patch 150: No Charge and Pro Bono time. */
  noChargeReason: NoChargeReason.nullable()
    .optional()
    .describe('Why this Time entry bills nothing: "No Charge" (a courtesy) or "Pro Bono". Its amount is always 0.00; its hours and rate are real and are kept, so never work out an amount from hours times rate. Unlike Flat Fee Work it may be on an invoice. Null or left out: an ordinary entry, or Flat Fee Work (includedIn).'),
})
export type BillingTimeEntry = z.infer<typeof BillingTimeEntry>

export const BillingInvoice = z.object({
  id: z.string(),
  matterId: z.string(),
  matterNumber: z.string(),
  invoiceNumber: z.string(),
  dateInvoiced: z.string(),
  dueDate: z.string(),
  clientLabel: z.string(),
  amountDue: z.number(),
  /** Zero or negative. */
  writeOff: z.number(),
  /** Tax line (the requester, Nov 16, 2026): the invoice's saved tax, so the editor and the documents can show it. */
  taxAmount: z
    .number()
    .optional()
    .describe('Tax added to the invoice total (zero or more). Left out by an older API: read as 0.'),
  ivid: z.string().nullable(),
  locked: z.boolean(),
  lockedReason: z.string().optional(),
  status: BillingInvoiceStatus,
  entryIds: z.array(z.string()),
  /** Bill to (Dec 2, 2026): the payer this bill is titled to; null or left out, the client. */
  billTo: BillTo.nullable()
    .optional()
    .describe('Who the bill is titled to and who pays it, when that is not the client. Null or left out: the client.'),
  /** Billing plans (Dec 4, 2026). */
  planParts: z
    .array(BillingInvoicePlanPart)
    .optional()
    .describe('The parts of billing plan lines this invoice bills (part of a flat fee), with what was billed before and what is left. Left out or empty: none.'),
  /** Plan invoices (migration 118). */
  planAmounts: z
    .array(BillingInvoicePlanAmount)
    .optional()
    .describe('The amounts this invoice bills toward billing plans as a whole (toward no one phase). Left out or empty: none.'),
  /** Office state (migration 118, the requester, Dec 4, 2026: "Preferred Invoice State"). */
  officeId: z
    .string()
    .nullable()
    .optional()
    .describe("The firm office chosen for this invoice (a firm profile location id). Null or left out: the client's office."),
  letterheadOfficeId: z
    .string()
    .nullable()
    .optional()
    .describe("The office the invoice prints and is emailed with: its own, else the client's, else the office in the client's address state. Null: the primary office."),
  /** Flat Fee Work on invoices (docs/26 stage A2, migration 170). */
  includedWorkView: IncludedWorkView.nullable()
    .optional()
    .describe("This invoice's own choice of what the client sees of Flat Fee Work. Null or left out: the matter's choice."),
  /** Work left off one invoice (docs/26 stage A7, migration 174). */
  includedWorkOmitted: z
    .array(z.string())
    .optional()
    .describe("Ids of the Flat Fee Work (and covered expenses) under this invoice's fees that its printed and emailed copies leave out. Left out or empty: none."),
})
export type BillingInvoice = z.infer<typeof BillingInvoice>

export const BillingLedgerEntry = z.object({
  id: z.string(),
  invoiceId: z.string().nullable().optional(),
  paymentId: z.string().nullable().optional(),
  date: z.string(),
  reference: z.string(),
  description: z.string(),
  charges: z.number().optional(),
  payments: z.number().optional(),
  writeOff: z.number().optional(),
  balance: z.number(),
  /** Billing part 7f (audit 5, item 4): the running balance of this row's matter alone. */
  matterBalance: z
    .number()
    .optional()
    .describe('The running balance of this row\'s matter only (rows of other matters left out). `balance` runs across the whole client; the Overview shows this one when a single matter is chosen. Voided rows carry the balance before them.'),
  matterNumber: z.string().optional(),
  matterId: z.string().optional(),
  editable: z.boolean().optional(),
  voided: z.boolean().optional(),
  voidedAt: z.string().nullable().optional(),
  voidReason: z.string().nullable().optional(),
})
export type BillingLedgerEntry = z.infer<typeof BillingLedgerEntry>

export const BillingPaymentRefund = z.object({
  id: z.string(),
  status: z.string().nullable(),
  amount: z.number().nullable(),
  reference: z.string().nullable(),
  referenceType: z.string().nullable(),
  referenceStatus: z.string().nullable(),
  refundedAt: z.string().nullable(),
})
export type BillingPaymentRefund = z.infer<typeof BillingPaymentRefund>

export const BillingPayment = z.object({
  id: z.string(),
  paymentNumber: z.string(),
  invoiceId: z.string().nullable(),
  invoiceNumber: z.string().nullable(),
  invoiceIvid: z.string().nullable(),
  matterId: z.string(),
  matterNumber: z.string(),
  receivedDate: z.string(),
  amount: z.number(),
  paymentType: z.string(),
  referenceNumber: z.string(),
  memo: z.string(),
  writeOff: z.number(),
  /** `stripe_sandbox` or `stripe_live` for a card payment taken through Stripe; null otherwise. */
  sourceSystem: z.string().nullable(),
  voided: z.boolean(),
  voidedAt: z.string().nullable(),
  voidReason: z.string().nullable(),
  refund: BillingPaymentRefund.nullable(),
  /** Decision C2: money of this payment not yet applied to an invoice. */
  unappliedAmount: z
    .number()
    .optional()
    .describe('Money of this payment not applied to any invoice yet (0 for a voided payment). It can be applied to open invoices later (`POST .../payments/{paymentId}/apply`). Left out by older callers; read as 0.'),
  /** Bill to (Dec 2, 2026): who paid, when that is not the client. */
  payerName: z.string().nullable().optional().describe('Who paid, when that is not the client (the receipt\'s "Received from"). Null or left out: the client.'),
})
export type BillingPayment = z.infer<typeof BillingPayment>

export const BillingTrustEntry = z.object({
  id: z.string(),
  date: z.string(),
  reference: z.string(),
  description: z.string(),
  fundsReceived: z.number(),
  fundsDispersed: z.number(),
  balance: z.number(),
  matterNumber: z.string(),
  matterId: z.string(),
  trustRequestNumber: z.string().optional(),
})
export type BillingTrustEntry = z.infer<typeof BillingTrustEntry>

export const BillingAccountTotals = z.object({
  openInvoiceBalance: z.number(),
  openInvoiceCount: z.number(),
  receivableDebits: z.number(),
  receivableCredits: z.number(),
  trustCredits: z.number(),
  trustDebits: z.number(),
  trustBalance: z.number(),
  unappliedPayments: z.number(),
})
export type BillingAccountTotals = z.infer<typeof BillingAccountTotals>

export const BillingRecord = z.object({
  client: z.object({
    id: z.string(),
    clientNumber: z.string(),
    displayName: z.string(),
    /** Office state (migration 118). */
    officeId: z.string().nullable().optional().describe("The firm office chosen for the client's documents (a firm profile location id); null, none chosen."),
    defaultOfficeId: z
      .string()
      .nullable()
      .optional()
      .describe("The office the client's documents carry: the chosen one, else the office in the client's address state. Null: the primary office."),
    addressState: z.string().nullable().optional().describe("The two-letter state of the client's billing (or main) address, when it has one."),
    isPractice: z.boolean().optional().describe('A practice account (migration 155; docs/19): emails only to staff, Stripe sandbox only, P-numbered invoices, left out of firm figures. Left out by an older API.'),
    practiceOwnerUserId: z.string().nullable().optional().describe('The staff member a practice account belongs to, or null.'),
  }),
  matters: z.array(
    z.object({
      id: z.string(),
      matterNumber: z.string(),
      title: z.string(),
      billTo: BillTo.nullable().optional().describe('The matter\'s usual payer, when that is not the client; a new invoice on the matter starts with it.'),
      includedWorkView: IncludedWorkView.optional().describe("What the matter's invoices show of Flat Fee Work (docs/26 stage A2). Left out by an older API: hidden."),
    })
  ),
  timeEntries: z.array(BillingTimeEntry),
  invoices: z.array(BillingInvoice),
  payments: z.array(BillingPayment),
  ledgerEntries: z.array(BillingLedgerEntry),
  trustEntries: z.array(BillingTrustEntry),
  staffOptions: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      staffCode: z.string().nullable(),
      defaultRateClassId: z.string().nullable().optional().describe('The billing rate class that fills this person\'s new time entries (FB-0008).'),
    }),
  ),
  /** FB-0008: the firm's active billing rate classes, for the time entry's Rate class choice. */
  rateClasses: z.array(BillingRateClass).optional(),
  /** Office state (repository patch 118): the firm's offices a document may carry, for the office choices. */
  offices: z
    .array(
      z.object({
        id: z.string().describe('The firm profile location id.'),
        label: z.string().describe("What the screens call it: the letterhead badge, else the location's state, else its name."),
        state: z.string().describe('Its two-letter state ("" when not set).'),
        isPrimary: z.boolean().describe('The primary office: the one a document carries when nothing else applies.'),
      }),
    )
    .optional()
    .describe('The firm offices, in the firm profile order. Left out by an older API.'),
  /** Billing plans (Dec 4, 2026). */
  billingPlans: z.array(BillingPlan).optional().describe('The billing plans of the client (or of the chosen matter), newest first. Left out by an older API.'),
  accountTotals: BillingAccountTotals,
  /** What the signed-in person may do here (from the role, the same lists the routes use). */
  viewer: z.object({
    canWrite: z.boolean().describe('May add and change entries, invoices, payments and trust.'),
    canAdminister: z.boolean().describe('Super admin: may unlock, detach payments, void invoices and payments.'),
    userId: z.string().optional().describe('The signed-in person: a new time entry starts with them as its staff (FB-0008).'),
  }),
})
export type BillingRecord = z.infer<typeof BillingRecord>

export const BillingClientParams = z.object({ clientId: id.describe('The client account id.') })
export const BillingRecordQuery = z.object({
  matterId: id.optional().describe('Only this matter. Such a load is not cached by the browser.'),
})

// ----------------------------------------------------------------------------------------------------------
// Writes

export const BillingWriteData = z.object({ id: z.string() })
export type BillingWriteData = z.infer<typeof BillingWriteData>

export const TimeEntryParams = BillingClientParams.extend({ entryId: id })
export const TimeEntryBody = z
  .object({
    matterId: id,
    date: dateText,
    description: text(4000),
    activityCategory: text(120).optional(),
    kind: BillingEntryKind,
    hours: money.min(0),
    rate: money.min(0),
    amount: money.min(0),
    billingStatus: BillingStatus,
    staffId: id.optional(),
    internalTimeTracked: z.boolean().optional(),
    wsid: z
      .string()
      .regex(/^[A-Z0-9]{7}$/)
      .nullable()
      .optional()
      .describe("The WorkStream entry (WSID) this time entry is made from, the same client's (docs/21 stage B, API patch 131). Left out: a new entry has none and a change keeps the link; null: the link is removed."),
    includedIn: id
      .nullable()
      .optional()
      .describe("Flat Fee Work (docs/26 stage A1): the flat-fee entry, of the same matter, whose fee includes this time, or (stage A5) this Expense Recovery. Needs kind Time or Expense Recovery and hours (a quantity) above 0; the amount is stored as 0.00 (any other is refused) and the rate is kept as the work's value. Left out: a new entry is ordinary and a change keeps what it was; null: the entry becomes ordinary again. Outside tools send includedInRef instead (stage A4)."),
    noChargeReason: NoChargeReason.nullable()
      .optional()
      .describe('Time that bills nothing (API patch 150): "No Charge" (a courtesy on a paying matter) or "Pro Bono". Needs kind Time, hours above 0 and no flat fee (includedIn); the amount is stored as 0.00 (any other is refused), the hours and the rate are kept, and a rate of 0 takes the staff member\'s standard rate. It may go on an invoice, at 0.00. Left out: a new entry is ordinary and a change keeps the reason while the entry stays Time under no fee; null: the entry becomes ordinary again.'),
  })
  .strict()
export type TimeEntryBody = z.infer<typeof TimeEntryBody>

/**
 * Move under a fee (docs/26 stage A3; the requester, Dec 21, 2026): entries recorded the interim way (Time at rate 0,
 * Not Billable, "[Flat fee: ...]" in the words) become Flat Fee Work under one flat fee of the same matter.
 */
export const MoveUnderFeeBody = z
  .object({
    feeId: id.describe('The flat-fee entry (its id) the work goes under.'),
    entryIds: z
      .array(id)
      .min(1)
      .max(MOVE_UNDER_FEE_MAX)
      .describe(`The Time entries to move, at most ${MOVE_UNDER_FEE_MAX}. Each must be of the fee's matter, have hours, be on no invoice and no billing plan, and not be billed. Flat Fee Work under another fee of the matter moves too.`),
  })
  .strict()
export type MoveUnderFeeBody = z.infer<typeof MoveUnderFeeBody>

export const MoveUnderFeeData = z.object({
  feeId: z.string().describe('The fee the work is now under.'),
  moved: z.number().int().describe('How many entries were moved.'),
  rateFilled: z.number().int().describe("How many of them had no rate and were given their staff member's standard rate as the value of the work."),
})
export type MoveUnderFeeData = z.infer<typeof MoveUnderFeeData>

/**
 * Remove from a flat fee (Reclassify Selected; the requester, Dec 23, 2026): Flat Fee Work becomes ordinary Time, No
 * Charge or Pro Bono again. The billing status is always sent: as Time the saved rate makes the work billable, so the
 * person chooses.
 */
export const RemoveFromFeeAs = z.enum(['Time', ...NoChargeReason.options])
export type RemoveFromFeeAs = z.infer<typeof RemoveFromFeeAs>
export const RemoveFromFeeBody = z
  .object({
    entryIds: z.array(id).min(1).max(MOVE_UNDER_FEE_MAX).describe(`The Flat Fee Work entries to take out of their fee, at most ${MOVE_UNDER_FEE_MAX}; their fees and matters may differ.`),
    as: RemoveFromFeeAs.describe('What each entry becomes: "Time" (its hours x its saved rate), or "No Charge" or "Pro Bono" (0.00).'),
    billingStatus: BillingStatus.exclude(['Billed']).describe('The billing status each entry gets.'),
  })
  .strict()
export type RemoveFromFeeBody = z.infer<typeof RemoveFromFeeBody>

export const RemoveFromFeeData = z.object({
  removed: z.number().int().describe('How many entries were taken out of their fee.'),
  amount: z.number().describe('The sum of their amounts now: 0 for No Charge and Pro Bono.'),
  rateFilled: z.number().int().describe("How many No Charge or Pro Bono entries had no rate and were given their staff member's standard rate as the value of the work."),
})
export type RemoveFromFeeData = z.infer<typeof RemoveFromFeeData>

/**
 * The WIP view (docs/21 stage B; the requester, Dec 9, 2026: "if it repeats the same client account lets just
 * summarize a row ... 'DWK1 Created 10 billings for client 090 totaling X hrs and $Y'"): the billing entries made,
 * one row per person, client and day (Central Time), newest first.
 */
export const BILLING_WIP_DAYS_MAX = 365
export const BillingWipQuery = z.object({
  clientId: id.optional().describe("Only this client's entries (a client's WorkStream). Left out: every client."),
  days: z.coerce.number().int().min(1).max(BILLING_WIP_DAYS_MAX).optional().describe('How many days back, by when the entry was made (default 30).'),
})
export type BillingWipQuery = z.infer<typeof BillingWipQuery>
export const BillingWipGroup = z.object({
  day: z.string().describe('The day the entries were made (YYYY-MM-DD, Central Time).'),
  staffId: z.string().describe('The staff member the entries are for.'),
  staffCode: z.string().nullable().describe("The staff member's code (initials), when set."),
  staffName: z.string().describe("The staff member's name."),
  clientId: z.string().describe('The client account.'),
  clientNumber: z.string().describe('Its client number.'),
  clientName: z.string().describe('Its name.'),
  count: z.number().int().min(1).describe('How many entries.'),
  hours: z.number().describe('Their hours together.'),
  amount: z.number().describe('Their amount together, in dollars.'),
  linked: z.number().int().min(0).describe('How many were made from a WorkStream entry.'),
  lastAt: z.string().describe('When the last of them was made (ISO time).'),
})
export type BillingWipGroup = z.infer<typeof BillingWipGroup>
export const BillingWipData = z.object({
  groups: z.array(BillingWipGroup).describe('Newest first.'),
  days: z.number().int().describe('The days covered.'),
  truncated: z.boolean().describe('True when more entries were made than were read (the oldest are left out).'),
})
export type BillingWipData = z.infer<typeof BillingWipData>

export const InvoiceParams = BillingClientParams.extend({ invoiceId: id })
export const InvoiceBody = z
  .object({
    matterId: id,
    /** Left out on create: the next number (firm-wide highest plus one). */
    invoiceNumber: text(40).optional(),
    invoiceDate: dateText,
    dueDate: dateText.optional(),
    /** Zero or negative: the write-off shown on the invoice. */
    writeOff: money.max(0),
    entryIds: z.array(id).max(500),
    /** Billing plans (Dec 4, 2026). */
    planParts: z
      .array(InvoicePlanPart)
      .max(50)
      .optional()
      .describe('Parts of billing plan lines to bill on this invoice, one per line. Left out on a save: the saved parts stay; empty removes them.'),
    /** Plan invoices (migration 118). */
    planAmounts: z
      .array(InvoicePlanAmount)
      .max(20)
      .optional()
      .describe('Amounts to bill toward billing plans as a whole, one per plan. Left out on a save: the saved amounts stay; empty removes them.'),
    /** Office state (migration 118). */
    officeId: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .nullable()
      .optional()
      .describe("The firm office the invoice carries (a firm profile location id). Null: the client's office. Left out: none on create, the saved one on a save."),
    /** Billing part 7f (audit 5, item 1): the old create and save took these two again. */
    taxAmount: money
      .min(0)
      .optional()
      .describe('Tax added to the invoice total (zero or more). Left out: 0 on create, the saved tax on a save.'),
    notes: text(4000)
      .optional()
      .describe('Notes kept with the invoice (not printed). Left out: none on create, the saved notes on a save; an empty text clears them.'),
    /** Bill to (Dec 2, 2026). */
    billTo: BillTo.nullable()
      .optional()
      .describe("Who the bill is titled to. Null: the client. Left out: the matter's usual payer on create, the saved one on a save. Changing it on a save closes the bill's open payment links."),
    /** Flat Fee Work on invoices (docs/26 stage A2, migration 170). */
    includedWorkView: IncludedWorkView.nullable()
      .optional()
      .describe("What the client sees of Flat Fee Work on this invoice. Null: the matter's choice. Left out: the matter's on create, the saved one on a save."),
    /** Work left off one invoice (docs/26 stage A7, migration 174). */
    includedWorkOmitted: z
      .array(z.string().min(1).max(64))
      .max(INCLUDED_WORK_OMITTED_MAX)
      .optional()
      .describe("Ids of Flat Fee Work (or covered expenses) of the invoice's matter that this invoice leaves out of what it prints (Total hours and Work detail); the work itself does not change. Left out: none on create, the saved list on a save; empty: none."),
  })
  .strict()
export type InvoiceBody = z.infer<typeof InvoiceBody>
export const InvoiceCreateData = z.object({ id: z.string(), invoiceNumber: z.string() })
/** Office state (migration 118): the office a client's documents carry. */
export const BillingClientOfficeBody = z
  .object({
    officeId: z.string().trim().min(1).max(80).nullable().describe("A firm profile location id, or null to follow the client's address state."),
  })
  .strict()
export type BillingClientOfficeBody = z.infer<typeof BillingClientOfficeBody>
export type InvoiceCreateData = z.infer<typeof InvoiceCreateData>
export const InvoiceVoidBody = z.object({ reason: text(500).optional() }).strict()

export const PaymentParams = BillingClientParams.extend({ paymentId: id })
export const PaymentBody = z
  .object({
    /** Needed when the payment is not applied to an invoice. */
    matterId: id.optional(),
    /** The invoices this payment pays, at most 10. Empty: unapplied money on the matter. */
    invoiceAllocations: z.array(z.object({ invoiceId: id, amount: money.positive() }).strict()).max(10),
    amount: money.positive(),
    /** Positive: an approved write-off posted with the payment (one invoice only). */
    writeOff: money.min(0).optional(),
    receivedDate: dateText.describe(
      'The posting date (the day the payment is posted on). Check, Cash and Wire: the date chosen, never after today in the firm time zone (`VALIDATION_PAYMENT_DATE_FUTURE`). A card payment through Stripe is posted on the day Stripe took the money; this value is then ignored.',
    ),
    paymentType: BillingPaymentType,
    referenceNumber: text(120).optional(),
    memo: text(1000).optional(),
    paymentNumber: text(60).optional(),
    /** Bill to (Dec 2, 2026). */
    payerName: text(200)
      .optional()
      .describe('Who paid, when that is not the client (printed on the receipt as "Received from"). Left out or blank: the payer the invoice is titled to, else the client.'),
    /** Billing part 7e: the card payment's Stripe PaymentIntent (`pi_…`); re-read from Stripe before anything is written. */
    stripePaymentIntentId: z
      .string()
      .trim()
      .regex(/^pi_[A-Za-z0-9]{8,64}$/, 'A Stripe PaymentIntent id (pi_…).')
      .optional()
      .describe('Credit card only: the Stripe PaymentIntent the card was charged with. The API re-reads it from Stripe (succeeded, the same invoices and amounts, the same environment) before posting.'),
    stripeEnvironment: z
      .enum(['sandbox', 'live'])
      .optional()
      .describe('The Stripe environment the card was charged in, as the card-payment settings answered; the server decides (`GET .../card-payment`).'),
  })
  .strict()
export type PaymentBody = z.infer<typeof PaymentBody>
export const PaymentVoidBody = z
  .object({
    reason: text(500),
    /** Stripe card payments: refund the card in full first (part 7e). A failed refund stops the void. */
    refund: z.boolean().describe('A Stripe card payment: refund the card in full through Stripe before the void (a failed refund stops the void). Ignored for other payments.'),
  })
  .strict()
export const PaymentVoidData = z.object({
  id: z.string().describe('The payment.'),
  invoicesUpdated: z.number().int().describe('Invoices whose paid amount was reduced.'),
  refund: BillingPaymentRefund.nullable().describe('The Stripe refund made (or found) for a card payment; null when none.'),
})
export type PaymentVoidData = z.infer<typeof PaymentVoidData>
/** `POST .../payments/{paymentId}/refresh-refund` (super admin): the voided payment's refund as Stripe has it now. */
export const PaymentRefundRefreshData = z.object({
  id: z.string().describe('The payment.'),
  refund: BillingPaymentRefund.describe('The refund read again from Stripe: status, amount and the ARN when Stripe has one.'),
})
export type PaymentRefundRefreshData = z.infer<typeof PaymentRefundRefreshData>

/**
 * `POST .../payments/{paymentId}/apply` (decision C2, Nov 16, 2026): applies a payment's unapplied money to open invoices.
 * The register already counted the whole payment when it was received, so this only moves money from the payment's
 * unapplied part onto the invoices; the client's balance does not change.
 */
export const PaymentApplyBody = z
  .object({
    allocations: z
      .array(
        z
          .object({
            invoiceId: id.describe('An open invoice of this client (not void, with a balance due).'),
            amount: money.positive().describe("Dollars to apply to this invoice, rounded to whole cents; at most the invoice's balance due."),
          })
          .strict(),
      )
      .min(1)
      .max(10)
      .describe("The invoices to apply the money to, at most 10, each once. Together at most the payment's unapplied amount."),
  })
  .strict()
export type PaymentApplyBody = z.infer<typeof PaymentApplyBody>
export const PaymentApplyData = z.object({
  id: z.string().describe('The payment.'),
  applied: z.number().describe('Dollars applied by this call.'),
  unappliedAmount: z.number().describe("The payment's unapplied money left after this call."),
  invoicesUpdated: z.number().int().describe('Invoices whose paid amount and balance changed.'),
})
export type PaymentApplyData = z.infer<typeof PaymentApplyData>

export const TrustRequestParams = BillingClientParams.extend({ requestId: id })
export const TrustRequestBody = z
  .object({
    matterId: id,
    amount: money.min(0),
    date: dateText.optional(),
    note: text(1000).optional(),
    requestNumber: text(60).optional(),
  })
  .strict()
export type TrustRequestBody = z.infer<typeof TrustRequestBody>
export const TrustEntryBody = z
  .object({
    matterId: id,
    action: z.enum(['deposit', 'disbursement']),
    amount: money.positive(),
    date: dateText.optional(),
    requestNumber: text(60).optional(),
    note: text(1000).optional(),
  })
  .strict()
export type TrustEntryBody = z.infer<typeof TrustEntryBody>

export const LedgerEntryParams = BillingClientParams.extend({ entryId: id })
export const LedgerEntryBody = z
  .object({
    matterId: id,
    date: dateText,
    description: text(2000),
    amount: money.min(0),
  })
  .strict()
export type LedgerEntryBody = z.infer<typeof LedgerEntryBody>
