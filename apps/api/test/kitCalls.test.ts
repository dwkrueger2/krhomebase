// file: apps/api/test/kitCalls.test.ts
/**
 * The tool kit's copy of the open calls matches the record (API patch 97). When it fails, run `pnpm tool-calls`; the
 * kit's patch advances with it.
 *
 * Run: pnpm --dir apps/api exec vitest run test/kitCalls.test.ts
 */

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { KIT_CALLS_FILE, KIT_CALLS_MODULE, kitCallsModule, kitCallsText, kitVersion } from '../scripts/kitCalls.ts'
import { committedToolCalls } from '../scripts/toolCallRecord.ts'
import type { ToolCalls } from '../scripts/toolCallShapes.ts'

const plain = (file: string) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
const record = committedToolCalls()!

describe("the tool kit's calls", () => {
  it('match openapi/tool-calls.json and the kit version', () => {
    expect(plain(KIT_CALLS_FILE)).toBe(kitCallsText(record, kitVersion()))
    expect(plain(KIT_CALLS_MODULE)).toBe(kitCallsModule(record))
  })

  it('tell developers the numbers and the changes, and nothing about tables or roles', () => {
    const changed: ToolCalls = {
      ...record,
      changes: [{ call: 'POST /v1/leads', callNumber: 2, date: '2026-12-04', apiPatch: '98', effect: 'stops-tools', what: 'The name is required.' }],
    }
    const text = kitCallsText(changed, '9.9.9')
    const value = JSON.parse(text)
    expect(value.kit).toBe('9.9.9')
    expect(Object.keys(value.calls)).toEqual(Object.keys(record.calls))
    expect(value.changes).toEqual([{ call: 'POST /v1/leads', callNumber: 2, date: '2026-12-04', effect: 'stops-tools', what: 'The name is required.' }])
    for (const call of Object.values(value.calls)) expect(Object.keys(call as object)).toEqual(['number', 'tools'])
    expect(text).not.toContain('super_admin')
    expect(text).not.toContain('workspace_tool')
  })
})
