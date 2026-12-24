// file: apps/api/src/features/billing/routes.ts
/**
 * Billing routes (plan stages 3 and 4). Ported from the old `kr-api-v1/billing` GET, POST, PATCH and DELETE, which
 * took every write at one address with a `resource` field; here each action has its own route (plan difference 1)
 * and every route is under one client. The rules are in `rules.ts`.
 *
 *   GET    /v1/billing/clients/{clientId}                                     the client's billing record
 *   POST   /v1/billing/clients/{clientId}/time-entries                        add a time or flat-fee entry
 *   PATCH  /v1/billing/clients/{clientId}/time-entries/{entryId}              change one (not on a locked invoice)
 *   DELETE /v1/billing/clients/{clientId}/time-entries/{entryId}              delete an unbilled one
 *   POST   /v1/billing/clients/{clientId}/invoices                            create a draft invoice
 *   PATCH  /v1/billing/clients/{clientId}/invoices/{invoiceId}                save a draft invoice
 *   POST   /v1/billing/clients/{clientId}/invoices/{invoiceId}/lock           draft → sent
 *   POST   /v1/billing/clients/{clientId}/invoices/{invoiceId}/unlock         sent → draft (super admin)
 *   POST   /v1/billing/clients/{clientId}/invoices/{invoiceId}/detach-payments  (super admin)
 *   POST   /v1/billing/clients/{clientId}/invoices/{invoiceId}/void           (super admin)
 *   POST   /v1/billing/clients/{clientId}/payments                            post a payment entered by hand
 *   POST   /v1/billing/clients/{clientId}/payments/{paymentId}/void           (super admin; refunds a card first)
 *   POST   /v1/billing/clients/{clientId}/payments/{paymentId}/refresh-refund (super admin; re-reads the refund, part 7e)
 *   POST   /v1/billing/clients/{clientId}/payments/{paymentId}/apply          apply unapplied money to invoices (decision C2)
 *   POST   /v1/billing/clients/{clientId}/trust-requests                      add a trust request
 *   PATCH  /v1/billing/clients/{clientId}/trust-requests/{requestId}          change one
 *   POST   /v1/billing/clients/{clientId}/trust-entries                       trust deposit or disbursement
 *   PATCH  /v1/billing/clients/{clientId}/ledger-entries/{entryId}            change a manual register row
 *
 * Who may call (old role lists, unchanged): reading, the office read roles; writing, the billing write roles;
 * unlock, detach, void and payment void, super admin only (the old route checked that inside and answered 422; here
 * it is the route's access and answers 403). The billing-record GET is open with `billing:read`; the other seven
 * approved billing GET routes live in billing-documents, pay-links and card-payments.
 *
 * Outside tools with `billing:write` (the requester, Dec 3, 2026; frame only, so the person's own role applies): the
 * time entry create and delete, with the rules of contracts `toolBilling.ts` (tracking, no Billed, own entries only), and
 *   GET    /v1/billing/time-entry-batches                                     the calling tool's own batches
 *   GET    /v1/billing/time-entry-batches/{batchId}                           one of them with its entries
 * Every other billing write stays closed to tools (entry changes, invoices, payments, trust, the register).
 *
 * Pay links (Billing part 7d) have their own area, `features/pay-links/` (list, post paid links, print link, the pay
 * Worker's webhook); the invoice void here revokes the invoice's open links after the void is saved.
 *
 * Card payments (Billing part 7e): the card settings and the PaymentIntent have their own area,
 * `features/card-payments/`; here the payment post re-reads a card payment's intent from Stripe, the payment void
 * refunds the card first, and `refresh-refund` (the old PATCH action `refreshRefund`) re-reads the refund and its ARN.
 * Stripe is reached through `paymentStripeFor` (card-payments), handed to the rules.
 */

import {
  BillingClientOfficeBody,
  BillingClientParams,
  BillingRecord,
  BillingRecordQuery,
  BillingWipData,
  BillingWipQuery,
  BillingWriteData,
  ErrorEnvelope,
  InvoiceBody,
  InvoiceCreateData,
  InvoiceParams,
  InvoiceVoidBody,
  LedgerEntryBody,
  LedgerEntryParams,
  PaymentApplyBody,
  PaymentApplyData,
  PaymentBody,
  PaymentParams,
  PaymentRefundRefreshData,
  PaymentVoidBody,
  PaymentVoidData,
  successEnvelope,
  TimeEntryBody,
  MoveUnderFeeBody,
  MoveUnderFeeData,
  RemoveFromFeeBody,
  RemoveFromFeeData,
  TimeEntryCreateBody,
  TimeEntryCreateData,
  ToolEntryBatchData,
  ToolEntryBatchListData,
  ToolEntryBatchParams,
  ToolEntryBatchQuery,
  TimeEntryParams,
  TrustEntryBody,
  TrustRequestBody,
  TrustRequestParams,
  BillingPlanBody,
  BillingPlanParams,
  BillingPlanWriteData,
} from '@krhomebase/contracts'
import type { OpenAPIHono } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { z } from 'zod'
import { defineRoute } from '../../platform/defineRoute.ts'
import { failure } from '../../platform/envelope.ts'
import { logLine } from '../../platform/log.ts'
import type { AppEnv } from '../../platform/types.ts'
import { CardPaymentError, paymentStripeFor, type CardPaymentContextEnv } from '../card-payments/rules.ts'
import { payLinkContextFor, revokeInvoicePayLinks, type PayLinkEnv } from '../pay-links/rules.ts'
import { asProviderError } from '../payment-providers/rules.ts'
import { createBillingPlan, deleteBillingPlan, updateBillingPlan } from './billingPlans.ts'
import { moveUnderFee, removeFromFee } from './flatFeeWork.ts'
import { billingQueriesFor, type BillingQueries } from './queries.ts'
import {
  applyUnappliedPayment,
  BillingError,
  createInvoice,
  createPayment,
  createTimeEntry,
  createTrustEntry,
  createTrustRequest,
  deleteTimeEntry,
  detachInvoicePayments,
  loadBillingRecord,
  lockInvoice,
  refreshPaymentRefund,
  setClientOffice,
  unlockInvoice,
  updateInvoice,
  updateLedgerEntry,
  updateTimeEntry,
  updateTrustRequest,
  voidInvoice,
  voidPayment,
  type Actor,
  listToolBatches,
  readToolBatch,
  readWip,
} from './rules.ts'

/** Office roles that may read billing (old KR_API_V1_INTERNAL_READ_ROLES). */
export const BILLING_READ_ROLES = ['super_admin', 'admin', 'attorney', 'paralegal', 'staff', 'employee', 'billing', 'front_end_author'] as const
/** Roles that may write billing (old BILLING_WRITE_ROLES). */
export const BILLING_WRITE_ROLES = ['super_admin', 'admin', 'attorney', 'paralegal', 'staff', 'employee', 'billing', 'office_manager'] as const
const SUPER_ADMIN = ['super_admin'] as const

const json = <T,>(schema: T) => ({ 'application/json': { schema } })
const errorBody = (description: string) => ({ description, content: json(ErrorEnvelope) })
const UNAVAILABLE = 'BILLING_UNAVAILABLE'

/** The refusals every write can give, with the status each uses. */
const writeResponses = {
  404: errorBody('No such client, or the record is not this client\'s.'),
  409: errorBody('The record is locked or already in that state.'),
  422: errorBody('A rule refused the write (VALIDATION_… code).'),
  503: errorBody('The database cannot be reached (BILLING_UNAVAILABLE), or Stripe is not configured (STRIPE_<ENV>_NOT_CONFIGURED, PAYMENT_PROVIDER_…).'),
}
/** Part 7e: a route that calls Stripe can also answer 502 (Stripe refused, or could not be reached). */
const stripeResponses = { 502: errorBody('Stripe refused or could not be reached (STRIPE_REQUEST_FAILED, STRIPE_REFUND_FAILED, STRIPE_NETWORK_ERROR), or the void could not be saved after the refund (PAYMENT_VOID_DATABASE_SYNC_FAILED).') }

type WriteSpec = {
  method: 'post' | 'patch' | 'delete'
  path: string
  summary: string
  superAdmin?: boolean
  errors: readonly string[]
  sideEffects: readonly string[]
  params: z.ZodObject
  body?: z.ZodType
  status: 200 | 201
  data: z.ZodType
  /** Part 7e: the route calls Stripe (adds the 502 answer). */
  stripe?: boolean
  /** Dec 3, 2026: open to outside tools with `billing:write`, in the signed-in frame only. The value is the call's number (`callNumber`). */
  tools?: number
}

function writeRoute(spec: WriteSpec) {
  return defineRoute({
    method: spec.method,
    path: spec.path,
    feature: 'billing',
    summary: spec.summary,
    access: { roles: spec.superAdmin ? SUPER_ADMIN : BILLING_WRITE_ROLES },
    errors: ['VALIDATION_CLIENT_NOT_FOUND', ...spec.errors, UNAVAILABLE],
    sideEffects: [...spec.sideEffects, 'Writes audit_log'],
    ...(spec.tools ? { toolAccess: 'billing:write' as const, callNumber: spec.tools, toolChannels: ['frame'] as const } : {}),
    request: { params: spec.params, ...(spec.body ? { body: { required: true, content: json(spec.body) } } : {}) },
    responses: { [spec.status]: { description: 'Done.', content: json(successEnvelope(spec.data)) }, ...writeResponses, ...(spec.stripe ? stripeResponses : {}) },
  })
}

export const billingRecordRoute = defineRoute({
  method: 'get',
  path: '/v1/billing/clients/{clientId}',
  feature: 'billing',
  summary: "One client's billing record: matters, time and fees, invoices, payments, the register, trust and the account totals.",
  access: { roles: BILLING_READ_ROLES },
  toolAccess: 'billing:read',
  // Call 2 (API patch 148, docs/26): Flat Fee Work, covered expenses and Expense Recovery in the record (toolCallChanges.ts).
  callNumber: 2,
  errors: ['VALIDATION_CLIENT_NOT_FOUND', 'VALIDATION_MATTER_NOT_ASSIGNED_TO_CLIENT', UNAVAILABLE],
  sideEffects: ['None'],
  request: { params: BillingClientParams, query: BillingRecordQuery },
  responses: {
    200: { description: 'The record.', content: json(successEnvelope(BillingRecord)) },
    404: errorBody('No such client account (VALIDATION_CLIENT_NOT_FOUND).'),
    422: errorBody('The matter is not this client\'s.'),
    503: errorBody('The database cannot be reached (BILLING_UNAVAILABLE).'),
  },
})

export const createTimeEntryRoute = writeRoute({
  method: 'post',
  path: '/v1/billing/clients/{clientId}/time-entries',
  summary: 'Add a time or flat-fee entry to one of the client\'s matters, optionally made from one of the client\'s WorkStream entries (wsid; the entry gets the WIP type), or as Flat Fee Work included in a flat fee of the same matter (includedIn; 0.00), or as No Charge or Pro Bono time (noChargeReason; real hours and rate at 0.00, a rate of 0 takes the standard rate, and it may go on an invoice). An outside tool sends tracking, may not use Billed and may not send wsid or includedIn: its Flat Fee Work names the fee with includedInRef (a BCID, or the entry key of a fee earlier in the batch; a rate of 0 takes the standard rate); the same batch key and entry key again answer the entry already saved.',
  errors: ['VALIDATION_MATTER_NOT_ASSIGNED_TO_CLIENT', 'VALIDATION_TRACKING_TOOLS_ONLY', 'VALIDATION_TOOL_ENTRY_REFUSED', 'VALIDATION_STAFF_NOT_FOUND', 'VALIDATION_TOOL_BATCH_MISMATCH', 'VALIDATION_WORKSTREAM_ENTRY_NOT_FOUND', 'VALIDATION_INCLUDED_FEE_NOT_FOUND', 'VALIDATION_INCLUDED_ENTRY_INVALID', 'VALIDATION_INCLUDED_ENTRY_AMOUNT', 'VALIDATION_NO_CHARGE_INVALID', 'VALIDATION_NO_CHARGE_AMOUNT'],
  sideEffects: ['Writes time_entry', 'Writes import_batch (an outside tool\'s entry)', 'Writes workstream_activity_type and workstream_activity.updated_at (the WIP type of a linked entry)'],
  params: BillingClientParams,
  body: TimeEntryCreateBody,
  status: 201,
  data: TimeEntryCreateData,
  tools: 1,
})
export const updateTimeEntryRoute = writeRoute({
  method: 'patch',
  path: '/v1/billing/clients/{clientId}/time-entries/{entryId}',
  summary: 'Change a time or flat-fee entry (wsid left out keeps its WorkStream link, null removes it; includedIn left out keeps its fee and noChargeReason left out its reason, null makes it ordinary). Refused when it is on a locked invoice, on a billing plan that has started billing, or a flat fee with work under it that would stop being a flat fee on its matter.',
  errors: ['VALIDATION_TIME_ENTRY_NOT_FOUND', 'VALIDATION_BILLED_TIME_ENTRY_LOCKED', 'VALIDATION_MATTER_NOT_ASSIGNED_TO_CLIENT', 'VALIDATION_PLAN_ENTRY_LOCKED', 'VALIDATION_PLAN_ENTRY_CHANGE', 'VALIDATION_WORKSTREAM_ENTRY_NOT_FOUND', 'VALIDATION_INCLUDED_FEE_NOT_FOUND', 'VALIDATION_INCLUDED_ENTRY_INVALID', 'VALIDATION_INCLUDED_ENTRY_AMOUNT', 'VALIDATION_NO_CHARGE_INVALID', 'VALIDATION_NO_CHARGE_AMOUNT', 'VALIDATION_FEE_HAS_WORK'],
  sideEffects: ['Writes time_entry', 'Writes workstream_activity_type and workstream_activity.updated_at (the WIP type follows the link)'],
  params: TimeEntryParams,
  body: TimeEntryBody,
  status: 200,
  data: BillingWriteData,
})
export const deleteTimeEntryRoute = writeRoute({
  method: 'delete',
  path: '/v1/billing/clients/{clientId}/time-entries/{entryId}',
  summary: 'Delete an unbilled time or flat-fee entry that is on no billing plan and has no Flat Fee Work under it. An outside tool may delete only entries it saved itself.',
  errors: ['VALIDATION_TIME_ENTRY_NOT_FOUND', 'VALIDATION_BILLED_TIME_ENTRY_LOCKED', 'VALIDATION_TOOL_ENTRY_NOT_OWN', 'VALIDATION_PLAN_ENTRY_LOCKED', 'VALIDATION_FEE_HAS_WORK'],
  sideEffects: ['Deletes time_entry', 'Writes import_batch (the count, for an outside tool\'s entry)', 'Deletes workstream_activity_type (the WIP type, when no time entry links to the entry any more)'],
  params: TimeEntryParams,
  status: 200,
  data: BillingWriteData,
  tools: 1,
})

/**
 * Move under a fee (docs/26 stage A3; the requester, Dec 21, 2026): Time entries recorded the interim way become Flat
 * Fee Work under one flat fee of their matter. Closed to outside tools (stage A4 gives tools `includedInRef`).
 */
export const moveUnderFeeRoute = writeRoute({
  method: 'post',
  path: '/v1/billing/clients/{clientId}/time-entries/move-under-fee',
  summary: "Move Time entries under one flat fee of their matter as Flat Fee Work (0.00; a rate of 0 is filled with the staff member's standard rate as the work's value; the \"[Flat fee: ...]\" tag is taken off the words). Each entry must have hours, be on no invoice and no billing plan, and not be billed; one that may not move refuses the whole move.",
  errors: ['VALIDATION_INCLUDED_FEE_NOT_FOUND', 'VALIDATION_MOVE_ENTRY_INVALID'],
  sideEffects: ['Writes time_entry'],
  params: BillingClientParams,
  body: MoveUnderFeeBody,
  status: 200,
  data: MoveUnderFeeData,
})

/** Remove from a flat fee (the requester, Dec 23, 2026; API patch 152). Closed to outside tools, as Move under a fee is. */
export const removeFromFeeRoute = writeRoute({
  method: 'post',
  path: '/v1/billing/clients/{clientId}/time-entries/remove-from-fee',
  summary: 'Take Flat Fee Work out of its flat fee, as Time (hours x the saved rate), No Charge or Pro Bono (0.00; a rate of 0 is filled with the staff member\'s standard rate), with the billing status sent. One entry that is not Flat Fee Work, or is billed or on an invoice, refuses the whole change.',
  errors: ['VALIDATION_MOVE_ENTRY_INVALID'],
  sideEffects: ['Writes time_entry'],
  params: BillingClientParams,
  body: RemoveFromFeeBody,
  status: 200,
  data: RemoveFromFeeData,
})

/**
 * The WIP view (docs/21 stage B; the requester, Dec 9, 2026): the billing entries made, grouped by person, client and
 * day. Reads only; closed to outside tools.
 */
export const billingWipRoute = defineRoute({
  method: 'get',
  path: '/v1/billing/wip',
  feature: 'billing',
  summary: 'The billing entries made in the last days (30 unless asked), one row per staff member, client and Central Time day, newest first; one client or all.',
  access: { roles: BILLING_READ_ROLES },
  errors: [UNAVAILABLE],
  sideEffects: ['None'],
  request: { query: BillingWipQuery },
  responses: {
    200: { description: 'The groups.', content: json(successEnvelope(BillingWipData)) },
    503: errorBody('The database cannot be reached (BILLING_UNAVAILABLE).'),
  },
})

/** A tool's own batches (the history a tool shows). Frame only: the person's billing read role applies. */
export const listToolBatchesRoute = defineRoute({
  method: 'get',
  path: '/v1/billing/time-entry-batches',
  feature: 'billing',
  summary: "The calling outside tool's own batches of time entries, newest first (never another tool's, and never the file they came from).",
  access: { roles: BILLING_READ_ROLES },
  toolAccess: 'billing:write',
  callNumber: 1,
  toolChannels: ['frame'],
  errors: ['TOOL_CALLER_REQUIRED', UNAVAILABLE],
  sideEffects: ['None'],
  request: { query: ToolEntryBatchQuery },
  responses: {
    200: { description: 'The batches.', content: json(successEnvelope(ToolEntryBatchListData)) },
    403: errorBody('Called without a tool (TOOL_CALLER_REQUIRED).'),
    503: errorBody('The database cannot be reached (BILLING_UNAVAILABLE).'),
  },
})

export const readToolBatchRoute = defineRoute({
  method: 'get',
  path: '/v1/billing/time-entry-batches/{batchId}',
  feature: 'billing',
  summary: "One of the calling outside tool's own batches, with the entries that still exist.",
  access: { roles: BILLING_READ_ROLES },
  toolAccess: 'billing:write',
  callNumber: 1,
  toolChannels: ['frame'],
  errors: ['TOOL_CALLER_REQUIRED', 'VALIDATION_TOOL_BATCH_NOT_FOUND', UNAVAILABLE],
  sideEffects: ['None'],
  request: { params: ToolEntryBatchParams },
  responses: {
    200: { description: 'The batch and its entries.', content: json(successEnvelope(ToolEntryBatchData)) },
    403: errorBody('Called without a tool (TOOL_CALLER_REQUIRED).'),
    404: errorBody('No such batch for this tool (VALIDATION_TOOL_BATCH_NOT_FOUND).'),
    503: errorBody('The database cannot be reached (BILLING_UNAVAILABLE).'),
  },
})
export const createInvoiceRoute = writeRoute({
  method: 'post',
  path: '/v1/billing/clients/{clientId}/invoices',
  summary: 'Create a draft invoice from unbilled entries of one matter, parts of its billing plan lines and amounts toward its plans as a whole, with its lines and ledger posting. The number is the firm-wide highest plus one unless given.',
  errors: ['VALIDATION_MATTER_NOT_ASSIGNED_TO_CLIENT', 'VALIDATION_INVOICE_ENTRY_MISMATCH', 'VALIDATION_INVOICE_NUMBER_TAKEN', 'VALIDATION_INVOICE_NUMBER_PRACTICE', 'VALIDATION_INVOICE_ENTRY_ON_PLAN', 'VALIDATION_INVOICE_ENTRY_INCLUDED', 'VALIDATION_INCLUDED_WORK_UNKNOWN', 'VALIDATION_INVOICE_PLAN_PART_DUPLICATE', 'VALIDATION_INVOICE_PLAN_PART_MISMATCH', 'VALIDATION_INVOICE_PLAN_PART_OVER', 'VALIDATION_INVOICE_PLAN_AMOUNT_DUPLICATE', 'VALIDATION_INVOICE_PLAN_AMOUNT_MISMATCH', 'VALIDATION_INVOICE_PLAN_AMOUNT_OVER', 'VALIDATION_OFFICE_UNKNOWN'],
  sideEffects: ['Writes invoice, invoice_line_item, ledger_entry', 'Marks the entries billed (time_entry; a plan entry once its line, or its whole plan, is fully billed)'],
  params: BillingClientParams,
  body: InvoiceBody,
  status: 201,
  data: InvoiceCreateData,
})
export const updateInvoiceRoute = writeRoute({
  method: 'patch',
  path: '/v1/billing/clients/{clientId}/invoices/{invoiceId}',
  summary: 'Save a draft invoice: dates, write-off, office, entries, billing plan parts and amounts toward plans. Removed entries become billable again. Refused when locked.',
  errors: ['VALIDATION_INVOICE_NOT_FOUND', 'VALIDATION_LOCKED_INVOICE', 'VALIDATION_MATTER_NOT_ASSIGNED_TO_CLIENT', 'VALIDATION_INVOICE_ENTRY_MISMATCH', 'VALIDATION_INVOICE_ENTRY_ON_PLAN', 'VALIDATION_INVOICE_ENTRY_INCLUDED', 'VALIDATION_INCLUDED_WORK_UNKNOWN', 'VALIDATION_INVOICE_PLAN_PART_DUPLICATE', 'VALIDATION_INVOICE_PLAN_PART_MISMATCH', 'VALIDATION_INVOICE_PLAN_PART_OVER', 'VALIDATION_INVOICE_PLAN_AMOUNT_DUPLICATE', 'VALIDATION_INVOICE_PLAN_AMOUNT_MISMATCH', 'VALIDATION_INVOICE_PLAN_AMOUNT_OVER', 'VALIDATION_OFFICE_UNKNOWN'],
  sideEffects: ['Writes invoice, invoice_line_item, ledger_entry, time_entry'],
  params: InvoiceParams,
  body: InvoiceBody,
  status: 200,
  data: BillingWriteData,
})
/** Office state (migration 118): the office a client's documents carry. */
export const setClientOfficeRoute = writeRoute({
  method: 'patch',
  path: '/v1/billing/clients/{clientId}/office',
  summary: "Choose the firm office (state) a client's invoices, statements and receipts carry, or null to follow the client's address state. An invoice's own choice still wins.",
  errors: ['VALIDATION_OFFICE_UNKNOWN'],
  sideEffects: ['Writes client'],
  params: BillingClientParams,
  body: BillingClientOfficeBody,
  status: 200,
  data: BillingWriteData,
})
export const lockInvoiceRoute = writeRoute({
  method: 'post',
  path: '/v1/billing/clients/{clientId}/invoices/{invoiceId}/lock',
  summary: 'Lock a draft invoice (status sent).',
  errors: ['VALIDATION_INVOICE_NOT_FOUND', 'VALIDATION_INVOICE_ALREADY_LOCKED'],
  sideEffects: ['Writes invoice'],
  params: InvoiceParams,
  status: 200,
  data: BillingWriteData,
})
export const unlockInvoiceRoute = writeRoute({
  method: 'post',
  path: '/v1/billing/clients/{clientId}/invoices/{invoiceId}/unlock',
  summary: 'Unlock a sent invoice back to draft. Refused while payments are attached.',
  superAdmin: true,
  errors: ['VALIDATION_INVOICE_NOT_FOUND', 'VALIDATION_INVOICE_HAS_PAYMENTS', 'VALIDATION_INVOICE_NOT_LOCKED', 'VALIDATION_INVOICE_VOID'],
  sideEffects: ['Writes invoice'],
  params: InvoiceParams,
  status: 200,
  data: BillingWriteData,
})
export const detachInvoicePaymentsRoute = writeRoute({
  method: 'post',
  path: '/v1/billing/clients/{clientId}/invoices/{invoiceId}/detach-payments',
  summary: "Unlink every payment and write-off from the invoice (they stay on the register) and reset what was paid. Each payment's detached money returns to its unapplied amount, to be applied again.",
  superAdmin: true,
  errors: ['VALIDATION_INVOICE_NOT_FOUND', 'VALIDATION_INVOICE_HAS_NO_PAYMENTS'],
  sideEffects: ['Writes ledger_entry, invoice, payment (unapplied amount), payment_application (marked detached)'],
  params: InvoiceParams,
  status: 200,
  data: BillingWriteData.extend({ detached: z.number().int() }),
})
export const voidInvoiceRoute = writeRoute({
  method: 'post',
  path: '/v1/billing/clients/{clientId}/invoices/{invoiceId}/void',
  summary: 'Void an invoice: its entries become billable again, its lines are hidden, its ledger posting is voided, and its open pay links are revoked. Refused while payments are attached.',
  superAdmin: true,
  errors: ['VALIDATION_INVOICE_NOT_FOUND', 'VALIDATION_INVOICE_HAS_PAYMENTS', 'VALIDATION_INVOICE_ALREADY_VOID'],
  sideEffects: ['Writes invoice, invoice_line_item, ledger_entry, time_entry', 'Writes payment_request (revokes the open pay links)', 'Calls Stripe (cancels their open PaymentIntents)'],
  params: InvoiceParams,
  body: InvoiceVoidBody,
  status: 200,
  data: BillingWriteData.extend({
    entriesReleased: z.number().int(),
    payLinksRevoked: z.number().int().describe('Open pay links (emailed or printed) of the invoice that were revoked (Billing part 7d).'),
  }),
})
/** Billing plans (Dec 4, 2026; billingPlans.ts): progress billing of flat fees. Closed to outside tools. */
const PLAN_LINE_ERRORS = ['VALIDATION_MATTER_NOT_ASSIGNED_TO_CLIENT', 'VALIDATION_TIME_ENTRY_NOT_FOUND', 'VALIDATION_PLAN_ENTRY_DUPLICATE', 'VALIDATION_PLAN_ENTRY_MATTER', 'VALIDATION_PLAN_ENTRY_NOT_FLAT_FEE', 'VALIDATION_PLAN_ENTRY_NO_FEE', 'VALIDATION_PLAN_ENTRY_ON_OTHER_PLAN', 'VALIDATION_PLAN_ENTRY_ON_INVOICE'] as const
export const createBillingPlanRoute = writeRoute({
  method: 'post',
  path: '/v1/billing/clients/{clientId}/billing-plans',
  summary: 'Create a billing plan: flat-fee entries of one matter, each on no invoice and no other plan, to be billed in parts (a deposit, then the rest).',
  errors: [...PLAN_LINE_ERRORS],
  sideEffects: ['Writes billing_plan, billing_plan_line'],
  params: BillingClientParams,
  body: BillingPlanBody,
  status: 201,
  data: BillingPlanWriteData,
})
export const updateBillingPlanRoute = writeRoute({
  method: 'patch',
  path: '/v1/billing/clients/{clientId}/billing-plans/{planId}',
  summary: 'Save a billing plan whole (title, notes, lines in order). Once it has billed anything its matter and entries are fixed; labels, order, title and notes may change.',
  errors: ['VALIDATION_PLAN_NOT_FOUND', 'VALIDATION_PLAN_LOCKED', ...PLAN_LINE_ERRORS],
  sideEffects: ['Writes billing_plan, billing_plan_line'],
  params: BillingPlanParams,
  body: BillingPlanBody,
  status: 200,
  data: BillingPlanWriteData,
})
export const deleteBillingPlanRoute = writeRoute({
  method: 'delete',
  path: '/v1/billing/clients/{clientId}/billing-plans/{planId}',
  summary: 'Remove a billing plan that has billed nothing; its entries become ordinary flat fees again.',
  errors: ['VALIDATION_PLAN_NOT_FOUND', 'VALIDATION_PLAN_LOCKED'],
  sideEffects: ['Deletes billing_plan, billing_plan_line'],
  params: BillingPlanParams,
  status: 200,
  data: BillingPlanWriteData,
})
export const createPaymentRoute = writeRoute({
  method: 'post',
  path: '/v1/billing/clients/{clientId}/payments',
  summary:
    'Post a payment (check, cash, wire, or a credit card charged through Stripe), applied to up to 10 invoices or left unapplied on a matter. A card payment is re-read from Stripe before anything is written; an intent already recorded answers its payment. ACH is not posted yet.',
  errors: [
    'VALIDATION_STRIPE_PAYMENT_INTENT_REQUIRED',
    'VALIDATION_STRIPE_ACH_NOT_IMPLEMENTED',
    'VALIDATION_STRIPE_PAYMENT_TYPE_MISMATCH',
    'PRACTICE_LIVE_NOT_ALLOWED',
    'VALIDATION_STRIPE_PAYMENT_REQUIRES_INVOICE',
    'VALIDATION_STRIPE_PAYMENT_INTENT_INVALID',
    'VALIDATION_STRIPE_PAYMENT_NOT_SUCCEEDED',
    'VALIDATION_STRIPE_PAYMENT_INVOICE_MISMATCH',
    'VALIDATION_STRIPE_PAYMENT_ENVIRONMENT_MISMATCH',
    'VALIDATION_STRIPE_PAYMENT_AMOUNT_MISMATCH',
    'STRIPE_REQUEST_FAILED',
    'STRIPE_NETWORK_ERROR',
    'STRIPE_SANDBOX_NOT_CONFIGURED',
    'STRIPE_LIVE_NOT_CONFIGURED',
    'VALIDATION_PAYMENT_INVOICE_ALLOCATIONS_DUPLICATE',
    'VALIDATION_PAYMENT_WRITE_OFF_REQUIRES_SINGLE_INVOICE',
    'VALIDATION_PAYMENT_INVOICE_NOT_FOUND',
    'VALIDATION_VOID_INVOICE_CANNOT_RECEIVE_PAYMENT',
    'VALIDATION_INVOICE_IS_DRAFT',
    'VALIDATION_PAYMENT_EXCEEDS_BALANCE',
    'VALIDATION_PAYMENT_ALLOCATION_TOTAL',
    'VALIDATION_MISSING_MATTER_ID',
    'VALIDATION_MATTER_NOT_ASSIGNED_TO_CLIENT',
    'VALIDATION_PAYMENT_DATE_INVALID',
    'VALIDATION_PAYMENT_DATE_FUTURE',
  ],
  sideEffects: ['Writes payment, ledger_entry, payment_application', 'Writes invoice (paid amount, balance, status)', "Calls Stripe (re-reads a card payment's PaymentIntent)"],
  params: BillingClientParams,
  body: PaymentBody,
  status: 201,
  data: BillingWriteData,
  stripe: true,
})
export const voidPaymentRoute = writeRoute({
  method: 'post',
  path: '/v1/billing/clients/{clientId}/payments/{paymentId}/void',
  summary:
    'Void a payment: its ledger rows, its applications and the invoices it paid are reversed. A Stripe card payment is refunded in full first when `refund` is true (an earlier refund of the intent is reused); a failed refund stops the void.',
  superAdmin: true,
  errors: ['VALIDATION_PAYMENT_NOT_FOUND', 'VALIDATION_PAYMENT_ALREADY_VOID', 'STRIPE_REFUND_FAILED', 'STRIPE_NETWORK_ERROR', 'PAYMENT_VOID_DATABASE_SYNC_FAILED', 'STRIPE_SANDBOX_NOT_CONFIGURED', 'STRIPE_LIVE_NOT_CONFIGURED'],
  sideEffects: ['Writes payment (with the refund), ledger_entry, payment_application, invoice', 'Calls Stripe (refunds a card payment)'],
  params: PaymentParams,
  body: PaymentVoidBody,
  status: 200,
  data: PaymentVoidData,
  stripe: true,
})
export const refreshPaymentRefundRoute = writeRoute({
  method: 'post',
  path: '/v1/billing/clients/{clientId}/payments/{paymentId}/refresh-refund',
  summary: "Read a voided card payment's Stripe refund again and store its status and refund reference (ARN), which live Stripe often has only days after the refund.",
  superAdmin: true,
  errors: ['VALIDATION_PAYMENT_NOT_FOUND', 'VALIDATION_PAYMENT_HAS_NO_REFUND', 'VALIDATION_STRIPE_REFUND_ID_INVALID', 'STRIPE_REQUEST_FAILED', 'STRIPE_NETWORK_ERROR', 'STRIPE_SANDBOX_NOT_CONFIGURED', 'STRIPE_LIVE_NOT_CONFIGURED'],
  sideEffects: ['Writes payment (refund status and ARN)', 'Calls Stripe (reads the refund)'],
  params: PaymentParams,
  status: 200,
  data: PaymentRefundRefreshData,
  stripe: true,
})
export const applyPaymentRoute = writeRoute({
  method: 'post',
  path: '/v1/billing/clients/{clientId}/payments/{paymentId}/apply',
  summary:
    "Apply a payment's unapplied money to up to 10 open invoices of the client (decision C2). The register already counted the payment, so its unapplied credits are moved onto the invoices (dated the day the money came in) and the client's balance does not change.",
  errors: [
    'VALIDATION_PAYMENT_NOT_FOUND',
    'VALIDATION_PAYMENT_ALREADY_VOID',
    'VALIDATION_PAYMENT_INVOICE_ALLOCATIONS_DUPLICATE',
    'VALIDATION_PAYMENT_ALLOCATION_AMOUNT',
    'VALIDATION_PAYMENT_INVOICE_NOT_FOUND',
    'VALIDATION_VOID_INVOICE_CANNOT_RECEIVE_PAYMENT',
    'VALIDATION_INVOICE_IS_DRAFT',
    'VALIDATION_PAYMENT_EXCEEDS_BALANCE',
    'VALIDATION_PAYMENT_EXCEEDS_UNAPPLIED',
    'VALIDATION_PAYMENT_UNAPPLIED_LEDGER_MISMATCH',
    'BILLING_CHANGED_DURING_APPLY',
  ],
  sideEffects: ['Writes payment (unapplied amount), ledger_entry (moves the unapplied credits onto the invoices), payment_application', 'Writes invoice (paid amount, balance, status)'],
  params: PaymentParams,
  body: PaymentApplyBody,
  status: 200,
  data: PaymentApplyData,
})
export const createTrustRequestRoute = writeRoute({
  method: 'post',
  path: '/v1/billing/clients/{clientId}/trust-requests',
  summary: 'Add a trust request (a draft request for money into trust).',
  errors: ['VALIDATION_MATTER_NOT_ASSIGNED_TO_CLIENT'],
  sideEffects: ['Writes trust_request'],
  params: BillingClientParams,
  body: TrustRequestBody,
  status: 201,
  data: BillingWriteData,
})
export const updateTrustRequestRoute = writeRoute({
  method: 'patch',
  path: '/v1/billing/clients/{clientId}/trust-requests/{requestId}',
  summary: 'Change a trust request\'s amount, date or note.',
  errors: ['VALIDATION_TRUST_REQUEST_NOT_FOUND'],
  sideEffects: ['Writes trust_request'],
  params: TrustRequestParams,
  body: TrustRequestBody,
  status: 200,
  data: BillingWriteData,
})
export const createTrustEntryRoute = writeRoute({
  method: 'post',
  path: '/v1/billing/clients/{clientId}/trust-entries',
  summary: 'Record a trust deposit or disbursement on the trust ledger.',
  errors: ['VALIDATION_MATTER_NOT_ASSIGNED_TO_CLIENT'],
  sideEffects: ['Writes ledger_entry'],
  params: BillingClientParams,
  body: TrustEntryBody,
  status: 201,
  data: BillingWriteData,
})
export const updateLedgerEntryRoute = writeRoute({
  method: 'patch',
  path: '/v1/billing/clients/{clientId}/ledger-entries/{entryId}',
  summary: 'Change a manual register row. Rows posted by an invoice or payment are refused.',
  errors: ['VALIDATION_LEDGER_ENTRY_NOT_FOUND', 'VALIDATION_SYSTEM_LEDGER_ENTRY_LOCKED', 'VALIDATION_MATTER_NOT_ASSIGNED_TO_CLIENT'],
  sideEffects: ['Writes ledger_entry'],
  params: LedgerEntryParams,
  body: LedgerEntryBody,
  status: 200,
  data: BillingWriteData,
})

const unavailable = (c: Context<AppEnv>) => failure(c, 503, UNAVAILABLE, 'Billing is not available right now.')

function actorOf(c: Context<AppEnv>): Actor {
  const session = c.get('session')
  return { userId: session?.userId ?? '', email: session?.email ?? '', role: session?.role ?? '', requestId: c.get('requestId') }
}

/**
 * Answers a refused write with its code and status; anything else is rethrown (a 500 with the standard envelope).
 * Part 7e: Stripe refusals (`CardPaymentError`) and the Stripe configuration's (`PaymentProviderError`, a missing key
 * or a network failure) are answered with their own codes too.
 */
function refused(c: Context<AppEnv>, error: unknown) {
  if (error instanceof BillingError || error instanceof CardPaymentError) {
    logLine('BILLING:refused', c.get('requestId'), { code: error.code })
    return failure(c, error.status, error.code, error.message, error.details)
  }
  const provider = asProviderError(error)
  if (provider) {
    logLine('BILLING:refused', c.get('requestId'), { code: provider.code })
    return failure(c, provider.status === 404 || provider.status === 409 ? 503 : provider.status, provider.code, provider.message, provider.details)
  }
  throw error
}

/** The Stripe side of card payments for this request (keys read only when Stripe is called). */
function stripeOf(c: Context<AppEnv>, actor: Actor) {
  return paymentStripeFor(c.env as unknown as CardPaymentContextEnv, { userId: actor.userId, email: actor.email, role: actor.role, requestId: actor.requestId })
}

/**
 * Registers one write: finds the database, runs `work`, answers `{ ok, data, requestId }` with `status`, and maps a
 * `BillingError` to its refusal. Typed loosely on purpose: every write route declares the same refusals.
 */
function handleWrite<D>(
  app: OpenAPIHono<AppEnv>,
  route: ReturnType<typeof writeRoute>,
  status: 200 | 201,
  event: string,
  work: (queries: BillingQueries, c: Context<AppEnv>, actor: Actor) => Promise<D>,
) {
  app.openapi(route, (async (c: Context<AppEnv>) => {
    const queries = billingQueriesFor(c.env)
    if (!queries) return unavailable(c)
    const actor = actorOf(c)
    try {
      const data = await work(queries, c, actor)
      logLine(`BILLING:${event}`, actor.requestId)
      return c.json({ ok: true as const, data, requestId: actor.requestId }, status)
    } catch (error) {
      return refused(c, error)
    }
  }) as any)
}

// Valid input, read once the route has checked it (hono's `c.req.valid` is typed per route; the write helper is shared).
const valid = <T,>(c: Context<AppEnv>, target: 'param' | 'json'): T => (c.req as any).valid(target) as T

export function registerBilling(app: OpenAPIHono<AppEnv>) {
  app.openapi(billingRecordRoute, async (c) => {
    const queries = billingQueriesFor(c.env)
    if (!queries) return unavailable(c)
    const { clientId } = c.req.valid('param')
    const { matterId } = c.req.valid('query')
    try {
      const role = c.get('session')?.role ?? ''
      // userId (FB-0008): a new time entry starts with the signed-in person as its staff.
      const viewer = { canWrite: (BILLING_WRITE_ROLES as readonly string[]).includes(role), canAdminister: role === 'super_admin', userId: c.get('session')?.userId ?? '' }
      const data = { ...(await loadBillingRecord(queries, clientId, matterId ?? null)), viewer }
      logLine('BILLING:record', c.get('requestId'), { matters: data.matters.length, entries: data.timeEntries.length, invoices: data.invoices.length, ledger: data.ledgerEntries.length })
      return c.json({ ok: true as const, data, requestId: c.get('requestId') }, 200)
    } catch (error) {
      if (error instanceof BillingError && (error.status === 404 || error.status === 422)) return failure(c, error.status, error.code, error.message)
      throw error
    }
  })

  app.openapi(billingWipRoute, async (c) => {
    const queries = billingQueriesFor(c.env)
    if (!queries) return unavailable(c)
    const data = await readWip(queries, c.req.valid('query'))
    logLine('BILLING:wip', c.get('requestId'), { groups: data.groups.length, days: data.days, truncated: data.truncated })
    return c.json({ ok: true as const, data, requestId: c.get('requestId') }, 200)
  })

  app.openapi(listToolBatchesRoute, async (c) => {
    const tool = c.get('tool')
    if (!tool) return failure(c, 403, 'TOOL_CALLER_REQUIRED', 'Only an outside tool calls this route.')
    const queries = billingQueriesFor(c.env)
    if (!queries) return unavailable(c)
    return c.json({ ok: true as const, data: await listToolBatches(queries, tool, c.req.valid('query')), requestId: c.get('requestId') }, 200)
  })

  app.openapi(readToolBatchRoute, async (c) => {
    const tool = c.get('tool')
    if (!tool) return failure(c, 403, 'TOOL_CALLER_REQUIRED', 'Only an outside tool calls this route.')
    const queries = billingQueriesFor(c.env)
    if (!queries) return unavailable(c)
    try {
      return c.json({ ok: true as const, data: await readToolBatch(queries, tool, c.req.valid('param').batchId), requestId: c.get('requestId') }, 200)
    } catch (error) {
      if (error instanceof BillingError && error.status === 404) return failure(c, 404, error.code, error.message)
      throw error
    }
  })

  type ClientP = { clientId: string }
  handleWrite(app, createTimeEntryRoute, 201, 'time_entry_created', async (q, c, a) => createTimeEntry(q, valid<ClientP>(c, 'param').clientId, valid(c, 'json'), a, c.get('tool')))
  handleWrite(app, updateTimeEntryRoute, 200, 'time_entry_updated', async (q, c, a) => {
    const p = valid<ClientP & { entryId: string }>(c, 'param')
    await updateTimeEntry(q, p.clientId, p.entryId, valid(c, 'json'), a)
    return { id: p.entryId }
  })
  handleWrite(app, deleteTimeEntryRoute, 200, 'time_entry_deleted', async (q, c, a) => {
    const p = valid<ClientP & { entryId: string }>(c, 'param')
    await deleteTimeEntry(q, p.clientId, p.entryId, a, c.get('tool'))
    return { id: p.entryId }
  })
  handleWrite(app, moveUnderFeeRoute, 200, 'time_entries_moved_under_fee', async (q, c, a) => moveUnderFee(q, valid<ClientP>(c, 'param').clientId, valid(c, 'json'), a))
  handleWrite(app, removeFromFeeRoute, 200, 'time_entries_removed_from_fee', async (q, c, a) => removeFromFee(q, valid<ClientP>(c, 'param').clientId, valid(c, 'json'), a))
  handleWrite(app, createInvoiceRoute, 201, 'invoice_created', async (q, c, a) => createInvoice(q, valid<ClientP>(c, 'param').clientId, valid(c, 'json'), a))
  handleWrite(app, updateInvoiceRoute, 200, 'invoice_updated', async (q, c, a) => {
    const p = valid<ClientP & { invoiceId: string }>(c, 'param')
    const billToChanged = await updateInvoice(q, p.clientId, p.invoiceId, valid(c, 'json'), a)
    // Bill to (Dec 2, 2026): an open link shows and pays for the old payer, so it stops working. After the save, as a
    // void does; a failure is logged and the save stands.
    if (billToChanged) {
      const payLinks = payLinkContextFor(c.env as unknown as PayLinkEnv, { userId: a.userId, email: a.email, role: a.role, requestId: a.requestId })
      if (payLinks) await revokeInvoicePayLinks(payLinks, p.invoiceId, 'Bill to changed').catch(() => 0)
    }
    return { id: p.invoiceId }
  })
  handleWrite(app, setClientOfficeRoute, 200, 'client_office_set', async (q, c, a) => {
    const p = valid<ClientP>(c, 'param')
    await setClientOffice(q, p.clientId, valid<{ officeId: string | null }>(c, 'json').officeId, a)
    return { id: p.clientId }
  })
  handleWrite(app, lockInvoiceRoute, 200, 'invoice_locked', async (q, c, a) => {
    const p = valid<ClientP & { invoiceId: string }>(c, 'param')
    await lockInvoice(q, p.clientId, p.invoiceId, a)
    return { id: p.invoiceId }
  })
  handleWrite(app, unlockInvoiceRoute, 200, 'invoice_unlocked', async (q, c, a) => {
    const p = valid<ClientP & { invoiceId: string }>(c, 'param')
    await unlockInvoice(q, p.clientId, p.invoiceId, a)
    return { id: p.invoiceId }
  })
  handleWrite(app, detachInvoicePaymentsRoute, 200, 'invoice_payments_detached', async (q, c, a) => {
    const p = valid<ClientP & { invoiceId: string }>(c, 'param')
    return { id: p.invoiceId, detached: await detachInvoicePayments(q, p.clientId, p.invoiceId, a) }
  })
  handleWrite(app, voidInvoiceRoute, 200, 'invoice_voided', async (q, c, a) => {
    const p = valid<ClientP & { invoiceId: string }>(c, 'param')
    const entriesReleased = await voidInvoice(q, p.clientId, p.invoiceId, valid<{ reason?: string }>(c, 'json').reason, a)
    // Billing part 7d (audit table 3.1): a voided invoice's open links, emailed or printed, stop working. After the
    // void, because revoking cancels the Stripe intent first; a failure is logged and the void stands.
    const payLinks = payLinkContextFor(c.env as unknown as PayLinkEnv, { userId: a.userId, email: a.email, role: a.role, requestId: a.requestId })
    const payLinksRevoked = payLinks ? await revokeInvoicePayLinks(payLinks, p.invoiceId, 'Invoice voided').catch(() => 0) : 0
    return { id: p.invoiceId, entriesReleased, payLinksRevoked }
  })
  type PlanP = { clientId: string; planId: string }
  handleWrite(app, createBillingPlanRoute, 201, 'billing_plan_created', async (q, c, a) => ({ id: await createBillingPlan(q, valid<ClientP>(c, 'param').clientId, valid(c, 'json'), a) }))
  handleWrite(app, updateBillingPlanRoute, 200, 'billing_plan_updated', async (q, c, a) => {
    const p = valid<PlanP>(c, 'param')
    await updateBillingPlan(q, p.clientId, p.planId, valid(c, 'json'), a)
    return { id: p.planId }
  })
  handleWrite(app, deleteBillingPlanRoute, 200, 'billing_plan_deleted', async (q, c, a) => {
    const p = valid<PlanP>(c, 'param')
    await deleteBillingPlan(q, p.clientId, p.planId, a)
    return { id: p.planId }
  })
  handleWrite(app, createPaymentRoute, 201, 'payment_created', async (q, c, a) => ({ id: await createPayment(q, valid<ClientP>(c, 'param').clientId, valid(c, 'json'), a, stripeOf(c, a)) }))
  handleWrite(app, voidPaymentRoute, 200, 'payment_voided', async (q, c, a) => {
    const p = valid<ClientP & { paymentId: string }>(c, 'param')
    const body = valid<{ reason: string; refund: boolean }>(c, 'json')
    const result = await voidPayment(q, p.clientId, p.paymentId, body.reason, body.refund, a, stripeOf(c, a))
    return { id: p.paymentId, invoicesUpdated: result.invoicesUpdated, refund: result.refund }
  })
  handleWrite(app, refreshPaymentRefundRoute, 200, 'payment_refund_refreshed', async (q, c, a) => {
    const p = valid<ClientP & { paymentId: string }>(c, 'param')
    return { id: p.paymentId, refund: await refreshPaymentRefund(q, p.clientId, p.paymentId, a, stripeOf(c, a)) }
  })
  handleWrite(app, applyPaymentRoute, 200, 'payment_applied', async (q, c, a) => {
    const p = valid<ClientP & { paymentId: string }>(c, 'param')
    return applyUnappliedPayment(q, p.clientId, p.paymentId, valid(c, 'json'), a)
  })
  handleWrite(app, createTrustRequestRoute, 201, 'trust_request_created', async (q, c, a) => ({ id: await createTrustRequest(q, valid<ClientP>(c, 'param').clientId, valid(c, 'json'), a) }))
  handleWrite(app, updateTrustRequestRoute, 200, 'trust_request_updated', async (q, c, a) => {
    const p = valid<ClientP & { requestId: string }>(c, 'param')
    await updateTrustRequest(q, p.clientId, p.requestId, valid(c, 'json'), a)
    return { id: p.requestId }
  })
  handleWrite(app, createTrustEntryRoute, 201, 'trust_entry_created', async (q, c, a) => ({ id: await createTrustEntry(q, valid<ClientP>(c, 'param').clientId, valid(c, 'json'), a) }))
  handleWrite(app, updateLedgerEntryRoute, 200, 'ledger_entry_updated', async (q, c, a) => {
    const p = valid<ClientP & { entryId: string }>(c, 'param')
    await updateLedgerEntry(q, p.clientId, p.entryId, valid(c, 'json'), a)
    return { id: p.entryId }
  })
}
