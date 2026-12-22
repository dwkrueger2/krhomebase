// file: apps/api/src/features/billing-documents/rules.ts
/**
 * Billing documents by email, and their stored copies (Billing part 7c, `docs/API/Billing_Audit.md`). Ported from the
 * old `kr-api-v1/billing/send-invoice`, `send-statement` and `payment-notice` (receipt) routes, `sample-pdf`, and the
 * stored-copy reader `app/krhomebase/document/[documentNumber]`. The routes are in `routes.ts`; SQL in `queries.ts`.
 *
 * Sending one document (the old order, kept):
 *   0. refuse at once, before anything is built or stored, when this server has no document storage or no billing
 *      mailbox (`requireReadyToSend`; added Nov 16, 2026: a send without the mailer key used to store a copy first and
 *      then mark it superseded);
 *   1. build the document from the database (the Billing record and the firm profile, `@krhomebase/documents`), then
 *      the email HTML and text (+ the PDF through Cloudflare Browser Rendering when asked; a PDF failure is reported,
 *      not fatal);
 *   2. store what will be sent, before sending: the PDF and the email HTML in R2 (`DOCUMENTS`), then the
 *      `media_asset` rows, the `document_record` (seven-character number) and the audit row in one batch; a failed
 *      batch removes the objects. A storage failure stops the send, so every delivered document has a record;
 *   3. send from the billing mailbox, subject tagged `[KR 306.0]`, `X-KR-*` headers; a refused email marks the stored
 *      copy superseded;
 *   4. an invoice: stamp `sent_at`, and status `sent` when it was a draft (that locks it, audit finding 2);
 *   5. record a WorkStream "Emails" entry on the matter, linked to the stored copy. A failure there is reported in
 *      `workstreamError`; the email has gone.
 * A re-send sends the exact stored HTML and PDF of an earlier copy (no new render, no new document) and records a new
 * WorkStream entry.
 *
 * Changed from the old routes (each also in `packages/contracts/src/billingDocuments.ts`):
 *  - The documents are built here from the database, not taken from the browser.
 *  - No pay link yet (part 7d): the invoice email shows "call the office to pay by card", as the old email did without
 *    a link; the receipt has no "pay the rest" link. Refund notices wait for part 7e.
 *  - Billing part 7d (Nov 16, 2026): pay links are back, as in the old routes. An invoice email issues an `email` pay
 *    link before the PDF is made (it revokes the client's older open email link; `pay-links/rules.ts`): the PDF gets
 *    its QR code (SVG), the email its QR image inline (`cid:kr-pay-qr`, a PNG) where `[[PAY_LINK]]` is, or in the Pay
 *    online box. A receipt that leaves $0.50 or more open on the account issues a new account link (the "pay the rest"
 *    box). A link that cannot be issued is not fatal (`payLinkError`); a send that stops after the link was issued
 *    revokes it; the stored copy's number is written on the link (`sent_document_number`). Previews show where the
 *    link goes (`<pay host>/p/...`) with a sample QR of the pay site; the real link is made only when the email is sent.
 *    A re-send rebuilds the QR image from the link the stored email wraps (`findPayQrHref`).
 *  - API patch 107 (the requester, Dec 5, 2026): a preview's QR is the marked square "QR code generated on send"
 *    (`payQrPreviewImage`), not a sample code of the pay site's address (which led to its not-found page). A sent
 *    copy keeps the pictures its email carried (the footer logo and the pay QR), stored beside the HTML as files with
 *    purpose `other` and their Content-ID in the notes (`files[].contentId`). Opening the copy and re-sending it use
 *    those pictures; a copy stored before this patch falls back to the current logo and a QR rebuilt from its link.
 *  - Storage writes go straight to D1 and R2 (no crud Worker, no S3 keys); the document number is made here.
 *  - The sample PDF is returned, not stored.
 *  - Billing part 7e (Nov 16, 2026): the refund notice (the old `payment-notice` kind `refund`) of a voided payment
 *    whose card was refunded through Stripe: the same flow as the receipt, without a PDF or a pay link (as before),
 *    stored as `payment_refund_notice_sent`, with the ARN when Stripe has one. The Void dialog sends it after the void
 *    succeeds, so a mail failure never undoes a void; the voided row's send icon sends it again.
 */

import {
  BILLING_DOCUMENT_TYPES,
  practiceSubject,
  tagEmailSubject,
  type BillingDocumentResendBody,
  type BillingEmailInfoData,
  type BillingEmailPreviewData,
  type BillingEmailSentData,
  type BillingReceiptInfoData,
  type BillingRecord,
  type BillingRefundNoticeInfoData,
  type BillingSamplePdfBody,
  type BillingSentDocument,
  type InvoiceEmailBody,
  type ReceiptEmailBody,
  type RefundNoticeEmailBody,
  type StatementEmailBody,
  type BillingPayment,
} from '@krhomebase/contracts'
import { buildInvoiceFileBaseName, buildReceiptFileBaseName, buildRefundNoticeFileBaseName, buildStatementFileBaseName } from '@krhomebase/documents/file-name'
import { invoiceReportFromRecord } from '@krhomebase/documents/invoice'
import { buildInvoiceEmailHtml, buildInvoiceEmailText } from '@krhomebase/documents/invoice-email'
import { buildLetterhead } from '@krhomebase/documents/letterhead'
import { withPracticeNoticeHtml, withPracticeNoticeText } from '@krhomebase/documents/practice'
import { payerOfPayment, paymentDetailsFor, receiptFromRecord, refundNoticeFromRecord } from '@krhomebase/documents/receipt'
import {
  buildReceiptEmailHtml,
  buildReceiptEmailText,
  buildRefundEmailHtml,
  buildRefundEmailText,
  defaultReceiptMessage,
  defaultReceiptSubject,
  defaultRefundMessage,
  defaultRefundSubject,
  paymentEmailMoney,
  type ReceiptPayLink,
} from '@krhomebase/documents/receipt-email'
import { documentPdfOptions, renderInvoiceDocumentHtml, renderReceiptDocumentHtml, renderStatementDocumentHtml } from '@krhomebase/documents/render-document'
import { buildSampleInvoice, buildSampleReceipt, buildSampleStatement } from '@krhomebase/documents/samples'
import { buildStatementOfAccountData } from '@krhomebase/documents/statement'
import { buildStatementEmailHtml, buildStatementEmailText } from '@krhomebase/documents/statement-email'
import type { LetterheadProfile } from '@krhomebase/documents/types'
import { documentObjectKey, sha256Hex, versionSegment, type DocumentStorage } from '../../platform/documentStorage.ts'
import { emailFooter, withImagesInline } from '../../platform/firmEmail.ts'
import type { InlineImage, MailAttachment, Mailer } from '../../platform/googleWorkspaceMailer.ts'
import { logLine } from '../../platform/log.ts'
import { buildPayQrImage, buildQrSvgDataUri, findPayQrHref, PAY_QR_CID_SRC, PAY_QR_CONTENT_ID, payQrPreviewImage } from '../../platform/payQr.ts'
import { renderPdf, type PdfEnv } from '../../platform/pdfRenderer.ts'
import type { AuditEntry } from '../../platform/queries.ts'
import type { BillingQueries } from '../billing/queries.ts'
import { BillingError, loadBillingRecord } from '../billing/rules.ts'
import { generatePublicCode } from '../contact-edits/rules.ts'
import type { FirmQueries } from '../firm/queries.ts'
import { builtInProfile, readFirmProfile } from '../firm/rules.ts'
import {
  issueAccountPayLink,
  issueInvoicePayLink,
  issuePayLink,
  openAccountBalance,
  openInvoiceBalance,
  payLinkBaseUrl,
  payLinkExpiryText,
  revokePayLink,
  setPayLinkSentDocument,
  type IssuedPayLink,
  type PayEnvironment,
  type PayLinkContext,
} from '../pay-links/rules.ts'
import type { WorkstreamQueries } from '../workstream/queries.ts'
import { createActivity, emailRecipients, namedAddresses, requirePracticeRecipients, type WorkstreamActor } from '../workstream/rules.ts'
import { isDocumentNumberClash, type BillingDocumentQueries, type DocumentRow, type MediaRow, type NewMedia } from './queries.ts'

/** A refusal: code, HTTP status and a plain sentence. */
export class BillingDocumentError extends Error {
  constructor(
    readonly code: string,
    readonly status: 404 | 409 | 422 | 502 | 503,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'BillingDocumentError'
  }
}

/** Everything a flow needs, gathered once by the route. */
export interface DocumentContext {
  billing: BillingQueries
  workstream: WorkstreamQueries
  firm: FirmQueries
  docs: BillingDocumentQueries
  storage: DocumentStorage | null
  mailer: Mailer
  /** Whether the billing mailbox is set up on this server (the mailer key and a sender); asked before a send. */
  mailReady: () => boolean
  pdfEnv: PdfEnv
  /** `fetch` for Browser Rendering (tests pass a stand-in). */
  fetcher?: typeof fetch
  actor: WorkstreamActor
  now: () => Date
  /** Pay links (part 7d): issue, revoke and the pay site's address; left out or null, documents go without a link. */
  payLinks?: PayLinkContext | null
}

type Kind = keyof typeof BILLING_DOCUMENT_TYPES
const KIND_LABEL: Record<Kind, string> = { invoice: 'Invoice', statement: 'Statement of Account', receipt: 'Payment Receipt', refund: 'Refund Notice' }

// ---------------------------------------------------------------------------------------------------------------
// Shared pieces

/** The stored copy as the browser opens it (through the web app's API door). */
export function documentFileUrl(clientId: string, row: Pick<DocumentRow, 'id' | 'document_number'>): string {
  return `/api/v1/billing/clients/${encodeURIComponent(clientId)}/documents/${encodeURIComponent(row.document_number || row.id)}/file`
}

/** Reads a document's notes JSON; {} when absent or not JSON. */
export function documentNotes(row: Pick<DocumentRow, 'notes'>): Record<string, unknown> {
  try {
    const parsed: unknown = row.notes ? JSON.parse(row.notes) : null
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [])

/** Projects a stored document into the dialog's "sent before" row (the old `toSentDocument`). */
export function toSentDocument(clientId: string, row: DocumentRow): BillingSentDocument {
  const notes = documentNotes(row)
  const files = Array.isArray(notes.files) ? (notes.files as Array<{ purpose?: string; filename?: string }>) : []
  return {
    documentId: row.id,
    documentNumber: row.document_number,
    sentAt: row.document_date ?? row.created_at,
    subject: typeof notes.subject === 'string' ? notes.subject : null,
    to: strings(notes.to),
    cc: strings(notes.cc),
    sentBy: typeof notes.sentBy === 'string' ? notes.sentBy : null,
    hasPdf: files.some((file) => String(file.filename ?? '').toLowerCase().endsWith('.pdf')),
    hasHtml: files.some((file) => String(file.filename ?? '').toLowerCase().endsWith('.html')),
    url: documentFileUrl(clientId, row),
  }
}

/** The letterhead for one office of the firm profile (the primary when left out). */
async function letterheadFor(ctx: DocumentContext, officeId: string | null | undefined): Promise<LetterheadProfile> {
  const row = await ctx.firm.profileRow().catch(() => null)
  const profile = readFirmProfile(row?.description ?? null) ?? builtInProfile()
  return buildLetterhead(profile, officeId)
}

/** The client's billing record; a missing client is 404. */
async function recordOf(ctx: DocumentContext, clientId: string): Promise<Omit<BillingRecord, 'viewer'>> {
  try {
    return await loadBillingRecord(ctx.billing, clientId, null)
  } catch (error) {
    if (error instanceof BillingError && error.status === 404) throw new BillingDocumentError('VALIDATION_CLIENT_NOT_FOUND', 404, 'No such client account.')
    throw error
  }
}

function audit(ctx: DocumentContext, action: string, targetTable: string, targetId: string, clientId: string, newJson: unknown): AuditEntry {
  return { requestId: ctx.actor.requestId, actorUserId: ctx.actor.userId, actorEmail: ctx.actor.email, actorRole: ctx.actor.role, resource: 'billing', action, targetTable, targetId, clientId, newJson }
}

/** Bytes as base64 (chunked, so a large PDF does not overflow the argument list). */
export function toBase64(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let text = ''
  for (let index = 0; index < view.length; index += 0x8000) text += String.fromCharCode(...view.subarray(index, index + 0x8000))
  return btoa(text)
}

/** Bytes of a base64 text (the inline pictures, stored with a sent copy). */
function fromBase64(base64: string): Uint8Array {
  const text = atob(base64)
  const rVal = new Uint8Array(text.length)
  for (let index = 0; index < text.length; index += 1) rVal[index] = text.charCodeAt(index)
  return rVal
}

/**
 * The pictures a billing email carries: the footer logo, then the email's own (the pay QR). A picture of the email
 * with the logo's Content-ID (a re-sent copy's stored logo, API patch 107) takes the current logo's place.
 */
function sentEmailImages(own: readonly InlineImage[]): InlineImage[] {
  const footer = emailFooter().inlineImages.filter((image) => !own.some((item) => item.contentId === image.contentId))
  return [...footer, ...own]
}

/** File name of a stored email picture: its Content-ID made safe for a storage key (`email-image-kr-pay-qr.png`). */
function emailImageFilename(image: InlineImage): string {
  const extension = image.contentType === 'image/png' ? 'png' : image.contentType === 'image/svg+xml' ? 'svg' : 'bin'
  return `email-image-${image.contentId.replace(/[^A-Za-z0-9.-]+/g, '-')}.${extension}`
}

/** Recipients checked: at least one to send. */
function recipientsOf(to: readonly string[]): string[] {
  const list = Array.from(new Set(to.map((value) => value.trim().toLowerCase()).filter(Boolean)))
  if (!list.length) throw new BillingDocumentError('VALIDATION_INVALID_RECIPIENT', 422, 'Give at least one recipient address.')
  return list
}

/** Recipients and the sent copies of one kind, for a send dialog. */
async function emailInfo(ctx: DocumentContext, clientId: string, kind: Kind, keep: (notes: Record<string, unknown>) => boolean, billTo: { name: string; email: string | null } | null = null): Promise<BillingEmailInfoData> {
  const people = await emailRecipients(ctx.workstream, clientId, ctx.actor.userId).catch((error: unknown) => {
    throw error instanceof Error && /CLIENT_NOT_FOUND/.test(String((error as { code?: string }).code ?? error.message)) ? new BillingDocumentError('VALIDATION_CLIENT_NOT_FOUND', 404, 'No such client account.') : error
  })
  const rows = await ctx.docs.documentsOfType(clientId, BILLING_DOCUMENT_TYPES[kind])
  return {
    clientId: people.clientId,
    clientNumber: people.clientNumber ?? '',
    clientDisplayName: people.clientDisplayName ?? '',
    recipients: people.recipients,
    sent: rows.filter((row) => keep(documentNotes(row))).map((row) => toSentDocument(clientId, row)),
    // Bill to (Dec 2, 2026): the person the send dialog starts with, when that is not the client.
    billTo,
    // Practice accounts (docs/19, 4.3): the staff addresses the send dialog may offer, and its notice.
    practice: people.practice ?? null,
  }
}

/** What one send stores and sends. */
interface Outgoing {
  kind: Kind
  clientId: string
  clientNumber: string
  matterId: string | null
  matterNumber: string
  keyPath: string[]
  ownerType: 'client' | 'matter'
  ownerId: string
  title: string
  baseName: string
  subject: string
  to: string[]
  cc: string[]
  html: string
  text: string
  pdf: ArrayBuffer | null
  pdfError: string | null
  notes: Record<string, unknown>
  /** The entry's title before the recipients ("Invoice #12 emailed to"); their names are added when it is recorded. */
  workstreamTitle: string
  workstreamLines: string[]
  /** The pay link this email carries (part 7d): revoked when the send stops, given the stored copy's number. */
  payLink?: IssuedPayLink | null
  /** Why the email carries no pay link, when one was expected. */
  payLinkError?: string | null
  /** More `cid:` images the HTML shows (the pay QR code). */
  inlineImages?: InlineImage[]
}

/** Stores the document's files and rows (step 2), retrying the document number on a clash. */
async function storeDocument(ctx: DocumentContext, out: Outgoing, sentAt: string): Promise<{ documentId: string; documentNumber: string }> {
  const storage = ctx.storage
  if (!storage) throw new BillingDocumentError('BILLING_DOCUMENT_STORAGE_UNAVAILABLE', 503, 'Document storage is not set up on this server, so nothing was sent.')
  const version = versionSegment(new Date(sentAt))
  const files: Array<{ filename: string; contentType: string; body: Uint8Array; purpose: NewMedia['purpose']; contentId?: string }> = []
  if (out.pdf) files.push({ filename: `${out.baseName}.pdf`, contentType: 'application/pdf', body: new Uint8Array(out.pdf), purpose: 'document_original' })
  files.push({ filename: `${out.baseName}.html`, contentType: 'text/html; charset=utf-8', body: new TextEncoder().encode(out.html), purpose: out.pdf ? 'preview' : 'document_original' })
  // The pictures the email carries (API patch 107): the same list `sendMail` sends, kept so the copy shows them.
  for (const image of sentEmailImages(out.inlineImages ?? [])) {
    files.push({ filename: emailImageFilename(image), contentType: image.contentType, body: fromBase64(image.base64), purpose: 'other', contentId: image.contentId })
  }
  const media: Array<NewMedia & { contentId?: string }> = []
  try {
    for (const file of files) {
      const key = documentObjectKey(out.keyPath, version, file.filename)
      await storage.put(key, file.body, file.contentType)
      media.push({ id: `med_${crypto.randomUUID()}`, bucket: storage.bucketName, key, purpose: file.purpose, contentType: file.contentType, byteSize: file.body.byteLength, filename: file.filename, sha256: await sha256Hex(file.body), ...(file.contentId ? { contentId: file.contentId } : {}) })
    }
    const documentId = `doc_${crypto.randomUUID()}`
    const notes = JSON.stringify({ ...out.notes, keyPrefix: [...out.keyPath, version].join('/'), files: media.map((file) => ({ mediaId: file.id, purpose: file.purpose, filename: file.filename, sha256: file.sha256, byteSize: file.byteSize, ...(file.contentId ? { contentId: file.contentId } : {}) })) })
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const documentNumber = generatePublicCode()
      try {
        await ctx.docs.storeDocument(
          media,
          { id: documentId, documentNumber, ownerType: out.ownerType, ownerId: out.ownerId, clientId: out.clientId, matterId: out.matterId, title: out.title, documentType: BILLING_DOCUMENT_TYPES[out.kind], documentDate: sentAt, primaryMediaId: media[0]!.id, notes, createdByUserId: ctx.actor.userId },
          audit(ctx, 'DOCUMENT_STORED', 'document_record', documentId, out.clientId, { documentNumber, documentType: BILLING_DOCUMENT_TYPES[out.kind], files: media.length }),
          sentAt,
        )
        return { documentId, documentNumber }
      } catch (error) {
        if (!isDocumentNumberClash(error)) throw error
      }
    }
    throw new Error('DOCUMENT_NUMBER_EXHAUSTED')
  } catch (error) {
    for (const file of media) await storage.delete(file.key).catch(() => undefined)
    logLine('BILLING_DOCS:store-failed', ctx.actor.requestId, { kind: out.kind, error: error instanceof Error ? error.message.slice(0, 160) : 'unknown' })
    if (error instanceof BillingDocumentError) throw error
    throw new BillingDocumentError('BILLING_DOCUMENT_STORE_FAILED', 502, 'The copy could not be stored, so nothing was sent.')
  }
}

/** Refuses a send before anything is built or stored when storage or the billing mailbox is missing (step 0). */
function requireReadyToSend(ctx: DocumentContext): void {
  if (!ctx.storage) throw new BillingDocumentError('BILLING_DOCUMENT_STORAGE_UNAVAILABLE', 503, 'Document storage is not set up on this server, so nothing was sent.')
  if (!ctx.mailReady()) throw new BillingDocumentError('BILLING_EMAIL_NOT_CONFIGURED', 503, 'The billing mailbox is not set up on this server.')
}

/**
 * Practice accounts (docs/19, 4.3 and 4.8; migration 155): every To and Cc address of a practice account's email
 * must be a staff user's sign-in email, checked before a pay link is issued or anything is built or stored.
 * Answers whether the client is a practice account.
 *
 * @throws BillingDocumentError 422 `PRACTICE_RECIPIENT_NOT_ALLOWED`, with the refused addresses in `details.refused`.
 */
async function requirePracticeAllowed(ctx: DocumentContext, clientId: string, addresses: readonly string[]): Promise<boolean> {
  try {
    return await requirePracticeRecipients(ctx.workstream, clientId, addresses)
  } catch (error) {
    const code = (error as { code?: string }).code ?? ''
    if (code === 'PRACTICE_RECIPIENT_NOT_ALLOWED') throw new BillingDocumentError(code, 422, (error as Error).message, (error as { details?: Record<string, unknown> }).details)
    if (/CLIENT_NOT_FOUND/.test(code)) throw new BillingDocumentError('VALIDATION_CLIENT_NOT_FOUND', 404, 'No such client account.')
    throw error
  }
}

/**
 * A practice account's email (docs/19, 4.4; the requester's decision 8, Dec 9, 2026): `[PRACTICE]` before the
 * subject and the "not a real bill" line first in the HTML and the text. A real client's email is returned unchanged.
 */
function practiceMarked<T extends { subject: string; html: string; text: string }>(practice: boolean, email: T): T {
  return practice ? { ...email, subject: practiceSubject(email.subject), html: withPracticeNoticeHtml(email.html), text: withPracticeNoticeText(email.text) } : email
}

/** The HTML rendered to PDF, with the practice line first for a practice account (docs/19, 4.4). */
function practicePdfHtml(practice: boolean, html: string): string {
  return practice ? withPracticeNoticeHtml(html) : html
}

/** Sends through the billing mailbox; a refusal is a `BillingDocumentError`. */
async function sendMail(ctx: DocumentContext, kind: Kind, input: { to: string[]; cc: string[]; subject: string; html: string; text: string; clientNumber: string; matterNumber: string; attachments: MailAttachment[]; inlineImages?: InlineImage[] }): Promise<string | null> {
  const result = await ctx.mailer.sendEmail({
    sender: 'billing',
    to: input.to,
    cc: input.cc,
    subject: input.subject,
    html: input.html,
    text: input.text,
    inlineImages: sentEmailImages(input.inlineImages ?? []),
    attachments: input.attachments,
    headers: { 'X-KR-Doc': kind, 'X-KR-Client': input.clientNumber, 'X-KR-Matter': input.matterNumber },
    requestId: `${ctx.actor.requestId}:email`,
  })
  if (result.sent) return result.messageId ?? null
  if (result.provider === 'not_configured') throw new BillingDocumentError('BILLING_EMAIL_NOT_CONFIGURED', 503, 'The billing mailbox is not set up on this server.')
  throw new BillingDocumentError('BILLING_EMAIL_FAILED', 502, 'Gmail did not accept the email.', { reason: result.reason ?? null })
}

/** The names of the people an email went to, read from the account (API patch 116); addresses alone on failure. */
async function recipientNames(ctx: DocumentContext, clientId: string, to: readonly string[]): Promise<{ names: string; lines: string }> {
  const known = (await emailRecipients(ctx.workstream, clientId).catch(() => null))?.recipients ?? []
  return namedAddresses(known, to)
}

/** Records the WorkStream "Emails" entry linked to the stored copy (step 5); a failure is reported, never thrown. */
async function recordWorkstream(ctx: DocumentContext, input: { clientId: string; matterId: string | null; title: string; lines: string[]; documentId: string; documentUrl: string; documentLabel: string }): Promise<{ workstreamWsid: string | null; workstreamError: string | null }> {
  try {
    const saved = await createActivity(
      ctx.workstream,
      ctx.actor,
      { subgroup: 'Emails', clientId: input.clientId, ...(input.matterId ? { matterId: input.matterId } : {}), title: input.title.slice(0, 300), note: input.lines.filter(Boolean).join('\n'), documentRecordId: input.documentId, documentUrl: input.documentUrl, documentLabel: input.documentLabel.slice(0, 300) },
      ctx.now().toISOString(),
    )
    return { workstreamWsid: saved.activity.wsid, workstreamError: null }
  } catch (error) {
    const code = (error as { code?: string }).code ?? (error instanceof Error ? error.message : 'WORKSTREAM_UNAVAILABLE')
    logLine('BILLING_DOCS:workstream-failed', ctx.actor.requestId, { code })
    return { workstreamWsid: null, workstreamError: code }
  }
}

/** Steps 2 to 5 for a new document. */
async function storeAndSend(ctx: DocumentContext, out: Outgoing, afterSend?: (sentAt: string) => Promise<void>): Promise<BillingEmailSentData> {
  const sentAt = ctx.now().toISOString()
  /** Revokes the link issued for this email when the email never goes out (old `dropPayLink`). */
  const dropPayLink = async (reason: string) => {
    if (out.payLink && ctx.payLinks) await revokePayLink(ctx.payLinks, out.payLink.id, reason).catch(() => false)
  }
  let stored: { documentId: string; documentNumber: string }
  try {
    stored = await storeDocument(ctx, out, sentAt)
  } catch (error) {
    await dropPayLink(`${KIND_LABEL[out.kind]} email was not sent (copy could not be stored)`)
    throw error
  }
  if (out.payLink && ctx.payLinks) await setPayLinkSentDocument(ctx.payLinks, out.payLink.id, stored.documentNumber)
  const url = documentFileUrl(out.clientId, { id: stored.documentId, document_number: stored.documentNumber })
  let messageId: string | null
  try {
    messageId = await sendMail(ctx, out.kind, { to: out.to, cc: out.cc, subject: out.subject, html: out.html, text: out.text, clientNumber: out.clientNumber, matterNumber: out.matterNumber, attachments: out.pdf ? [{ filename: `${out.baseName}.pdf`, contentType: 'application/pdf', base64: toBase64(out.pdf) }] : [], inlineImages: out.inlineImages ?? [] })
  } catch (error) {
    await ctx.docs
      .supersedeDocument(stored.documentId, `${KIND_LABEL[out.kind]} — send failed ${sentAt.slice(0, 10)}`, audit(ctx, 'DOCUMENT_SEND_FAILED', 'document_record', stored.documentId, out.clientId, null), ctx.now().toISOString())
      .catch(() => undefined)
    await dropPayLink(`${KIND_LABEL[out.kind]} email was not sent`)
    throw error
  }
  if (afterSend) await afterSend(sentAt).catch((error: unknown) => logLine('BILLING_DOCS:after-send-failed', ctx.actor.requestId, { error: error instanceof Error ? error.message.slice(0, 120) : 'unknown' }))
  // Who it went to, by name (API patch 116: "the email note in the work stream needs to reflect who gets sent the
  // invoice"); the addresses alone when the account's people cannot be read.
  const sentTo = await recipientNames(ctx, out.clientId, out.to)
  const workstream = await recordWorkstream(ctx, {
    clientId: out.clientId,
    matterId: out.matterId,
    title: `${out.workstreamTitle} ${sentTo.names}`,
    lines: [out.workstreamLines[0] ?? '', `To: ${sentTo.lines}`, ...out.workstreamLines.slice(1), `Stored copy: ${stored.documentNumber}`, messageId ? `Gmail message id: ${messageId}` : ''],
    documentId: stored.documentId,
    documentUrl: url,
    documentLabel: `${KIND_LABEL[out.kind]} — sent copy ${stored.documentNumber}`,
  })
  logLine('BILLING_DOCS:sent', ctx.actor.requestId, { kind: out.kind, document: stored.documentNumber, to: out.to.length, pdf: Boolean(out.pdf) })
  return { sent: true, resent: false, messageId, to: out.to, cc: out.cc, subject: out.subject, documentId: stored.documentId, documentNumber: stored.documentNumber, documentUrl: url, pdfAttached: Boolean(out.pdf), pdfError: out.pdfError, ...workstream, payLinkPrid: out.payLink?.prid ?? null, payLinkError: out.payLinkError ?? null }
}

/** A pay link refusal as a short code for notes and replies. */
function payLinkErrorCode(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code
  return (typeof code === 'string' && code ? code : error instanceof Error ? error.message : String(error)).slice(0, 200)
}

/**
 * The preview's stand-in for a link: where it goes (`<pay host>/p/...`) and the "QR code generated on send" square
 * (API patch 107; before, a sample QR of the pay site's address), or null.
 */
async function previewPayLink(ctx: DocumentContext, environment?: PayEnvironment): Promise<{ displayUrl: string; qr: InlineImage | null } | null> {
  if (!ctx.payLinks) return null
  try {
    const base = payLinkBaseUrl(ctx.payLinks, environment ?? ctx.payLinks.environment)
    return { displayUrl: `${base.replace(/^https:\/\//, '')}/p/…`, qr: payQrPreviewImage() }
  } catch {
    // Pay site address not configured: the preview shows the no-link wording.
    return null
  }
}

/** The PDF of a rendered document, or the reason there is none. */
async function pdfOf(ctx: DocumentContext, includePdf: boolean, html: () => Promise<string>, options: ReturnType<typeof documentPdfOptions>): Promise<{ pdf: ArrayBuffer | null; pdfError: string | null }> {
  if (!includePdf) return { pdf: null, pdfError: null }
  const rendered = await renderPdf(ctx.pdfEnv, await html(), ctx.actor.requestId, options, ctx.fetcher)
  return { pdf: rendered.pdf, pdfError: rendered.pdf ? null : (rendered.error ?? 'PDF_RENDER_FAILED') }
}

const money = (value: number) => `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

// ---------------------------------------------------------------------------------------------------------------
// Invoice

/** Recipients and the sent copies of one invoice. */
export async function invoiceEmailInfo(ctx: DocumentContext, clientId: string, invoiceId: string): Promise<BillingEmailInfoData> {
  const record = await recordOf(ctx, clientId)
  const billTo = record.invoices.find((row) => row.id === invoiceId)?.billTo ?? null
  return emailInfo(ctx, clientId, 'invoice', (notes) => notes.invoiceId === invoiceId, billTo ? { name: billTo.name, email: billTo.email } : null)
}

/**
 * Builds the invoice email. `mode` 'preview' shows where the pay link goes; 'send' issues the email pay link first
 * (old step 0: "Pay link for this email ... Failure -> no link, not fatal"), so the PDF and the email carry it.
 */
async function prepareInvoice(ctx: DocumentContext, clientId: string, invoiceId: string, body: Pick<InvoiceEmailBody, 'subject' | 'message' | 'includeInvoiceBody' | 'officeId'>, mode: 'preview' | 'send') {
  const record = await recordOf(ctx, clientId)
  const practice = record.client.isPractice === true
  const invoice = record.invoices.find((row) => row.id === invoiceId)
  if (!invoice) throw new BillingDocumentError('VALIDATION_INVOICE_NOT_FOUND', 404, 'No such invoice on this client.')
  if (invoice.status === 'Void') throw new BillingDocumentError('VALIDATION_INVOICE_VOID', 422, 'A voided invoice cannot be emailed.')
  // Office state (migration 118): left out or null, the invoice's own office, else its client's.
  const letterhead = await letterheadFor(ctx, body.officeId ?? invoice.letterheadOfficeId)
  const base = invoiceReportFromRecord({ invoice, entries: record.timeEntries, clientNumber: record.client.clientNumber, staffOptions: record.staffOptions, accountInvoices: record.invoices, letterhead, billingPlans: record.billingPlans, matters: record.matters })
  let payOnline: { url: string; urlNote: string; qrDataUri?: string } = { url: '', urlNote: '' }
  let payLink: IssuedPayLink | null = null
  let payLinkError: string | null = null
  const inlineImages: InlineImage[] = []
  if (mode === 'preview') {
    // Preview shows where the link goes; the real link is created only when the email is sent.
    // A practice account's link is always the Stripe sandbox's (docs/19, 4.2).
    const sample = await previewPayLink(ctx, practice ? 'sandbox' : undefined)
    if (sample) {
      payOnline = { url: sample.displayUrl, urlNote: 'your secure link is created when this email is sent' }
      if (sample.qr) inlineImages.push(sample.qr)
    }
  } else if (ctx.payLinks) {
    try {
      const row = await ctx.payLinks.queries.invoiceById(invoiceId)
      if (!row) throw new BillingDocumentError('VALIDATION_INVOICE_NOT_FOUND', 404, 'No such invoice on this client.')
      payLink = await issuePayLink(ctx.payLinks, { invoice: row, clientNumber: record.client.clientNumber })
    } catch (error) {
      payLinkError = payLinkErrorCode(error)
      logLine('BILLING_DOCS:pay-link', ctx.actor.requestId, { invoice: invoice.invoiceNumber, error: payLinkError })
    }
    if (payLink) {
      // QR code of the same link for the PDF (SVG data URI); the same link as a PNG for the email body (email
      // clients block SVG and data images), sent inline as cid:kr-pay-qr. A failure leaves the placeholder.
      let qrDataUri: string | undefined
      try {
        qrDataUri = buildQrSvgDataUri(payLink.url)
      } catch (error) {
        logLine('BILLING_DOCS:qr', ctx.actor.requestId, { error: error instanceof Error ? error.message.slice(0, 120) : 'unknown' })
      }
      payOnline = { url: payLink.url.replace(/^https:\/\//, ''), urlNote: `your secure link · expires ${payLinkExpiryText(payLink.expiresAt)}`, ...(qrDataUri ? { qrDataUri } : {}) }
      const qr = await buildPayQrImage(payLink.url).catch(() => null)
      if (qr) inlineImages.push(qr)
    }
  }
  const report = { ...base, payOnline }
  const footer = emailFooter()
  const payQrSrc = inlineImages.length ? PAY_QR_CID_SRC : undefined
  const html = buildInvoiceEmailHtml({ report, message: body.message, footerHtml: footer.html, includeInvoiceBody: body.includeInvoiceBody, ...(payQrSrc ? { payQrSrc } : {}) })
  const text = buildInvoiceEmailText({ report, message: body.message, footerText: footer.text, includeInvoiceBody: body.includeInvoiceBody })
  const email = practiceMarked(practice, { html, text, subject: tagEmailSubject(body.subject || `Invoice #${invoice.invoiceNumber} from ${letterhead.firmName}`, invoice.matterNumber) })
  return { record, invoice, letterhead, report, ...email, payLink, payLinkError, inlineImages, practice }
}

/** The invoice email as it will look. Sends and stores nothing (no pay link is issued). */
export async function previewInvoiceEmail(ctx: DocumentContext, clientId: string, invoiceId: string, body: InvoiceEmailBody): Promise<BillingEmailPreviewData> {
  const prepared = await prepareInvoice(ctx, clientId, invoiceId, body, 'preview')
  return { subject: prepared.subject, html: withImagesInline(prepared.html, [...emailFooter().inlineImages, ...prepared.inlineImages]) }
}

/** Sends the invoice: PDF, stored copy, email, `sent_at` (locks it), WorkStream entry. */
export async function sendInvoiceEmail(ctx: DocumentContext, clientId: string, invoiceId: string, body: InvoiceEmailBody): Promise<BillingEmailSentData> {
  requireReadyToSend(ctx)
  const to = recipientsOf(body.to)
  if (!body.subject.trim()) throw new BillingDocumentError('VALIDATION_MISSING_SUBJECT', 422, 'The email needs a subject.')
  await requirePracticeAllowed(ctx, clientId, [...to, ...body.cc])
  const { record, invoice, letterhead, report, html, text, subject, payLink, payLinkError, inlineImages, practice } = await prepareInvoice(ctx, clientId, invoiceId, body, 'send')
  const { pdf, pdfError } = await pdfOf(ctx, body.includePdf, async () => practicePdfHtml(practice, await renderInvoiceDocumentHtml(report)), documentPdfOptions(letterhead, 'Invoice'))
  const names = await ctx.docs.clientNames(clientId)
  const sentAt = ctx.now().toISOString()
  const baseName = buildInvoiceFileBaseName({ invoiceNumber: invoice.invoiceNumber, status: 'sent', date: sentAt, clientNumber: record.client.clientNumber, firstName: names?.first_name, lastName: names?.last_name, displayName: record.client.displayName, amount: report.balanceDue })
  return storeAndSend(
    ctx,
    {
      kind: 'invoice',
      clientId,
      clientNumber: record.client.clientNumber,
      matterId: invoice.matterId,
      matterNumber: invoice.matterNumber,
      keyPath: ['clients', record.client.clientNumber, 'matters', invoice.matterNumber, 'invoices', invoice.invoiceNumber],
      ownerType: 'matter',
      ownerId: invoice.matterId,
      title: `Invoice #${invoice.invoiceNumber} sent ${sentAt.slice(0, 10)}`,
      baseName,
      subject,
      to,
      cc: body.cc,
      html,
      text,
      pdf,
      pdfError,
      notes: { invoiceId, invoiceNumber: invoice.invoiceNumber, clientNumber: record.client.clientNumber, matterNumber: invoice.matterNumber, subject, to, cc: body.cc, sentBy: ctx.actor.displayName, sentByUserId: ctx.actor.userId, includeInvoiceBody: body.includeInvoiceBody, includePdf: body.includePdf, pdfError, text, balanceDue: report.balanceDue, dueDate: report.dueDate, officeId: letterhead.officeId, payLinkPrid: payLink?.prid ?? null, payLinkError },
      payLink,
      payLinkError,
      inlineImages,
      workstreamTitle: `Invoice #${invoice.invoiceNumber} emailed to`,
      workstreamLines: [
        `Sent by ${ctx.actor.displayName} via KR Homebase.`,
        `Subject: ${subject}`,
        body.cc.length ? `Cc: ${body.cc.join(', ')}` : '',
        `Balance due: ${money(report.balanceDue)} · due ${report.dueDate}`,
        body.includePdf ? (pdfError ? `PDF attachment failed: ${pdfError}` : 'PDF invoice attached') : 'No PDF attached',
        body.includeInvoiceBody ? 'Invoice included in the email body' : 'Invoice not included in the email body',
        payLink ? `Online pay link ${payLink.prid} included` : payLinkError ? `No online pay link: ${payLinkError}` : '',
      ],
    },
    // Step 4: the invoice is sent, and a draft becomes locked.
    (stampedAt) => ctx.docs.markInvoiceSent(invoiceId, stampedAt, audit(ctx, 'INVOICE_SENT', 'invoice', invoiceId, clientId, { sentAt: stampedAt })),
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Statement of Account

/** Recipients and the sent statements of the client (or one matter). */
export async function statementEmailInfo(ctx: DocumentContext, clientId: string, matterId: string | null): Promise<BillingEmailInfoData> {
  return emailInfo(ctx, clientId, 'statement', (notes) => (notes.matterId ?? null) === matterId)
}

async function prepareStatement(ctx: DocumentContext, clientId: string, body: Pick<StatementEmailBody, 'subject' | 'message' | 'includeStatementBody' | 'officeId' | 'matterId'>) {
  const record = await recordOf(ctx, clientId)
  const matter = body.matterId ? record.matters.find((row) => row.id === body.matterId) : null
  if (body.matterId && !matter) throw new BillingDocumentError('VALIDATION_MATTER_NOT_ASSIGNED_TO_CLIENT', 422, 'That matter is not this client\'s.')
  const letterhead = await letterheadFor(ctx, body.officeId ?? record.client.defaultOfficeId)
  const report = buildStatementOfAccountData({ clientNumber: record.client.clientNumber, clientDisplayName: record.client.displayName, matters: record.matters, ledgerEntries: record.ledgerEntries, trustEntries: record.trustEntries, invoices: record.invoices, matterFilter: matter?.matterNumber ?? 'ALL', letterhead, statementDate: ctx.now(), payOnline: { url: '', urlNote: '' } })
  const footer = emailFooter()
  const html = buildStatementEmailHtml({ report, message: body.message, footerHtml: footer.html, includeStatementBody: body.includeStatementBody })
  const text = buildStatementEmailText({ report, message: body.message, footerText: footer.text, includeStatementBody: body.includeStatementBody })
  const tagMatter = matter?.matterNumber ?? `${record.client.clientNumber}.0`
  const practice = record.client.isPractice === true
  const email = practiceMarked(practice, { html, text, subject: tagEmailSubject(body.subject || `Statement of Account from ${letterhead.firmName}`, tagMatter) })
  return { record, matter, letterhead, report, ...email, tagMatter, practice }
}

/** The statement email as it will look. Sends and stores nothing. */
export async function previewStatementEmail(ctx: DocumentContext, clientId: string, body: StatementEmailBody): Promise<BillingEmailPreviewData> {
  const prepared = await prepareStatement(ctx, clientId, body)
  return { subject: prepared.subject, html: withImagesInline(prepared.html, emailFooter().inlineImages) }
}

/** Sends the Statement of Account: PDF, stored copy, email, WorkStream entry (no lock). */
export async function sendStatementEmail(ctx: DocumentContext, clientId: string, body: StatementEmailBody): Promise<BillingEmailSentData> {
  requireReadyToSend(ctx)
  const to = recipientsOf(body.to)
  if (!body.subject.trim()) throw new BillingDocumentError('VALIDATION_MISSING_SUBJECT', 422, 'The email needs a subject.')
  await requirePracticeAllowed(ctx, clientId, [...to, ...body.cc])
  const { record, matter, letterhead, report, html, text, subject, tagMatter, practice } = await prepareStatement(ctx, clientId, body)
  const { pdf, pdfError } = await pdfOf(ctx, body.includePdf, async () => practicePdfHtml(practice, await renderStatementDocumentHtml(report)), documentPdfOptions(letterhead, 'Statement of Account'))
  const names = await ctx.docs.clientNames(clientId)
  const sentAt = ctx.now().toISOString()
  const clientNumber = record.client.clientNumber
  return storeAndSend(ctx, {
    kind: 'statement',
    clientId,
    clientNumber,
    matterId: matter?.id ?? null,
    matterNumber: tagMatter,
    keyPath: matter ? ['clients', clientNumber, 'matters', matter.matterNumber, 'statements'] : ['clients', clientNumber, 'statements'],
    ownerType: matter ? 'matter' : 'client',
    ownerId: matter?.id ?? clientId,
    title: `Statement of Account${matter ? ` ${matter.matterNumber}` : ''} sent ${sentAt.slice(0, 10)}`,
    baseName: buildStatementFileBaseName({ date: sentAt, scopeNumber: matter?.matterNumber ?? clientNumber, firstName: names?.first_name, lastName: names?.last_name, displayName: record.client.displayName, amount: report.closingBalance }),
    subject,
    to,
    cc: body.cc,
    html,
    text,
    pdf,
    pdfError,
    notes: { matterId: matter?.id ?? null, matterNumber: matter?.matterNumber ?? null, clientNumber, subject, to, cc: body.cc, sentBy: ctx.actor.displayName, sentByUserId: ctx.actor.userId, includeStatementBody: body.includeStatementBody, includePdf: body.includePdf, pdfError, text, closingBalance: report.closingBalance, officeId: letterhead.officeId },
    workstreamTitle: `Statement of Account emailed to`,
    workstreamLines: [
      `Sent by ${ctx.actor.displayName} via KR Homebase.`,
      `Subject: ${subject}`,
      body.cc.length ? `Cc: ${body.cc.join(', ')}` : '',
      `Balance: ${money(report.closingBalance)} · ${matter ? `matter ${matter.matterNumber}` : 'all matters'}`,
      body.includePdf ? (pdfError ? `PDF attachment failed: ${pdfError}` : 'PDF statement attached') : 'No PDF attached',
    ],
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Payment Receipt

async function prepareReceipt(ctx: DocumentContext, clientId: string, paymentId: string, officeId: string | null | undefined) {
  const record = await recordOf(ctx, clientId)
  const payment = record.payments.find((row) => row.id === paymentId)
  if (!payment) throw new BillingDocumentError('VALIDATION_PAYMENT_NOT_FOUND', 404, 'No such payment on this client.')
  if (payment.voided) throw new BillingDocumentError('VALIDATION_PAYMENT_VOIDED', 422, 'A voided payment has no receipt.')
  const letterhead = await letterheadFor(ctx, officeId ?? paymentOffice(payment, record))
  const receipt = receiptFromRecord(payment, record, letterhead, ctx.now())
  return { record, payment, letterhead, receipt }
}

/** Bill to (Dec 2, 2026): who paid, when that is not the client: the person a receipt or refund notice goes to. */
function payerContact(payment: Parameters<typeof payerOfPayment>[0], record: Parameters<typeof payerOfPayment>[1]): { name: string; email: string | null } | null {
  const payer = payerOfPayment(payment, record)
  return payer ? { name: payer.name, email: payer.email } : null
}

/** Recipients, the receipt details, the default subject and message, and the sent receipts of one payment. */
export async function receiptEmailInfo(ctx: DocumentContext, clientId: string, paymentId: string): Promise<BillingReceiptInfoData> {
  const { receipt, record, payment } = await prepareReceipt(ctx, clientId, paymentId, null)
  const info = await emailInfo(ctx, clientId, 'receipt', (notes) => notes.paymentId === paymentId, payerContact(payment, record))
  return { ...info, details: paymentDetailsFor(receipt), defaultSubject: defaultReceiptSubject(receipt), defaultMessage: defaultReceiptMessage(receipt) }
}

function receiptEmail(receipt: ReturnType<typeof receiptFromRecord>, message: string, payLink: ReceiptPayLink | null = null) {
  const footer = emailFooter()
  return { html: buildReceiptEmailHtml({ receipt, message, footerHtml: footer.html, payLink }), text: buildReceiptEmailText({ receipt, message, footerText: footer.text, payLink }) }
}

/**
 * The Stripe environment of a receipt's new link: the payment's own (a Stripe payment), else the server's; always
 * the sandbox for a practice account (docs/19, 4.2).
 */
function receiptEnvironment(ctx: DocumentContext, sourceSystem: string | null, practice = false): PayEnvironment | undefined {
  if (practice) return 'sandbox'
  if (sourceSystem === 'stripe_live') return 'live'
  if (sourceSystem === 'stripe_sandbox') return 'sandbox'
  return ctx.payLinks?.environment
}

/**
 * The receipt's "Balance remaining" link (old step 0 of `krPaymentNotice.ts`): in a preview a placeholder and a sample
 * QR when $0.50 or more is open; when sending, a new account link (which revokes the client's older open email link).
 * A failure leaves the receipt without the box (`payLinkError`), never stops it.
 *
 * Bill to (Dec 2, 2026): the receipt of someone else's payment never carries the client's account link. It carries a
 * link for what is left on the invoice titled to them (`payment.invoiceId`), or none.
 */
async function receiptPayLinkFor(ctx: DocumentContext, clientId: string, clientNumber: string, payment: Pick<BillingPayment, 'invoiceId' | 'payerName' | 'sourceSystem'>, record: Parameters<typeof payerOfPayment>[1], mode: 'preview' | 'send', practice = false) {
  let payLink: IssuedPayLink | null = null
  let payLinkError: string | null = null
  let receiptPayLink: ReceiptPayLink | null = null
  const inlineImages: InlineImage[] = []
  if (!ctx.payLinks) return { payLink, payLinkError, receiptPayLink, inlineImages }
  const environment = receiptEnvironment(ctx, payment.sourceSystem, practice)
  const invoiceOnly = Boolean(payerOfPayment(payment, record))
  try {
    if (mode === 'preview') {
      const balance = !invoiceOnly ? await openAccountBalance(ctx.payLinks, clientId) : payment.invoiceId ? openInvoiceBalance(await ctx.payLinks.queries.invoiceById(payment.invoiceId)) : 0
      const sample = balance >= 0.5 ? await previewPayLink(ctx, environment) : null
      if (sample) {
        if (sample.qr) inlineImages.push(sample.qr)
        receiptPayLink = { url: '', displayUrl: sample.displayUrl, balance, invoiceOnly, expires: 'when sent', ...(sample.qr ? { qrSrc: PAY_QR_CID_SRC } : {}) }
      }
    } else {
      const issued = !invoiceOnly ? await issueAccountPayLink(ctx.payLinks, clientId, clientNumber, environment) : payment.invoiceId ? await issueInvoicePayLink(ctx.payLinks, payment.invoiceId, clientNumber, environment) : null
      if (issued) {
        payLink = issued.link
        const qr = await buildPayQrImage(issued.link.url).catch(() => null)
        if (qr) inlineImages.push(qr)
        receiptPayLink = { url: issued.link.url, displayUrl: issued.link.url.replace(/^https:\/\//, ''), balance: issued.balance, invoiceOnly, expires: payLinkExpiryText(issued.link.expiresAt), ...(qr ? { qrSrc: PAY_QR_CID_SRC } : {}) }
      }
    }
  } catch (error) {
    payLinkError = payLinkErrorCode(error)
    logLine('BILLING_DOCS:receipt-pay-link', ctx.actor.requestId, { error: payLinkError })
  }
  return { payLink, payLinkError, receiptPayLink, inlineImages }
}

/** The receipt email as it will look. Sends and stores nothing (no pay link is issued). */
export async function previewReceiptEmail(ctx: DocumentContext, clientId: string, paymentId: string, body: ReceiptEmailBody): Promise<BillingEmailPreviewData> {
  const { record, payment, receipt } = await prepareReceipt(ctx, clientId, paymentId, body.officeId)
  const practice = record.client.isPractice === true
  const link = await receiptPayLinkFor(ctx, clientId, record.client.clientNumber, payment, record, 'preview', practice)
  const email = practiceMarked(practice, { ...receiptEmail(receipt, body.message || defaultReceiptMessage(receipt), link.receiptPayLink), subject: tagEmailSubject(body.subject || defaultReceiptSubject(receipt), payment.matterNumber) })
  return { subject: email.subject, html: withImagesInline(email.html, [...emailFooter().inlineImages, ...link.inlineImages]) }
}

/** Sends the payment receipt: PDF, stored copy, email, WorkStream entry. */
export async function sendReceiptEmail(ctx: DocumentContext, clientId: string, paymentId: string, body: ReceiptEmailBody): Promise<BillingEmailSentData> {
  requireReadyToSend(ctx)
  const to = recipientsOf(body.to)
  const practice = await requirePracticeAllowed(ctx, clientId, [...to, ...body.cc])
  const { record, payment, letterhead, receipt } = await prepareReceipt(ctx, clientId, paymentId, body.officeId)
  const link = await receiptPayLinkFor(ctx, clientId, record.client.clientNumber, payment, record, 'send', practice)
  const email = practiceMarked(practice, { ...receiptEmail(receipt, body.message || defaultReceiptMessage(receipt), link.receiptPayLink), subject: tagEmailSubject(body.subject || defaultReceiptSubject(receipt), payment.matterNumber) })
  const subject = email.subject
  const { pdf, pdfError } = await pdfOf(ctx, body.includePdf, async () => practicePdfHtml(practice, await renderReceiptDocumentHtml(receipt)), documentPdfOptions(letterhead, 'Payment Receipt'))
  const names = await ctx.docs.clientNames(clientId)
  const sentAt = ctx.now().toISOString()
  const clientNumber = record.client.clientNumber
  return storeAndSend(ctx, {
    kind: 'receipt',
    clientId,
    clientNumber,
    matterId: payment.matterId,
    matterNumber: payment.matterNumber,
    keyPath: payment.matterNumber ? ['clients', clientNumber, 'matters', payment.matterNumber, 'payments'] : ['clients', clientNumber, 'payments'],
    ownerType: 'client',
    ownerId: clientId,
    title: `Payment Receipt ${payment.paymentNumber} sent ${sentAt.slice(0, 10)}`,
    baseName: buildReceiptFileBaseName({ date: sentAt, scopeNumber: payment.matterNumber || clientNumber, firstName: names?.first_name, lastName: names?.last_name, displayName: record.client.displayName, amount: payment.amount }),
    subject,
    to,
    cc: body.cc,
    html: email.html,
    text: email.text,
    pdf,
    pdfError,
    notes: { paymentId, paymentNumber: payment.paymentNumber, clientNumber, matterNumber: payment.matterNumber, subject, to, cc: body.cc, sentBy: ctx.actor.displayName, sentByUserId: ctx.actor.userId, includePdf: body.includePdf, pdfError, text: email.text, amount: payment.amount, officeId: letterhead.officeId, payLinkPrid: link.payLink?.prid ?? null, payLinkError: link.payLinkError },
    payLink: link.payLink,
    payLinkError: link.payLinkError,
    inlineImages: link.inlineImages,
    workstreamTitle: `Payment Receipt emailed to`,
    workstreamLines: [`Sent by ${ctx.actor.displayName} via KR Homebase.`, `Subject: ${subject}`, body.cc.length ? `Cc: ${body.cc.join(', ')}` : '', `Payment ${payment.paymentNumber}: ${money(payment.amount)}`, body.includePdf ? (pdfError ? `PDF attachment failed: ${pdfError}` : 'PDF receipt attached') : 'No PDF attached', link.payLink ? `Online pay link ${link.payLink.prid} for the balance left` : ''],
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Refund notice (Billing part 7e)

/** The voided payment, its refund notice and the letterhead; a payment with no recorded refund is refused. */
/** Office state (migration 118): a payment's documents carry its invoice's office, else the client's. */
function paymentOffice(payment: { invoiceId?: string | null }, record: Omit<BillingRecord, 'viewer'>): string | null {
  const invoice = payment.invoiceId ? record.invoices.find((row) => row.id === payment.invoiceId) : null
  return invoice?.letterheadOfficeId ?? record.client.defaultOfficeId ?? null
}

async function prepareRefundNotice(ctx: DocumentContext, clientId: string, paymentId: string, officeId: string | null | undefined) {
  const record = await recordOf(ctx, clientId)
  const payment = record.payments.find((row) => row.id === paymentId)
  if (!payment) throw new BillingDocumentError('VALIDATION_PAYMENT_NOT_FOUND', 404, 'No such payment on this client.')
  const letterhead = await letterheadFor(ctx, officeId ?? paymentOffice(payment, record))
  const notice = refundNoticeFromRecord(payment, record, letterhead)
  if (!notice || !payment.refund) throw new BillingDocumentError('VALIDATION_PAYMENT_HAS_NO_REFUND', 422, 'This payment was not refunded through Stripe, so there is no refund notice.')
  return { record, payment, refund: payment.refund, letterhead, notice }
}

/** Recipients, the refund, the default subject and message, and the sent refund notices of one payment. */
export async function refundNoticeEmailInfo(ctx: DocumentContext, clientId: string, paymentId: string): Promise<BillingRefundNoticeInfoData> {
  const { notice, refund, record, payment } = await prepareRefundNotice(ctx, clientId, paymentId, null)
  const info = await emailInfo(ctx, clientId, 'refund', (notes) => notes.paymentId === paymentId, payerContact(payment, record))
  return { ...info, refund, defaultSubject: defaultRefundSubject(notice), defaultMessage: defaultRefundMessage(notice) }
}

function refundEmail(notice: NonNullable<ReturnType<typeof refundNoticeFromRecord>>, message: string) {
  const footer = emailFooter()
  return { html: buildRefundEmailHtml({ notice, message, footerHtml: footer.html }), text: buildRefundEmailText({ notice, message, footerText: footer.text }) }
}

/** The refund notice email as it will look. Sends and stores nothing. */
export async function previewRefundNoticeEmail(ctx: DocumentContext, clientId: string, paymentId: string, body: RefundNoticeEmailBody): Promise<BillingEmailPreviewData> {
  const { record, payment, notice } = await prepareRefundNotice(ctx, clientId, paymentId, body.officeId)
  const email = practiceMarked(record.client.isPractice === true, { ...refundEmail(notice, body.message || defaultRefundMessage(notice)), subject: tagEmailSubject(body.subject || defaultRefundSubject(notice), payment.matterNumber) })
  return { subject: email.subject, html: withImagesInline(email.html, emailFooter().inlineImages) }
}

/** Sends the refund notice: stored copy (the email HTML), email, WorkStream entry. No PDF (as before). */
export async function sendRefundNoticeEmail(ctx: DocumentContext, clientId: string, paymentId: string, body: RefundNoticeEmailBody): Promise<BillingEmailSentData> {
  requireReadyToSend(ctx)
  const to = recipientsOf(body.to)
  const practice = await requirePracticeAllowed(ctx, clientId, [...to, ...body.cc])
  const { record, payment, letterhead, notice } = await prepareRefundNotice(ctx, clientId, paymentId, body.officeId)
  const email = practiceMarked(practice, { ...refundEmail(notice, body.message || defaultRefundMessage(notice)), subject: tagEmailSubject(body.subject || defaultRefundSubject(notice), payment.matterNumber) })
  const subject = email.subject
  const names = await ctx.docs.clientNames(clientId)
  const sentAt = ctx.now().toISOString()
  const clientNumber = record.client.clientNumber
  const amountLine = `Refund: ${paymentEmailMoney(notice.refundAmount)} (${notice.refundId})${notice.arn ? ` · ARN ${notice.arn}` : ''}`
  return storeAndSend(ctx, {
    kind: 'refund',
    clientId,
    clientNumber,
    matterId: payment.matterId || null,
    matterNumber: payment.matterNumber,
    keyPath: payment.matterNumber ? ['clients', clientNumber, 'matters', payment.matterNumber, 'payments'] : ['clients', clientNumber, 'payments'],
    ownerType: 'client',
    ownerId: clientId,
    title: `Refund Notice ${payment.paymentNumber} sent ${sentAt.slice(0, 10)}`,
    // Old `noticeFileBaseName`: "Refund Notice (sent) 2026-09-26 [306.1] Krueger, Dan - $300.00 - Krueger-Richard".
    baseName: buildRefundNoticeFileBaseName({ date: sentAt, scopeNumber: payment.matterNumber || clientNumber, firstName: names?.first_name, lastName: names?.last_name, displayName: record.client.displayName, amount: notice.refundAmount }),
    subject,
    to,
    cc: body.cc,
    html: email.html,
    text: email.text,
    pdf: null,
    pdfError: null,
    notes: { paymentId, paymentNumber: payment.paymentNumber, invoiceId: payment.invoiceId, invoiceNumber: payment.invoiceNumber, clientNumber, matterNumber: payment.matterNumber, subject, to, cc: body.cc, sentBy: ctx.actor.displayName, sentByUserId: ctx.actor.userId, text: email.text, refundId: notice.refundId, arn: notice.arn, refundAmount: notice.refundAmount, officeId: letterhead.officeId },
    workstreamTitle: `Refund Notice emailed to`,
    workstreamLines: [
      `Sent by ${ctx.actor.displayName} via KR Homebase.`,
      `Subject: ${subject}`,
      body.cc.length ? `Cc: ${body.cc.join(', ')}` : '',
      `Payment ${payment.paymentNumber}${payment.invoiceNumber ? ` · Invoice #${payment.invoiceNumber}` : ''}`,
      amountLine,
    ],
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Stored copies: re-send and read

const TYPE_TO_KIND = Object.fromEntries(Object.entries(BILLING_DOCUMENT_TYPES).map(([kind, type]) => [type, kind])) as Record<string, Kind>

async function storedFiles(ctx: DocumentContext, clientId: string, numberOrId: string) {
  const row = await ctx.docs.findDocument(clientId, numberOrId)
  if (!row || row.storage_status === 'deleted') throw new BillingDocumentError('BILLING_DOCUMENT_NOT_FOUND', 404, 'No such stored document on this client.')
  const notes = documentNotes(row)
  const noted = Array.isArray(notes.files) ? (notes.files as Array<{ mediaId?: unknown }>).map((file) => file.mediaId).filter((id): id is string => typeof id === 'string') : []
  const files = await ctx.docs.documentFiles(Array.from(new Set([...(row.primary_media_asset_id ? [row.primary_media_asset_id] : []), ...noted])))
  return { row, notes, files }
}

/** Reads one stored file's bytes; a missing storage or object is reported. */
async function readStored(ctx: DocumentContext, key: string): Promise<ArrayBuffer> {
  if (!ctx.storage) throw new BillingDocumentError('BILLING_DOCUMENT_STORAGE_UNAVAILABLE', 503, 'Document storage is not set up on this server.')
  const object = await ctx.storage.get(key)
  if (!object) throw new BillingDocumentError('BILLING_DOCUMENT_FILE_MISSING', 404, 'The stored file is missing.')
  return object.body
}

/** Sends the exact stored HTML and PDF of an earlier copy again (no re-render, no new document). */
export async function resendDocument(ctx: DocumentContext, clientId: string, numberOrId: string, body: BillingDocumentResendBody): Promise<BillingEmailSentData> {
  requireReadyToSend(ctx)
  const { row, notes, files } = await storedFiles(ctx, clientId, numberOrId)
  const kind = TYPE_TO_KIND[row.document_type ?? '']
  if (!kind) throw new BillingDocumentError('BILLING_DOCUMENT_NOT_FOUND', 404, 'That stored document is not an invoice, statement or receipt.')
  const htmlFile = files.find((file) => file.content_type.startsWith('text/html'))
  if (!htmlFile) throw new BillingDocumentError('BILLING_DOCUMENT_HAS_NO_HTML', 422, 'The stored copy has no email to send again.')
  const pdfFile = files.find((file) => file.content_type === 'application/pdf')
  const html = new TextDecoder().decode(await readStored(ctx, htmlFile.r2_key))
  const pdf = pdfFile ? await readStored(ctx, pdfFile.r2_key) : null
  // The stored email references its pictures by cid: the copy's own (API patch 107), else (an older copy) the QR
  // rebuilt from the link it wraps; `sendMail` adds the current footer logo when the copy has none.
  const stored = await storedEmailImages(ctx, notes, files)
  const qrHref = stored.some((image) => image.contentId === PAY_QR_CONTENT_ID) ? null : findPayQrHref(html)
  const qr = qrHref ? await buildPayQrImage(qrHref).catch(() => null) : null
  const to = body.to.length ? recipientsOf(body.to) : recipientsOf(strings(notes.to))
  // A practice account's copy goes again only to staff (docs/19, 4.3); its stored email already carries the line.
  await requirePracticeAllowed(ctx, clientId, [...to, ...body.cc])
  const subject = typeof notes.subject === 'string' && notes.subject ? notes.subject : `${KIND_LABEL[kind]} from Krueger & Richard`
  const clientNumber = typeof notes.clientNumber === 'string' ? notes.clientNumber : ''
  const matterNumber = typeof notes.matterNumber === 'string' ? notes.matterNumber : `${clientNumber}.0`
  const messageId = await sendMail(ctx, kind, { to, cc: body.cc, subject, html, text: typeof notes.text === 'string' ? notes.text : `${KIND_LABEL[kind]} — see the attached PDF.`, clientNumber, matterNumber, attachments: pdf && pdfFile ? [{ filename: pdfFile.original_filename || `${KIND_LABEL[kind]}.pdf`, contentType: 'application/pdf', base64: toBase64(pdf) }] : [], inlineImages: [...stored, ...(qr ? [qr] : [])] })
  const url = documentFileUrl(clientId, row)
  const sentTo = await recipientNames(ctx, clientId, to)
  const workstream = await recordWorkstream(ctx, {
    clientId,
    matterId: row.matter_id,
    title: `${KIND_LABEL[kind]} re-sent to ${sentTo.names}`,
    lines: [`Re-sent by ${ctx.actor.displayName} via KR Homebase.`, `To: ${sentTo.lines}`, `Subject: ${subject}`, body.cc.length ? `Cc: ${body.cc.join(', ')}` : '', `Stored copy: ${row.document_number ?? row.id}`, messageId ? `Gmail message id: ${messageId}` : ''],
    documentId: row.id,
    documentUrl: url,
    documentLabel: `${KIND_LABEL[kind]} — sent copy ${row.document_number ?? ''}`.trim(),
  })
  logLine('BILLING_DOCS:resent', ctx.actor.requestId, { kind, document: row.document_number ?? row.id, to: to.length, pdf: Boolean(pdf) })
  return { sent: true, resent: true, messageId, to, cc: body.cc, subject, documentId: row.id, documentNumber: row.document_number, documentUrl: url, pdfAttached: Boolean(pdf), pdfError: null, ...workstream }
}

/** One stored file: the PDF when there is one (or `format`), else the email HTML. */
export async function readDocumentFile(ctx: DocumentContext, clientId: string, numberOrId: string, format: 'pdf' | 'html' | undefined): Promise<{ body: ArrayBuffer; contentType: string; filename: string }> {
  const { notes, files } = await storedFiles(ctx, clientId, numberOrId)
  const pdf = files.find((file) => file.content_type === 'application/pdf')
  const html = files.find((file) => file.content_type.startsWith('text/html'))
  const chosen = format === 'html' ? html : format === 'pdf' ? pdf : (pdf ?? html)
  if (!chosen) throw new BillingDocumentError('BILLING_DOCUMENT_FILE_MISSING', 404, 'The stored document has no such file.')
  const stored = await readStored(ctx, chosen.r2_key)
  const filename = chosen.original_filename || `document.${format ?? 'pdf'}`
  if (chosen !== html) return { body: stored, contentType: chosen.content_type, filename }
  const viewed = await viewableEmailHtml(new TextDecoder().decode(stored), await storedEmailImages(ctx, notes, files))
  return { body: new TextEncoder().encode(viewed).buffer as ArrayBuffer, contentType: chosen.content_type, filename }
}

/**
 * The stored email as a browser can show it (API patch 106). The stored copy is the email exactly as sent, so its
 * footer logo and pay QR are `cid:` images that only a mail program can resolve; opened in KR Homebase (the sent
 * copy's "email" link, Preview sent email, the WorkStream entry's stored copy) they showed as broken images. They
 * are put in as data addresses; the stored bytes never change.
 *
 * API patch 107 (the requester, Dec 5, 2026): the pictures are the ones the email was sent with (`sentImages`, kept
 * with the copy). A copy stored before then has none, so it gets the current footer logo and a QR rebuilt from the
 * link it wraps, as a re-send of it does.
 *
 * @param html - The stored email HTML.
 * @param sentImages - The pictures stored with the copy (`storedEmailImages`), empty for an older copy.
 * @returns The HTML with every picture it can resolve as a data address.
 */
export async function viewableEmailHtml(html: string, sentImages: readonly InlineImage[] = []): Promise<string> {
  const own = withImagesInline(html, sentImages)
  if (!own.includes('cid:')) return own
  const qrHref = findPayQrHref(own)
  const qr = qrHref ? await buildPayQrImage(qrHref).catch(() => null) : null
  return withImagesInline(own, [...emailFooter().inlineImages, ...(qr ? [qr] : [])])
}

/**
 * The pictures stored with a sent copy (API patch 107): each file whose notes entry has a `contentId`. A picture
 * that cannot be read is left out, so the caller falls back to a rebuilt one.
 */
async function storedEmailImages(ctx: DocumentContext, notes: Record<string, unknown>, files: readonly MediaRow[]): Promise<InlineImage[]> {
  const contentIds = new Map<string, string>()
  for (const entry of Array.isArray(notes.files) ? (notes.files as Array<{ mediaId?: unknown; contentId?: unknown }>) : []) {
    if (typeof entry.mediaId === 'string' && typeof entry.contentId === 'string' && entry.contentId) contentIds.set(entry.mediaId, entry.contentId)
  }
  const rVal: InlineImage[] = []
  for (const file of files) {
    const contentId = contentIds.get(file.id)
    if (!contentId) continue
    const bytes = await readStored(ctx, file.r2_key).catch(() => null)
    if (bytes) rVal.push({ contentId, contentType: file.content_type, filename: file.original_filename || `${contentId}.png`, base64: toBase64(bytes) })
  }
  return rVal
}

// ---------------------------------------------------------------------------------------------------------------
// Sample PDF

/** Renders one sample document to PDF with the firm's letterhead (not stored). */
export async function renderSamplePdf(ctx: DocumentContext, body: BillingSamplePdfBody): Promise<ArrayBuffer> {
  const letterhead = await letterheadFor(ctx, body.officeId)
  const [html, label] =
    body.document === 'statement'
      ? [await renderStatementDocumentHtml(buildSampleStatement(letterhead)), 'Statement of Account']
      : body.document === 'receipt'
        ? [await renderReceiptDocumentHtml(buildSampleReceipt(letterhead)), 'Payment Receipt']
        : [await renderInvoiceDocumentHtml(buildSampleInvoice(letterhead)), 'Invoice']
  const rendered = await renderPdf(ctx.pdfEnv, html, ctx.actor.requestId, documentPdfOptions(letterhead, label), ctx.fetcher)
  if (!rendered.pdf) throw new BillingDocumentError('BILLING_SAMPLE_PDF_FAILED', 502, 'The PDF could not be made.', { pdfError: rendered.error ?? null })
  return rendered.pdf
}
