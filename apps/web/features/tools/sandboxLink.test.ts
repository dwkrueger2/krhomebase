// file: apps/web/features/tools/sandboxLink.test.ts
// The link that opens the tool sandbox with a tool's values filled in (web patch 641).
import { describe, expect, it } from 'vitest'
import { sandboxOpenAddress } from '@/features/tools/sandboxLink'

describe('sandboxOpenAddress', () => {
  const link = sandboxOpenAddress({
    sandboxAddress: 'https://sandbox.example.com',
    toolAddress: 'https://tool.example.com/app?a=1&b=2',
    clientId: 'krt_SampleSampleSample01',
    sandboxSecret: 'krsbx1_41.1.abc.def.Nonce123.sig_-x',
  })

  it('carries every value after the #, exactly', () => {
    const url = new URL(link)
    const values = new URLSearchParams(url.hash.slice(1))
    expect(url.origin).toBe('https://sandbox.example.com')
    expect(Object.fromEntries(values)).toEqual({ address: 'https://tool.example.com/app?a=1&b=2', clientId: 'krt_SampleSampleSample01', secret: 'krsbx1_41.1.abc.def.Nonce123.sig_-x' })
  })

  it('puts nothing where a server would see it', () => {
    const url = new URL(link)
    expect(url.pathname + url.search).toBe('/')
  })
})
