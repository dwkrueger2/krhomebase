// file: apps/web/features/billing/addOpenTimeFees.test.tsx
// FB-0034 (web patch 653): Add Open Time & Fees scrolls its list, keeps Select All and the footer in place, and has Pop out.
// Web patch 672: every matter's open entries, grouped and folding by matter, a Matter list, one matter an invoice.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import AddOpenTimeFeesDialog from './components/AddOpenTimeFeesDialog.client'
import InvoiceEditDialog from './components/InvoiceEditDialog.client'
import type { BillingInvoice, BillingTimeEntry } from './types'

const entry = (index: number): BillingTimeEntry => ({
  id: `t${index}`,
  matterId: 'm1',
  date: '12/04/2026',
  matterNumber: '306.0',
  description: `Entry ${index}`,
  activityCategory: 'General',
  kind: 'Time',
  hours: 1,
  rate: 300,
  amount: 300,
  billingStatus: 'Bill Next Invoice',
  staffId: 'u1',
  staff: 'Sam',
  invoiceId: null,
})

describe('Add Open Time & Fees (FB-0034)', () => {
  const html = renderToStaticMarkup(<AddOpenTimeFeesDialog entries={Array.from({ length: 39 }, (_, index) => entry(index))} invoiceMatter="306.0" onAdd={() => undefined} onCancel={() => undefined} />)

  it('lists every entry in a list that scrolls, under a dialog never taller than the window', () => {
    expect(html.match(/type="checkbox"/g)?.length).toBe(43) // 39 entries, three status tick boxes and Multiline view
    expect(html).toMatch(/data-kr-element="open-time-fees-list"[^>]*|class="[^"]*overflow-auto[^"]*"[^>]*data-kr-element="open-time-fees-list"/)
    expect(html).toContain('max-h-full')
  })

  it('shows each entry’s status, never a Billed one, with a tick box per status beside Select All, and the theme scope', () => {
    const mixed = renderToStaticMarkup(
      <AddOpenTimeFeesDialog
        entries={[entry(1), { ...entry(2), billingStatus: 'Delay Bill' }, { ...entry(3), billingStatus: 'Not Billable' }, { ...entry(4), billingStatus: 'Billed', description: 'Already billed' }]}
        invoiceMatter="306.0"
        onAdd={() => undefined}
        onCancel={() => undefined}
      />,
    )
    expect(mixed.match(/data-kr-element="open-time-fees-status"/g)?.length).toBe(3)
    expect(mixed).not.toContain('Already billed')
    expect(mixed.match(/data-kr-element="open-time-fees-status-filter"/g)?.length).toBe(3)
    expect(mixed.indexOf('open-time-fees-status-filter')).toBeGreaterThan(mixed.indexOf('open-time-fees-select-all'))
    expect(mixed).toContain('data-kr-theme-scope="krhomebase"')
  })

  it('keeps Select All, Pop out and the footer outside the scrolling list, over the invoice editor', () => {
    const list = html.indexOf('data-kr-element="open-time-fees-list"')
    expect(html.indexOf('data-kr-action="open-time-fees-select-all"')).toBeLessThan(list)
    expect(html.indexOf('data-kr-action="open-time-fees-pop-out"')).toBeLessThan(list)
    expect(html.lastIndexOf('Add to Invoice')).toBeGreaterThan(list)
    expect(html).toContain('z-[60]')
  })
})

/** An entry of a matter (web patch 672). */
const onMatter = (index: number, matterNumber: string): BillingTimeEntry => ({ ...entry(index), matterNumber, description: `Work ${matterNumber} #${index}` })
const TWO_MATTERS = [onMatter(1, '307.1'), onMatter(2, '307.1'), onMatter(3, '307.0'), onMatter(4, '307.1')]

describe('Add Open Time & Fees by matter (web patch 672)', () => {
  it('groups a new invoice’s entries by matter, in order, each folding under its heading, with a Matter list beside the status boxes', () => {
    const html = renderToStaticMarkup(<AddOpenTimeFeesDialog entries={TWO_MATTERS} invoiceMatter="307.0" matterFree matterTitles={{ '307.1': 'Estate plan' }} onAdd={() => undefined} onCancel={() => undefined} />)
    expect(html.match(/data-kr-element="open-time-fees-matter-group"/g)?.length).toBe(2)
    expect(html.indexOf('Matter 307.0')).toBeLessThan(html.indexOf('Matter 307.1'))
    expect(html.indexOf('Work 307.0 #3')).toBeLessThan(html.indexOf('Matter 307.1'))
    expect(html.match(/data-kr-action="open-time-fees-matter-toggle"/g)?.length).toBe(2)
    // Each matter is a line of its own (Select all, then the matter and its title) over a table of its own.
    expect(html.match(/data-kr-element="open-time-fees-matter-table"/g)?.length).toBe(2)
    expect(html.match(/>Billing note</g)?.length).toBe(2)
    const second = html.indexOf('Matter 307.1')
    const selectAll = html.lastIndexOf('data-kr-action="open-time-fees-matter-select-all"')
    expect(selectAll).toBeGreaterThan(html.indexOf('Work 307.0 #3'))
    expect(selectAll).toBeLessThan(second)
    expect(html.indexOf('Estate plan', second)).toBeGreaterThan(second)
    expect(html.lastIndexOf('data-kr-element="open-time-fees-matter-table"')).toBeGreaterThan(second)
    expect(html).toContain('aria-expanded="true"')
    expect(html).toContain('Collapse all')
    const filter = html.indexOf('data-kr-element="open-time-fees-matter-filter"')
    expect(filter).toBeGreaterThan(html.lastIndexOf('open-time-fees-status-filter'))
    expect(filter).toBeLessThan(html.indexOf('data-kr-element="open-time-fees-list"'))
    expect(html).toContain('All matters (4)')
    expect(html).toContain('307.1 · Estate plan (3)')
    // Nothing chosen yet and two matters shown: Select All waits for one matter; no tick box is held back.
    expect(html).toMatch(/data-kr-action="open-time-fees-select-all" disabled=""/)
    expect(html).not.toMatch(/type="checkbox" disabled=""|disabled="" type="checkbox"/)
    expect(html).toContain('one matter per invoice')
    // The table keeps its width: the dialog does not grow wider.
    expect(html).toContain('min-w-[810px]')
    expect(html).toContain('max-w-4xl')
  })

  it('shows only the invoice’s own matter of an invoice that already has one, the others folded and held back', () => {
    const own = renderToStaticMarkup(<AddOpenTimeFeesDialog entries={TWO_MATTERS} invoiceMatter="307.0" onAdd={() => undefined} onCancel={() => undefined} />)
    expect(own.match(/data-kr-element="open-time-fees-matter-group"/g)?.length).toBe(1)
    expect(own).toContain('Work 307.0 #3')
    expect(own).not.toContain('Work 307.1')
    expect(own).toContain('bills matter 307.0')
    const other = renderToStaticMarkup(<AddOpenTimeFeesDialog entries={TWO_MATTERS.filter((item) => item.matterNumber === '307.1')} invoiceMatter="307.0" onAdd={() => undefined} onCancel={() => undefined} />)
    expect(other).toContain('Matter 307.1')
    expect(other).toContain('aria-expanded="false"')
    expect(other).not.toContain('Work 307.1')
    expect(other).not.toContain('open-time-fees-matter-table')
    expect(other).toMatch(/data-kr-action="open-time-fees-matter-select-all" disabled=""/)
    expect(other).toContain('This invoice bills matter 307.0')
    expect(other).toMatch(/data-kr-action="open-time-fees-select-all" disabled=""/)
  })
})

describe('Invoice editor: Add Open Time & Fees on any matter (web patch 672)', () => {
  const invoice: BillingInvoice = { id: 'new_1', matterId: '', matterNumber: '307.0', invoiceNumber: '', dateInvoiced: '12/06/2026', dueDate: '12/06/2026', clientLabel: 'John Sample', amountDue: 0, writeOff: 0, locked: false, status: 'Unpaid', entryIds: [] }
  const props = { allEntries: TWO_MATTERS.filter((item) => item.matterNumber === '307.1'), clientNumber: '307', invoice, matterNumbers: ['307.0', '307.1'], payments: [], staffOptions: [], onCancel: () => undefined, onOpenPayment: () => undefined, onSave: async () => undefined, onSaveEntry: async () => undefined }

  it('turns the button on when only another matter has open work, and names the invoice’s matter', () => {
    const html = renderToStaticMarkup(<InvoiceEditDialog {...props} />)
    expect(html).toMatch(/data-kr-element="invoice-add-open-time-fees"(?![^>]*disabled)/)
    expect(html).toContain('data-kr-element="invoice-matter"')
    expect(html).toContain('· Matter 307.0')
  })

  it('stays off when no matter has open work', () => {
    const html = renderToStaticMarkup(<InvoiceEditDialog {...props} allEntries={[]} />)
    expect(html).toMatch(/disabled=""[^>]*title="No open entries to add on any matter"|title="No open entries to add on any matter"[^>]*disabled/)
  })
})
