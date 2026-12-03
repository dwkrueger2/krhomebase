// file: apps/api/test/toolCalls.test.ts
/**
 * Guards the API calls open to outside tools (API patch 96; stage 1 of the tool compatibility plan, the requester,
 * Dec 3, 2026):
 *
 *  1. Every open call has a number, and only an open call has one.
 *  2. `openapi/tool-calls.json` matches the code. A change that could break a tool fails here until it is settled
 *     (`src/platform/toolCallChanges.ts`), then `pnpm tool-calls` rewrites the file.
 *  3. The tables listed for a call include the ones its declaration says it writes, and the ones it really asked for
 *     when it was called here.
 *  4. The rules that say what is unsafe, one change at a time.
 *
 * Run: pnpm --dir apps/api exec vitest run test/toolCalls.test.ts
 */

import { describe, expect, it } from 'vitest'
import { compareToolCalls, toolCallsText, unsettledChanges, type ToolCalls } from '../scripts/toolCallShapes.ts'
import { committedToolCalls, currentToolCalls } from '../scripts/toolCallRecord.ts'
import { addTablesOf, callKey, schemaTables } from '../scripts/toolCallTables.ts'
import { createApp } from '../src/app.ts'
import { clearPermissionCache } from '../src/features/permissions/rules.ts'
import { routeRegistry } from '../src/platform/defineRoute.ts'
import { clearSessionCache } from '../src/platform/sessionClient.ts'
import type { ToolCallChange } from '../src/platform/toolCallChanges.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from './fakes.ts'

const app = createApp()
const open = routeRegistry.filter((route) => route.meta.toolAccess)
const current = currentToolCalls()
const committed = committedToolCalls()

describe('the calls open to outside tools', () => {
  it('each have a number, and no other call has one', () => {
    for (const route of routeRegistry) {
      const key = callKey(route.config.method, route.config.path)
      if (route.meta.toolAccess) expect(Number.isInteger(route.meta.callNumber) && route.meta.callNumber! >= 1, `${key} needs a callNumber (1 when first opened)`).toBe(true)
      else expect(route.meta.callNumber, `${key} is closed to tools: no callNumber`).toBeUndefined()
    }
  })

  it('have no change that could break a tool and is not settled', () => {
    expect(committed, 'openapi/tool-calls.json is missing: run `pnpm tool-calls`').not.toBeNull()
    expect(unsettledChanges(committed!, current)).toEqual([])
  })

  it('match openapi/tool-calls.json (run `pnpm tool-calls` after `pnpm openapi`)', () => {
    expect(current).toEqual(committed)
    expect(JSON.parse(toolCallsText(current))).toEqual(current)
  })

  it('list every table their declaration says they write', () => {
    const tables = schemaTables()
    for (const route of open) {
      const key = callKey(route.config.method, route.config.path)
      const declared = [...route.meta.sideEffects.join(' ').matchAll(/[a-z][a-z_]+/g)].map((match) => match[0]).filter((word) => tables.has(word))
      const listed = [...current.calls[key]!.tables, ...current.everyCallTables]
      // A few words are both a table and plain English ("a task", "the user"): only names with an underscore are sure.
      for (const table of declared.filter((name) => name.includes('_'))) expect(listed, `${key} writes ${table}`).toContain(table)
    }
  })

  it.each(open.map((route) => [callKey(route.config.method, route.config.path), route] as const))('%s asks the database only for the tables listed', async (key, route) => {
    clearSessionCache()
    clearPermissionCache()
    const { db } = createTestD1({ fullSchema: true })
    const tables = schemaTables()
    const asked = new Set<string>()
    const recording = { ...(db as unknown as Record<string, unknown>), prepare: (sql: string) => (addTablesOf(sql, tables, asked), db.prepare(sql)) } as unknown as D1Database
    const body = (current.calls[key]!.request['body'] ? { body: '{}' } : {}) as RequestInit
    const path = route.config.path.replace(/\{[^}]+\}/g, 'test-id')
    await app.request(path, { method: route.config.method.toUpperCase(), headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json' }, ...body }, signedInEnv('super_admin', { krhomebase: recording }))
    const listed = new Set([...current.calls[key]!.tables, ...current.everyCallTables])
    expect([...asked].filter((table) => !listed.has(table))).toEqual([])
  })
})

/* ---------------------------------------------------------------------------------------------------------------- *
 * The rules, on a small made-up record
 * ---------------------------------------------------------------------------------------------------------------- */

const CALL = 'POST /v1/things'

function record(change: (call: ToolCalls['calls'][string], all: ToolCalls) => void = () => {}, changes: ToolCallChange[] = []): ToolCalls {
  const all: ToolCalls = {
    about: '',
    everyCallTables: [],
    changes,
    calls: {
      [CALL]: {
        callNumber: 1,
        tools: 'tools granted contacts:write.',
        people: 'Any signed-in user.',
        tables: ['client'],
        request: {
          'path.id': { required: true, type: ['string'] },
          body: { required: true, type: ['object'] },
          'body.name': { required: true, type: ['string'], maxLength: 40 },
          'body.status': { required: false, type: ['string'], enum: ['open', 'closed'] },
          'body.hours': { required: false, type: ['number'] },
        },
        replies: {
          '200': {
            reply: { required: true, type: ['object'] },
            'reply.id': { required: true, type: ['string'] },
            'reply.count': { required: true, type: ['integer'] },
            'reply.state': { required: true, type: ['string'], enum: ['a', 'b'] },
          },
        },
      },
    },
  }
  change(all.calls[CALL]!, all)
  return all
}

const entry = (effect: ToolCallChange['effect'], callNumber: number, extra: Partial<ToolCallChange> = {}): ToolCallChange => ({ call: CALL, callNumber, date: '2026-12-03', apiPatch: '95', effect, what: 'Something changed.', ...extra })

describe('changes a tool can ignore', () => {
  it.each<[string, (call: ToolCalls['calls'][string]) => void]>([
    ['a new optional request field', (call) => (call.request['body.note'] = { required: false, type: ['string'] })],
    ['a new optional part that has its own required fields', (call) => Object.assign(call.request, { 'body.part': { required: false, type: ['object'] }, 'body.part.id': { required: true, type: ['string'] } })],
    ['a request field no longer required', (call) => (call.request['body.name']!.required = false)],
    ['a request choice added', (call) => call.request['body.status']!.enum.push('waiting')],
    ['a longer text allowed', (call) => (call.request['body.name']!.maxLength = 80)],
    ['a request field that may also be null', (call) => (call.request['body.hours']!.type = ['null', 'number'])],
    ['a new reply field', (call) => (call.replies['200']!['reply.more'] = { required: true, type: ['string'] })],
    ['a reply choice removed', (call) => (call.replies['200']!['reply.state']!.enum = ['a'])],
    ['another table', (call) => call.tables.push('matter')],
    ['a channel opened', (call) => (call.tools = 'tools granted contacts:write.')],
  ])('%s', (_name, change) => {
    expect(compareToolCalls(record(), record(change))).toEqual([])
    expect(unsettledChanges(record(), record(change))).toEqual([])
  })
})

describe('changes that stop tools', () => {
  it.each<[string, (call: ToolCalls['calls'][string], all: ToolCalls) => void]>([
    ['the call removed', (_call, all) => delete all.calls[CALL]],
    ['another permission', (call) => (call.tools = 'tools granted leads:write.')],
    ['a channel closed', (call) => (call.tools = 'tools granted contacts:write (frame channel only).')],
    ['a request field removed', (call) => delete call.request['body.hours']],
    ['a new required request field', (call) => (call.request['body.note'] = { required: true, type: ['string'] })],
    ['a request field now required', (call) => (call.request['body.hours']!.required = true)],
    ['another request type', (call) => (call.request['body.hours']!.type = ['integer'])],
    ['a request choice removed', (call) => (call.request['body.status']!.enum = ['open'])],
    ['fixed choices added to a request field', (call) => (call.request['body.name']!.enum = ['x'])],
    ['a shorter text allowed', (call) => (call.request['body.name']!.maxLength = 20)],
    ['a lowest value added', (call) => (call.request['body.hours']!.minimum = 0)],
    ['a pattern added', (call) => (call.request['body.name']!.pattern = '^A')],
    ['extra request fields refused', (call) => (call.request['body']!.closed = true)],
    ['a reply field removed', (call) => delete call.replies['200']!['reply.id']],
    ['a reply field that may be left out', (call) => (call.replies['200']!['reply.id']!.required = false)],
    ['a reply field that may be null', (call) => (call.replies['200']!['reply.id']!.type = ['null', 'string'])],
    ['a whole number that may have decimals', (call) => (call.replies['200']!['reply.count']!.type = ['number'])],
    ['a reply status removed', (call) => ((call.replies['201'] = call.replies['200']!), delete call.replies['200'])],
  ])('%s', (_name, change) => {
    expect(compareToolCalls(record(), record(change)).some((finding) => finding.level === 'stop')).toBe(true)
    expect(unsettledChanges(record(), record(change)).length).toBeGreaterThan(0)
    // "Older tools are safe" is not an answer for these.
    expect(unsettledChanges(record(), record(change, [entry('keeps-tools', 1)])).length).toBeGreaterThan(0)
  })

  it('pass with the number raised by one and an entry', () => {
    const change = (call: ToolCalls['calls'][string]) => {
      delete call.request['body.hours']
      call.callNumber = 2
    }
    expect(unsettledChanges(record(), record(change)), 'no entry').not.toEqual([])
    expect(unsettledChanges(record(), record(change, [entry('stops-tools', 2)]))).toEqual([])
  })

  it('pass for a removed call with a retired entry, and the number is not used again', () => {
    const gone = record((_call, all) => delete all.calls[CALL], [entry('stops-tools', 2, { retired: true })])
    expect(unsettledChanges(record(), gone)).toEqual([])
    const back = (callNumber: number) => record((call) => (call.callNumber = callNumber), gone.changes)
    expect(unsettledChanges(gone, back(1))).not.toEqual([])
    expect(unsettledChanges(gone, back(3))).toEqual([])
  })
})

describe('changes that need a decision', () => {
  it.each<[string, (call: ToolCalls['calls'][string]) => void]>([
    ['a new value in a reply', (call) => call.replies['200']!['reply.state']!.enum.push('c')],
    ['who may use it', (call) => (call.people = 'Roles: super_admin.')],
    ['a default', (call) => (call.request['body.status']!.default = 'open')],
    ['a reply status added', (call) => (call.replies['202'] = {})],
  ])('%s', (_name, change) => {
    expect(compareToolCalls(record(), record(change)).map((finding) => finding.level)).toEqual(['decide'])
    expect(unsettledChanges(record(), record(change))).not.toEqual([])
    expect(unsettledChanges(record(), record(change, [entry('keeps-tools', 1)]))).toEqual([])
    const raised = (call: ToolCalls['calls'][string]) => {
      change(call)
      call.callNumber = 2
    }
    expect(unsettledChanges(record(), record(raised, [entry('stops-tools', 2)]))).toEqual([])
  })
})

describe('the numbers and the log', () => {
  it('a number never goes down or up by more than one', () => {
    expect(unsettledChanges(record(), record((call) => (call.callNumber = 3), [entry('stops-tools', 3)]))).not.toEqual([])
    expect(unsettledChanges(record((call) => (call.callNumber = 2)), record())).not.toEqual([])
  })

  it('a number raised by hand, for a change no comparison sees, needs an entry', () => {
    const raise = (call: ToolCalls['calls'][string]) => (call.callNumber = 2)
    expect(unsettledChanges(record(), record(raise))).not.toEqual([])
    expect(unsettledChanges(record(), record(raise, [entry('stops-tools', 2)]))).toEqual([])
  })

  it('an entry already recorded is never changed, removed or used twice', () => {
    const log = [entry('stops-tools', 2)]
    const now = record((call) => (call.callNumber = 2), log)
    expect(unsettledChanges(now, record((call) => (call.callNumber = 2)))).not.toEqual([])
    expect(unsettledChanges(now, record((call) => (call.callNumber = 2), [entry('stops-tools', 2, { what: 'Other words.' })]))).not.toEqual([])
    expect(unsettledChanges(now, record((call) => ((call.callNumber = 3), delete call.request['body.hours']), log))).not.toEqual([])
  })

  it('a new call starts at 1', () => {
    const empty = record((_call, all) => delete all.calls[CALL])
    expect(unsettledChanges(empty, record())).toEqual([])
    expect(unsettledChanges(empty, record((call) => (call.callNumber = 2)))).not.toEqual([])
  })
})
