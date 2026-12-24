// file: apps/web/features/billing/flatFeeWork.test.tsx
// Flat Fee Work in the screens (docs/26 stage A1, web patch 709): the helpers, the entry dialog's Fee list and fixed
// status, the Time & Fees row and the fee's hours of work, and Add Open Time & Fees leaving the work out. Web patch 714
// (stage A3): which entries may move under a fee, the fee their "[Flat fee: ...]" words name, the Reclassify
// dialog, and + Work on a fee's row.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BUILT_IN_BILLING_RATE_CLASSES } from '@krhomebase/contracts'
import AddOpenTimeFeesDialog from './components/AddOpenTimeFeesDialog.client'
import EditTimeAndFeeDialog from './components/EditTimeAndFeeDialog.client'
import TimeAndFeesLedger from './components/TimeAndFeesLedger.client'
import { FLAT_FEE_WORK, amountAsTime, chooseWorkLabel, entryNamesFee, invoiceFeeWork, shownWorkHours, feeForMatter, feeOptionLabel, flatFeesOfMatter, includedWorkLabel, includedWorkTip, includeProblem, isCoveredExpense, isFlatFeeWork, moveCandidates, reclassifiable, removeProblem, suggestedFee } from './flatFeeWork'
import ReclassifyDialog from './components/ReclassifyDialog.client'
import InvoiceWorkPicker from './components/InvoiceWorkPicker.client'
import { newTimeEntryBody } from './newTimeEntryBody'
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

const OLD_FEE = entry({ id: 'fee-old', bcid: 'OLDFEE1', kind: 'Flat Fee Service', date: '11/01/2026', description: 'Will package', amount: 1500, hours: 0, rate: 0 })
const NEW_FEE = entry({ id: 'fee-new', bcid: 'NEWFEE1', kind: 'Flat Fee Service', date: '12/01/2026', description: 'Estate plan package for the whole family and trust', amount: 3500, hours: 0, rate: 0, includedHours: 3.8, includedValue: 900 })
const OTHER_MATTER_FEE = entry({ id: 'fee-other', kind: 'Flat Fee Service', matterNumber: '501.2', amount: 800, hours: 0, rate: 0 })
const WORK = entry({ id: 'work-1', description: 'Drafted the trust', kind: 'Time', includedIn: 'fee-new', hours: 2.5, rate: 300, amount: 0, billingStatus: 'Not Billable' })
const ENTRIES = [OLD_FEE, NEW_FEE, OTHER_MATTER_FEE, WORK, entry({ id: 'time-1' })]

describe('flatFeeWork helpers', () => {
  it('knows work by its fee', () => {
    expect(isFlatFeeWork(WORK)).toBe(true)
    expect(isFlatFeeWork(entry({ includedIn: null }))).toBe(false)
    expect(isFlatFeeWork(NEW_FEE)).toBe(false)
  })

  it("lists only the matter's flat fees, newest first", () => {
    expect(flatFeesOfMatter(ENTRIES, '501.1').map((fee) => fee.id)).toEqual(['fee-new', 'fee-old'])
    expect(flatFeesOfMatter(ENTRIES, '501.9')).toEqual([])
  })

  it('keeps the fee chosen when it is of the matter, else takes the newest', () => {
    const fees = flatFeesOfMatter(ENTRIES, '501.1')
    expect(feeForMatter('fee-old', fees)).toBe('fee-old')
    expect(feeForMatter('fee-other', fees)).toBe('fee-new')
    expect(feeForMatter(null, [])).toBe('')
  })

  it('names a fee by its code, date, words and amount, and its work in hours and value', () => {
    expect(feeOptionLabel(NEW_FEE)).toBe('#NEWFEE1 · 12/01/2026 · Estate plan package for the whole... · $3,500.00')
    expect(includedWorkTip(NEW_FEE)).toBe('3.8 hours of Flat Fee Work, worth $900.00 at standard rates (not billed).')
  })
})

describe('the save body', () => {
  it('sends the fee of Flat Fee Work, null for ordinary time, and none for a flat fee', () => {
    const record = { matters: [{ id: 'm1', matterNumber: '501.1', title: 'Estate' }] }
    expect(newTimeEntryBody(record, WORK)).toMatchObject({ kind: 'Time', includedIn: 'fee-new', amount: 0 })
    expect(newTimeEntryBody(record, entry({}))).toMatchObject({ includedIn: null })
    expect(newTimeEntryBody(record, NEW_FEE)).not.toHaveProperty('includedIn')
  })
})

describe('EditTimeAndFeeDialog with Flat Fee Work', () => {
  const render = (props: Partial<Parameters<typeof EditTimeAndFeeDialog>[0]>) =>
    renderToStaticMarkup(
      <EditTimeAndFeeDialog
        billingRates={{ classes: BUILT_IN_BILLING_RATE_CLASSES, viewerUserId: 'u-amy' }}
        matterNumbers={['501.1', '501.2']}
        staffOptions={staff}
        onCancel={() => {}}
        onSave={async () => {}}
        {...props}
      />,
    )

  it('offers Flat Fee Work only with the client entries, and no Track Time on a new entry', () => {
    expect(render({})).not.toContain(`>${FLAT_FEE_WORK}<`)
    const html = render({ flatFees: ENTRIES })
    expect(html).toContain(`<option value="${FLAT_FEE_WORK}">${FLAT_FEE_WORK}</option>`)
    expect(html).not.toContain('Track Time (internal)')
  })

  it('opens saved work with its fee, its value, a fixed status and 0.00', () => {
    const html = render({ entry: WORK, flatFees: ENTRIES })
    expect(html).toContain(`<option value="${FLAT_FEE_WORK}" selected="">${FLAT_FEE_WORK}</option>`)
    expect(html).toMatch(/data-kr-element="edit-time-fee-included-in"/)
    expect(html).toContain('<option value="fee-new" selected="">#NEWFEE1')
    expect(html).toContain('<option value="fee-old">#OLDFEE1')
    expect(html).not.toContain('value="fee-other"')
    expect(html).toContain('Value (not billed)')
    expect(html).toContain('Included in the fee')
    expect(html).toContain('$750.00 value, not billed')
    expect(html).toMatch(/data-kr-element="edit-time-fee-calculated-amount"[\s\S]*<strong>\$0\.00<\/strong>/)
  })

  it('says so when the matter has no flat fee', () => {
    const html = render({ entry: entry({ id: 'work-2', matterNumber: '501.9', includedIn: '' }), flatFees: ENTRIES, matterNumbers: ['501.9'] })
    expect(html).toContain('This matter has no flat fee. Add the fee first.')
  })

  it('keeps Track Time on a flat fee saved with tracked time', () => {
    expect(render({ entry: entry({ kind: 'Flat Fee Service', internalTimeTracked: true, amount: 500 }), flatFees: ENTRIES })).toContain('Track Time (internal)')
  })
})

describe('Time & Fees and Add Open Time & Fees', () => {
  it('shows work as Flat Fee Work and the fee with its hours of work', () => {
    const html = renderToStaticMarkup(
      <TimeAndFeesLedger clientDisplayName="Ann Client" clientNumber="501" entries={ENTRIES} matterNumbers={['501.1', '501.2']} staffOptions={staff} onDelete={async () => {}} onSave={async () => {}} />,
    )
    expect(html).toMatch(/data-kr-element="time-fee-work-chip"[^>]*title="Included in flat fee #NEWFEE1: worth \$750\.00 at standard rates, not billed"[^>]*>Flat Fee Work</)
    expect(html).toMatch(/data-kr-element="time-fee-included-hours"[^>]*>3\.8 h work</)
  })

  it('never offers Flat Fee Work for an invoice', () => {
    const html = renderToStaticMarkup(<AddOpenTimeFeesDialog entries={ENTRIES} invoiceMatter="501.1" onAdd={() => undefined} onCancel={() => undefined} />)
    expect(html).toContain('Will package')
    expect(html).not.toContain('Drafted the trust')
  })
})

// Web patch 712 (the requester, Dec 22, 2026): Flat Fee Work looks different, the info mark opens a box, and an entry
// on an invoice shows a lock, with Move and Delete off and Close once the invoice is locked.
describe('EditTimeAndFeeDialog: FFW banner, the lock and Close (web patch 712)', () => {
  const draftInvoice = { id: 'inv-1', invoiceNumber: '1042', locked: false, status: 'Unpaid' as const }
  const lockedInvoice = { ...draftInvoice, locked: true, status: 'Unpaid' as const }
  const render = (props: Partial<Parameters<typeof EditTimeAndFeeDialog>[0]>) =>
    renderToStaticMarkup(
      <EditTimeAndFeeDialog
        billingRates={{ classes: BUILT_IN_BILLING_RATE_CLASSES, viewerUserId: 'u-amy' }}
        matterNumbers={['501.1', '501.2']}
        staffOptions={staff}
        onCancel={() => {}}
        onDelete={async () => {}}
        onSave={async () => {}}
        {...props}
      />,
    )

  it('titles Flat Fee Work "- FFW" with the teal banner, and leaves ordinary time as it was', () => {
    const work = render({ entry: WORK, flatFees: ENTRIES })
    expect(work).toMatch(/data-kr-element="edit-time-fee-title"[^>]*>Edit time and fee entry - FFW</)
    expect(work).toContain('border-l-(--kr-theme-teal)')
    const time = render({ entry: entry({}), flatFees: ENTRIES })
    expect(time).not.toContain(' - FFW')
    expect(time).not.toContain('border-l-(--kr-theme-teal)')
  })

  it('has an info mark that opens a box on click, and an X to close the dialog', () => {
    const html = render({ entry: WORK, flatFees: ENTRIES })
    expect(html).toMatch(/data-kr-action="edit-time-fee-included-in-info"[^>]*role="button"[^>]*title="Click for more information"/)
    expect(html).not.toContain('edit-time-fee-included-in-info-box')
    expect(html).toContain('data-kr-action="edit-time-fee-close"')
  })

  it('shows no lock on an entry that is on no invoice', () => {
    const html = render({ entry: entry({}) })
    expect(html).not.toContain('edit-time-fee-lock')
    expect(html).toMatch(/>Cancel</)
  })

  it('on a draft invoice: the lock names it, Move and Delete are off, the fields stay editable', () => {
    const html = render({ entry: entry({ invoiceId: 'inv-1' }), attachedInvoice: draftInvoice })
    expect(html).toMatch(/data-kr-action="edit-time-fee-lock"[^>]*title="Attached to invoice #1042, draft\./)
    expect(html).toMatch(/disabled=""[^>]*title="Take it off invoice #1042 first\."[^>]*>Move Entry</)
    expect(html).toMatch(/disabled=""[^>]*title="Take it off invoice #1042 first\."[^>]*>Delete</)
    expect(html).not.toMatch(/data-kr-element="edit-time-fee-fields" disabled=""/)
    expect(html).toMatch(/>Cancel</)
  })

  it('on a locked invoice: read only, and Cancel reads Close', () => {
    const html = render({ entry: entry({ invoiceId: 'inv-1' }), attachedInvoice: lockedInvoice })
    expect(html).toMatch(/title="Attached to invoice #1042, locked\./)
    expect(html).toMatch(/data-kr-element="edit-time-fee-fields" disabled=""/)
    expect(html).toMatch(/data-kr-action="edit-time-fee-cancel"[^>]*>Close</)
  })

  it('leaves Flat Fee Work free when its fee is invoiced (web patch 713), with an open padlock naming the invoice', () => {
    const fees = ENTRIES.map((item) => (item.id === 'fee-new' ? { ...item, invoiceId: 'inv-1' } : item))
    const html = render({ entry: WORK, flatFees: fees, invoices: [lockedInvoice] })
    expect(html).toMatch(/title="Included in fee #NEWFEE1 on invoice #1042, locked\./)
    expect(html).not.toMatch(/data-kr-element="edit-time-fee-fields" disabled=""/)
    expect(html).not.toContain('take the fee off the invoice first')
    expect(html).toMatch(/data-kr-action="edit-time-fee-cancel"[^>]*>Cancel</)
  })
})

// Web patch 713 (the requester, Dec 22, 2026): Expense Recovery, its banner, fields and categories.
describe('EditTimeAndFeeDialog: Expense Recovery (web patch 713)', () => {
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
  it('is offered as an entry type', () => {
    expect(render({})).toContain('<option>Expense Recovery</option>')
  })
  it('shows its banner, title, quantity, unit cost and expense categories, Filing fees first', () => {
    const html = render({ entry: entry({ kind: 'Expense Recovery', hours: 3, rate: 12.5, amount: 37.5, activityCategory: 'Postage' }) })
    expect(html).toMatch(/data-kr-element="edit-time-fee-title"[^>]*>Edit time and fee entry - Expense</)
    expect(html).toContain('border-l-(--kr-theme-accent2)')
    expect(html).toContain('data-kr-element="edit-time-fee-quantity"')
    expect(html).toContain('data-kr-element="edit-time-fee-unit-cost"')
    expect(html).not.toContain('edit-time-fee-rate-class')
    expect(html).toMatch(/Select a category<\/option><option value="Filing fees">Filing fees<\/option><option value="Postage" selected="">Postage/)
    expect(html).not.toContain('>EP Work<')
  })
  it('locks on a locked invoice as time does', () => {
    const html = render({ entry: entry({ kind: 'Expense Recovery', invoiceId: 'inv-1' }), attachedInvoice: { id: 'inv-1', invoiceNumber: '1042', locked: true, status: 'Unpaid' } })
    expect(html).toMatch(/data-kr-element="edit-time-fee-fields" disabled=""/)
    expect(html).toMatch(/>Close</)
  })
})

// Web patch 715 (docs/26 stage A5; the requester, Dec 23, 2026: "use your recommendation to Use Expense Recovery").
describe('Expenses covered by a flat fee (stage A5, web patch 715)', () => {
  const COVERED = entry({ id: 'exp-1', kind: 'Expense Recovery', description: 'Recording fee', activityCategory: 'Filing fees', hours: 1, rate: 45, amount: 0, billingStatus: 'Not Billable', includedIn: 'fee-new' })
  const render = (props: Partial<Parameters<typeof EditTimeAndFeeDialog>[0]>) =>
    renderToStaticMarkup(
      <EditTimeAndFeeDialog billingRates={{ classes: BUILT_IN_BILLING_RATE_CLASSES, viewerUserId: 'u-amy' }} matterNumbers={['501.1', '501.2']} staffOptions={staff} onCancel={() => {}} onSave={async () => {}} {...props} />,
    )

  it('knows a covered expense, and names what a fee includes', () => {
    expect(isCoveredExpense(COVERED)).toBe(true)
    expect(isCoveredExpense({ ...COVERED, includedIn: null })).toBe(false)
    expect(isFlatFeeWork(COVERED)).toBe(false)
    expect(includedWorkLabel({ includedHours: 3.8, includedExpenses: 45 })).toBe('3.8 h work · $45.00 costs')
    expect(includedWorkLabel({ includedExpenses: 45 })).toBe('$45.00 costs')
    expect(includedWorkTip({ includedExpenses: 45 })).toBe('Covers $45.00 of expenses (not billed).')
  })

  it('offers Covered by FFS on an expense whose matter has a fee, and shows a covered one at 0.00 with its cost', () => {
    const open = render({ entry: entry({ kind: 'Expense Recovery', hours: 2, rate: 10, amount: 20, activityCategory: 'Postage' }), flatFees: ENTRIES })
    expect(open).toMatch(/data-kr-element="edit-time-fee-expense-included-in"[^]*?<option value="" selected="">Not covered \(billed to the client\)/)
    const html = render({ entry: COVERED, flatFees: ENTRIES })
    expect(html).toMatch(/<option value="fee-new" selected="">/)
    expect(html).toMatch(/data-kr-element="edit-time-fee-work-value"[^>]*>\$45\.00 cost, not billed</)
    expect(html).toContain('data-kr-element="edit-time-fee-work-status"')
    expect(render({ entry: entry({ kind: 'Expense Recovery', matterNumber: '501.9' }), flatFees: ENTRIES, matterNumbers: ['501.9'] })).not.toContain('edit-time-fee-expense-included-in')
  })

  it('sends its fee on save, and Time & Fees shows it as Covered and the fee with its costs', () => {
    const record = { matters: [{ id: 'm1', matterNumber: '501.1', title: 'Estate' }] }
    expect(newTimeEntryBody(record, COVERED)).toMatchObject({ kind: 'Expense Recovery', includedIn: 'fee-new', amount: 0 })
    const fee = { ...NEW_FEE, includedExpenses: 45 }
    const html = renderToStaticMarkup(
      <TimeAndFeesLedger clientDisplayName="Ann Client" clientNumber="501" entries={[fee, COVERED]} matterNumbers={['501.1']} staffOptions={staff} onDelete={async () => {}} onSave={async () => {}} />,
    )
    expect(html).toMatch(/data-kr-element="time-fee-covered-chip"[^>]*title="Covered by flat fee #NEWFEE1: costs \$45\.00, not billed"[^>]*>Covered</)
    expect(html).toMatch(/data-kr-element="time-fee-included-hours"[^>]*>3\.8 h work · \$45\.00 costs</)
  })

  it('is never offered for an invoice', () => {
    const html = renderToStaticMarkup(<AddOpenTimeFeesDialog entries={[NEW_FEE, COVERED]} invoiceMatter="501.1" onAdd={() => undefined} onCancel={() => undefined} />)
    expect(html).not.toContain('Recording fee')
  })
})

describe('Reclassify Selected and + Work (stage A3, web patches 714 and 720)', () => {
  const interim = (patch: Partial<BillingTimeEntry>) => entry({ rate: 0, amount: 0, billingStatus: 'Not Billable', ...patch })
  const TAGGED = interim({ id: 'tag-1', description: '[Flat fee: Estate plan] Drafted the trust.', hours: 1.5 })
  const BY_CODE = interim({ id: 'tag-2', description: '[flat fee: #NEWFEE1] Signing meeting', hours: 1 })
  const OLD_TAG = interim({ id: 'tag-3', description: '[Flat fee: Will package] Review', hours: 0.5 })
  const NO_HOURS = interim({ id: 'tag-4', description: '[Flat fee: Estate plan] Call', hours: 0 })
  const BILLED = interim({ id: 'tag-5', description: '[Flat fee: Estate plan] Mailed', invoiceId: 'inv-1' })
  const ALL = [...ENTRIES, TAGGED, BY_CODE, OLD_TAG, NO_HOURS, BILLED]

  it('reads the fee the words name: its description, its BCID, or nothing', () => {
    expect(entryNamesFee(TAGGED, NEW_FEE)).toBe(true)
    expect(entryNamesFee(BY_CODE, NEW_FEE)).toBe(true)
    expect(entryNamesFee(OLD_TAG, NEW_FEE)).toBe(false)
    expect(entryNamesFee(OLD_TAG, OLD_FEE)).toBe(true)
    expect(entryNamesFee(entry({ description: 'Drafted the trust' }), NEW_FEE)).toBe(false)
  })

  it('offers only open Time entries of the matter with hours, not already under the fee', () => {
    expect(moveCandidates(ALL, NEW_FEE).map((item) => item.id).sort()).toEqual(['tag-1', 'tag-2', 'tag-3', 'time-1'])
    // Work under another fee may move to this one.
    expect(moveCandidates(ALL, OLD_FEE).map((item) => item.id)).toContain('work-1')
  })

  it('suggests the fee most entries name', () => {
    expect(suggestedFee(ALL, [OLD_FEE, NEW_FEE, OTHER_MATTER_FEE])?.id).toBe('fee-new')
    expect(suggestedFee([OLD_FEE, NEW_FEE], [OLD_FEE, NEW_FEE])?.id).toBe('fee-new')
  })

  const dialog = (selected: BillingTimeEntry[], entries = ALL) => renderToStaticMarkup(<ReclassifyDialog entries={entries} selected={selected} onClose={() => {}} onInclude={async () => {}} onRemove={async () => {}} />)

  it('gives the reason an entry cannot change', () => {
    expect(includeProblem(TAGGED, NEW_FEE)).toBe('')
    expect(includeProblem(WORK, OLD_FEE)).toBe('')
    expect(includeProblem(WORK, NEW_FEE)).toBe('Already in this fee')
    expect(includeProblem(OLD_FEE, NEW_FEE)).toBe('A flat fee itself')
    expect(includeProblem(TAGGED, OTHER_MATTER_FEE)).toBe('On matter 501.1')
    expect(includeProblem(BILLED, NEW_FEE)).toBe('Already invoiced')
    expect(includeProblem(NO_HOURS, NEW_FEE)).toBe('Has no hours')
    expect(removeProblem(WORK)).toBe('')
    expect(removeProblem(TAGGED)).toBe('Not in a flat fee')
    expect(removeProblem({ ...WORK, billingStatus: 'Billed' })).toBe('Already invoiced')
    expect(reclassifiable(ALL, ALL).map((item) => item.id).sort()).toEqual(['tag-1', 'tag-2', 'tag-3', 'time-1', 'work-1'])
    expect(reclassifiable([TAGGED], [TAGGED, OTHER_MATTER_FEE])).toEqual([])
    expect(amountAsTime([WORK, { hours: 0.1, rate: 333.33 }])).toBe(783.33)
  })

  it('opens on Include with the named fee; what cannot change is listed with its reason', () => {
    const html = dialog([TAGGED, BY_CODE, BILLED, NO_HOURS])
    expect(html).toContain('data-kr-id="ReclassifyDialog"')
    expect(html).toContain('<option value="fee-new" selected="">')
    expect(html).toContain('Include 2 in the fee')
    expect(html).toContain('2 of 4 selected will change · 2.5 h')
    expect(html.match(/data-kr-element="reclassify-entry-unchanged"/g)).toHaveLength(2)
    expect(html).toContain('No change: Already invoiced')
    expect(html).not.toContain('fee-other')
  })

  it('opens on Remove for Flat Fee Work, shows what becomes billable, and waits for the billing status', () => {
    const html = dialog([WORK])
    expect(html).toContain('Remove 1 from the fee')
    expect(html).toContain('This makes $750.00 billable. Choose the billing status.')
    expect(html).toMatch(/data-kr-action="reclassify-save" disabled=""/)
  })

  it("draws + Work and Reclassify Selected for a writer only, greyed until an entry is selected, and hidden without a flat fee or anything to change", () => {
    const ledger = (canWrite: boolean, entries = ALL) =>
      renderToStaticMarkup(<TimeAndFeesLedger canWrite={canWrite} clientDisplayName="Pat" clientNumber="501" entries={entries} matterNumbers={['501.1', '501.2']} staffOptions={staff} onDelete={async () => {}} onIncludeInFee={async () => {}} onRemoveFromFee={async () => {}} onSave={async () => {}} />)
    expect(ledger(true).match(/data-kr-action="time-fee-add-work"/g)).toHaveLength(3)
    expect(ledger(true)).toMatch(/data-kr-action="time-fee-reclassify-selected" disabled=""[^>]*>Reclassify Selected</)
    expect(ledger(false)).not.toContain('time-fee-add-work')
    for (const html of [ledger(false), ledger(true, [TAGGED]), ledger(true, [NEW_FEE, BILLED])]) expect(html).not.toContain('time-fee-reclassify-selected')
  })

  it('opens the entry dialog as Flat Fee Work with the fee chosen (+ Work)', () => {
    const html = renderToStaticMarkup(<EditTimeAndFeeDialog flatFees={ALL} matterNumbers={['501.1']} prefill={{ kind: 'Time', includedIn: 'fee-old', matterNumber: '501.1' }} staffOptions={staff} onCancel={() => {}} onSave={async () => {}} />)
    expect(html).toContain('- FFW')
    expect(html).toContain('<option value="fee-old" selected="">')
  })
})

describe('Work left off one invoice (stage A7, web patch 716)', () => {
  const EARLY = entry({ id: 'work-0', date: '11/20/2026', description: 'First meeting', kind: 'Time', includedIn: 'fee-new', hours: 1.3, rate: 300, amount: 0, billingStatus: 'Not Billable' })
  const COST = entry({ id: 'cost-1', date: '12/02/2026', description: 'Recording fee', kind: 'Expense Recovery', includedIn: 'fee-new', hours: 1, rate: 45, amount: 0, billingStatus: 'Not Billable' })
  const ALL = [...ENTRIES, EARLY, COST]

  it('groups the invoice fees that have work, oldest work first, and counts shown hours only', () => {
    const groups = invoiceFeeWork(['fee-new', 'time-1', 'fee-old', 'fee-new'], ALL)
    expect(groups.map((group) => group.fee.id)).toEqual(['fee-new'])
    expect(groups[0]!.work.map((item) => item.id)).toEqual(['work-0', 'work-1', 'cost-1'])
    expect(shownWorkHours(groups[0]!.work, [])).toBe(3.8)
    expect(shownWorkHours(groups[0]!.work, ['work-1'])).toBe(1.3)
    expect(chooseWorkLabel(groups, [])).toBe('Choose work')
    expect(chooseWorkLabel(groups, ['work-1', 'cost-1', 'not-here'])).toBe('Choose work · 2 left out')
  })

  it('ticks the work shown and draws a left-out piece struck through, with Done only when it may change', () => {
    const groups = invoiceFeeWork(['fee-new'], ALL)
    const html = renderToStaticMarkup(<InvoiceWorkPicker groups={groups} omitted={['work-1']} readOnly={false} onCancel={() => {}} onDone={() => {}} />)
    expect(html).toContain('2 of 3 shown')
    expect(html).toContain('1.3 h shown')
    expect(html).toContain('$45.00 cost')
    expect(html).toContain('line-through')
    expect(html).toContain('invoice-work-picker-done')
    const readOnly = renderToStaticMarkup(<InvoiceWorkPicker groups={groups} omitted={[]} readOnly onCancel={() => {}} onDone={() => {}} />)
    expect(readOnly).not.toContain('invoice-work-picker-done')
    expect(readOnly).toContain('3 of 3 shown')
  })
})
