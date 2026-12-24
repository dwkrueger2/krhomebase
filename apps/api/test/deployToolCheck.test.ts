// file: apps/api/test/deployToolCheck.test.ts
/**
 * Tests of the check before a deploy (API patch 98): which tools a deploy, or a waiting migration, would stop
 * (`scripts/deployToolCheck.ts`). No network and no real database.
 *
 * Run: pnpm --dir apps/api exec vitest run test/deployToolCheck.test.ts
 */

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EXIT_CODES, callOfRequest, changedCalls, judgeTools, liveCommit, olderKit, readToolHealth, readToolList, reportLines, tryMigrations, verdictOf, waitingMigrations, type RegisteredTool, type SchemaObject } from '../scripts/deployToolCheck.ts'
import { committedToolCalls } from '../scripts/toolCallRecord.ts'
import type { ToolCalls } from '../scripts/toolCallShapes.ts'

/** A small record of calls: call key to number and tables. */
function record(calls: Record<string, [number, string[]]>, changes: ToolCalls['changes'] = []): ToolCalls {
  return {
    about: '',
    everyCallTables: ['workspace_tool'],
    calls: Object.fromEntries(Object.entries(calls).map(([key, [callNumber, tables]]) => [key, { callNumber, tools: '', people: '', tables, request: {}, replies: {} }])),
    changes,
  }
}

const LIVE = record({ 'GET /v1/contacts': [1, ['individual']], 'POST /v1/leads': [2, ['lead']] })
const listed = (label: string, calls: Record<string, number>): RegisteredTool => ({ label, list: { state: 'listed', kit: '1.4.0', calls }, used: [] })
const unlisted = (label: string, used: string[]): RegisteredTool => ({ label, list: { state: 'none' }, used })

describe('the live commit', () => {
  const upload = (number: number, id: string, message: string) => ({ number, id, annotations: { 'workers/message': message, 'workers/triggered_by': 'version_upload' } })
  const versions = [upload(1, 'one', 'deploy: aaaaaaa First'), upload(2, 'two', 'deploy: bbbbbbb Second')]

  it('is read from the version that is live, also after a rollback', () => {
    expect(liveCommit(versions, 'two')).toEqual({ commit: 'bbbbbbb' })
    expect(liveCommit(versions, 'one')).toEqual({ commit: 'aaaaaaa' })
  })
  it('is the version before, when only a secret changed', () => {
    expect(liveCommit([...versions, { number: 3, id: 'three', annotations: { 'workers/triggered_by': 'secret' } }], 'three')).toEqual({ commit: 'bbbbbbb' })
  })
  it('is not guessed', () => {
    expect(liveCommit(versions, 'nine')).toHaveProperty('problem')
    expect(liveCommit([{ number: 1, id: 'x', annotations: { 'workers/triggered_by': 'deploy' } }], 'x')).toHaveProperty('problem')
    expect(liveCommit([upload(1, 'x', 'deploy: aaaaaaa First (with uncommitted changes)')], 'x')).toHaveProperty('problem')
    expect(liveCommit([], 'x')).toHaveProperty('problem')
  })
})

describe('a tool\'s list', () => {
  it('is read, and anything else counts as no list', () => {
    expect(readToolList('{"kit":"1.4.0","calls":{"GET /v1/contacts":1}}')).toEqual({ state: 'listed', kit: '1.4.0', calls: { 'GET /v1/contacts': 1 } })
    for (const text of ['<!doctype html>', 'null', '[]', '{}', '{"calls":[]}', '{"calls":{"GET /v1/contacts":"1"}}', '{"calls":{"GET /v1/contacts":0}}']) expect(readToolList(text), text).toEqual({ state: 'none' })
  })
  it('cannot send control characters to the terminal', () => {
    const tool = judgeTools({ live: LIVE, next: LIVE, tools: [listed('A\u001b[2JTool', { 'GET /v1/\u001b[31mx': 1 })], tables: [] })[0]!
    expect(JSON.stringify(tool)).not.toContain('\\u001b')
  })
})

describe('a recorded request', () => {
  const keys = ['GET /v1/workstream/{number}', 'GET /v1/workstream/feed', 'GET /v1/contacts/{contactId}']
  it('is matched with its call', () => {
    expect(callOfRequest(keys, 'GET', '/v1/contacts/abc?x=1')).toBe('GET /v1/contacts/{contactId}')
    expect(callOfRequest(keys, 'GET', '/v1/workstream/feed')).toBe('GET /v1/workstream/feed')
    expect(callOfRequest(keys, 'GET', '/v1/workstream/12')).toBe('GET /v1/workstream/{number}')
    expect(callOfRequest(keys, 'POST', '/v1/contacts/abc')).toBeNull()
    expect(callOfRequest(keys, 'GET', '/v1/contacts/abc/more')).toBeNull()
  })
})

describe('the tools a new API would stop', () => {
  const raised = record({ 'GET /v1/contacts': [1, ['individual']], 'POST /v1/leads': [3, ['lead']] }, [{ call: 'POST /v1/leads', callNumber: 3, date: '2026-12-04', apiPatch: '99', effect: 'stops-tools', what: 'The phone is now required.' }])

  it('are none when nothing changed', () => {
    const answers = judgeTools({ live: LIVE, next: LIVE, tools: [listed('A', { 'GET /v1/contacts': 1 }), unlisted('B', [])], tables: [] })
    expect(answers.flatMap((answer) => [...answer.stops, ...answer.unsure])).toEqual([])
    expect(verdictOf(answers, [])).toBe('safe')
  })
  it('are those that list the changed call, with what changed', () => {
    const answers = judgeTools({ live: LIVE, next: raised, tools: [listed('A', { 'POST /v1/leads': 2 }), listed('B', { 'GET /v1/contacts': 1 })], tables: [] })
    expect(answers[0]!.stops).toEqual(['POST /v1/leads goes from number 2 to 3: The phone is now required.'])
    expect(answers[1]!.stops).toEqual([])
    expect(verdictOf(answers, [])).toBe('stops')
  })
  it('include the ones using a call that is closed', () => {
    expect(judgeTools({ live: LIVE, next: record({ 'GET /v1/contacts': [1, []] }), tools: [listed('A', { 'POST /v1/leads': 2 })], tables: [] })[0]!.stops).toEqual(['POST /v1/leads is closed to tools'])
  })
  it('include the ones a rollback to a lower number would break', () => {
    expect(judgeTools({ live: raised, next: LIVE, tools: [listed('A', { 'POST /v1/leads': 3 })], tables: [] })[0]!.stops).toHaveLength(1)
  })
  it('do not include a tool already fixed for the new number', () => {
    const answer = judgeTools({ live: LIVE, next: raised, tools: [listed('A', { 'POST /v1/leads': 3 })], tables: [] })[0]!
    expect([answer.stops, answer.unsure, answer.notes]).toEqual([[], [], []])
  })
  it('do not include a tool that matches neither before nor after: it is noted', () => {
    const answer = judgeTools({ live: LIVE, next: LIVE, tools: [listed('A', { 'POST /v1/leads': 1, 'GET /v1/nothing': 1 })], tables: [] })[0]!
    expect(answer.stops).toEqual([])
    expect(answer.notes).toHaveLength(2)
  })
  it('are judged by recorded calls when a tool has no list, and are not sure otherwise', () => {
    const [uses, silent] = judgeTools({ live: LIVE, next: raised, tools: [unlisted('A', ['POST /v1/leads']), unlisted('B', ['GET /v1/contacts'])], tables: [] })
    expect(uses!.stops).toHaveLength(1)
    expect([silent!.stops.length, silent!.unsure.length]).toEqual([0, 1])
    expect(verdictOf([silent!], [])).toBe('unsure')
  })
  it('know a number raised more than once since the live API', () => {
    expect(changedCalls(LIVE, record({ 'GET /v1/contacts': [1, []], 'POST /v1/leads': [5, []] })).get('POST /v1/leads')).toBe('goes from number 2 to 5')
  })
})

describe('the tool kit a tool was built with (API patch 149)', () => {
  const withHealth = (health: RegisteredTool['health']): RegisteredTool => ({ ...listed('A', { 'GET /v1/contacts': 1 }), health })
  const judge = (health: RegisteredTool['health']) => judgeTools({ live: LIVE, next: LIVE, tools: [withHealth(health)], tables: [], currentKit: '1.5.0' })[0]!

  it('reads meta.compatibility.toolKit from the health answer', () => {
    expect(readToolHealth('{"status":"ok","version":"1","meta":{"compatibility":{"toolKit":"1.5.0"}}}')).toEqual({ state: 'read', toolKit: '1.5.0' })
    expect(readToolHealth('{"status":"ok","version":"1"}')).toEqual({ state: 'read', toolKit: null })
    expect(readToolHealth('<html>')).toEqual({ state: 'read', toolKit: null })
  })

  it('stops a tool that does not name its kit, notes an older kit, and is not sure when the health was not read', () => {
    expect(judge({ state: 'read', toolKit: null }).stops).toEqual(['Its health check does not say which tool kit it was built with (meta.compatibility.toolKit). Rebuild and deploy it on tool kit 1.5.0 or later first.'])
    const older = judge({ state: 'read', toolKit: '1.4.1' })
    expect(older.stops).toEqual([])
    expect(older.notes).toEqual(['Built on tool kit 1.4.1; the kit here is 1.5.0. It keeps running while its call numbers match.'])
    expect(judge({ state: 'read', toolKit: '1.5.0' })).toMatchObject({ stops: [], notes: [], unsure: [] })
    expect(judge({ state: 'unreadable', why: 'HTTP 500' }).unsure).toHaveLength(1)
    // Left out (older callers): nothing is said about the kit.
    expect(judge(undefined)).toMatchObject({ stops: [], notes: [], unsure: [] })
  })

  it('compares kit versions by their numbers', () => {
    expect(olderKit('1.4.1', '1.5.0')).toBe(true)
    expect(olderKit('1.10.0', '1.9.0')).toBe(false)
    expect(olderKit('1.5.0', '1.5.0')).toBe(false)
  })
})

describe('the tools a waiting migration would stop', () => {
  it('are those whose calls use the table', () => {
    const answers = judgeTools({ live: LIVE, next: LIVE, tools: [listed('A', { 'GET /v1/contacts': 1 }), listed('B', { 'POST /v1/leads': 2 })], tables: [{ table: 'lead', text: 'the column lead.phone is removed or renamed' }] })
    expect(answers[0]!.stops).toEqual([])
    expect(answers[1]!.stops[0]).toContain('lead.phone is removed or renamed (used by POST /v1/leads)')
  })
  it('are all of them for a table every call uses', () => {
    expect(judgeTools({ live: LIVE, next: LIVE, tools: [listed('A', { 'GET /v1/contacts': 1 })], tables: [{ table: 'workspace_tool', text: 'x' }] })[0]!.stops).toHaveLength(1)
  })
  it('say to apply it after the deploy when only the live API uses the table', () => {
    const answer = judgeTools({ live: LIVE, next: record({ 'GET /v1/contacts': [1, ['individual']], 'POST /v1/leads': [2, ['lead_two']] }), tools: [listed('B', { 'POST /v1/leads': 2 })], tables: [{ table: 'lead', text: 'the table lead is removed or renamed' }] })[0]!
    expect(answer.stops[0]).toContain('apply the migration after the deploy')
  })
  it('are none for a table no open call uses', () => {
    const answers = judgeTools({ live: LIVE, next: LIVE, tools: [listed('A', { 'GET /v1/contacts': 1 }), unlisted('B', [])], tables: [{ table: 'private_notes', text: 'x' }] })
    expect(verdictOf(answers, [])).toBe('safe')
  })
})

describe('trying a migration', () => {
  const table = (sql: string): SchemaObject => ({ type: 'table', name: /TABLE (\w+)/.exec(sql)![1]!, sql })
  const live = [table("CREATE TABLE lead (id TEXT PRIMARY KEY, phone TEXT, status TEXT CHECK (status IN ('new', 'old')))"), table('CREATE TABLE other (id TEXT PRIMARY KEY)')]
  const texts = (sql: string) => tryMigrations(live, [{ file: 'Migration_Patch200_x.sql', sql }]).findings.map((finding) => finding.text)

  it('finds nothing in additions', () => {
    expect(texts("ALTER TABLE lead ADD COLUMN email TEXT; ALTER TABLE lead ADD COLUMN shown INTEGER NOT NULL DEFAULT 1 CHECK (shown IN (0, 1)); CREATE TABLE third (id TEXT); CREATE INDEX lead_phone ON lead (phone);")).toEqual([])
  })
  it('finds removed and renamed tables and columns', () => {
    expect(texts('DROP TABLE lead;')).toEqual(['the table lead is removed or renamed'])
    expect(texts('ALTER TABLE lead RENAME TO lead_old;')).toEqual(['the table lead is removed or renamed'])
    expect(texts('ALTER TABLE lead DROP COLUMN phone;')).toEqual(['the column lead.phone is removed or renamed'])
    expect(texts('ALTER TABLE lead RENAME COLUMN phone TO telephone;')).toEqual(['the column lead.phone is removed or renamed'])
  })
  it('is not alarmed by a rebuild that keeps everything', () => {
    expect(texts("CREATE TABLE lead_new (id TEXT PRIMARY KEY, phone TEXT, status TEXT CHECK (status IN ('new', 'old'))); INSERT INTO lead_new SELECT * FROM lead; DROP TABLE lead; ALTER TABLE lead_new RENAME TO lead;")).toEqual([])
  })
  it('finds what a rebuild makes stricter', () => {
    const found = texts("CREATE TABLE lead_new (id TEXT PRIMARY KEY, phone TEXT NOT NULL, status TEXT CHECK (status IN ('new')), owner TEXT NOT NULL); DROP TABLE lead; ALTER TABLE lead_new RENAME TO lead;")
    expect(found).toEqual(['the column lead.phone may no longer be empty', 'the new column lead.owner must be filled in', "lead gets another rule: CHECK (status IN ('new'))"])
  })
  it('finds a new unique rule and a new trigger', () => {
    expect(texts('CREATE UNIQUE INDEX one_phone ON lead (phone);')).toEqual(['lead may no longer hold the same phone twice'])
    expect(texts("CREATE TRIGGER keep BEFORE DELETE ON lead BEGIN SELECT RAISE(ABORT, 'kept'); END;")).toEqual(['lead gets a new or changed trigger: keep'])
  })
  it('says so when it cannot be tried', () => {
    const tried = tryMigrations(live, [{ file: 'Migration_Patch200_x.sql', sql: 'ALTER TABLE missing ADD COLUMN x TEXT;' }])
    expect(tried.problems[0]).toContain('Migration_Patch200_x.sql could not be tried')
    expect(verdictOf([], tried.problems)).toBe('unsure')
  })
  it('asks about a view', () => {
    const withView = [...live, { type: 'view', name: 'lead_view', sql: 'CREATE VIEW lead_view AS SELECT id FROM lead' }]
    expect(tryMigrations(withView, [{ file: 'a.sql', sql: 'DROP VIEW lead_view;' }]).problems[0]).toContain('lead_view')
  })
})

describe('waiting migrations', () => {
  it('are the files not in the database\'s log, by name or by number', () => {
    const files = ['Migration_Patch105_a.sql', 'Migration_Patch104_renamed.sql', 'Migration_Patch113_c.sql', 'readme.md']
    expect(waitingMigrations(files, [{ id: '105', file_name: 'Migration_Patch105_a.sql' }, { id: '104', file_name: 'Migration_Patch104_old_name.sql' }])).toEqual(['Migration_Patch113_c.sql'])
  })
  it('keep the file names the check looks for', () => {
    const folder = join(import.meta.dirname, '..', '..', '..', 'docs', 'Schema_9.0', 'migrations')
    for (const file of readdirSync(folder).filter((name) => name.endsWith('.sql'))) expect(file).toMatch(/^Migration_Patch\d{3}_.*\.sql$/)
  })
})

describe('the answer', () => {
  it('has the exit codes the deploy script reads', () => {
    expect(EXIT_CODES).toEqual({ safe: 0, stops: 10, unsure: 20 })
    const script = readFileSync(join(import.meta.dirname, '..', '..', '..', 'scripts', 'Deploy-Krhomebase.ps1'), 'utf8')
    expect(script).toContain('check-tools-before-deploy.ts')
    expect(script).toContain(`$code -eq ${EXIT_CODES.stops}`)
    // Both ways of making a new API live start with the check.
    for (const mode of ['hot', 'warn']) expect(script).toMatch(new RegExp(`"${mode}" \\{\\s+Assert-ToolsChecked`))
  })
  it('names the tools, and says problems out loud', () => {
    const answers = judgeTools({ live: LIVE, next: record({}), tools: [listed('Tool One', { 'GET /v1/contacts': 1 })], tables: [] })
    const text = reportLines({ liveCommit: null, nextCommit: 'abc', answers, problems: ['a problem'], skipped: ['Two (turned off)'], waiting: [] }).join('\n')
    for (const words of ['1 TOOL(S) WOULD STOP: Tool One', 'a problem', 'Two (turned off)', 'commit not known']) expect(text).toContain(words)
  })
  it('works on the real record', () => {
    const real = committedToolCalls()!
    const call = Object.keys(real.calls)[0]!
    const answers = judgeTools({ live: real, next: real, tools: [listed('A', { [call]: real.calls[call]!.callNumber })], tables: [] })
    expect(verdictOf(answers, [])).toBe('safe')
  })
})
