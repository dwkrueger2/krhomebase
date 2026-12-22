'use client'
// file: apps/web/features/billing/printDocuments.client.ts
/**
 * Opens a Billing tab document in the session-gated print view (`/print/<document>`). Shared by the Invoices tab row
 * action and the invoice editor's Print button (invoice), the Billing Overview's Print (Statement of Account) and the
 * Posted Payments row and the Payment details dialog (Payment Receipt), so each document is built the same way
 * wherever it is printed and handed over through the same localStorage key.
 *
 * Ported from the old `KR-Billing/Invoicing/printInvoiceFromBilling.client.ts` and `printStatementFromBilling.client.ts`
 * (Billing part 7b of `docs/API/Billing_Audit.md`); `receiptFromBilling` and `printReceiptFromBilling` are new (the old
 * app printed a receipt only from its stored, emailed PDF; the stored copies arrive with part 7c).
 *
 * Changed from the old helpers: the builders need a letterhead (decision B5), but the screens have no firm profile, so
 * they build with a stand-in (`buildLetterhead(DEFAULT_FIRM_PROFILE)`); the print view always replaces it with the
 * chosen office's letterhead from the firm profile it reads on the server.
 *
 * Web patch 678 (the requester, Dec 7, 2026): the invoice handoff marks a draft (`draft`, `isDraftInvoice`: not locked,
 * not void), so the print view draws DRAFT across its pages and a worded QR placeholder.
 */

import { DEFAULT_FIRM_PROFILE, type BillingPlan, type BillingRecord, type IncludedWorkView } from '@krhomebase/contracts'
import { invoiceReportFromRecord } from '@krhomebase/documents/invoice'
import { buildLetterhead } from '@krhomebase/documents/letterhead'
import { receiptFromRecord } from '@krhomebase/documents/receipt'
import { buildStatementOfAccountData, type BuildStatementOptions } from '@krhomebase/documents/statement'
import type { InvoiceReportData, PaymentReceiptData, StatementOfAccountData } from '@krhomebase/documents/types'
import {
  PRINT_VIEW_BLOCKED,
  openPrintView,
  writePrintHandoff,
  type InvoicePrintHandoff,
  type PrintHandoffSendContext,
  type StatementPrintHandoff,
} from '@/components/printing/printHandoff.client'
import type { BillingInvoice, BillingPayment, BillingTimeEntry } from './types'

/** The letterhead the screens build with; the print view replaces it with the firm profile's (see the header). */
const STAND_IN_LETTERHEAD = buildLetterhead(DEFAULT_FIRM_PROFILE)

export interface PrintInvoiceFromBillingOptions {
  invoice: BillingInvoice
  /** Every entry available to the tab; only entries attached to the invoice are printed. */
  entries: readonly BillingTimeEntry[]
  clientNumber: string
  staffOptions: readonly { id: string; label: string; staffCode?: string | null }[]
  /** When known, the handoff carries the send context (the print view's Send arrives with part 7c). */
  send?: { clientId: string; clientDisplayName: string }
  /** Every invoice on the account: fills "Other outstanding balances" and "Less amount received". */
  accountInvoices?: readonly BillingInvoice[]
  /** Billing plans (Dec 4, 2026): the record's plans, for the invoice's plan progress table. */
  billingPlans?: readonly BillingPlan[]
  /** Flat Fee Work (docs/26 stage A2): each matter's choice of what the client sees, by matter number. */
  matterIncludedWork?: Readonly<Record<string, IncludedWorkView | undefined>>
}

/**
 * Builds the printable invoice from the Billing tab's records (attached entries only, bare staff codes), with the
 * stand-in letterhead. Billing part 7c: the rule is `invoiceReportFromRecord` in `@krhomebase/documents`, shared with
 * the API's invoice email.
 */
export function invoiceReportFromBilling({ invoice, entries, clientNumber, staffOptions, accountInvoices, billingPlans, matterIncludedWork }: PrintInvoiceFromBillingOptions): InvoiceReportData {
  // Flat Fee Work (docs/26 stage A2): the matter's choice, used when the invoice has none of its own.
  const matters = Object.entries(matterIncludedWork ?? {}).map(([matterNumber, includedWorkView]) => ({ matterNumber, includedWorkView }))
  return invoiceReportFromRecord({ invoice, entries, clientNumber, staffOptions, accountInvoices, billingPlans, matters, letterhead: STAND_IN_LETTERHEAD })
}

/**
 * Whether an invoice prints as a draft (web patch 678): not locked, not void. Sending locks an invoice, so a sent
 * invoice is never a draft.
 */
export function isDraftInvoice(invoice: Pick<BillingInvoice, 'locked' | 'status'>): boolean {
  return !invoice.locked && invoice.status !== 'Void'
}

/**
 * Builds the printable invoice and opens the print view.
 *
 * @returns null on success, otherwise a user-facing message explaining why the view did not open.
 */
export function printInvoiceFromBilling(options: PrintInvoiceFromBillingOptions): string | null {
  const { invoice, clientNumber, send } = options
  // Web patch 678 (the requester, Dec 7, 2026): an invoice that is not locked (so not sent) prints as a draft: DRAFT
  // across each page and "QR code generated when sent" where the code goes. A voided invoice is not a draft.
  const reportData = { ...invoiceReportFromBilling(options), draft: isDraftInvoice(invoice) }
  const sendContext: PrintHandoffSendContext | undefined =
    send && !invoice.id.startsWith('new_')
      ? { clientId: send.clientId, clientNumber, clientDisplayName: send.clientDisplayName, invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, matterNumber: invoice.matterNumber, dueDate: invoice.dueDate }
      : undefined
  const envelope: InvoicePrintHandoff<InvoiceReportData> = { report: reportData, send: sendContext }
  const key = writePrintHandoff(envelope)
  if (!key) return 'The invoice could not be handed to the print view (browser storage unavailable).'
  // Office state (web patch 654): the print view opens with the invoice's office (its own, else the client's).
  const opened = openPrintView({ document: 'invoice', source: 'handoff', key, option: 'option-1', office: invoice.letterheadOfficeId ?? undefined })
  const rVal = opened ? null : PRINT_VIEW_BLOCKED
  return rVal
}

/** Inputs for {@link printStatementFromBilling}: the statement builder's, without the letterhead, plus the client id. */
export interface PrintStatementFromBillingOptions extends Omit<BuildStatementOptions, 'letterhead' | 'matters'> {
  clientId: string
  matters: readonly { id: string; matterNumber: string; title: string }[]
  /** Billing part 7f: false for a billing reader, so the print view gets no send context and shows no Send. Default true. */
  canSend?: boolean
  /** Office state (web patch 654): the client's office, the letterhead the print view opens with; null: the primary. */
  office?: string | null
}

/** Builds the Statement of Account from the Billing Overview's records. */
export function statementReportFromBilling(options: PrintStatementFromBillingOptions): StatementOfAccountData {
  const { canSend: _canSend, office: _office, ...buildOptions } = options
  const rVal = buildStatementOfAccountData({ ...buildOptions, letterhead: STAND_IN_LETTERHEAD })
  return rVal
}

/**
 * Builds the statement and opens the print view.
 *
 * @returns null on success, otherwise a user-facing message explaining why the view did not open.
 */
export function printStatementFromBilling(options: PrintStatementFromBillingOptions): string | null {
  const report = statementReportFromBilling(options)
  const matter = options.matterFilter && options.matterFilter !== 'ALL' ? options.matters.find((candidate) => candidate.matterNumber === options.matterFilter) ?? null : null
  const envelope: StatementPrintHandoff<StatementOfAccountData> = {
    report,
    send: options.canSend === false ? undefined : { clientId: options.clientId, clientNumber: options.clientNumber, clientDisplayName: options.clientDisplayName, matterId: matter?.id ?? null, matterNumber: matter?.matterNumber ?? null },
  }
  const key = writePrintHandoff(envelope)
  if (!key) return 'The statement could not be handed to the print view (browser storage unavailable).'
  const opened = openPrintView({ document: 'statement', source: 'handoff', key, office: options.office ?? undefined })
  const rVal = opened ? null : PRINT_VIEW_BLOCKED
  return rVal
}

/**
 * Builds a payment's receipt from the Billing record with the stand-in letterhead. Billing part 7c: the rule is
 * `receiptFromRecord` in `@krhomebase/documents`, shared with the API's receipt email.
 */
export function receiptFromBilling(payment: BillingPayment, record: Pick<BillingRecord, 'client' | 'matters' | 'invoices'>): PaymentReceiptData {
  return receiptFromRecord(payment, record, STAND_IN_LETTERHEAD)
}

/**
 * Opens a payment's receipt in the print view.
 *
 * @returns null on success, otherwise a user-facing message explaining why the view did not open.
 */
export function printReceiptFromBilling(receipt: PaymentReceiptData, office?: string | null): string | null {
  const key = writePrintHandoff(receipt)
  if (!key) return 'The receipt could not be handed to the print view (browser storage unavailable).'
  // Office state (web patch 654): the receipt opens with the office of the payment's invoice, else the client's.
  const opened = openPrintView({ document: 'receipt', source: 'handoff', key, office: office ?? undefined })
  const rVal = opened ? null : PRINT_VIEW_BLOCKED
  return rVal
}
