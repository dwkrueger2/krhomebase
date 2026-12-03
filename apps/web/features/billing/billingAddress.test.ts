// file: apps/web/features/billing/billingAddress.test.ts
// A link from outside the frame opens a client's billing at one tab (web patch 639).
import { describe, expect, it } from 'vitest'
import { billingTabFromAddress } from '@/features/billing/billingAddress'

describe('billingTabFromAddress', () => {
  it('reads the tab for the client the address names', () => {
    expect(billingTabFromAddress('?section=billing%3Acl-1&billingTab=time-fees', 'cl-1')).toBe('time-fees')
    expect(billingTabFromAddress('?section=billing:cl-1&billingTab=time-fees', 'cl-1')).toBe('time-fees')
  })

  it('ignores another client, an unknown tab and no tab', () => {
    expect(billingTabFromAddress('?section=billing:cl-1&billingTab=time-fees', 'cl-2')).toBeNull()
    expect(billingTabFromAddress('?section=billing:cl-1&billingTab=settings', 'cl-1')).toBeNull()
    expect(billingTabFromAddress('?section=billing:cl-1', 'cl-1')).toBeNull()
    expect(billingTabFromAddress('?section=billing&billingTab=time-fees', null)).toBeNull()
  })
})
