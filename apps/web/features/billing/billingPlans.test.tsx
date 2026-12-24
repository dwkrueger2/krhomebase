// file: apps/web/features/billing/billingPlans.test.tsx
/**
 * Billing plans on the screens (the requester's plan, approved Dec 4, 2026; web patch 651): the plan form's rules, the
 * "Bill from plan" arithmetic, the Billing Plans tab, and the plan parts in the invoice editor. The requester's story,
 * made-up names: Phase I $4,500, Phase II $1,500, Phase III $1,850 (fee $7,850); half the fee as a deposit fills
 * Phase I first; later invoices bill by line.
 *
 * Web patch 652 (the requester, Dec 4, 2026: make the tab easier to follow): each plan's next step, the four steps at
 * the top of the tab, and the Billing Plans part of the billing Help tab.
 *
 * Run: pnpm --dir apps/web exec vitest run features/billing/billingPlans.test.tsx
 */

import type { BillingPlan, BillingRecord } from '@krhomebase/contracts'
import { BILLING_ENTRY_TYPES_NARRATION, BILLING_FLAT_FEES_NARRATION, BILLING_WORKFLOW_NARRATION, TIME_ENTRY_ACTIVITY_CATEGORIES } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { billFromPlanParts, billFromPlanProblem, billFromPlanWhole, emptyPlanDraft, moveDraftLine, planAllotmentOf, removeDraftLine, planDraftChanged, planDraftOf, planDraftProblem, planEntryChoices, planNextStep } from './billingPlanDraft'
import { ENTRY_TYPES } from './components/BillingEntryTypesHelp'
import BillingHelp from './components/BillingHelp.client'
import BillingPlansTab from './components/BillingPlansTab.client'
import { EXPENSE_CATEGORIES } from './timeEntryChoices'
import InvoiceEditDialog from './components/InvoiceEditDialog.client'
import { planPartProblem } from './components/InvoicePlanPartRows.client'
import type { BillingTimeEntry } from './types'

const entry = (id: string, over: Partial<BillingTimeEntry> = {}): BillingTimeEntry => ({
  id,
  matterId: 'm-1',
  date: '01/05/2026',
  matterNumber: '501.1',
  description: `Work ${id}`,
  activityCategory: 'Drafting',
  kind: 'Flat Fee Service',
  hours: 0,
  rate: 0,
  amount: 1500,
  billingStatus: 'Bill Next Invoice',
  staffId: 'u-1',
  staff: 'SS - Sam Staffer',
  invoiceId: null,
  ...over,
})

const line = (id: string, label: string, fee: number, billed: number, parts: BillingPlan['lines'][number]['parts'] = []): BillingPlan['lines'][number] => ({
  id,
  timeEntryId: `te-${id}`,
  label,
  order: 0,
  description: `Work ${id}`,
  fee,
  billed,
  remaining: fee - billed,
  parts,
})

const PLAN: BillingPlan = {
  id: 'bpl-1',
  matterId: 'm-1',
  matterNumber: '501.1',
  title: 'Estate plan and LLC work',
  notes: 'Half down at signing.',
  status: 'Draft',
  locked: false,
  totals: { fee: 7850, billed: 0, remaining: 7850, paid: 0, balanceDue: 0 },
  lines: [line('a', 'Phase I - Exhibit A', 4500, 0), line('b', 'Phase II - Exhibit B', 1500, 0), line('c', 'Phase III - Exhibit C', 1850, 0)],
  createdAt: '2026-01-05T10:00:00.000Z',
}

describe('plan form rules', () => {
  it('offers only flat fees of the matter that are on no invoice and no other plan', () => {
    const entries = [
      entry('ok'),
      entry('time', { kind: 'Time' }),
      entry('other-matter', { matterId: 'm-2' }),
      entry('billed', { invoiceId: 'inv-1' }),
      entry('zero', { amount: 0 }),
      entry('other-plan', { plan: { planId: 'bpl-9', planLineId: 'x', label: 'X', billed: 0, remaining: 1500, locked: false } }),
      entry('this-plan', { plan: { planId: 'bpl-1', planLineId: 'y', label: 'Y', billed: 0, remaining: 1500, locked: false } }),
    ]
    expect(planEntryChoices(entries, 'm-1', null).map((item) => item.id)).toEqual(['ok'])
    expect(planEntryChoices(entries, 'm-1', 'bpl-1').map((item) => item.id)).toEqual(['ok', 'this-plan'])
  })

  it('names what is missing, sees changes and moves lines', () => {
    const draft = emptyPlanDraft('m-1')
    expect(planDraftProblem(draft)).toBe('Give the plan a title.')
    expect(planDraftProblem({ ...draft, title: 'Plan' })).toBe('Add at least one flat-fee entry as a line.')
    expect(planDraftProblem({ ...draft, title: 'Plan', lines: [{ timeEntryId: 'a', label: ' ' }] })).toMatch(/label/)
    expect(planDraftProblem({ ...draft, title: 'Plan', lines: [{ timeEntryId: 'a', label: 'Phase I' }] })).toBeNull()
    expect(planDraftChanged({ ...draft, title: ' ' }, draft)).toBe(false)
    expect(planDraftChanged({ ...draft, title: 'Plan' }, draft)).toBe(true)
    const lines = [{ timeEntryId: 'a', label: 'A' }, { timeEntryId: 'b', label: 'B' }]
    expect(moveDraftLine(lines, 1, -1).map((item) => item.timeEntryId)).toEqual(['b', 'a'])
    expect(moveDraftLine(lines, 0, -1)).toEqual(lines)
  })

  it('numbers default Phase labels by their place again, and leaves typed labels alone (web patch 655)', () => {
    const lines = [
      { timeEntryId: 'a', label: 'Phase 1' },
      { timeEntryId: 'b', label: 'Phase 2' },
      { timeEntryId: 'c', label: 'Exhibit C: deed' },
    ]
    // The second line moves up: it is now "Phase 1", the old first "Phase 2"; the typed label stays.
    expect(moveDraftLine(lines, 1, -1)).toEqual([
      { timeEntryId: 'b', label: 'Phase 1' },
      { timeEntryId: 'a', label: 'Phase 2' },
      { timeEntryId: 'c', label: 'Exhibit C: deed' },
    ])
    // A typed line moving to the top keeps its words; the default labels below take their new places.
    expect(moveDraftLine(moveDraftLine(lines, 2, -1), 1, -1).map((line) => line.label)).toEqual(['Exhibit C: deed', 'Phase 2', 'Phase 3'])
    // Taking the first line off moves the next default label up a number.
    expect(removeDraftLine(lines, 0).map((line) => line.label)).toEqual(['Phase 1', 'Exhibit C: deed'])
    // "Phase I" or "Phase 1 - Exhibit A" was typed by the person, so it is never changed.
    expect(moveDraftLine([{ timeEntryId: 'a', label: 'Phase I' }, { timeEntryId: 'b', label: 'Phase 1 - Exhibit A' }], 1, -1).map((line) => line.label)).toEqual(['Phase 1 - Exhibit A', 'Phase I'])
  })
})

describe('bill from plan', () => {
  it('bills half the fee as a deposit, Phase I first', () => {
    expect(billFromPlanParts(PLAN, 'percent', 50)).toEqual([{ planLineId: 'a', amount: 3925 }])
    expect(billFromPlanParts(PLAN, 'amount', 5000)).toEqual([
      { planLineId: 'a', amount: 4500 },
      { planLineId: 'b', amount: 500 },
    ])
  })

  it('bills by line, and refuses more than is left', () => {
    const later = { ...PLAN, lines: [line('a', 'Phase I - Exhibit A', 4500, 3675), line('b', 'Phase II - Exhibit B', 1500, 0), line('c', 'Phase III - Exhibit C', 1850, 0)] }
    const parts = billFromPlanParts(later, 'byLine', 0, { a: 825, b: 1000 })
    expect(parts).toEqual([
      { planLineId: 'a', amount: 825 },
      { planLineId: 'b', amount: 1000 },
    ])
    expect(billFromPlanProblem(later, 'byLine', 0, { a: 825, b: 1000 }, parts)).toBeNull()
    expect(billFromPlanProblem(later, 'byLine', 0, { a: 900 }, billFromPlanParts(later, 'byLine', 0, { a: 900 }))).toMatch(/Phase I/)
    expect(billFromPlanProblem(PLAN, 'percent', 0, {}, [])).toMatch(/percent/)
    expect(billFromPlanProblem(later, 'byLine', 0, {}, [])).toBe('Type the amount to bill on at least one line.')
  })

  // Web patch 654 (the requester, Dec 4, 2026: "3A is my preferred and default method").
  it('bills toward the plan as a whole, never past what the plan has left', () => {
    expect(billFromPlanWhole(PLAN, 'percent', 50)).toEqual([{ planId: 'bpl-1', amount: 3925 }])
    expect(billFromPlanWhole(PLAN, 'amount', 3000)).toEqual([{ planId: 'bpl-1', amount: 3000 }])
    const mostly = { ...PLAN, totals: { ...PLAN.totals, billed: 6000, remaining: 1850 } }
    expect(billFromPlanWhole(mostly, 'amount', 3000)).toEqual([{ planId: 'bpl-1', amount: 1850 }])
    expect(billFromPlanWhole(PLAN, 'amount', 0)).toEqual([])
    expect(billFromPlanProblem(PLAN, 'amount', 0, {}, [])).toMatch(/amount/)
  })

  it('divides an amount over each phase in proportion when chosen', () => {
    const parts = billFromPlanParts(PLAN, 'amount', 785, {}, 'proportional')
    expect(parts.reduce((sum, part) => sum + part.amount, 0)).toBeCloseTo(785, 2)
    expect(parts.find((part) => part.planLineId === 'a')?.amount).toBeCloseTo(450, 2)
  })

  it('a new plan divides as a whole; a saved plan without the field keeps each phase in order', () => {
    expect(emptyPlanDraft('m-1').allotment).toBe('whole')
    expect(planAllotmentOf({})).toBe('in_order')
    expect(planDraftOf({ ...PLAN, allotment: 'proportional' }).allotment).toBe('proportional')
    expect(planDraftChanged({ ...planDraftOf(PLAN), allotment: 'whole' }, planDraftOf(PLAN))).toBe(true)
  })

  it('a whole-plan draft invoice is the next step', () => {
    const drafted = { ...PLAN, totals: { ...PLAN.totals, billed: 3000, remaining: 4850 }, wholeParts: [{ invoiceId: 'inv-9', invoiceNumber: '9', dateInvoiced: '01/10/2026', amount: 3000, locked: false }] }
    expect(planNextStep(drafted)).toMatchObject({ kind: 'draft', invoiceId: 'inv-9' })
  })
})

describe('Billing Plans tab', () => {
  const props = { clientId: 'cl-1', clientNumber: '501', clientDisplayName: 'Pat Sample', matters: [{ id: 'm-1', matterNumber: '501.1', title: 'Estate plan' }] as unknown as BillingRecord['matters'], entries: [], onOpenInvoice: () => undefined, onStatus: () => undefined }

  it('shows each plan with its totals, lines and the invoices that billed them', () => {
    const active: BillingPlan = {
      ...PLAN,
      status: 'Active',
      locked: true,
      totals: { fee: 7850, billed: 3675, remaining: 4175, paid: 3675, balanceDue: 0 },
      lines: [line('a', 'Phase I - Exhibit A', 4500, 3675, [{ invoiceId: 'inv-1', invoiceNumber: '41', dateInvoiced: '01/10/2026', amount: 3675, locked: true }]), ...PLAN.lines.slice(1)],
    }
    const html = renderToStaticMarkup(<BillingPlansTab {...props} canWrite plans={[active]} />)
    expect(html).toContain('Estate plan and LLC work')
    expect(html).toContain('Active')
    expect(html).toMatch(/Not yet billed[\s\S]*?\$4,175\.00/)
    expect(html).toContain('#41 $3,675.00')
    // Locked: Remove is greyed; Bill from plan and Edit stay.
    expect(html).toMatch(/data-kr-action="billing-plan-remove"[^>]*disabled/)
    expect(html).toContain('data-kr-action="billing-plan-bill"')
  })

  it('shows a reader no buttons, and explains an empty list', () => {
    const reader = renderToStaticMarkup(<BillingPlansTab {...props} canWrite={false} plans={[PLAN]} />)
    expect(reader).not.toContain('billing-plan-new')
    expect(reader).not.toContain('billing-plan-bill')
    expect(renderToStaticMarkup(<BillingPlansTab {...props} canWrite plans={[]} />)).toContain('No billing plans')
  })
})

describe('invoice editor with plan parts', () => {
  const INVOICE: BillingRecord['invoices'][number] = {
    id: 'inv-2',
    matterId: 'm-1',
    matterNumber: '501.1',
    invoiceNumber: '42',
    dateInvoiced: '02/10/2026',
    dueDate: '',
    clientLabel: 'Pat Sample',
    amountDue: 825,
    writeOff: 0,
    ivid: 'IV12345',
    locked: false,
    status: 'Unpaid',
    entryIds: [],
    planParts: [{ planId: 'bpl-1', planTitle: 'Estate plan and LLC work', planLineId: 'a', timeEntryId: 'te-a', label: 'Phase I - Exhibit A', description: 'Estate plan', date: '01/05/2026', staffId: 'u-1', amount: 825, fee: 4500, billedBefore: 3675, remainingAfter: 0 }],
  }
  const PROPS = { allEntries: [], clientId: 'cl-1', clientNumber: '501', clientDisplayName: 'Pat Sample', matterNumbers: ['501.1'], payments: [], staffOptions: [], onCancel: () => undefined, onOpenPayment: () => undefined, onSave: async () => undefined, onSaveEntry: async () => undefined }

  it('lists the part, adds it to the total and lets a draft change its amount', () => {
    const html = renderToStaticMarkup(<InvoiceEditDialog {...PROPS} invoice={INVOICE} />)
    expect(html).toContain('data-kr-element="invoice-plan-part-row"')
    expect(html).toContain('Phase I - Exhibit A:')
    expect(html).toMatch(/data-kr-element="invoice-plan-part-amount"[^>]*value="\$825\.00"/)
    expect(html).toMatch(/data-kr-element="invoice-total-summary"[\s\S]*?\$825\.00/)
  })

  it('shows a locked invoice part as text, and marks a part over what is left', () => {
    const html = renderToStaticMarkup(<InvoiceEditDialog {...PROPS} invoice={{ ...INVOICE, locked: true }} />)
    expect(html).not.toContain('invoice-plan-part-amount')
    expect(planPartProblem({ fee: 4500, billedBefore: 3675, amount: 900 })).toBe(true)
    expect(planPartProblem({ fee: 4500, billedBefore: 3675, amount: 825 })).toBe(false)
    expect(planPartProblem({ fee: 4500, billedBefore: 0, amount: 0 })).toBe(true)
  })
})

describe('easier to follow (web patch 652)', () => {
  const part = (invoiceNumber: string, amount: number, locked: boolean) => ({ invoiceId: `inv-${invoiceNumber}`, invoiceNumber, dateInvoiced: '01/10/2026', amount, locked })

  it('names the next step of a plan', () => {
    expect(planNextStep(PLAN)).toMatchObject({ kind: 'bill' })
    const draft = { ...PLAN, lines: [line('a', 'Phase I', 4500, 3925, [part('41', 3925, false)]), ...PLAN.lines.slice(1)], totals: { ...PLAN.totals, billed: 3925, remaining: 3925, balanceDue: 3925 } }
    expect(planNextStep(draft)).toMatchObject({ kind: 'draft', invoiceId: 'inv-41', invoiceNumber: '41' })
    expect(planNextStep(draft).text).toMatch(/locked invoice/)
    const owed = { ...draft, lines: [line('a', 'Phase I', 4500, 3925, [part('41', 3925, true)]), ...PLAN.lines.slice(1)] }
    expect(planNextStep(owed)).toMatchObject({ kind: 'payment' })
    expect(planNextStep(owed).text).toContain('$3,925.00')
    expect(planNextStep({ ...owed, totals: { ...owed.totals, balanceDue: 0 } })).toMatchObject({ kind: 'bill' })
    expect(planNextStep({ ...owed, totals: { ...owed.totals, remaining: 0, balanceDue: 0 } })).toMatchObject({ kind: 'done' })
  })

  it('shows the four steps and each plan’s next step with its button', () => {
    const tabProps = { clientId: 'cl-1', clientNumber: '501', clientDisplayName: 'Pat Sample', matters: [] as unknown as BillingRecord['matters'], entries: [], onOpenInvoice: () => undefined, onStatus: () => undefined }
    const html = renderToStaticMarkup(<BillingPlansTab {...tabProps} canWrite plans={[PLAN]} />)
    expect(html).toContain('data-kr-element="billing-plans-guide"')
    expect(html).toContain('How a billing plan works')
    expect(html).toContain('Lock and collect')
    expect(html).toMatch(/data-kr-element="billing-plan-next" data-kr-next="bill"/)
    expect(html).toContain('data-kr-action="billing-plan-next-bill"')
    expect(html).toContain('data-kr-element="billing-plan-actions"')
  })

  it('adds Billing Plans to the billing Help tab, in the same cards', () => {
    const html = renderToStaticMarkup(<BillingHelp />)
    expect(html).toContain('Billing a Flat Fee in Parts: Billing Plans')
    for (const step of [1, 2, 3, 4]) expect(html).toContain(`data-kr-element="billing-plan-help-step-${step}"`)
    expect(html).toContain('data-kr-element="billing-workflow-step-5"')
    expect(html).toContain('Plan line:')
    expect(html).toContain('A payment can be posted only to a locked invoice')
  })

  // Spoken guides (web patch 702; the requester, Dec 11, 2026): the five steps and the flat fee in parts each have their
  // own player, and the cards' words are the guides' (one copy, in the contracts).
  it('gives the billing workflow and the flat fee in parts each a spoken guide of its own', () => {
    const html = renderToStaticMarkup(<BillingHelp />)
    expect(html).toContain('data-kr-element="billing-workflow-narration"')
    expect(html).toContain('data-kr-element="billing-flat-fees-narration"')
    for (const step of BILLING_WORKFLOW_NARRATION.steps) expect(html).toContain(step.title.replace('&', '&amp;'))
    for (const step of BILLING_FLAT_FEES_NARRATION.steps) expect(html).toContain(step.title)
    expect(BILLING_WORKFLOW_NARRATION.steps).toHaveLength(5)
    expect(BILLING_FLAT_FEES_NARRATION.steps).toHaveLength(4)
    expect(BILLING_FLAT_FEES_NARRATION.steps[2]!.body).toContain('Press Bill from plan.')
  })

  // Web patch 721 (the requester, Dec 24, 2026: "describe the billing categories. Users need that explained").
  it('gives the entry types and the categories a spoken guide, a card for each type and a line for each category', () => {
    const html = renderToStaticMarkup(<BillingHelp />)
    expect(html).toContain('data-kr-element="billing-entry-types-narration"')
    expect(html).toContain('data-kr-element="billing-help-categories"')
    // The guide reads the six types in the cards' order, then the categories.
    expect(BILLING_ENTRY_TYPES_NARRATION.steps.map((step) => step.id)).toEqual([...ENTRY_TYPES.map((item) => item.step), 'categories'])
    expect(BILLING_ENTRY_TYPES_NARRATION.steps.slice(0, 6).map((step) => step.title)).toEqual(ENTRY_TYPES.map((item) => item.type))
    const said = BILLING_ENTRY_TYPES_NARRATION.steps[6]!.say.toLowerCase()
    for (const category of TIME_ENTRY_ACTIVITY_CATEGORIES) {
      expect(html).toContain(`${category}</dt>`)
      expect(said).toContain(category === 'EP Work' ? 'e p work' : category.toLowerCase())
    }
    for (const category of EXPENSE_CATEGORIES) expect(html).toContain(`${category}</dt>`)
  })
})
