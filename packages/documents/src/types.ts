// file: packages/documents/src/types.ts
/**
 * Data contracts for printable billing documents (invoice Option 1 / Option 2
 * and the Statement of Account), modeled on the 2026-09 Template v1 PDFs.
 * These are presentation models: buildInvoiceReportData.ts maps production
 * Billing records into them and invoiceSampleData.ts supplies fixtures.
 *
 * Ported from the old `hb-components/KR-Billing/Invoicing/invoiceReportTypes.ts` (part 7a of
 * `docs/API/Billing_Audit.md`). The builders are now `invoiceData.ts`, `statementData.ts` and `receiptData.ts`, and
 * the fixtures `sampleData.ts`, in this package.
 *
 * Changed from the old file:
 *  - The letterhead types are `LetterheadProfile` and `LetterheadOffice` (old `FirmProfile` and `FirmOffice`), so they
 *    are not confused with the firm profile settings row (`FirmProfile` in `@krhomebase/contracts`), which they are now
 *    built from (`letterhead.ts`, decision B5).
 *  - `FirmState` was the fixed pair `'TX' | 'KS'`; an office is now any firm location, so `state` is its two-letter
 *    state and `officeId` names the location the letterhead leads with.
 *  - `InvoiceReportData.taxAmount` is new (the requester, Nov 16, 2026: a tax line, since some jurisdictions may
 *    require tax): the invoice's tax, printed as its own totals row when above zero and included in `totalAmount`.
 */

/** Visual template. Option 1 is the navy-banner layout; Option 2 is the centered lockup layout. */
export type InvoiceTemplateOption = 'option-1' | 'option-2'

/** One office line on the letterhead, e.g. "MCKINNEY, TX · 2530 Eldorado Pkwy … · 972.688.6760". */
export interface LetterheadOffice {
  cityState: string
  address: string
  phone: string
}

/** Letterhead details (built from the firm profile by `buildLetterhead`). */
export interface LetterheadProfile {
  /** The firm location the letterhead leads with (its badge, its checks address). */
  officeId: string
  /** Two-letter state of that office, e.g. "TX" (also `data-kr-firm-state` on the printed document). */
  state: string
  /** Badge text, e.g. "Texas". */
  stateName: string
  firmName: string
  legalName: string
  tagline: string
  /** Every office with an address; the leading office first. */
  offices: LetterheadOffice[]
  website: string
  /** Office that receives mailed checks, e.g. "McKinney, TX". */
  checksOffice: string
  /** Licensing sentence for the fine print. */
  licensedIn: string
}

/** Recipient block. */
export interface BillToParty {
  /** The heading printed over the payer: "Bill to" (left out) or "Guarantor" (contracts `billToHeading`, API patch 116). */
  heading?: string
  name: string
  addressLines: string[]
  email?: string
}

/** Kind of charge on an invoice line; costs and flat fees may have no staff member. */
export type InvoiceLineKind = 'Time' | 'Flat Fee' | 'Cost'

/**
 * Billing plans (the requester, Dec 4, 2026): one row of an invoice's progress table, one plan line (a piece of flat-fee
 * work billed in parts). Figures are as of this invoice: what was billed before it, what it bills, what is left after it.
 */
export interface InvoicePlanProgressRow {
  id: string
  /** The line label ("Phase I - Exhibit A"). */
  label: string
  /** The work's description. */
  description: string
  fee: number
  billedBefore: number
  thisInvoice: number
  remaining: number
}

/** A billing plan's progress as printed on an invoice that bills it: every line of the plan, and its totals. */
export interface InvoicePlanProgress {
  planId: string
  title: string
  rows: InvoicePlanProgressRow[]
  /** The fees of every line. */
  fee: number
  /** Billed up to and including this invoice. */
  billedToDate: number
  /** Left to bill after this invoice. */
  notYetBilled: number
}

/**
 * Plan invoices (repository patch 118; the requester, Dec 4, 2026): one phase of a billing plan as a plan invoice lists
 * it, with its fee and, when this invoice bills phases, what it bills of this one.
 */
export interface InvoicePlanPhase {
  id: string
  /** The phase label ("Phase I - Exhibit A"). */
  label: string
  description: string
  fee: number
  /** What this invoice bills of this phase; 0 when it bills the plan as a whole. */
  thisInvoice: number
  /** Flat Fee Work (docs/26 stage A2): the work included in this phase's fee, as the client is shown it. Left out: none shown. */
  includedWork?: InvoiceIncludedWork
}

/** One piece of Flat Fee Work in the Work detail view: no rate and no amount, ever. */
export interface InvoiceIncludedWorkRow {
  id: string
  date: string
  /** Timekeeper code. */
  staff?: string
  description: string
  hours: number
  /** An included expense (docs/26 stage A5): its cost (quantity × unit cost); its row prints the cost, never hours. */
  cost?: number
}

/**
 * Flat Fee Work (docs/26 stage A2; the requester, Dec 21, 2026): the work included in a flat fee, printed under the
 * fee's line. Never part of any total: the fee's own amount is what is billed.
 */
export interface InvoiceIncludedWork {
  /** `total`: the hours only. `detail`: each piece of work, then the hours. (Hidden is never built.) */
  view: 'total' | 'detail'
  /** The hours of the work together (included expenses are not hours). */
  hours: number
  /** The cost of the expenses included in the fee (docs/26 stage A5); 0 when none. Never billed. */
  costs: number
  /** Each piece of work, oldest first; empty in the total view. */
  rows: InvoiceIncludedWorkRow[]
  /** "Work included in this fee: 12.4 hours.", with "Costs included: $45.00." when the fee covers expenses. */
  summary: string
  /** "Included in the flat fee; no additional charge." (`INCLUDED_WORK_NOTE`). */
  note: string
}

/** One billing plan on a plan invoice: its phases and where the engagement stands with this invoice. */
export interface InvoicePlanSummary {
  planId: string
  title: string
  phases: InvoicePlanPhase[]
  /** True when this invoice bills the plan phase by phase (the "This invoice" column is printed). */
  byPhase: boolean
  /** The engagement's whole fee. */
  fee: number
  /** Billed on earlier invoices. */
  billedBefore: number
  /** Billed toward the plan on this invoice. */
  thisInvoice: number
  /** Left on the plan after this invoice (not part of the balance due). */
  remainingAfter: number
}

/** The plan invoice's own parts (`InvoiceReportData.planInvoice`): printed and emailed instead of the plan lines. */
export interface InvoicePlanSection {
  /** The opening sentences, the requester's words (`PLAN_INVOICE_INTRO`). */
  intro: string
  plans: InvoicePlanSummary[]
  /** The invoice's other lines (ordinary entries), itemized after the plans; empty when there are none. */
  otherLines: InvoiceReportLine[]
  /** The sum of `otherLines`. */
  otherTotal: number
  /** The closing note under the totals. */
  note: string
}

/** One detail row on the invoice. */
export interface InvoiceReportLine {
  id: string
  date: string
  /** Timekeeper initials; omitted for costs and unassigned flat fees. */
  staff?: string
  description: string
  kind: InvoiceLineKind
  /** Decimal hours; only for `Time` lines (appended to the description in print). */
  hours?: number
  /** Hourly rate; omitted when it does not apply (printed as an em dash). */
  rate?: number
  /** No Charge and Pro Bono time (web patch 719): the words printed in place of a rate. The standard rate is never carried here. */
  noCharge?: 'No charge' | 'Pro bono'
  amount: number
  /** Flat Fee Work (docs/26 stage A2): on a flat-fee line, the work included in it as the client is shown it. Left out: none shown. */
  includedWork?: InvoiceIncludedWork
}

/** Online payment block. The QR code is a placeholder until the Stripe link is wired. */
export interface PayOnlineInfo {
  /** Display form of the link, e.g. "invoice.stripe.com/i/…". */
  url: string
  /** Parenthetical after the link, e.g. "unique link for this invoice". */
  urlNote: string
  /** QR code of the link as a data: URI (SVG), set by send-invoice for the PDF. */
  qrDataUri?: string
  /**
   * Sample documents only: draw the navy placeholder square where the QR code goes. A real document draws the QR
   * code when it has one and nothing otherwise, so a client never gets a square that cannot be scanned (API patch
   * 106; before, a statement and an invoice sent without a pay link printed the placeholder).
   */
  sampleQr?: boolean
  /**
   * Web patch 678 (the requester, Dec 7, 2026): words for a placeholder where the QR code goes, when the document has
   * no code to print yet ("QR code generated when sent" on a draft, the Dev Mode server's notice). Set only by the web
   * print view; the API's documents never carry it. A real code (`qrDataUri` with a link) still wins.
   */
  qrNote?: string
}

/** Everything a rendered invoice needs. Totals are precomputed so templates only format. */
export interface InvoiceReportData {
  firm: LetterheadProfile
  invoiceNumber: string
  /** Long-form dates as printed, e.g. "September 23, 2026". */
  invoiceDate: string
  dueDate: string
  terms: string
  billTo: BillToParty
  /** Bill to (Dec 2, 2026): the client, printed as "For" when the bill is titled to someone else; null or left out otherwise. */
  forClient?: string | null
  matterNumber: string
  matterTitle: string
  responsibleAttorney: string
  clientNumber: string
  lines: InvoiceReportLine[]
  /** Billing plans (Dec 4, 2026): the progress of each plan this invoice bills part of. Left out: none. */
  planProgress?: InvoicePlanProgress[]
  /**
   * Plan invoices (repository patch 118): present when the invoice bills a billing plan (a part of a phase or an amount
   * toward the plan as a whole). The templates then print the plan invoice: the opening sentences, each plan with its
   * phases and figures, the other lines itemized after it, and a closing note. `lines` still holds every line.
   */
  planInvoice?: InvoicePlanSection
  /** Sum of every line (fees and costs). */
  professionalFeesAndCosts: number
  /** Tax charged on this invoice (zero or more). Omitted or 0: no "Tax" row is printed. */
  taxAmount?: number
  /** Balances carried from earlier invoices; null prints an em dash. */
  otherOutstandingBalances: number | null
  /** professionalFeesAndCosts + taxAmount + otherOutstandingBalances. */
  totalAmount: number
  /** Payments and credits already applied (positive number). */
  amountReceived: number
  /** Explanation under "Less amount received", e.g. "Payment received September 23, 2026". */
  amountReceivedNote?: string
  /** totalAmount - amountReceived, floored at zero. */
  balanceDue: number
  /** Client trust balance after this invoice; omitted rows are not printed. */
  trustBalanceAfter?: number
  payOnline: PayOnlineInfo
  /**
   * Web patch 678 (the requester, Dec 7, 2026): the invoice is a draft (not locked, so not sent). The web print view
   * then draws "DRAFT" across every page and the worded QR placeholder. Set only by the web print handoff
   * (`printInvoiceFromBilling`); the shared builder and the API's documents leave it out.
   */
  draft?: boolean
  /** Fine print above the footer. */
  finePrint: string
}

/**
 * One posted row on the Statement of Account (P33 Billing Overview columns).
 * The Number column is the matter number only — client number plus matter
 * suffix, e.g. "120.0" (general matter, assigned automatically) or "120.2".
 * Everything else (invoice number, payment method, approvals) belongs in the
 * description, which may contain newlines.
 */
export interface StatementOfAccountRow {
  id: string
  date: string
  /** Matter number, e.g. "120.2". */
  matterNumber: string
  /** P33-style description; newlines are preserved in print. */
  description: string
  charges?: number
  /** Payments and credits, write-offs included (positive number). */
  payments?: number
  balance: number
}

/** Trust account activity shown under the statement. */
export interface StatementTrustRow {
  id: string
  date: string
  activity: string
  deposits?: number
  applied?: number
  held: number
}

/** Aging buckets. */
export interface StatementAging {
  current: number
  days1to30: number
  days31to60: number
  days60plus: number
  total: number
}

/** Everything a rendered Statement of Account needs. */
export interface StatementOfAccountData {
  firm: LetterheadProfile
  statementDate: string
  dueDate: string
  /** Period text as printed, e.g. "July 1 – September 23, 2026". */
  periodLabel: string
  periodStart: string
  periodEnd: string
  accountHolder: BillToParty
  /** Three-digit (later four-digit) client number, e.g. "120". */
  clientNumber: string
  /** Matters covered by the statement; "<client>.0" is the general matter. */
  matters: Array<{ matterNumber: string; title: string }>
  responsibleAttorney: string
  openingBalance: number
  rows: StatementOfAccountRow[]
  chargesThisPeriod: number
  paymentsAndCredits: number
  closingBalance: number
  trustRows: StatementTrustRow[]
  aging: StatementAging
  payOnline: PayOnlineInfo
  finePrint: string
}

/**
 * Everything a rendered Payment Receipt needs (PaymentReceiptReport, the
 * receipt email, and its PDF). Built by buildPaymentReceiptData.ts from the
 * recorded payment; amounts are dollars.
 */
export interface PaymentReceiptData {
  firm: LetterheadProfile
  /** Payment number, e.g. "1790480990196". */
  receiptNumber: string
  /** Long-form dates as printed. */
  receiptDate: string
  paymentDate: string
  receivedFrom: BillToParty
  /** Bill to (Dec 2, 2026): the client, printed as "On behalf of" when someone else paid; null or left out otherwise. */
  onBehalfOf?: string | null
  clientNumber: string
  matterNumber: string
  matterTitle: string
  /** Invoice the payment was applied to; null for an unapplied payment. */
  invoiceNumber: string | null
  /** Public seven-character invoice id (ivid). */
  invoiceIvid: string | null
  /** e.g. "Credit card · Visa •••• 4242", "Check", "ACH". */
  paymentMethod: string
  /** Check number, wire reference, or processor reference (pi_…). */
  reference: string | null
  /** "Stripe" / "Stripe (sandbox — test payment)" for processed cards; null otherwise. */
  processor: string | null
  amount: number
  /** Write-off approved with the payment (positive magnitude). */
  writeOff: number
  /** Invoice balance before and after this payment; null when not applied to an invoice. */
  invoiceBalanceBefore: number | null
  invoiceBalanceAfter: number | null
  /** True for sandbox (test) payments: the receipt says no money moved. */
  isTest: boolean
  finePrint: string
}

/** The stable payment details projection shown by the posted-payment receipt dialog. */
export interface PaymentDetails {
  receiptNumber: string
  paymentDate: string
  receivedFrom: string
  /** Bill to (Dec 2, 2026): the client, when someone else paid; null or left out otherwise. */
  onBehalfOf?: string | null
  clientNumber: string
  matterNumber: string
  matterTitle: string
  appliedTo: string
  paymentMethod: string
  processor: string | null
  reference: string | null
  amountReceived: number
  invoiceBalanceBefore: number | null
  invoiceBalanceAfter: number | null
  isTest: boolean
}
