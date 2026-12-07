// file: apps/web/features/billing/billTo.test.tsx
/**
 * Bill to on the screens (the requester, Dec 2, 2026): the rules behind the dialog (`billToDraft.ts`), the Bill to row in
 * the matter dialog and the invoice editor, the invoice list, the send dialogs' addresses and message, Post Payment's
 * payer and the pay link line. Rendered to text; nothing is saved or sent. Made-up people and amounts only.
 *
 * Run: pnpm --dir apps/web exec vitest run features/billing/billTo.test.tsx
 */

import { BillTo, type BillingPayLink, type BillingRecord, type Matter } from '@krhomebase/contracts'
import { paymentDetailsFor } from '@krhomebase/documents/receipt'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { seedRecipientList } from '@/components/dialogs/SendEmailDialog.client'
import MatterEditCard from '@/features/matters/components/MatterEditCard.client'
import SelectedMatterDetailsCard from '@/features/matters/components/SelectedMatterDetailsCard.client'
import { billToDraftFromContact, billToDraftOf, billToFromDraft, billToSuggestions, billToSummary, payerNameToPost, sharedBillTo } from './billToDraft'
import BillToDialog from './components/BillToDialog.client'
import BillToField from './components/BillToField.client'
import InvoiceEditDialog from './components/InvoiceEditDialog.client'
import { describePayLink } from './components/InvoicePayLinkPanel.client'
import InvoicesTab from './components/InvoicesTab.client'
import { PaymentReceiptSummary } from './components/PaymentDetailsDialog.client'
import PaymentsTab from './components/PaymentsTab.client'
import SendInvoiceDialog, { invoiceEmailDefaultMessage } from './components/SendInvoiceDialog.client'
import { invoiceReportFromBilling, receiptFromBilling } from './printDocuments.client'

const PAYER: BillTo = { name: 'Morgan Payer', addressLines: ['100 Example Rd', 'Dallas, TX, 75001'], email: 'morgan@example.com', contactKind: 'individual', contactId: 'ind-9' }

const INVOICE: BillingRecord['invoices'][number] = {
  id: 'inv-1', matterId: 'm-1', matterNumber: '501.1', invoiceNumber: '121', dateInvoiced: '03/05/2026', dueDate: '04/04/2026', clientLabel: 'Pat Sample',
  amountDue: 300, writeOff: 0, ivid: 'IV12345', locked: true, status: 'Unpaid', entryIds: [], billTo: PAYER,
}
const CLIENT_INVOICE: BillingRecord['invoices'][number] = { ...INVOICE, id: 'inv-2', invoiceNumber: '122', billTo: null }

const noop = () => undefined
const noopAsync = async () => undefined

/** The `<input>` tag that carries the given marker. */
function inputTag(html: string, marker: string): string {
  return html.match(new RegExp(`<input[^>]*data-kr-element="${marker}"[^>]*>`))?.[0] ?? ''
}

describe('the rules behind the Bill to dialog', () => {
  it('fills in the fields from a contact and makes a Bill to of them', () => {
    const draft = billToDraftFromContact({ id: 'ind-9', kind: 'individual', displayName: 'Morgan Payer', email: 'morgan@example.com', addressLine1: '100 Example Rd', addressLine2: '', city: 'Dallas', state: 'TX', postalCode: '75001' })
    expect(billToFromDraft(draft, 'Pat Sample')).toEqual({ billTo: PAYER, problem: null })
    expect(billToDraftOf(PAYER)).toEqual(draft)
    expect(billToSummary(PAYER)).toBe('Morgan Payer · 100 Example Rd, Dallas, TX, 75001 · morgan@example.com')
  })

  it('keeps the Guarantor heading through the draft, and writes nothing for an ordinary Bill to', () => {
    const guarantor: BillTo = { ...PAYER, label: 'guarantor' }
    const draft = billToDraftOf(guarantor)
    expect(draft.label).toBe('guarantor')
    expect(billToFromDraft(draft, 'Pat Sample')).toEqual({ billTo: guarantor, problem: null })
    expect(billToDraftOf(PAYER).label).toBe('bill_to')
    expect(billToFromDraft(billToDraftOf(PAYER), 'Pat Sample').billTo).not.toHaveProperty('label')
  })

  it('takes typed values with no contact, and no address or email', () => {
    const result = billToFromDraft({ ...billToDraftOf(null), name: ' Estate of Morgan Payer ' }, 'Pat Sample')
    expect(result.billTo).toEqual({ name: 'Estate of Morgan Payer', addressLines: [], email: null, contactKind: null, contactId: null })
  })

  it('says what to fix', () => {
    const problem = (patch: Partial<ReturnType<typeof billToDraftOf>>) => billToFromDraft({ ...billToDraftOf(PAYER), ...patch }, 'Pat Sample').problem
    expect(problem({ name: ' ' })).toBe('Enter the name the bill is titled to.')
    expect(problem({ name: 'pat sample' })).toBe('That is the client. Press Bill the Client instead.')
    expect(problem({ email: 'morgan@' })).toBe('Enter a full email address.')
    expect(problem({ address: '1\n2\n3\n4\n5\n6\n7' })).toBe('Use at most 6 address lines.')
  })

  it('chooses only the payer in a send dialog, and nobody when the payer has no email', () => {
    const client = [{ email: 'pat@example.com', label: 'Pat Sample', primary: true }]
    expect(seedRecipientList(billToSuggestions(client, null))).toEqual(['pat@example.com'])
    const offered = billToSuggestions(client, PAYER)
    expect(offered.map((item) => item.email)).toEqual(['morgan@example.com', 'pat@example.com'])
    expect(seedRecipientList(offered, false)).toEqual(['morgan@example.com'])
    // The client's one address is offered but never chosen by itself.
    expect(seedRecipientList(billToSuggestions(client, { name: 'Morgan Payer', email: null }), false)).toEqual([])
  })

  it('knows the payer of the chosen invoices and the name to post', () => {
    expect(sharedBillTo([INVOICE])).toBe(PAYER)
    expect(sharedBillTo([INVOICE, CLIENT_INVOICE])).toBeNull()
    expect(sharedBillTo([])).toBeNull()
    expect(payerNameToPost('Pat Sample', 'Pat Sample', null)).toBeUndefined()
    expect(payerNameToPost('Morgan Payer', 'Pat Sample', PAYER)).toBe('Morgan Payer')
    // The client paid a bill titled to someone else: said, so the API does not take the payer's name.
    expect(payerNameToPost('Pat Sample', 'Pat Sample', PAYER)).toBe('Pat Sample')
    expect(payerNameToPost('Someone Else', 'Pat Sample', null)).toBe('Someone Else')
  })
})

describe('the Bill to dialog and row', () => {
  it('draws the fields, keeps Set Bill To hidden until something changes, and offers Bill the Client', () => {
    const html = renderToStaticMarkup(<BillToDialog clientName="Pat Sample" inline subject="Invoice #121" value={PAYER} onCancel={noop} onSet={noop} />)
    expect(html).toContain('value="Morgan Payer"')
    expect(html).toContain('100 Example Rd\nDallas, TX, 75001')
    expect(html).toContain('value="morgan@example.com"')
    expect(html).toContain('the work and the account stay with Pat Sample')
    expect(html).toMatch(/class="[^"]*invisible[^"]*" data-kr-action="bill-to-set"/)
    expect(html).toContain('data-kr-action="bill-to-client"')
    expect(html).not.toContain('<form')
    const none = renderToStaticMarkup(<BillToDialog clientName="Pat Sample" inline subject="Invoice #121" value={null} onCancel={noop} onSet={noop} />)
    expect(none).not.toContain('bill-to-client')
  })

  it('shows the client when nobody else is named, and no Change button when read only', () => {
    const client = renderToStaticMarkup(<BillToField clientName="Pat Sample" dataKrElement="row" subject="Matter 501.1" value={null} onChange={noop} />)
    expect(client).toContain('Pat Sample (the client)')
    expect(client).toContain('data-kr-action="bill-to-change"')
    const locked = renderToStaticMarkup(<BillToField clientName="Pat Sample" dataKrElement="row" readOnly subject="Matter 501.1" value={PAYER} onChange={noop} />)
    expect(locked).toContain('Morgan Payer')
    expect(locked).not.toContain('bill-to-change')
  })
})

describe('matters', () => {
  const matter: Matter = {
    id: 'm-1', matterNumber: '501.1', title: 'Loan papers', description: null, statusLookupId: 'lk_matter_status_open', statusLabel: 'Open', practiceAreaLookupId: 'lk_pa', practiceAreaLabel: 'General',
    openedDate: '2026-11-03', closedDate: null, isGeneralMatter: false, notes: [], billTo: PAYER,
  } as unknown as Matter

  it('names the payer in the matter dialog and on the selected matter', () => {
    const html = renderToStaticMarkup(<MatterEditCard inline clientId="cl-1" clientName="Pat Sample" clientNumber="501" matter={matter} open statuses={[]} onClose={noop} onDeleted={noop} onSaved={noop} />)
    expect(html).toMatch(/data-kr-element="matter-edit-bill-to-row"[\s\S]*?Morgan Payer/)
    expect(html).toContain('Save Changes')
    expect(renderToStaticMarkup(<SelectedMatterDetailsCard matter={matter} />)).toMatch(/selected-matter-bill-to[\s\S]*?Morgan Payer/)
    expect(renderToStaticMarkup(<SelectedMatterDetailsCard matter={{ ...matter, billTo: null }} />)).not.toContain('selected-matter-bill-to')
  })
})

describe('invoices', () => {
  const EDIT = { allEntries: [], clientDisplayName: 'Pat Sample', clientId: 'cl-1', clientNumber: '501', matterNumbers: ['501.1'], payments: [], staffOptions: [], onCancel: noop, onOpenPayment: noop, onSave: noopAsync, onSaveEntry: noopAsync, onToggleLock: noopAsync }

  it('names the payer in the editor, which a locked invoice and a reader cannot change', () => {
    const open = renderToStaticMarkup(<InvoiceEditDialog {...EDIT} invoice={{ ...INVOICE, locked: false }} />)
    expect(open).toMatch(/data-kr-element="invoice-bill-to-row"[\s\S]*?Morgan Payer/)
    expect(open).toContain('bill-to-change')
    expect(renderToStaticMarkup(<InvoiceEditDialog {...EDIT} invoice={INVOICE} />)).not.toContain('bill-to-change')
    expect(renderToStaticMarkup(<InvoiceEditDialog {...EDIT} invoice={{ ...INVOICE, locked: false }} readOnly />)).not.toContain('bill-to-change')
  })

  it('says in the list who a bill is titled to', () => {
    const html = renderToStaticMarkup(
      <InvoicesTab clientDisplayName="Pat Sample" clientId="cl-1" clientNumber="501" entries={[]} invoices={[INVOICE, CLIENT_INVOICE]} matterNumbers={['501.1']} payments={[]} staffOptions={[]} onOpenPayment={noop} onSave={noopAsync} onSaveEntry={noopAsync} />,
    )
    expect(html.match(/invoice-row-bill-to/g)).toHaveLength(1)
    expect(html).toContain('Email invoice to Morgan Payer')
  })

  it('greets the payer and says whose legal services these are', () => {
    expect(invoiceEmailDefaultMessage('Morgan Payer', INVOICE, 300, 'Pat Sample')).toContain('Dear Morgan Payer,\n\nPlease find Invoice #121 for legal services to Pat Sample attached.')
    expect(invoiceEmailDefaultMessage('Pat Sample', CLIENT_INVOICE, 300)).toContain('Please find Invoice #122 attached.')
    const html = renderToStaticMarkup(<SendInvoiceDialog clientDisplayName="Pat Sample" clientId="cl-1" clientNumber="501" entries={[]} inline invoice={INVOICE} onCancel={noop} onSent={noop} />)
    expect(html).toContain('Dear Morgan Payer,')
    expect(html).toContain('Bill to Morgan Payer')
  })

  it('prints Bill to the payer and For the client, with none of the client’s other balances', () => {
    const other = { ...CLIENT_INVOICE, dateInvoiced: '01/05/2026' }
    const entry: BillingRecord['timeEntries'][number] = { id: 'te-1', matterId: 'm-1', date: '03/02/2026', matterNumber: '501.1', description: 'Prepared the papers', activityCategory: 'Drafting', kind: 'Time', hours: 1.5, rate: 200, amount: 300, billingStatus: 'Billed', staffId: 'u-1', staff: 'SS - Sam Staffer', staffCode: 'SS', internalTimeTracked: false, invoiceId: 'inv-1', bcid: 'AB12CD3' }
    const report = invoiceReportFromBilling({ invoice: { ...INVOICE, entryIds: ['te-1'] }, entries: [entry], clientNumber: '501', staffOptions: [], accountInvoices: [INVOICE, other] })
    expect(report.billTo).toEqual({ name: 'Morgan Payer', addressLines: PAYER.addressLines, email: 'morgan@example.com' })
    expect(report.forClient).toBe('Pat Sample')
    expect(report.balanceDue).toBe(300)
  })
})

describe('payments', () => {
  const PAYMENTS = { canPost: true, canVoidPayments: false, clientDisplayName: 'Pat Sample', clientNumber: '501', matterNumbers: ['501.1'], payments: [], onPost: noopAsync, onVoidPayment: noopAsync }

  it('starts Received from with the person billed, else the client', () => {
    const payer = renderToStaticMarkup(<PaymentsTab {...PAYMENTS} clientId="cl-1" invoices={[INVOICE]} />)
    expect(inputTag(payer, 'payment-received-from')).toContain('value="Morgan Payer"')
    expect(inputTag(payer, 'payment-receipt-to')).toContain('value="morgan@example.com"')
    const client = renderToStaticMarkup(<PaymentsTab {...PAYMENTS} clientId="cl-1" invoices={[CLIENT_INVOICE]} />)
    expect(inputTag(client, 'payment-received-from')).toContain('value="Pat Sample"')
    expect(inputTag(client, 'payment-receipt-to')).toContain('value=""')
  })

  it('shows on the receipt who paid and on whose behalf', () => {
    const payment = { id: 'p-1', paymentNumber: 'PMT-1', invoiceId: 'inv-1', invoiceNumber: '121', invoiceIvid: 'IV12345', matterId: 'm-1', matterNumber: '501.1', receivedDate: '03/20/2026', amount: 100, paymentType: 'Check', referenceNumber: null, memo: null, writeOff: 0, sourceSystem: null, voided: false, payerName: 'Morgan Payer' }
    const record = { client: { id: 'cl-1', clientNumber: '501', displayName: 'Pat Sample' }, matters: [{ id: 'm-1', matterNumber: '501.1', title: 'Loan papers' }], invoices: [INVOICE] }
    const details = (payerName: string | null) => paymentDetailsFor(receiptFromBilling({ ...payment, payerName } as unknown as BillingRecord['payments'][number], record))
    const html = renderToStaticMarkup(<PaymentReceiptSummary details={details('Morgan Payer')} />)
    expect(html).toContain('Morgan Payer')
    expect(html).toContain('On Behalf Of')
    expect(renderToStaticMarkup(<PaymentReceiptSummary details={details(null)} />)).not.toContain('On Behalf Of')
  })

  it('says a pay link pays one invoice only', () => {
    const link = { id: 'l-1', prid: 'PR1', tokenHint: 'abcd', linkSource: 'email', environment: 'live', status: 'open', viewCount: 0, expiresAt: null, linkScope: 'invoice' } as unknown as BillingPayLink
    expect(describePayLink(link)).toContain('pays this invoice only')
    expect(describePayLink({ ...link, linkScope: 'account' })).not.toContain('pays this invoice only')
  })
})
