// file: packages/contracts/src/billingPlans.test.ts
/**
 * The arithmetic of billing plans shared by the API and the screens: spreading an amount over the lines in order, and a
 * percent of the plan's fee. Made-up amounts (the requester's story of Dec 4, 2026).
 *
 * Run: pnpm --dir packages/contracts exec vitest run src/billingPlans.test.ts
 */

import { describe, expect, it } from 'vitest'
import { allotPlanAmount, InvoicePlanPart, planPercentAmount } from './billingPlans.ts'

const lines = [
  { planLineId: 'a', remaining: 4500 },
  { planLineId: 'b', remaining: 1500 },
  { planLineId: 'c', remaining: 1850 },
]

describe('allotPlanAmount', () => {
  it('fills the lines in order, the deposit going to Phase I first', () => {
    expect(allotPlanAmount(lines, 3675)).toEqual([{ planLineId: 'a', amount: 3675 }])
    expect(allotPlanAmount(lines, 5000)).toEqual([
      { planLineId: 'a', amount: 4500 },
      { planLineId: 'b', amount: 500 },
    ])
  })

  it('skips finished lines, works in whole cents and never bills more than is left', () => {
    expect(allotPlanAmount([{ planLineId: 'a', remaining: 0 }, { planLineId: 'b', remaining: 10.1 }], 0.3)).toEqual([{ planLineId: 'b', amount: 0.3 }])
    expect(allotPlanAmount(lines, 99999)).toEqual([
      { planLineId: 'a', amount: 4500 },
      { planLineId: 'b', amount: 1500 },
      { planLineId: 'c', amount: 1850 },
    ])
    expect(allotPlanAmount(lines, 0)).toEqual([])
    expect(allotPlanAmount(lines, -5)).toEqual([])
  })
})

describe('planPercentAmount', () => {
  it('takes a percent of the whole fee, rounded to the cent and capped by what is left', () => {
    expect(planPercentAmount(7850, 7850, 50)).toBe(3925)
    expect(planPercentAmount(100, 100, 33.333)).toBe(33.33)
    expect(planPercentAmount(7850, 1000, 50)).toBe(1000)
    expect(planPercentAmount(7850, 7850, 150)).toBe(7850)
  })
})

describe('InvoicePlanPart', () => {
  it('needs an amount above zero', () => {
    expect(InvoicePlanPart.safeParse({ planLineId: 'a', amount: 0 }).success).toBe(false)
    expect(InvoicePlanPart.safeParse({ planLineId: 'a', amount: 1 }).success).toBe(true)
  })
})
