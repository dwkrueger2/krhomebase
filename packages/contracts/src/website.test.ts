import { describe, expect, it } from 'vitest'
import { websiteAddress, websiteLabel } from './website.ts'

describe('websiteAddress', () => {
  it('saves a full web address', () => {
    expect(websiteAddress(' www.Example.com/ ')).toBe('https://www.example.com')
    expect(websiteAddress('http://example.com/About?x=1')).toBe('http://example.com/About?x=1')
    expect(websiteAddress('')).toBe('')
    expect(websiteAddress(null)).toBe('')
  })

  it('refuses what is not a web address', () => {
    for (const value of ['javascript:alert(1)', 'ftp://example.com', 'ann@example.com', 'https://ann:x@example.com', 'example', 'two words.com', `${'a'.repeat(200)}.com`]) expect(websiteAddress(value)).toBeNull()
  })

  it('shows it short', () => expect(websiteLabel('https://www.example.com/about')).toBe('example.com/about'))
})
