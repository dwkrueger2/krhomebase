'use client'
// file: apps/web/features/billing/components/BillingPrintView.client.tsx
/**
 * BillingPrintView — the client side of the print-view route. It resolves the
 * requested document (sample fixture or localStorage handoff), lets staff switch
 * the invoice template and letterhead, paginates the document onto Letter pages
 * with PaginatedPrintPreview, and offers Print / Close.
 *
 * State ownership: this component owns option/letterhead/page-count state; the
 * templates are pure renderers.
 *
 * Ported from the old `KR-Billing/Invoicing/BillingPrintView.client.tsx` (Billing part 7b of
 * `docs/API/Billing_Audit.md`). Placed by `app/print/[document]/page.tsx`, which checks the session and passes the
 * firm profile.
 *
 * Changed from the old view:
 *  - Letterhead: one button per firm office that has an address, labeled with its badge (`letterheadChoices`), built
 *    from the firm profile (`buildLetterhead`, decision B5); the old view had the fixed Texas and Kansas pair. The
 *    letterhead the screen handed over is always replaced by the chosen office's, so a document prints the firm
 *    profile as it is now. The running footer reads the profile too ("<firm name> · <tagline>").
 *  - Not here yet: Send (the email dialogs, part 7c) and the print pay link with its QR code (the old first Print
 *    click issued one through `billing/print-pay-link`; part 7d). Print prints the placeholder pay block.
 *  - Printing no longer adds the old `printing-report` class to <body>: this page has no application frame or
 *    banner to hide, and the module CSS hides the toolbar.
 *  - Close falls back to the Billing section (`/?section=billing`) when the browser keeps the tab open.
 *  - Billing part 7c (Nov 16, 2026): Send is back as in the old view, for a real invoice or statement handed off with
 *    its send context: it opens `SendInvoiceDialog` or `SendStatementDialog` with the report on screen (for the
 *    default message) and the chosen letterhead office as `officeId`, so the emailed copy carries the same letterhead
 *    (the API builds the document from the record; the old view sent the report itself). A sent email leaves a
 *    screen-only notice above the pages.
 *  - Billing part 7d (Nov 16, 2026): print links are back, as in the old view. For a real invoice (handed off with its
 *    send context), the first Print click asks the server for a pay link coded 'print' (`issuePrintPayLink`,
 *    `POST .../invoices/{id}/print-pay-link`), puts its QR code and link on the page, waits for the pages to re-lay out,
 *    then prints. Later prints from the same tab reuse that link. The client's emailed link stays valid; both pay toward
 *    the same account. No link (draft, nothing due, a payment waiting to post) prints the placeholder and says why.
 *    Preview and the samples never issue a link.
 *  - Web patch 678 (the requester, Dec 7, 2026: "a Diagonal DRAFT in watermark when printing an invoice that is not
 *    locked or sent", a "Draft" placeholder for the QR code, and in Dev Mode a warning): a draft invoice (the
 *    handoff's `draft`) is drawn with "DRAFT" across every page (`PaginatedPrintPreview`'s `watermark`, on screen and
 *    on paper) and "QR code generated when sent" where the code goes (`qrNote`); Print asks for no pay link (the API
 *    refuses one for a draft) and the note above the pages says so. On the Dev Mode server (`pnpm dev`) a locked
 *    invoice asks for no pay link either (a printed link would be a real one, issued from a development computer): a
 *    warning says invoices for clients are not printed from it, and the QR box says why it is empty.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { FirmProfile } from '@krhomebase/contracts'
import InvoiceReportOption1 from '@krhomebase/documents/invoice-option-1'
import InvoiceReportOption2 from '@krhomebase/documents/invoice-option-2'
import { buildLetterhead, letterheadChoices } from '@krhomebase/documents/letterhead'
import PaymentReceiptReport from '@krhomebase/documents/receipt-report'
import { buildSampleInvoice, buildSampleReceipt, buildSampleStatement } from '@krhomebase/documents/samples'
import StatementOfAccountReport from '@krhomebase/documents/statement-report'
import type { InvoiceReportData, InvoiceTemplateOption, PayOnlineInfo, PaymentReceiptData, StatementOfAccountData } from '@krhomebase/documents/types'
import PaginatedPrintPreview from '@/components/printing/PaginatedPrintPreview.client'
import {
  readPrintHandoff,
  unwrapInvoicePrintHandoff,
  unwrapStatementPrintHandoff,
  type PrintHandoffSendContext,
  type PrintViewDocumentKind,
  type StatementPrintSendContext,
} from '@/components/printing/printHandoff.client'
import { L } from '@/lib/KRUtilities'
import { issuePrintPayLink } from '../api.client'
import styles from './BillingPrintView.module.css'
import SendInvoiceDialog from './SendInvoiceDialog.client'
import SendStatementDialog from './SendStatementDialog.client'

const STYLES = {
  title: 'text-[12px] font-bold text-(color:--kr-theme-text)',
  hint: 'text-[11px] text-(color:--kr-theme-text-muted)',
  groupLabel: 'text-[10px] font-bold uppercase tracking-[0.08em] text-(color:--kr-theme-text-muted)',
  toggle:
    'px-[8px] py-[2px] min-h-[24px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] font-semibold text-(color:--kr-theme-text) cursor-pointer',
  toggleActive:
    'px-[8px] py-[2px] min-h-[24px] rounded-[2px] border border-(--kr-theme-brand-primary) bg-(--kr-theme-brand-primary) text-[12px] font-semibold text-(color:--kr-theme-text-inverse) cursor-pointer',
  button:
    'px-[10px] py-[2px] min-h-[26px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] font-extrabold text-(color:--kr-theme-text) cursor-pointer hover:border-(--kr-theme-brand-primary)',
  primaryButton:
    'px-[10px] py-[2px] min-h-[26px] rounded-[2px] border border-(--kr-theme-brand-primary) bg-(--kr-theme-brand-primary) text-[12px] font-extrabold text-(color:--kr-theme-text-inverse) cursor-pointer hover:bg-(--kr-theme-brand-primary-active)',
  notice: 'px-[8px] py-[4px] rounded-[2px] border border-(--kr-theme-danger) bg-(--kr-theme-card-surface) text-[12px] text-(color:--kr-theme-danger)',
  info: 'px-[8px] py-[4px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] text-(color:--kr-theme-text)',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Web patch 678: `pnpm dev` (the Dev Mode server). A production build is never development. */
const DEV_MODE_SERVER = process.env.NODE_ENV === 'development'
/** Web patch 678: the words in the QR box of a draft invoice. */
const DRAFT_QR_NOTE = 'QR code generated when sent'
/** Web patch 678: the words in the QR box on the Dev Mode server. */
const DEV_QR_NOTE = 'Dev Mode server: no QR code generated'
/** Web patch 678: the screen-only note above a draft invoice. */
const DRAFT_NOTE =
  'Draft invoice (not locked or sent): DRAFT is printed across every page and there is no QR code or pay link. Lock the invoice (print for the client) to add them.'
/** Web patch 678: the screen-only warning on the Dev Mode server. */
const DEV_MODE_WARNING =
  'Dev Mode server: invoices cannot be printed for clients from here. No QR code or pay link is generated; print from krhomebase.com.'

const LAYOUT_STYLES = {
  identity: 'gap-[6px] flex min-w-0 flex-1 flex-wrap items-baseline',
  group: 'gap-[4px] flex items-center',
  actions: 'gap-[4px] flex shrink-0 items-center',
  message: 'mx-[10px] mt-[8px]',
} as const

export interface BillingPrintViewProps {
  documentKind: PrintViewDocumentKind
  source: 'sample' | 'handoff'
  handoffKey?: string
  initialOption: InvoiceTemplateOption
  /** Letterhead office (a firm location id) from the address; null: the primary office. */
  initialOffice: string | null
  /** The firm profile read by the page (`GET /v1/firm/profile`), or the built-in one when it could not be read. */
  firmProfile: FirmProfile
  /** False when the page could not read the firm profile; the view then says so. */
  firmProfileLoaded: boolean
}

/** Renders the toolbar and the paginated document for the print-view route. */
export default function BillingPrintView({ documentKind, source, handoffKey, initialOption, initialOffice, firmProfile, firmProfileLoaded }: BillingPrintViewProps) {
  const choices = useMemo(() => letterheadChoices(firmProfile), [firmProfile])
  const [option, setOption] = useState<InvoiceTemplateOption>(initialOption)
  const [office, setOffice] = useState<string | null>(initialOffice)
  const [pageCount, setPageCount] = useState(0)
  const [handoffInvoice, setHandoffInvoice] = useState<InvoiceReportData | null>(null)
  const [handoffStatement, setHandoffStatement] = useState<StatementOfAccountData | null>(null)
  const [handoffReceipt, setHandoffReceipt] = useState<PaymentReceiptData | null>(null)
  const [handoffMissing, setHandoffMissing] = useState(false)
  /** Send contexts handed over with a real invoice or statement; without one there is no Send. */
  const [sendContext, setSendContext] = useState<PrintHandoffSendContext | null>(null)
  const [statementSendContext, setStatementSendContext] = useState<StatementPrintSendContext | null>(null)
  /** The email dialog is open. */
  const [sending, setSending] = useState(false)
  /** What was emailed from this tab (screen only). */
  const [sentNotice, setSentNotice] = useState<string | null>(null)
  /** Pay link printed on this invoice (issued on the first Print click); null until then. */
  const [printLink, setPrintLink] = useState<PayOnlineInfo | null>(null)
  /** Why the printed copy has no pay link, or that it has one. */
  const [printLinkNote, setPrintLinkNote] = useState<string | null>(null)
  const [preparingPrint, setPreparingPrint] = useState(false)
  /** True once this tab asked for a print link (issued or refused), so reprints do not issue another. */
  const printLinkRequested = useRef(false)
  /** Resolves when the next pagination pass finishes (the QR code is on the pages). */
  const paginationWaiter = useRef<(() => void) | null>(null)
  const letterhead = useMemo(() => buildLetterhead(firmProfile, office), [firmProfile, office])

  // Handoff payloads live in localStorage, so they are read after mount (client only) and removed.
  useEffect(() => {
    if (source !== 'handoff') return
    if (!handoffKey) {
      setHandoffMissing(true)
      return
    }
    if (documentKind === 'invoice') {
      const envelope = unwrapInvoicePrintHandoff<InvoiceReportData>(readPrintHandoff<unknown>(handoffKey))
      setHandoffInvoice(envelope?.report ?? null)
      setSendContext(envelope?.send ?? null)
      setHandoffMissing(!envelope)
    } else if (documentKind === 'receipt') {
      const payload = readPrintHandoff<PaymentReceiptData>(handoffKey)
      setHandoffReceipt(payload)
      setHandoffMissing(!payload)
    } else {
      const envelope = unwrapStatementPrintHandoff<StatementOfAccountData>(readPrintHandoff<unknown>(handoffKey))
      setHandoffStatement(envelope?.report ?? null)
      setStatementSendContext(envelope?.send ?? null)
      setHandoffMissing(!envelope)
    }
  }, [documentKind, handoffKey, source])

  // Every document prints the chosen office's letterhead from the firm profile.
  const invoice = useMemo(() => {
    if (documentKind !== 'invoice') return null
    const base = source === 'sample' ? buildSampleInvoice(letterhead) : handoffInvoice
    if (!base) return null
    // Web patch 678: no code yet on a draft or on the Dev Mode server, so the QR box says why (a real link still wins).
    const qrNote = base.draft ? DRAFT_QR_NOTE : DEV_MODE_SERVER && source === 'handoff' ? DEV_QR_NOTE : undefined
    const payOnline = printLink ?? (qrNote ? { ...base.payOnline, qrNote } : base.payOnline)
    const rVal: InvoiceReportData = { ...base, firm: letterhead, payOnline }
    return rVal
  }, [documentKind, handoffInvoice, letterhead, printLink, source])
  /** Web patch 678: the invoice on screen is a draft (not locked or sent). */
  const invoiceDraft = invoice?.draft === true
  /** Web patch 678: warn on the Dev Mode server for a real invoice (the samples print as they always did). */
  const devModeWarning = DEV_MODE_SERVER && documentKind === 'invoice' && source === 'handoff'

  const statement = useMemo(() => {
    if (documentKind !== 'statement') return null
    const base = source === 'sample' ? buildSampleStatement(letterhead) : handoffStatement
    const rVal = base ? { ...base, firm: letterhead } : null
    return rVal
  }, [documentKind, handoffStatement, letterhead, source])

  const receipt = useMemo(() => {
    if (documentKind !== 'receipt') return null
    const base = source === 'sample' ? buildSampleReceipt(letterhead) : handoffReceipt
    const rVal = base ? { ...base, firm: letterhead } : null
    return rVal
  }, [documentKind, handoffReceipt, letterhead, source])

  const documentLabel = documentKind === 'invoice' ? 'Invoice' : documentKind === 'receipt' ? 'Payment Receipt' : 'Statement of Account'
  const title =
    documentKind === 'invoice'
      ? `Invoice ${invoice?.invoiceNumber ?? ''} · ${invoice?.billTo.name ?? ''}`
      : documentKind === 'receipt'
        ? `Payment Receipt ${receipt?.receiptNumber ?? ''} · ${receipt?.receivedFrom.name ?? ''}`
        : `Statement of Account · ${statement?.accountHolder.name ?? ''}`
  const footerLeft = [letterhead.firmName, letterhead.tagline].filter(Boolean).join(' · ')
  const footerRight = [documentLabel, letterhead.stateName].filter(Boolean).join(' · ')
  const paginationKey = `${documentKind}:${source}:${handoffKey ?? ''}:${option}:${letterhead.officeId}:${invoice?.lines.length ?? statement?.rows.length ?? 0}:${printLink?.url ?? ''}:${invoice?.payOnline.qrNote ?? ''}`

  // The browser tab title is the name a "Save as PDF" suggests.
  useEffect(() => {
    if (title.trim()) document.title = title
  }, [title])

  /** Prints the paginated pages (the module CSS hides the toolbar). */
  const printNow = useCallback(() => {
    L(`[KR_PRINT_VIEW:166] print requested document=${documentKind} pages=${pageCount}`)
    window.requestAnimationFrame(() => window.print())
  }, [documentKind, pageCount])

  /**
   * Print: a real invoice first gets its print pay link (once per tab), waits for the pages to re-lay out with the QR
   * code, then prints. Any failure prints the placeholder and says why.
   */
  async function printDocument(): Promise<void> {
    // Web patch 678: a draft gets no link (the API refuses one), and the Dev Mode server issues none.
    if (documentKind !== 'invoice' || !sendContext || printLinkRequested.current || invoiceDraft || DEV_MODE_SERVER) {
      printNow()
      return
    }
    printLinkRequested.current = true
    setPreparingPrint(true)
    try {
      const result = await issuePrintPayLink(sendContext.clientId, sendContext.invoiceId)
      if (result.issued) {
        const laidOut = new Promise<void>((resolve) => {
          paginationWaiter.current = resolve
          window.setTimeout(resolve, 4000)
        })
        setPrintLink({ url: result.url, urlNote: result.urlNote, qrDataUri: result.qrDataUri })
        setPrintLinkNote(`Printed with pay link ${result.prid} (coded "printed"). The link in the client's email still works; both pay toward the same account.`)
        await laidOut
        paginationWaiter.current = null
        L(`[KR_PRINT_VIEW:pay-link] print link ${result.prid} invoice=${sendContext.invoiceNumber}`)
      } else {
        setPrintLinkNote(result.reason)
      }
    } catch (caught) {
      const reason = caught instanceof Error ? caught.message : String(caught)
      setPrintLinkNote(`The pay link could not be created (${reason}); the invoice printed without one.`)
      L(`[KR_PRINT_VIEW:pay-link] failed invoice=${sendContext.invoiceNumber} error=${reason}`)
    } finally {
      setPreparingPrint(false)
    }
    printNow()
  }

  /** Closes the tab when the browser allows it; otherwise returns to Billing. */
  function closeView(): void {
    window.close()
    window.setTimeout(() => {
      if (!window.closed) window.location.assign('/?section=billing')
    }, 150)
  }

  const handlePaginated = useCallback((count: number) => {
    setPageCount(count)
    // A print waiting for the pay link's QR code goes on once the pages are laid out again.
    paginationWaiter.current?.()
  }, [])
  /** The office whose letterhead the emailed copy carries: the chosen one (none when the firm profile was not read). */
  const sendOfficeId = firmProfileLoaded ? letterhead.officeId : null
  const canSend = Boolean((sendContext && invoice) || (statementSendContext && statement))

  const preview = (content: ReactNode, watermark?: string) => (
    <PaginatedPrintPreview
      dataKrId="billing-print-preview"
      footerLeft={footerLeft}
      footerRight={footerRight}
      paginationKey={paginationKey}
      watermark={watermark}
      onPaginated={handlePaginated}
    >
      {content}
    </PaginatedPrintPreview>
  )

  return (
    <div className={styles.viewport} data-kr-component="BillingPrintView" data-kr-document={documentKind} data-kr-id="billing-print-view" data-kr-theme-scope="krhomebase">
      {/* Print-view toolbar: identity, template/letterhead switches, Print and Close; never printed. */}
      <div className={styles.toolbar} data-kr-element="print-view-toolbar">
        <div className={LAYOUT_STYLES.identity}>
          <span className={STYLES.title}>{title}</span>
          <span className={STYLES.hint}>{pageCount ? `${pageCount} page${pageCount === 1 ? '' : 's'} · Letter 8.5 × 11 in` : 'Laying out pages...'}</span>
        </div>
        {documentKind === 'invoice' ? (
          <div className={LAYOUT_STYLES.group} data-kr-element="print-view-template-toggle">
            <span className={STYLES.groupLabel}>Template</span>
            <button className={option === 'option-1' ? STYLES.toggleActive : STYLES.toggle} data-kr-action="print-view-option-1" type="button" onClick={() => setOption('option-1')}>
              Option 1
            </button>
            <button className={option === 'option-2' ? STYLES.toggleActive : STYLES.toggle} data-kr-action="print-view-option-2" type="button" onClick={() => setOption('option-2')}>
              Option 2
            </button>
          </div>
        ) : null}
        {choices.length > 1 ? (
          <div className={LAYOUT_STYLES.group} data-kr-element="print-view-state-toggle">
            <span className={STYLES.groupLabel}>Letterhead</span>
            {choices.map((choice) => (
              <button
                className={letterhead.officeId === choice.officeId ? STYLES.toggleActive : STYLES.toggle}
                data-kr-action={`print-view-office-${choice.officeId}`}
                key={choice.officeId}
                type="button"
                onClick={() => setOffice(choice.officeId)}
              >
                {choice.label}
              </button>
            ))}
          </div>
        ) : null}
        <div className={LAYOUT_STYLES.actions}>
          {/* Send: only for a real invoice or statement handed off with its send context; opens the same email dialog as Billing. */}
          {canSend ? (
            <button className={STYLES.button} data-kr-action="print-view-send" title={invoice ? 'Email this invoice to the client' : 'Email this statement to the client'} type="button" onClick={() => setSending(true)}>
              Send
            </button>
          ) : null}
          <button className={STYLES.primaryButton} data-kr-action="print-view-print" disabled={preparingPrint} type="button" onClick={() => void printDocument()}>
            {preparingPrint ? 'Preparing...' : 'Print'}
          </button>
          <button className={STYLES.button} data-kr-action="print-view-close" type="button" onClick={closeView}>
            Close
          </button>
        </div>
      </div>

      {/* Notices above the pages: screen only. */}
      {!firmProfileLoaded ? (
        <p className={`kr-print-screen-only ${LAYOUT_STYLES.message} ${STYLES.info}`} data-kr-element="print-view-firm-profile-note" role="status">
          The firm profile could not be read, so the letterhead shows the built-in details. Close this tab and try again.
        </p>
      ) : null}
      {sentNotice ? (
        <p className={`kr-print-screen-only ${LAYOUT_STYLES.message} ${STYLES.info}`} data-kr-element="print-view-sent-notice" role="status">
          {sentNotice}
        </p>
      ) : null}
      {devModeWarning ? (
        <p className={`kr-print-screen-only ${LAYOUT_STYLES.message} ${STYLES.notice}`} data-kr-element="print-view-dev-mode-warning" role="alert">
          {DEV_MODE_WARNING}
        </p>
      ) : null}
      {invoiceDraft ? (
        <p className={`kr-print-screen-only ${LAYOUT_STYLES.message} ${STYLES.info}`} data-kr-element="print-view-draft-note" role="status">
          {DRAFT_NOTE}
        </p>
      ) : null}
      {printLinkNote ? (
        <p className={`kr-print-screen-only ${LAYOUT_STYLES.message} ${STYLES.info}`} data-kr-element="print-view-pay-link-note" role="status">
          {printLinkNote}
        </p>
      ) : null}
      {handoffMissing ? (
        <p className={`${LAYOUT_STYLES.message} ${STYLES.notice}`} role="alert">
          This print view has expired or was opened without a document. Return to the invoice and click Print again.
        </p>
      ) : null}

      {/* Email dialog from the print view: the invoice on screen, with the chosen letterhead. */}
      {sending && sendContext && invoice ? (
        <SendInvoiceDialog
          clientDisplayName={sendContext.clientDisplayName}
          clientId={sendContext.clientId}
          clientNumber={sendContext.clientNumber}
          invoice={{ id: sendContext.invoiceId, invoiceNumber: sendContext.invoiceNumber, matterNumber: sendContext.matterNumber, dueDate: sendContext.dueDate }}
          officeId={sendOfficeId}
          report={invoice}
          onCancel={() => setSending(false)}
          onSent={() => {
            setSending(false)
            setSentNotice(`Invoice #${sendContext.invoiceNumber} was emailed; it is now marked sent.`)
          }}
        />
      ) : null}
      {/* Statement email dialog from the print view: the statement on screen, with the chosen letterhead. */}
      {sending && statementSendContext && statement ? (
        <SendStatementDialog
          clientDisplayName={statementSendContext.clientDisplayName}
          clientId={statementSendContext.clientId}
          clientNumber={statementSendContext.clientNumber}
          matterId={statementSendContext.matterId}
          matterNumber={statementSendContext.matterNumber}
          officeId={sendOfficeId}
          report={statement}
          onCancel={() => setSending(false)}
          onSent={() => {
            setSending(false)
            setSentNotice('The Statement of Account was emailed; the sent copy is stored on the client.')
          }}
        />
      ) : null}

      {/* Document pages: paginated preview shared by screen and print. */}
      {invoice ? preview(option === 'option-1' ? <InvoiceReportOption1 data={invoice} /> : <InvoiceReportOption2 data={invoice} />, invoiceDraft ? 'DRAFT' : undefined) : null}
      {statement ? preview(<StatementOfAccountReport data={statement} />) : null}
      {receipt ? preview(<PaymentReceiptReport data={receipt} />) : null}
    </div>
  )
}
