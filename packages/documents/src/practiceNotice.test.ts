// file: packages/documents/src/practiceNotice.test.ts
/** The practice account line (docs/19, 4.4): added once, first in the body, to HTML and text. */

import { PRACTICE_DOCUMENT_LINE } from '@krhomebase/contracts'
import { describe, expect, it } from 'vitest'
import { withPracticeNoticeHtml, withPracticeNoticeText } from './practiceNotice.ts'

describe('practice notice', () => {
  it('puts the line first in the body, once', () => {
    const html = withPracticeNoticeHtml('<html><head></head><body class="x"><p>Invoice</p></body></html>')
    expect(html.indexOf(PRACTICE_DOCUMENT_LINE)).toBeGreaterThan(html.indexOf('<body class="x">'))
    expect(html.indexOf(PRACTICE_DOCUMENT_LINE)).toBeLessThan(html.indexOf('<p>Invoice</p>'))
    expect(withPracticeNoticeHtml(html)).toBe(html)
  })

  it('puts the line at the start of HTML without a body', () => {
    expect(withPracticeNoticeHtml('<p>Hi</p>').startsWith('<div data-kr-practice-notice')).toBe(true)
  })

  it('puts the line and a blank line before the text, once', () => {
    const text = withPracticeNoticeText('Dear Santa')
    expect(text).toBe(`${PRACTICE_DOCUMENT_LINE}\n\nDear Santa`)
    expect(withPracticeNoticeText(text)).toBe(text)
  })
})
