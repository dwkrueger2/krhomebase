// file: packages/tool-sdk/src/calls.test.ts
/** The list of calls a tool keeps (kit 1.4.0): finding a call, checking a list, comparing it, and the local refusals. */
import { describe, expect, it } from 'vitest'
import { callsDocument, compareToolCallList, notListed, TOOL_CALLS, toolCallListProblem, toolCallOf, type ToolCallName, type ToolCallsReference } from './calls.ts'
import { defineTool, healthDocument, registrationSheet, type ToolManifest } from './defineTool.ts'
import { createServerClient } from './server.ts'
import { TOOL_CALLS_PATH } from './types.ts'
import { TOOL_SDK_VERSION } from './version.ts'

const base: ToolManifest = {
  name: 'intake-helper',
  label: 'Intake Helper',
  description: '',
  version: '1.0.0',
  entryUrl: 'https://intake.example.com/app',
  hostOrigins: ['https://krhomebase.com'],
  scopes: [],
  serverAccess: false,
}

describe('toolCallOf', () => {
  it('finds every open call from a path with its values filled in', () => {
    for (const name of Object.keys(TOOL_CALLS) as ToolCallName[]) {
      const [method = '', path = ''] = name.split(' ')
      expect(toolCallOf(method, path.replace(/\{[^}]+\}/g, 'a1')), name).toBe(name)
    }
  })

  it('reads a fixed path before one with a value, and ignores the query', () => {
    expect(toolCallOf('GET', '/v1/workstream/feed?limit=5')).toBe('GET /v1/workstream/feed')
    expect(toolCallOf('GET', '/v1/workstream/KR-12')).toBe('GET /v1/workstream/{wsid}')
    expect(toolCallOf('PATCH', '/v1/clients/status')).toBe('PATCH /v1/clients/status')
    expect(toolCallOf('GET', '/v1/workstream/KR-12/comments/3')).toBeNull()
    expect(toolCallOf('DELETE', '/v1/contacts')).toBeNull()
  })
})

describe('defineTool calls', () => {
  it('keeps a good list, and prints it on the sheet', () => {
    const tool = defineTool({ ...base, calls: { 'GET /v1/contacts': 1 } })
    expect(tool.calls).toEqual({ 'GET /v1/contacts': 1 })
    expect(Object.isFrozen(tool.calls)).toBe(true)
    expect(registrationSheet(tool)).toContain('Calls used (1): GET /v1/contacts (1)')
    expect(registrationSheet(tool)).toContain('Calls route: https://intake.example.com/tool-calls.json')
    expect(registrationSheet(defineTool({ ...base, calls: {} }))).toContain('Calls used (0): none')
  })

  it('still takes a tool with no list, and says so on the sheet', () => {
    const tool = defineTool(base)
    expect(tool.calls).toBeUndefined()
    expect(registrationSheet(tool)).toContain('Calls used: NOT LISTED')
    expect(registrationSheet(tool)).not.toContain('Calls route')
  })

  it('refuses a wrong name and a wrong number', () => {
    expect(() => defineTool({ ...base, calls: { 'GET /v1/nothing': 1 } as never })).toThrow('not a call open to tools')
    expect(() => defineTool({ ...base, calls: { 'GET /v1/contacts': 99 } as never })).toThrow('is number 99 on your list and 1 in kit')
    expect(toolCallListProblem({ toString: 1 })).toContain('not a call open to tools')
    // @ts-expect-error TypeScript refuses a wrong number too.
    expect(() => defineTool({ ...base, calls: { 'GET /v1/contacts': 99 } })).toThrow()
  })
})

describe('callsDocument', () => {
  it('is the kit and the list, and stays out of the health answer', () => {
    const tool = defineTool({ ...base, calls: { 'GET /v1/contacts': 1 } })
    expect(callsDocument(tool)).toEqual({ kit: TOOL_SDK_VERSION, calls: { 'GET /v1/contacts': 1 } })
    expect(healthDocument(tool)).not.toHaveProperty('calls')
    expect(TOOL_CALLS_PATH).toBe('/tool-calls.json')
    expect(() => callsDocument(defineTool(base))).toThrow('list the calls')
  })
})

describe('compareToolCallList', () => {
  const release: ToolCallsReference = {
    kit: '1.9.0',
    calls: { 'GET /v1/a': { number: 1, tools: '' }, 'POST /v1/b': { number: 3, tools: '' } },
    changes: [
      { call: 'POST /v1/b', callNumber: 2, date: '2027-01-01', effect: 'stops-tools', what: 'The name is required.' },
      { call: 'POST /v1/b', callNumber: 2, date: '2027-01-02', effect: 'keeps-tools', what: 'Only roles.' },
      { call: 'POST /v1/b', callNumber: 3, date: '2027-01-03', effect: 'stops-tools', what: 'The rate is in cents.' },
      { call: 'GET /v1/gone', callNumber: 2, date: '2027-01-04', effect: 'stops-tools', what: 'Closed.', retired: true },
    ],
  }
  const one = (call: string, listed: number) => compareToolCallList({ [call]: listed }, release)[0]!

  it('says what each listed call needs', () => {
    expect(one('GET /v1/a', 1)).toMatchObject({ state: 'same', what: [] })
    expect(one('POST /v1/b', 1)).toMatchObject({ state: 'changed', current: 3, what: ['The name is required.', 'The rate is in cents.'] })
    expect(one('POST /v1/b', 2)).toMatchObject({ state: 'changed', what: ['The rate is in cents.'] })
    expect(one('POST /v1/b', 4)).toMatchObject({ state: 'older-kit' })
    expect(one('GET /v1/gone', 1)).toMatchObject({ state: 'closed', current: null, what: ['Closed.'] })
    expect(one('GET /v1/never', 1)).toMatchObject({ state: 'unknown' })
    expect(one('constructor', 1)).toMatchObject({ state: 'unknown' })
  })
})

describe('a call that is not on the list', () => {
  it('is named, with the line to add', () => {
    expect(notListed(undefined, 'GET', '/v1/leads')).toBeNull()
    expect(notListed({ 'GET /v1/leads': 1 }, 'GET', '/v1/leads?status=New')).toBeNull()
    expect(notListed({}, 'GET', '/v1/leads')).toContain("'GET /v1/leads': 1")
    expect(notListed({}, 'GET', '/v1/secret')).toContain('not a call open to tools')
    // A fixed path is not covered by the call with a value beside it.
    expect(notListed({ 'GET /v1/workstream/{wsid}': 1 }, 'GET', '/v1/workstream/feed')).toContain('GET /v1/workstream/feed')
  })

  it('is never sent by the server client, which needs no place for its token call', async () => {
    const sent: string[] = []
    const fetchFn = (async (url: string) => {
      sent.push(url)
      return Response.json({ ok: true, data: { accessToken: 'krtt_padding_padding_padding', tokenType: 'Bearer', expiresIn: 900, scopes: [] }, requestId: 'r' })
    }) as typeof fetch
    const client = createServerClient({ baseUrl: 'https://tools-api.example', clientId: 'krt_x', clientSecret: 'krts_x', fetch: fetchFn, calls: { 'GET /v1/tools/context': 1 } })
    expect(await client.get('/v1/leads')).toMatchObject({ ok: false, error: { code: 'CALL_NOT_LISTED' }, status: 0 })
    expect(sent).toEqual([])
    expect(await client.get('/v1/tools/context')).toMatchObject({ ok: true })
    expect(sent).toEqual(['https://tools-api.example/v1/tools/token', 'https://tools-api.example/v1/tools/context'])
  })
})
