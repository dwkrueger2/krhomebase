// file: apps/web/features/billing/addOpenTimeFees.test.tsx
// FB-0034 (web patch 653): Add Open Time & Fees scrolls its list, keeps Select All and the footer in place, and has Pop out.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import AddOpenTimeFeesDialog from './components/AddOpenTimeFeesDialog.client'
import type { BillingTimeEntry } from './types'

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
  const html = renderToStaticMarkup(<AddOpenTimeFeesDialog entries={Array.from({ length: 39 }, (_, index) => entry(index))} onAdd={() => undefined} onCancel={() => undefined} />)

  it('lists every entry in a list that scrolls, under a dialog never taller than the window', () => {
    expect(html.match(/type="checkbox"/g)?.length).toBe(43) // 39 entries, three status tick boxes and Multiline view
    expect(html).toMatch(/data-kr-element="open-time-fees-list"[^>]*|class="[^"]*overflow-auto[^"]*"[^>]*data-kr-element="open-time-fees-list"/)
    expect(html).toContain('max-h-full')
  })

  it('shows each entry’s status, never a Billed one, with a tick box per status beside Select All, and the theme scope', () => {
    const mixed = renderToStaticMarkup(
      <AddOpenTimeFeesDialog
        entries={[entry(1), { ...entry(2), billingStatus: 'Delay Bill' }, { ...entry(3), billingStatus: 'Not Billable' }, { ...entry(4), billingStatus: 'Billed', description: 'Already billed' }]}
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
