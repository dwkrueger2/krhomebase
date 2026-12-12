// file: packages/contracts/src/aiEntryLinks.test.ts
/**
 * The soft checks on an AI entry's links and the code chips in its note (plan docs/25), with the attacks the checks are
 * for: other schemes, names before the site, look-alike sites, IP addresses in every form, ports, short links and
 * redirectors, markup in a label, and a saved row changed by hand.
 *
 * Run: pnpm --dir packages/contracts exec vitest run src/aiEntryLinks.test.ts
 */

import { describe, expect, it } from 'vitest'
import { AI_CONNECTOR_SKILL_VERSION, aiSkillNotice, aiSkillVersionOf } from './aiConnector.ts'
import { AI_LINK_ADDRESS_MAX, aiLinkLabel, aiNoteHtml, checkAiEntryLinks, checkAiLinkAddress, findAiNoteCodes, readAiEntryLinks } from './aiEntryLinks.ts'
import { cleanNoteHtml } from './noteHtml.ts'

const kept = (address: string) => {
  const check = checkAiLinkAddress(address)
  return check.ok ? check : check.reason
}

describe('checkAiLinkAddress', () => {
  it('keeps an https page and reads its kind and site from the address', () => {
    expect(kept('https://drive.google.com/drive/folders/1abc')).toMatchObject({ kind: 'drive', host: 'drive.google.com' })
    expect(kept('https://docs.google.com/document/d/1abc/edit#heading=h.1')).toMatchObject({ kind: 'doc', address: 'https://docs.google.com/document/d/1abc/edit#heading=h.1' })
    expect(kept('https://mail.google.com/mail/u/0/#inbox/FMfcgz')).toMatchObject({ kind: 'gmail', address: 'https://mail.google.com/mail/u/0/#inbox/FMfcgz' })
    expect(kept('https://Example.COM./a')).toMatchObject({ kind: 'web', host: 'example.com', address: 'https://example.com/a' })
    // A site that only starts like Drive is a web page.
    expect(kept('https://drive.google.com.evil.example/file')).toMatchObject({ kind: 'web', host: 'drive.google.com.evil.example' })
  })

  it('takes out tracking parts and leaves the rest as written', () => {
    expect(kept('https://example.com/p?a=1%20x&utm_source=n&b=2+y&fbclid=z&GCLID=q#top')).toMatchObject({ address: 'https://example.com/p?a=1%20x&b=2+y#top' })
    expect(kept('https://example.com/p?utm_source=n')).toMatchObject({ address: 'https://example.com/p' })
  })

  it('shows a look-alike site in its xn-- form', () => {
    expect(kept('https://\u0430pple.com/')).toMatchObject({ host: 'xn--pple-43d.com' })
  })

  it.each([
    'http://example.com', 'javascript:alert(1)', 'data:text/html,x', 'file:///c:/x', 'ftp://example.com', '//example.com', 'example.com',
    'https://krhomebase.com@evil.example/', 'https://user:pw@example.com/', 'https://example.com:8443/', 'https://example.com\\@evil.example/',
    'https://127.0.0.1/', 'https://2130706433/', 'https://0x7f.1/', 'https://[::1]/', 'https://localhost/', 'https://intranet/',
    'https://bit.ly/abc', 'https://www.tinyurl.com/abc', 'https://t.co/abc',
    'https://www.google.com/url?q=https://evil.example', 'https://l.facebook.com/l.php?u=x', 'https://nam02.safelinks.protection.outlook.com/?url=x',
    'https://example.com/a b', 'https://example.com/"onmouseover=x', 'https://example.com/<script>', '', `https://example.com/${'a'.repeat(AI_LINK_ADDRESS_MAX)}`,
  ])('refuses %s', (address) => {
    expect(checkAiLinkAddress(address).ok).toBe(false)
  })
})

describe('links of an entry', () => {
  it('keeps an address sent twice once, cleans the label, and names the first refused link', () => {
    expect(checkAiEntryLinks([{ address: 'https://example.com/a', label: ' The\n<i>deed ' }, { address: 'https://example.com/a?utm_medium=x' }])).toEqual({
      links: [{ kind: 'web', address: 'https://example.com/a', host: 'example.com', label: 'The i deed' }],
    })
    expect(checkAiEntryLinks([{ address: 'https://example.com/' }, { address: 'http://example.com/' }])).toMatchObject({ refused: { number: 2 } })
    expect(aiLinkLabel(' <> ', 'example.com')).toBe('example.com')
  })

  it('checks a saved row again', () => {
    expect(readAiEntryLinks(JSON.stringify([{ kind: 'drive', address: 'javascript:alert(1)', host: 'x', label: 'x' }, { kind: 'drive', address: 'https://example.com/', host: 'drive.google.com', label: 'Deed' }, null]))).toEqual([
      { kind: 'web', address: 'https://example.com/', host: 'example.com', label: 'Deed' },
    ])
    expect(readAiEntryLinks('not json')).toEqual([])
    expect(readAiEntryLinks('{}')).toEqual([])
    expect(readAiEntryLinks(null)).toEqual([])
  })
})

describe('codes in a note', () => {
  it('finds client and matter numbers, each once', () => {
    expect(findAiNoteCodes('Client 107. Matter 107.2, Client #055; Client 107 again; client 12 days; Client 107.2; Clients 5; Matter 107')).toEqual([
      { kind: 'client', number: '107' },
      { kind: 'matter', number: '107.2' },
      { kind: 'client', number: '055' },
    ])
  })

  it('makes chips of known codes only, escapes everything else, and survives the note cleaner', () => {
    const chips = new Map([['client:107', { code: '107', title: 'Open Client 107' }], ['matter:107.2', { code: 'm"1', clientId: 'cl-1', title: 'Open Matter 107.2' }]])
    const html = aiNoteHtml('Client 107 <img src=x onerror=alert(1)> & Matter 107.2\nnext\n\nClient 999', chips)
    expect(html).toBe(
      '<p><span data-ws-tag="client" data-ws-code="107" role="link" tabindex="0" title="Open Client 107">Client 107</span> &lt;img src=x onerror=alert(1)&gt; &amp; '
        + '<span data-ws-tag="matter" data-ws-code="m&quot;1" data-ws-client="cl-1" role="link" tabindex="0" title="Open Matter 107.2">Matter 107.2</span><br>next</p><p>Client 999</p>',
    )
    expect(cleanNoteHtml(html)).toContain('data-ws-code="107"')
    expect(cleanNoteHtml(html)).not.toContain('<img')
  })
})

describe('an out-of-date skill', () => {
  it('reads the version from the script and tells only an older one', () => {
    expect(aiSkillVersionOf('krhomebase-skill/1.0.0')).toBe('1.0.0')
    expect(aiSkillVersionOf('Claude-User')).toBeNull()
    expect(aiSkillNotice('1.0.0')).toContain(`the current one is ${AI_CONNECTOR_SKILL_VERSION}`)
    expect(aiSkillNotice(AI_CONNECTOR_SKILL_VERSION)).toBeUndefined()
    expect(aiSkillNotice('1.0.0')).toContain('press Update skill')
    expect(aiSkillNotice('1.0.0', 'Dan API Key_1')).toContain('beside the key "Dan API Key_1"')
    expect(aiSkillNotice('99.0.0')).toBeUndefined()
    expect(aiSkillNotice(null)).toBeUndefined()
    expect(aiSkillNotice('1.0')).toBeUndefined()
  })
})
