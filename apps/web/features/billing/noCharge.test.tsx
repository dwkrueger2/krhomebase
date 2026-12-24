// file: apps/web/features/billing/noCharge.test.tsx
// No Charge and Pro Bono time in the screens (web patch 719): the helpers, the save body, the entry dialog, and the chip
// in Time & Fees, Add Open Time & Fees and Reclassify Selected. Made-up entries only.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BUILT_IN_BILLING_RATE_CLASSES } from '@krhomebase/contracts'
import AddOpenTimeFeesDialog from './components/AddOpenTimeFeesDialog.client'
import EditTimeAndFeeDialog from './components/EditTimeAndFeeDialog.client'
import InvoiceEditDialog from './components/InvoiceEditDialog.client'
import ReclassifyDialog from './components/ReclassifyDialog.client'
import TimeAndFeesLedger from './components/TimeAndFeesLedger.client'
import { newTimeEntryBody } from './newTimeEntryBody'
import { isNoChargeReason, noChargeReasonOf, noChargeTip } from './noCharge'
import type { BillingTimeEntry } from './types'

const staff = [{ id: 'u-amy', label: 'AA - Amy Attorney', defaultRateClassId: 'tx_attorney_sr' }]

function entry(patch: Partial<BillingTimeEntry>): BillingTimeEntry {
  return {
    id: 'te-1',
    matterId: 'm1',
    date: '12/01/2026',
    matterNumber: '501.1',
    description: 'Work',
    activityCategory: 'Drafting',
    kind: 'Time',
    hours: 1,
    rate: 300,
    amount: 300,
    billingStatus: 'Bill Next Invoice',
    staffId: 'u-amy',
    staff: 'AA - Amy Attorney',
    invoiceId: null,
    ...patch,
  }
}

const TIME = entry({ id: 'time-1', description: 'Call about the deed' })
const NO_CHARGE = entry({ id: 'nc-1', description: 'Short follow-up call', hours: 1.5, amount: 0, noChargeReason: 'No Charge' })
const PRO_BONO = entry({ id: 'pb-1', description: 'Helped a neighbor of the client', hours: 2, amount: 0, noChargeReason: 'Pro Bono', billingStatus: 'Delay Bill' })
const FEE = entry({ id: 'fee-1', kind: 'Flat Fee Service', description: 'Will package', hours: 0, rate: 0, amount: 1500 })
const WORK = entry({ id: 'work-1', description: 'Drafted the trust', includedIn: 'fee-1', amount: 0, billingStatus: 'Not Billable' })
const ENTRIES = [TIME, NO_CHARGE, PRO_BONO, FEE, WORK]

describe('noCharge helpers', () => {
  it('knows a reason only on time under no fee', () => {
    expect(noChargeReasonOf(NO_CHARGE)).toBe('No Charge')
    expect(noChargeReasonOf(PRO_BONO)).toBe('Pro Bono')
    expect([TIME, FEE, WORK].map(noChargeReasonOf)).toEqual([null, null, null])
    expect(noChargeReasonOf({ ...WORK, noChargeReason: 'No Charge' })).toBeNull()
    expect(noChargeReasonOf({ ...FEE, noChargeReason: 'No Charge' })).toBeNull()
  })

  it('tells a reason from the other entry types, and names the value', () => {
    expect(['Time', 'No Charge', 'Pro Bono', 'Flat Fee Work', 'Expense Recovery'].filter(isNoChargeReason)).toEqual(['No Charge', 'Pro Bono'])
    expect(noChargeTip(NO_CHARGE, 'No Charge')).toBe('No Charge: 1.5 hours, worth $450.00 at the standard rate, not billed')
  })
})

describe('the save body', () => {
  it('sends the reason with the hours and rate, and null for every other entry', () => {
    const record = { matters: [{ id: 'm1', matterNumber: '501.1', title: 'Estate' }] }
    expect(newTimeEntryBody(record, NO_CHARGE)).toMatchObject({ kind: 'Time', noChargeReason: 'No Charge', hours: 1.5, rate: 300, amount: 0, includedIn: null })
    for (const other of [TIME, FEE, WORK]) expect(newTimeEntryBody(record, other)).toMatchObject({ noChargeReason: null })
  })
})

describe('EditTimeAndFeeDialog', () => {
  const render = (props: Partial<Parameters<typeof EditTimeAndFeeDialog>[0]>) =>
    renderToStaticMarkup(
      <EditTimeAndFeeDialog
        billingRates={{ classes: BUILT_IN_BILLING_RATE_CLASSES, viewerUserId: 'u-amy' }}
        matterNumbers={['501.1']}
        staffOptions={staff}
        onCancel={() => {}}
        onSave={async () => {}}
        {...props}
      />,
    )

  it('offers both reasons on a new entry, which starts as Time', () => {
    const html = render({})
    expect(html).toMatch(/<option selected="">Time<\/option><option[^>]*value="No Charge"[^>]*>No Charge<\/option><option[^>]*value="Pro Bono"[^>]*>Pro Bono<\/option>/)
    expect(html).not.toContain('not billed')
  })

  it.each([NO_CHARGE, PRO_BONO])('opens a saved entry at 0.00 with its value beside it and its status still a choice', (saved) => {
    const html = render({ entry: saved, flatFees: ENTRIES })
    const value = saved === NO_CHARGE ? '$450.00' : '$600.00'
    expect(html).toContain(` - ${saved.noChargeReason}</h2>`)
    expect(html).toMatch(new RegExp(`<option[^>]*value="${saved.noChargeReason}" selected=""`))
    expect(html).toContain('Value (not billed)')
    expect(html).toContain(`${value} value, not billed`)
    expect(html).toMatch(/data-kr-element="edit-time-fee-calculated-amount"[\s\S]*<strong>\$0\.00<\/strong>/)
    expect(html).toContain(`<option selected="">${saved.billingStatus}</option>`)
    expect(html).not.toContain('Included in the fee')
  })

  it('leaves ordinary time as it was', () => {
    const html = render({ entry: TIME, flatFees: ENTRIES })
    expect(html).toContain('Rate ($/hour)')
    expect(html).toMatch(/data-kr-element="edit-time-fee-calculated-amount"[\s\S]*<strong>\$300\.00<\/strong>/)
  })
})

describe('the lists', () => {
  it('Time & Fees shows the chip beside the status, and counts nothing for the entry', () => {
    const html = renderToStaticMarkup(
      <TimeAndFeesLedger clientDisplayName="Ann Client" clientNumber="501" entries={ENTRIES} matterNumbers={['501.1']} staffOptions={staff} onDelete={async () => {}} onSave={async () => {}} />,
    )
    expect(html.match(/data-kr-element="no-charge-chip"/g)).toHaveLength(2)
    expect(html).toMatch(/>No Charge<\/span>Short follow-up call/)
    expect(html).toMatch(/>Pro Bono<\/span>Helped a neighbor[\s\S]*?>Delay Bill</)
    expect(html).toContain('Visible amount: $1,800.00')
  })

  it('Add Open Time & Fees offers them at 0.00', () => {
    const html = renderToStaticMarkup(<AddOpenTimeFeesDialog entries={ENTRIES} invoiceMatter="501.1" onAdd={() => undefined} onCancel={() => undefined} />)
    expect(html).toMatch(/>No Charge<\/span>Short follow-up call[\s\S]*?1\.5 h[\s\S]*?\$0\.00/)
    expect(html).toContain('Helped a neighbor')
    expect(html).not.toContain('Drafted the trust')
  })

  it('the invoice editor shows the chip, 0.00 and the hours not billed', () => {
    const attached = [TIME, NO_CHARGE].map((item) => ({ ...item, billingStatus: 'Billed' as const, invoiceId: 'inv-1' }))
    const html = renderToStaticMarkup(
      <InvoiceEditDialog
        allEntries={attached}
        clientDisplayName="Ann Client"
        clientId="cl-1"
        clientNumber="501"
        invoice={{ id: 'inv-1', matterId: 'm1', matterNumber: '501.1', invoiceNumber: '9', dateInvoiced: '12/05/2026', dueDate: '', clientLabel: 'Ann Client', amountDue: 300, writeOff: 0, ivid: 'IV12345', locked: false, status: 'Unpaid', entryIds: ['time-1', 'nc-1'] }}
        matterNumbers={['501.1']}
        payments={[]}
        staffOptions={staff}
        onCancel={() => undefined}
        onOpenPayment={() => undefined}
        onSave={async () => undefined}
        onSaveEntry={async () => undefined}
        onToggleLock={async () => undefined}
      />,
    )
    expect(html).toMatch(/>No Charge<\/span>Short follow-up call[\s\S]*?1\.5 h[\s\S]*?\$0\.00/)
    expect(html).toContain('Time (2.5 hr, 1.5 not billed)')
    expect(html).toMatch(/data-kr-element="invoice-total-summary"[\s\S]*?\$300\.00/)
  })

  it('Reclassify Selected names the reason the entry has now', () => {
    const html = renderToStaticMarkup(<ReclassifyDialog entries={ENTRIES} selected={ENTRIES} onClose={() => undefined} onInclude={async () => undefined} onRemove={async () => undefined} />)
    expect(html).toMatch(/>No Charge<\/span>Short follow-up call/)
  })
})
