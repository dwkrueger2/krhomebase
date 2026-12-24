// file: packages/tool-sdk/src/example.test.ts
// The example tool (examples/hello-tool) follows the kit's own rules: its health route answers what
// healthDocument writes, its calls route what callsDocument writes, and its icon passes checkToolIcon.
// The kit has no Node types (it runs in browsers and servers), so the file reader is loaded by name at run time.
import { describe, expect, it } from 'vitest'
import { callsDocument } from './calls.ts'
import { checkToolIcon } from './toolIcon.ts'
import { TOOL_SDK_VERSION } from './version.ts'

const fs: { readFileSync(path: URL, encoding: 'utf8'): string } = await import(['node', 'fs'].join(':'))
const read = (name: string) => fs.readFileSync(new URL(`../examples/hello-tool/public/${name}`, import.meta.url), 'utf8')

describe('the example tool', () => {
  it('serves a health route with status, version, protocol and the kit it was built with', () => {
    expect(JSON.parse(read('health-check'))).toEqual({ status: 'ok', version: '1.0.0', protocol: 1, meta: { compatibility: { toolKit: TOOL_SDK_VERSION } } })
  })

  it('serves the list of calls it uses, the same one its code has', () => {
    const list = callsDocument({ calls: { 'GET /v1/tools/context': 1 } })
    expect(JSON.parse(read('tool-calls.json'))).toEqual(list)
    for (const [call, number] of Object.entries(list.calls)) expect(read('../src/tool.ts')).toContain(`'${call}': ${number}`)
  })

  it('serves an icon that passes the tool icon rules', () => {
    expect(checkToolIcon(read('tool-icon.svg')).ok).toBe(true)
  })
})
