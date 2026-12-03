// file: apps/web/features/communications/noteLinks.test.ts
/**
 * Links in notes (web patch 638): which copied or typed words are an address, addresses in plain words, what makes a note
 * worth keeping as HTML, and addresses linked in a drawn note. Made-up addresses only.
 *
 * Run: pnpm --dir apps/web exec vitest run features/communications/noteLinks.test.ts
 */
import { describe, expect, it } from 'vitest'
import { noteIsRich, noteTextParts, safeAddress, typedAddress, webAddress } from './noteLinks'
import { linkCodesInNoteHtml } from './workstreamTags'

describe('addresses', () => {
  it('takes one whole web address from the clipboard, and nothing else', () => {
    expect(webAddress(' https://drive.example.com/file?id=1 ')).toBe('https://drive.example.com/file?id=1')
    expect(webAddress('www.example.com')).toBe('https://www.example.com/')
    for (const words of ['', 'hello', 'example.com', 'see https://x.test', 'javascript:alert(1)', 'data:text/html,x', 'https://']) expect(webAddress(words)).toBeNull()
  })

  it('takes what is typed in the link box: an address, an email or a folder', () => {
    expect(typedAddress('example.com/a')).toBe('https://example.com/a')
    expect(typedAddress('ann@example.test')).toBe('mailto:ann@example.test')
    expect(typedAddress('"G:\\My Files\\Deed.pdf"')).toBe('file:///G:/My%20Files/Deed.pdf')
    expect(typedAddress('\\\\server\\share\\Deed.pdf')).toBe('file://server/share/Deed.pdf')
    for (const words of ['', 'two words', 'javascript:alert(1)', 'vbscript:x']) expect(typedAddress(words)).toBeNull()
    expect(safeAddress('javascript:alert(1)')).toBe(false)
    expect(safeAddress('HTTPS://x.test')).toBe(true)
  })

  it('splits plain words at their addresses, without the full stop after one', () => {
    expect(noteTextParts('See https://x.test/a. Or (www.y.test)')).toEqual([
      { text: 'See ', href: null },
      { text: 'https://x.test/a', href: 'https://x.test/a' },
      { text: '. Or (', href: null },
      { text: 'www.y.test', href: 'https://www.y.test/' },
      { text: ')', href: null },
    ])
    expect(noteTextParts('No address')).toEqual([{ text: 'No address', href: null }])
  })

  it('keeps HTML only for bold words, links and tags', () => {
    expect(noteIsRich('One<div>Two<br></div>')).toBe(false)
    for (const html of ['<b>x</b>', '<a href="https://x.test">x</a>', '<span data-ws-tag="client">x</span>']) expect(noteIsRich(html)).toBe(true)
  })

  it('links an address in a drawn note once, and never inside a link', () => {
    const drawn = linkCodesInNoteHtml('<p>At https://x.test/a?b=1&amp;c=2 <a href="https://y.test">https://y.test</a></p>')
    expect(drawn.match(/<a /g)).toHaveLength(2)
    expect(drawn).toContain('href="https://x.test/a?b=1&amp;c=2"')
    expect(linkCodesInNoteHtml('&lt;https://x.test&gt;')).toContain('href="https://x.test/"')
    expect(linkCodesInNoteHtml('say &quot;https://x.test/&quot;onclick=&quot;x')).not.toMatch(/href="[^"]*onclick/)
  })
})
