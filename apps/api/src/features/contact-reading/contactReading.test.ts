// file: apps/api/src/features/contact-reading/contactReading.test.ts
/**
 * Read with AI (API patch 87) end to end, with the REAL GPT models Worker code behind a fake service binding (as
 * `billingNote.test.ts`), and the answer's check against the text. Made-up names and text only.
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/contact-reading/contactReading.test.ts
 */

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { DatabaseSync } from 'node:sqlite'
import { CONTACT_READING_TEST_SAMPLE, ContactReadingData, ContactReadingSettingsData, ContactReadingTestData, ErrorEnvelope, GptConnectionSavedData } from '@krhomebase/contracts'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../../app.ts'
import { toBase64 } from '../../platform/crypto.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'
import { clearPermissionCache } from '../permissions/rules.ts'
import { coveredText, readContactReply } from './grounding.ts'
import { readContactReadingSettings } from './rules.ts'

const SECRET = 'test-gpt-shared-secret-0123456789'
const GPT_SCHEMA = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..', 'docs', 'Schema_GPT_Usage_1.1', 'Schema_GPT_Usage_1.1.sql')
const GPT_MIGRATIONS = join(dirname(GPT_SCHEMA), 'migrations')

const TEXT = 'Jordan Q. Sample\nSample & Sons Electric, L.L.C.\n4120 Made Up Ln, Ste 210, Frisco Texas 75034\n972.555.0142 / cell 214.555.0187\njordan.sample@sampleelectric.example\nwww.sampleelectric.example\nAsk for Riley'
const ANSWER = {
  kind: 'individual', firstName: 'Jordan', middleName: 'Q.', lastName: 'Sample', suffix: '', legalName: 'Sample & Sons Electric LLC', entitySubtype: 'llc',
  email: 'Jordan.Sample@sampleelectric.example', phone: '(972) 555-0142', phoneSecondary: '214-555-0187', website: 'sampleelectric.example',
  addressLine1: '4120 Made Up Ln', addressLine2: 'Ste 210', city: 'Frisco', state: 'TX', postalCode: '75034', notes: 'Ask for Riley',
}

type WorkerModule = { default: { fetch(request: Request, env: Record<string, unknown>): Promise<Response> } }
let worker: WorkerModule
let api: { db: D1Database; sqlite: DatabaseSync }
let gptDb: { db: D1Database; sqlite: DatabaseSync }
let workerEnv: Record<string, unknown>
let providerBodies: string[]
let providerText: string

const app = createApp()

beforeAll(async () => {
  worker = (await import(/* @vite-ignore */ new URL('../../../../../workers/gpt-workers/gpt-models-worker.ts', import.meta.url).href)) as WorkerModule
})

beforeEach(() => {
  clearSessionCache()
  api = createTestD1({ fullSchema: true })
  api.sqlite.prepare("INSERT INTO user (id, email, password_hash, role) VALUES ('user-test-1', 'test.person@example.com', 'x', 'staff')").run()
  // The person may add contacts.
  clearPermissionCache()
  api.sqlite.exec(`INSERT INTO role_set (id, role_key, label, is_system) VALUES ('rs-editor', 'test_editor', 'Editor', 0);
    INSERT INTO role_set_permission (id, role_set_id, permission_key, permission_label, permission_group, can_create, can_read, can_update) VALUES ('p1', 'rs-editor', 'contacts', 'Contacts', 'People', 1, 1, 1);
    INSERT INTO user_role_set (id, user_id, role_set_id) VALUES ('urs-1', 'user-test-1', 'rs-editor');`)
  gptDb = createTestD1()
  gptDb.sqlite.exec(readFileSync(GPT_SCHEMA, 'utf8'))
  for (const name of readdirSync(GPT_MIGRATIONS).filter((file) => file.endsWith('.sql')).sort().slice(1)) gptDb.sqlite.exec(readFileSync(join(GPT_MIGRATIONS, name), 'utf8'))
  workerEnv = { GPT_USAGE_DB: gptDb.db, GPT_WORKER_SHARED_SECRET: SECRET, GPT_CREDENTIAL_ENCRYPTION_KEY: toBase64(crypto.getRandomValues(new Uint8Array(32))), GPT_APPLICATION_ID: 'krhomebase' }
  providerBodies = []
  providerText = JSON.stringify(ANSWER)
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    providerBodies.push(String(init.body))
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: providerText }] } }], usageMetadata: { promptTokenCount: 700, candidatesTokenCount: 120, totalTokenCount: 820 } }))
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const realWorker = (): Fetcher => ({ fetch: (url: string, init: RequestInit) => worker.default.fetch(new Request(url, init), workerEnv) }) as unknown as Fetcher

async function call(method: 'GET' | 'PUT' | 'POST', path: string, body?: unknown, role = 'super_admin') {
  clearSessionCache()
  const init: RequestInit = { method, headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json' } }
  if (body !== undefined) init.body = JSON.stringify(body)
  return app.request(path, init, signedInEnv(role, { krhomebase: api.db, KR_GPT_WORKER_SECRET: SECRET, GPT_WORKER: realWorker() }))
}

async function data<T>(res: Response, schema: { parse: (value: unknown) => T }) {
  const body = (await res.json()) as { data: unknown }
  expect(res.status, JSON.stringify(body)).toBe(200)
  return schema.parse(body.data)
}

async function refusal(res: Response, status: number) {
  const body = await res.json()
  expect(res.status, JSON.stringify(body)).toBe(status)
  return ErrorEnvelope.parse(body).error
}

/** One Gemini model with a saved key, the firm default. */
async function oneModel() {
  const { connection } = await data(await call('POST', '/v1/gpt/connections', { connection: 'gemini', provider: 'Gemini', model: 'gemini-3.7-flash' }), GptConnectionSavedData)
  await call('PUT', '/v1/gpt/credentials', { model: { provider: 'gemini', model: connection.model }, credentialName: 'api-key', key: 'AIza-made-up-key-1234' })
  await call('PUT', '/v1/gpt/default', { model: { provider: 'gemini', model: connection.model, krGptConnectionId: connection.krGptConnectionId }, isDefault: true })
  return connection
}

const read = (text = TEXT, role = 'super_admin') => call('POST', '/v1/contacts/read-text', { text }, role)

describe('POST /v1/contacts/read-text', () => {
  it('sends only the instructions and the text, and answers the fields', async () => {
    const connection = await oneModel()
    const logged = vi.spyOn(console, 'log')
    const reading = await data(await read(), ContactReadingData)
    expect(reading).toMatchObject({ kind: 'individual', dropped: [], model: { gptCode: connection.gptCode }, totalTokens: 820 })
    expect(reading.fields).toMatchObject({ firstName: 'Jordan', lastName: 'Sample', email: 'jordan.sample@sampleelectric.example', phone: '(972) 555-0142', phoneSecondary: '(214) 555-0187', website: 'https://sampleelectric.example', state: 'TX', notes: 'Ask for Riley' })
    expect(providerBodies.at(-1)).toContain('4120 Made Up Ln')
    expect(reading.others).toEqual([])

    // Nothing of the text or the answer is kept or logged.
    const audit = api.sqlite.prepare("SELECT resource, new_json FROM audit_log WHERE action = 'CONTACT_TEXT_READ'").get() as { resource: string; new_json: string }
    expect(audit.resource).toBe('contacts')
    const usage = gptDb.sqlite.prepare("SELECT request_kind, request_metadata FROM gpt_usage WHERE request_kind = 'contact-text-reading'").get() as { request_kind: string; request_metadata: string }
    const kept = `${audit.new_json} ${usage.request_metadata} ${JSON.stringify(logged.mock.calls)}`
    for (const word of ['Jordan', 'Sample', '555', 'Frisco', 'Riley']) expect(kept).not.toContain(word)
    // No contact was created.
    expect(api.sqlite.prepare("SELECT COUNT(*) AS total FROM individual WHERE first_name = 'Jordan'").get()).toEqual({ total: 0 })
  })

  it('covers a Social Security number before it is sent', async () => {
    await oneModel()
    await data(await read(`${TEXT}\nSSN 123-45-6789`), ContactReadingData)
    expect(providerBodies.at(-1)).not.toContain('123-45-6789')
    expect(providerBodies.at(-1)).toContain('[number removed]')
  })

  it('refuses when off, over the limit, with no model, an unreadable answer, no permission or too much text', async () => {
    expect((await refusal(await read(), 409)).code).toBe('CONTACT_READING_NO_MODEL')
    await oneModel()
    providerText = 'I cannot help.'
    expect((await refusal(await read(), 502)).code).toBe('CONTACT_READING_REPLY_UNREADABLE')
    // API patch 134: the unreadable reply above is marked failed and does not count, so one more reading is allowed.
    await call('PUT', '/v1/firm/contact-reading', { settings: { enabled: true, hourlyLimit: 1 } })
    providerText = JSON.stringify(ANSWER)
    expect((await read()).status).toBe(200)
    expect((await refusal(await read(), 429)).code).toBe('CONTACT_READING_LIMIT')
    await call('PUT', '/v1/firm/contact-reading', { settings: { enabled: false, hourlyLimit: 30 } })
    const calls = providerBodies.length
    expect((await refusal(await read(), 409)).code).toBe('CONTACT_READING_OFF')
    expect(providerBodies.length).toBe(calls)
    expect((await refusal(await read(TEXT, 'client'), 403)).code).toBe('FORBIDDEN')
    expect((await refusal(await read('x'.repeat(5001)), 422)).code).toBe('VALIDATION_FAILED')
    api.sqlite.exec('DELETE FROM user_role_set')
    clearPermissionCache()
    expect((await refusal(await read(), 403)).code).toBe('PERMISSION_REQUIRED')
  })

  it("says the Worker's reason when the model fails, without the provider's words", async () => {
    await oneModel()
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: { message: 'quota words' } }), { status: 429 }))
    const failed = await refusal(await read(), 502)
    expect(failed.code).toBe('CONTACT_READING_MODEL_FAILED')
    expect(JSON.stringify(failed)).not.toContain('quota words')
  })
})

describe('firm settings and the test', () => {
  it('reads the defaults, and lets only a super admin change them', async () => {
    expect(await data(await call('GET', '/v1/firm/contact-reading', undefined, 'staff'), ContactReadingSettingsData)).toEqual({ settings: { enabled: true, hourlyLimit: 300 }, canEdit: false })
    expect((await refusal(await call('PUT', '/v1/firm/contact-reading', { settings: { enabled: false, hourlyLimit: 5 } }, 'staff'), 403)).code).toBe('FORBIDDEN')
    expect(await data(await call('PUT', '/v1/firm/contact-reading', { settings: { enabled: false, hourlyLimit: 5 } }), ContactReadingSettingsData)).toEqual({ settings: { enabled: false, hourlyLimit: 5 }, canEdit: true })
    expect(readContactReadingSettings('{"hourlyLimit": 1001}')).toEqual({ enabled: true, hourlyLimit: 300 })
  })

  it('tries a sample on the firm default, and does not count toward the limit', async () => {
    const connection = await oneModel()
    await call('PUT', '/v1/firm/contact-reading', { settings: { enabled: true, hourlyLimit: 1 } })
    const test = (gptCode: string | null, role = 'super_admin') => call('POST', '/v1/firm/contact-reading/test', { gptCode, text: CONTACT_READING_TEST_SAMPLE }, role)
    const result = await data(await test(null), ContactReadingTestData)
    expect(result.reading?.fields).toMatchObject({ email: 'jordan.sample@sampleelectric.example', phone: '(972) 555-0142', city: 'Frisco', state: 'TX' })
    expect(result).toMatchObject({ replyText: providerText, model: { gptCode: connection.gptCode }, totalTokens: 820, route: 'direct' })
    expect((await read()).status).toBe(200)
    expect((await refusal(await test('ZZZZ999'), 409)).code).toBe('CONTACT_READING_NO_MODEL')
    expect((await refusal(await test(null, 'staff'), 403)).code).toBe('FORBIDDEN')
  })
})

describe('the answer is checked against the text', () => {
  const reply = (values: Record<string, unknown>, text = TEXT) => readContactReply(JSON.stringify(values), text)!

  it('keeps everything that is in the text', () => {
    const { dropped, fields } = reply(ANSWER)
    expect(dropped).toEqual([])
    expect(Object.keys(fields).sort()).toEqual(Object.keys(ANSWER).filter((name) => name !== 'kind' && name !== 'suffix').sort())
  })

  it('drops what is not in the text', () => {
    const { dropped, fields } = reply({ ...ANSWER, lastName: 'Simpson', email: 'info@sampleelectric.example', phone: '972-555-0143', website: 'https://sample-electric.example', addressLine1: '4121 Made Up Ln', city: 'Plano', state: 'OK', postalCode: '75035', notes: 'Ask for Riley\nCall 800-555-0100\nwww.other.example' })
    expect(dropped.sort()).toEqual(['addressLine1', 'city', 'email', 'lastName', 'phone', 'postalCode', 'state', 'website'])
    expect(fields.notes).toBe('Ask for Riley')
    // The second phone takes the empty first place.
    expect(fields.phone).toBe('(214) 555-0187')
    expect(fields.phoneSecondary).toBeUndefined()
  })

  it("does not take part of a longer email or number, or an email's ending as a website", () => {
    const text = 'joann@x.example 5972555014299 in or me'
    expect(reply({ email: 'ann@x.example', phone: '9725550142', website: 'x.example', state: 'IN', postalCode: '59725' }, text)).toEqual({ kind: null, fields: {}, dropped: ['email', 'phone', 'website', 'state', 'postalCode'], others: [] })
  })

  it('reads a fax and what each phone is (API patch 109)', () => {
    const text = ['Jordan Sample', 'o 972.555.0142  c 214.555.0187  fx 972.555.0199'].join('\n')
    const { fields } = reply({ phone: '972-555-0142', phoneKind: 'office', phoneSecondary: '214-555-0187', phoneSecondaryKind: 'cell', fax: '972-555-0199' }, text)
    expect(fields).toMatchObject({ phone: '(972) 555-0142', phoneKind: 'office', phoneSecondary: '(214) 555-0187', phoneSecondaryKind: 'cell', fax: '(972) 555-0199' })
    // A kind KR Homebase does not know is left out; a fax that is not in the text is dropped; a fax given as a phone stays a phone.
    const odd = reply({ phone: '972-555-0142', phoneKind: 'pager', fax: '972-555-0198' }, text)
    expect(odd.fields.phoneKind).toBeUndefined()
    expect(odd.dropped).toEqual(['fax'])
    expect(reply({ phone: '972-555-0199', fax: '972-555-0199' }, text).fields).toEqual({ phone: '(972) 555-0199' })
    // The second phone moves up with its kind.
    expect(reply({ phoneSecondary: '214-555-0187', phoneSecondaryKind: 'cell' }, text).fields).toEqual({ phone: '(214) 555-0187', phoneKind: 'cell' })
  })

  it('does not join a phone from two lines', () => {
    expect(reply({ phone: '9725550142' }, 'Room 972\n555 0142').fields).toEqual({})
  })

  it('reads written-out emails, accents, +1 numbers and a page after the host', () => {
    const text = 'Ana Núñez, ana (at) nunez [dot] example, +1 (972) 555-0142, https://nunez.example/law'
    expect(reply({ kind: 'individual', firstName: 'Ana', lastName: 'Nunez', email: 'ana@nunez.example', phone: '+19725550142', website: 'https://nunez.example/other' }, text)).toEqual({ kind: 'individual', fields: { firstName: 'Ana', lastName: 'Nunez', email: 'ana@nunez.example', phone: '(972) 555-0142', website: 'https://nunez.example' }, dropped: [], others: [] })
  })

  it('keeps no birth date or Social Security words in the notes', () => {
    expect(reply({ notes: 'SSN [number removed]\nDOB 01/02/1960\nAsk for Riley' }, `${coveredText('123-45-6789')} 01/02/1960 Riley`).fields.notes).toBe('Ask for Riley')
    expect(coveredText('phone 972-555-0142, ssn 123 45 6789')).toBe('phone 972-555-0142, ssn [number removed]')
  })

  it('takes a person or a business only with its name, and no kind of business alone', () => {
    expect(reply({ kind: 'entity', firstName: 'Jordan' }).kind).toBe('individual')
    expect(reply({ kind: 'individual', legalName: 'Sample & Sons Electric', entitySubtype: 'llc' })).toMatchObject({ kind: 'entity', fields: { entitySubtype: 'llc' } })
    expect(reply({ kind: 'entity', entitySubtype: 'llc' })).toEqual({ kind: null, fields: {}, dropped: [], others: [] })
    expect(reply({ legalName: 'Sample & Sons Electric', entitySubtype: 'spaceship' }).fields.entitySubtype).toBeUndefined()
  })

  it('reads up to four other contacts, each checked against the text, without repeats or nameless ones (API patch 105)', () => {
    const text = `${TEXT}
His wife Casey Sample, casey@sample.example, 469-555-0111
Co-trustee Avery Example
Pat Doe
Lee Roe
Kim Poe`
    const others = [
      { relation: 'wife', kind: 'individual', firstName: 'Casey', lastName: 'Sample', email: 'casey@sample.example', phone: '469-555-0111', city: 'Plano' },
      { relation: 'co-trustee', firstName: 'Avery', lastName: 'Example', email: 'avery@made-up.example' },
      { relation: 'the main one again', firstName: 'Jordan', lastName: 'Sample' },
      { relation: 'no name', email: 'casey@sample.example' },
      { relation: 'his company', kind: 'entity', legalName: 'Sample & Sons Electric' },
      { firstName: 'Pat', lastName: 'Doe' },
      { firstName: 'Lee', lastName: 'Roe' },
      'not a contact',
    ]
    const result = reply({ ...ANSWER, legalName: '', entitySubtype: '', others }, text)
    expect(result.others?.map((other) => [other.relation, other.kind, other.fields.firstName ?? other.fields.legalName])).toEqual([
      ['wife', 'individual', 'Casey'],
      ['co-trustee', 'individual', 'Avery'],
      ['his company', 'entity', 'Sample & Sons Electric'],
      ['', 'individual', 'Pat'],
    ])
    expect(result.others?.[0]).toMatchObject({ fields: { email: 'casey@sample.example', phone: '(469) 555-0111' }, dropped: ['city'] })
    expect(result.others?.[1]).toMatchObject({ fields: { firstName: 'Avery', lastName: 'Example' }, dropped: ['email'] })
    expect(reply({ ...ANSWER, others: [{ relation: 'x'.repeat(200), firstName: 'Riley' }] }).others?.[0]?.relation).toHaveLength(60)
    expect(reply({ ...ANSWER, others: 'nobody' }).others).toEqual([])
  })

  it('reads JSON with words around it, and refuses none', () => {
    expect(readContactReply('Here:\n```json\n{"firstName":"Jordan"}\n```', TEXT)?.fields).toEqual({ firstName: 'Jordan' })
    expect(readContactReply('no', TEXT)).toBeNull()
    expect(readContactReply('{broken}', TEXT)).toBeNull()
  })
})
