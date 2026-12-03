// file: packages/contracts/src/noteHtml.test.ts
/**
 * The note cleaner (API patch 89, web patch 638): what it keeps, that nothing a browser could run gets through, and that
 * text made to be slow is not.
 */

import { describe, expect, it } from 'vitest'
import { cleanNoteHtml } from './noteHtml.ts'

describe('cleanNoteHtml', () => {
  it('keeps formatting, lines, links and tag chips', () => {
    const chip = '<span data-ws-tag="matter" data-ws-code="090.1" data-ws-client="cl-1" role="link" tabindex="0" title="Open Matter 090.1">090.1</span>'
    expect(cleanNoteHtml(`<div><b>Bold</b> <i>it</i> <u>un</u><br>${chip}</div>`)).toBe(`<div><b>Bold</b> <i>it</i> <u>un</u><br>${chip}</div>`)
    expect(cleanNoteHtml('<a href="https://drive.example.com/a?b=1&amp;c=2" target="_self" class="x">File</a>')).toBe('<a href="https://drive.example.com/a?b=1&amp;c=2" target="_blank" rel="noopener noreferrer">File</a>')
    expect(cleanNoteHtml('<a href="file:///G:/Clients">Folder</a>')).toContain('href="file:///G:/Clients"')
    expect(cleanNoteHtml('a &lt; b &amp; c')).toBe('a &lt; b &amp; c')
    expect(cleanNoteHtml(`${chip.replace('>090.1', ' contenteditable="false">090.1')}`)).toContain(' contenteditable="false">090.1</span>')
    expect(cleanNoteHtml('<span contenteditable="true" data-ws-tag="client" data-ws-code="090">x</span>')).not.toContain('contenteditable')
    expect(cleanNoteHtml('Plain words, 3 > 2\nNext line')).toBe('Plain words, 3 &gt; 2\nNext line')
    for (const html of ['<div><b>Bold</b> &amp; <a href="https://x.test">Link</a></div>', chip, 'a < b', '<p title="<">x</p>']) expect(cleanNoteHtml(cleanNoteHtml(html))).toBe(cleanNoteHtml(html))
  })

  it('takes out what could run, and keeps the words', () => {
    expect(cleanNoteHtml('<script>alert(1)</script>Hi')).toBe('Hi')
    expect(cleanNoteHtml('<scr<script></script>ipt>alert(1)</script>Hi')).not.toContain('<script')
    expect(cleanNoteHtml('<img/src="x"/onerror=alert(1)>Hi')).toBe('Hi')
    expect(cleanNoteHtml('<img src=x onerror=alert(1)>Hi')).toBe('Hi')
    expect(cleanNoteHtml('<svg/onload=alert(1)>Hi')).toBe('Hi')
    expect(cleanNoteHtml('<a href="javascript:alert(1)">Hi</a>')).toBe('Hi')
    expect(cleanNoteHtml('<a href="java&#115;cript:alert(1)">Hi</a>')).toBe('Hi')
    expect(cleanNoteHtml('<a href="data:text/html,x">Hi</a>')).toBe('Hi')
    expect(cleanNoteHtml('<a href=\'https://x.test/"onclick="alert(1)\'>Hi</a>')).toBe('<a href="https://x.test/&quot;onclick=&quot;alert(1)" target="_blank" rel="noopener noreferrer">Hi</a>')
    expect(cleanNoteHtml('<b onclick="alert(1)" style="position:fixed">Hi</b>')).toBe('<b>Hi</b>')
    expect(cleanNoteHtml('<b title=">" onclick=x>Hi</b>')).toBe('<b>Hi</b>')
    expect(cleanNoteHtml('<button>Hi</button><form><input></form><iframe src="x"></iframe>')).toBe('Hi')
    expect(cleanNoteHtml('Hi <img src=x onerror=alert(1)')).toBe('Hi &lt;img src=x onerror=alert(1)')
    expect(cleanNoteHtml('<!-- <b> -->Hi<![endif]>')).not.toContain('<b>')
    expect(cleanNoteHtml('<!-- <img src=x onerror=alert(1)>')).toBe('&lt;!-- ')
    expect(cleanNoteHtml('<b <img src=x onerror=alert(1)>Hi')).toBe('&lt;b Hi')
    expect(cleanNoteHtml('<b x="<img src=y onerror=alert(1)>">Hi</b>')).not.toMatch(/<(?!\/?b>)/)
    expect(cleanNoteHtml('<script>a</scripty>b</script >Hi')).toBe('Hi')
    expect(cleanNoteHtml('<script>Hi')).toBe('Hi')
    expect(cleanNoteHtml('<span data-ws-tag="client" data-ws-code="&quot; onclick=&quot;x">x</span>')).toContain('data-ws-code="&quot; onclick=&quot;x"')
    expect(cleanNoteHtml('<a href="https://ok.test" href="javascript:x">Hi</a>')).toContain('href="https://ok.test"')
    // An attribute of another name is not the one asked for.
    expect(cleanNoteHtml('<a data-href="https://x.test">Hi</a>')).toBe('Hi')
  })

  it('is quick with the longest note, however it is written', () => {
    const size = 100000
    const fill = (text: string) => text.repeat(Math.ceil(size / text.length)).slice(0, size)
    const started = Date.now()
    for (const text of ['<a ', '<!--', '<script>', '<a "', "<b '", '<b>', '<b><i></u></b>', '<scr<script></script>ipt>', '<svg><', '>']) cleanNoteHtml(fill(text))
    cleanNoteHtml(`<a ${fill('a')}>`)
    cleanNoteHtml(`<a ${fill('a ')}>`)
    cleanNoteHtml(`<span ${fill('a=" ')}>`)
    expect(Date.now() - started).toBeLessThan(3000)
  })

  it('closes what is left open, and drops a span that is not a chip', () => {
    expect(cleanNoteHtml('<b>Hi <i>there')).toBe('<b>Hi <i>there</i></b>')
    expect(cleanNoteHtml('<b><i>Hi</b></i>')).toBe('<b><i>Hi</i></b>')
    expect(cleanNoteHtml('<span style="color:red">Hi <span data-ws-tag="client" data-ws-code="090">090</span></span> there</div>')).toBe('Hi <span data-ws-tag="client" data-ws-code="090" role="link" tabindex="0">090</span> there')
    expect(cleanNoteHtml('<h2>Title</h2><table><tr><td>One</td></tr></table>')).toBe('<div>Title</div><div>One</div>')
  })
})
