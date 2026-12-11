// file: apps/api/src/features/note-cleanup/noteCleanup.test.ts
/**
 * Tidy with AI (API patch 122): the settings, the reply reader and each step and refusal of `tidyNoteWithAi`, with
 * stand-in queries and a stand-in model. Made-up words only. API patch 123 (stage V3b): hints, variants, task
 * suggestions and the firm's own instructions (part 2).
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/note-cleanup/noteCleanup.test.ts
 */

import type { GptModelChoice, GptModelConnection } from '@krhomebase/contracts'
import { describe, expect, it } from 'vitest'
import type { GptGenerateRequest, GptGenerateResult } from '../../platform/gptGenerate.ts'
import type { AuditEntry } from '../../platform/queries.ts'
import type { NoteCleanupQueries } from './queries.ts'
import { buildNoteCleanupMessages, holdsUncoveredSsn, NOTE_CLEANUP_FIRM_HEADING, NOTE_CLEANUP_FRAME, NoteCleanupError, readNoteCleanupReply, readNoteCleanupSettings, testNoteCleanup, tidyNoteWithAi, type NoteCleanupDeps } from './rules.ts'

const NOTE = 'um so I called ⟦1⟧ about the the trust and uh she said she would send the draft by Friday'
const TIDY = { note: 'Called ⟦1⟧ about the trust. She will send the draft by Friday.', mentions: [{ text: 'the trust', kind: 'matter', hint: '', variants: [] }], tasks: [] }
const ACTOR = { userId: 'user-test-1', email: 'test.person@example.com', role: 'staff', requestId: 'req-test-1' }

const MODEL: GptModelChoice = { gptCode: 'ABC1234', name: 'Gemini · test-model', connection: 'gemini', model: 'test-model', isDefault: true, ready: true, usable: true }
const CONNECTION: GptModelConnection = {
  id: 'conn-1', krGptConnectionId: 'krgpt-1', connection: 'gemini', provider: 'Gemini', model: 'test-model', credentialName: 'api-key',
  config1: null, config2: null, config3: null, state: 'configured', enabled: true, gptCode: 'ABC1234', isDefault: true,
} as GptModelConnection

function deps(over: { settings?: string | null; used?: number; reply?: string; models?: GptModelChoice[]; instructions?: string | null | Error } = {}) {
  const unreadable: unknown[] = []
  const audits: AuditEntry[] = []
  const sent: GptGenerateRequest[] = []
  const queries: NoteCleanupQueries = {
    settingsRow: async () => over.settings ?? null,
    saveSettings: async () => undefined,
    cleanupsSince: async () => over.used ?? 0,
    audit: async (entry) => {
      audits.push(entry)
    },
  }
  const result = (text: string): GptGenerateResult => ({ text, provider: 'gemini', model: 'test-model', latencyMs: 812.4, route: 'direct', gatewayId: null, usage: { inputTokens: 400, cachedTokens: 0, outputTokens: 120, totalTokens: 520 }, cost: { input: 0.0003, cached: 0, output: 0.0004, total: 0.0007 }, outcome: 'success', attempts: 1, finishReason: 'STOP', mismatches: [] })
  const value: NoteCleanupDeps = {
    queries,
    listModels: async () => ({ models: over.models ?? [MODEL], firmDefaultCode: 'ABC1234' }),
    connectionByCode: async (code) => (code === 'ABC1234' ? CONNECTION : null),
    generate: async (request) => {
      sent.push(request)
      return result(over.reply ?? JSON.stringify(TIDY))
    },
    personalModelCode: null,
    now: new Date('2026-12-08T16:00:00.000Z'),
    readInstructions: async () => {
      if (over.instructions instanceof Error) throw over.instructions
      return over.instructions ? { markdown: over.instructions, updatedAt: null, updatedByName: null } : null
    },
    onInstructionsUnreadable: (error) => unreadable.push(error),
  }
  return { value, audits, sent, unreadable }
}

async function refusal(work: Promise<unknown>): Promise<NoteCleanupError> {
  try {
    await work
  } catch (error) {
    if (error instanceof NoteCleanupError) return error
    throw error
  }
  throw new Error('expected a refusal')
}

describe('settings', () => {
  it('reads defaults when there is no row or a bad one', () => {
    expect(readNoteCleanupSettings(null)).toEqual({ enabled: true, hourlyLimit: 300 })
    expect(readNoteCleanupSettings('not json')).toEqual({ enabled: true, hourlyLimit: 300 })
    expect(readNoteCleanupSettings('{"enabled":false,"hourlyLimit":0}')).toEqual({ enabled: false, hourlyLimit: 300 })
  })
})

describe('readNoteCleanupReply', () => {
  it('reads a reply in a code block and keeps mentions found in the note', () => {
    const read = readNoteCleanupReply('```json\n{"note":"Called ⟦1⟧ about Sam Example.","mentions":[{"text":"Sam Example","kind":"person"},{"text":"Nobody Here","kind":"client"},{"text":"⟦1⟧","kind":"client"},{"text":"sam example","kind":"lead"}]}\n```')
    expect(read).toEqual({ note: 'Called ⟦1⟧ about Sam Example.', mentions: [{ text: 'Sam Example', kind: 'person', hint: '', variants: [] }], tasks: [] })
  })

  it('reads an unknown kind as person, and refuses a reply without a note', () => {
    expect(readNoteCleanupReply('{"note":"Met Sam Example.","mentions":[{"text":"Sam Example","kind":"vip"}]}')?.mentions).toEqual([{ text: 'Sam Example', kind: 'person', hint: '', variants: [] }])
    expect(readNoteCleanupReply('{"mentions":[]}')).toBeNull()
    expect(readNoteCleanupReply('no json at all')).toBeNull()
  })
})

describe('readNoteCleanupReply: hints, variants and tasks (API patch 123)', () => {
  const sent = 'bob smith called about the funding for ⟦1⟧ by 12/15'
  const reply = (body: object) => JSON.stringify({ note: 'Bob Smith called about the funding for ⟦1⟧ by 12/15.', ...body })

  it('keeps a hint and up to three clean variants', () => {
    const read = readNoteCleanupReply(reply({ mentions: [{ text: 'Bob Smith', kind: 'person', hint: '  caller about   the funding ', variants: ['Robert Smith', 'bob smith', 'Robert Smith', 'Rob Smith', 'Bobby Smith', 'Robert Smyth'] }] }), sent)
    expect(read?.mentions).toEqual([{ text: 'Bob Smith', kind: 'person', hint: 'caller about the funding', variants: ['Robert Smith', 'Rob Smith', 'Bobby Smith'] }])
  })

  it('drops a variant or hint with a token, a made-up number or an address', () => {
    const read = readNoteCleanupReply(reply({ mentions: [{ text: 'Bob Smith', kind: 'person', hint: 'caller 555-0100', variants: ['⟦1⟧', 'Bob Smith 2', 'bob@example.com', 'Robert Smith'] }] }), sent)
    expect(read?.mentions[0]).toMatchObject({ hint: '', variants: ['Robert Smith'] })
  })

  it('keeps up to three tasks that pass the note\'s check, none repeated', () => {
    const tasks = [
      { what: 'Call Bob Smith back about the funding', who: '', when: '', why: 'Bob Smith called about the funding' },
      { what: 'call bob smith back about the funding', who: '', when: '', why: '' },
      { what: 'Send the funding papers to ⟦1⟧', who: 'Ann', when: 'by 12/15', why: '' },
      { what: 'Call ⟦2⟧', who: '', when: '', why: '' },
      { what: 'Meet on 12/20', who: '', when: '', why: '' },
      { what: '', who: '', when: '', why: '' },
      { what: 'Review the trust', who: '', when: '', why: '' },
      { what: 'One too many', who: '', when: '', why: '' },
    ]
    const read = readNoteCleanupReply(reply({ mentions: [], tasks }), sent)
    expect(read?.tasks.map((task) => task.what)).toEqual(['Call Bob Smith back about the funding', 'Send the funding papers to ⟦1⟧', 'Review the trust'])
    expect(read?.tasks[1]).toEqual({ what: 'Send the funding papers to ⟦1⟧', who: 'Ann', when: 'by 12/15', why: '' })
  })

  it('reads a reply without tasks or with a bad tasks field as no tasks', () => {
    expect(readNoteCleanupReply(reply({ mentions: [] }), sent)?.tasks).toEqual([])
    expect(readNoteCleanupReply(reply({ mentions: [], tasks: 'none' }), sent)?.tasks).toEqual([])
  })
})

describe('the two parts of the instructions (API patch 123)', () => {
  it('sends part 1 alone when the firm has no file', () => {
    expect(buildNoteCleanupMessages('note')[0]?.content).toBe(NOTE_CLEANUP_FRAME)
    expect(buildNoteCleanupMessages('note', '   ')[0]?.content).toBe(NOTE_CLEANUP_FRAME)
  })

  it("adds the firm's file after part 1, under the heading that keeps the shape", () => {
    const system = buildNoteCleanupMessages('note', 'A call about funding means a follow-up task.')[0]?.content ?? ''
    expect(system.startsWith(NOTE_CLEANUP_FRAME)).toBe(true)
    expect(system.indexOf(NOTE_CLEANUP_FIRM_HEADING)).toBeGreaterThan(NOTE_CLEANUP_FRAME.length - 1)
    expect(system.endsWith('A call about funding means a follow-up task.')).toBe(true)
  })

  it('part 1 asks for the tasks and the new mention fields', () => {
    expect(NOTE_CLEANUP_FRAME).toContain('"tasks":[{"what":"","who":"","when":"","why":""}]')
    expect(NOTE_CLEANUP_FRAME).toContain('"hint":"","variants":[]')
  })
})

describe('tidyNoteWithAi', () => {
  it('tidies a note, sends only the note and records counts only', async () => {
    const { value, audits, sent } = deps()
    const data = await tidyNoteWithAi(value, ACTOR, NOTE)
    expect(data.note).toBe(TIDY.note)
    expect(data.mentions).toEqual(TIDY.mentions)
    expect(data).toMatchObject({ model: { gptCode: 'ABC1234' }, totalTokens: 520, modelMs: 812 })
    expect(sent).toHaveLength(1)
    expect(sent[0]?.purpose).toBe('workstream-note-cleanup')
    expect(sent[0]?.messages.at(-1)?.content).toContain(NOTE)
    expect(sent[0]?.metadata).toEqual({ gptCode: 'ABC1234', characters: NOTE.length, marks: 1, firmInstructions: false })
    expect(data.firmInstructions).toBe(false)
    expect(data.tasks).toEqual([])
    expect(audits).toHaveLength(1)
    expect(audits[0]).toMatchObject({ resource: 'workstream', action: 'NOTE_CLEANUP' })
    expect(JSON.stringify(audits[0])).not.toContain('trust')
  })

  it("sends the firm's file when there is one, and goes on without it when the bucket fails", async () => {
    const withFile = deps({ instructions: 'Calls mean follow-ups.' })
    expect((await tidyNoteWithAi(withFile.value, ACTOR, NOTE)).firmInstructions).toBe(true)
    expect(withFile.sent[0]?.messages[0]?.content).toContain('Calls mean follow-ups.')
    expect(withFile.audits[0]?.newJson).toMatchObject({ firmInstructions: true })
    const failing = deps({ instructions: new Error('R2 down') })
    expect((await tidyNoteWithAi(failing.value, ACTOR, NOTE)).firmInstructions).toBe(false)
    expect(failing.unreadable).toHaveLength(1)
    expect(failing.sent[0]?.messages[0]?.content).toBe(NOTE_CLEANUP_FRAME)
  })

  it('answers the task suggestions that pass the check', async () => {
    const reply = JSON.stringify({ ...TIDY, tasks: [{ what: 'Get the draft from ⟦1⟧', who: '', when: 'by Friday', why: 'She will send the draft by Friday.' }, { what: 'Call ⟦4⟧', who: '', when: '', why: '' }] })
    const { value } = deps({ reply })
    expect((await tidyNoteWithAi(value, ACTOR, NOTE)).tasks).toEqual([{ what: 'Get the draft from ⟦1⟧', who: '', when: 'by Friday', why: 'She will send the draft by Friday.' }])
  })

  it('refuses when switched off (NOTE_CLEANUP_OFF)', async () => {
    const { value, sent } = deps({ settings: '{"enabled":false,"hourlyLimit":60}' })
    expect((await refusal(tidyNoteWithAi(value, ACTOR, NOTE))).code).toBe('NOTE_CLEANUP_OFF')
    expect(sent).toHaveLength(0)
  })

  it('refuses past the hourly limit (NOTE_CLEANUP_LIMIT)', async () => {
    const { value } = deps({ settings: '{"enabled":true,"hourlyLimit":5}', used: 5 })
    const error = await refusal(tidyNoteWithAi(value, ACTOR, NOTE))
    expect([error.code, error.status]).toEqual(['NOTE_CLEANUP_LIMIT', 429])
  })

  it('refuses a note with an uncovered Social Security number (NOTE_CLEANUP_NUMBER_NOT_COVERED)', async () => {
    expect(holdsUncoveredSsn('ssn 123-45-6789')).toBe(true)
    expect(holdsUncoveredSsn('call 972-555-0142')).toBe(false)
    const { value, sent } = deps()
    expect((await refusal(tidyNoteWithAi(value, ACTOR, `${NOTE} 123-45-6789`))).code).toBe('NOTE_CLEANUP_NUMBER_NOT_COVERED')
    expect(sent).toHaveLength(0)
  })

  it('refuses without a usable model (NOTE_CLEANUP_NO_MODEL)', async () => {
    const { value } = deps({ models: [{ ...MODEL, usable: false }] })
    expect((await refusal(tidyNoteWithAi(value, ACTOR, NOTE))).code).toBe('NOTE_CLEANUP_NO_MODEL')
  })

  it('refuses a reply it cannot read (NOTE_CLEANUP_REPLY_UNREADABLE)', async () => {
    const { value, audits } = deps({ reply: 'Sure! Here is your note.' })
    const error = await refusal(tidyNoteWithAi(value, ACTOR, NOTE))
    expect([error.code, error.status]).toEqual(['NOTE_CLEANUP_REPLY_UNREADABLE', 502])
    expect(audits).toHaveLength(1)
    // API patch 134: the row is marked failed, so the hourly limit leaves it out.
    expect(audits[0]!.newJson).toMatchObject({ failed: 'NOTE_CLEANUP_REPLY_UNREADABLE', outcome: 'success' })
  })

  it('says the output limit was reached when the GPT Worker found the reply cut off (API patch 134)', async () => {
    const { value } = deps({ reply: '{"note": "Called' })
    value.generate = async () => ({ text: '{"note": "Called', provider: 'gemini', model: 'test-model', latencyMs: 9, route: 'direct', gatewayId: null, usage: { inputTokens: 1, cachedTokens: 0, outputTokens: 1, totalTokens: 2 }, cost: { input: 0, cached: 0, output: 0, total: 0 }, outcome: 'cut_off', attempts: 2, finishReason: 'MAX_TOKENS', mismatches: [] })
    const reported: unknown[] = []
    value.reportRefusal = async (refusal) => {
      reported.push(refusal)
    }
    const error = await refusal(tidyNoteWithAi(value, ACTOR, NOTE))
    expect(error.message).toMatch(/output limit/)
    // The Worker already recorded the failure; only a reply it called a success is reported back.
    expect(reported).toHaveLength(0)
  })

  it('reports a refused reply back to the GPT Worker, with the reply and what was sent (API patch 134)', async () => {
    const reply = JSON.stringify({ note: 'Called her about the trust. She will send the draft by Friday.', mentions: [] })
    const { value, audits, sent } = deps({ reply })
    const reported: { code: string; replyText: string; messages: unknown[] }[] = []
    value.reportRefusal = async (refusal) => {
      reported.push(refusal)
    }
    expect((await refusal(tidyNoteWithAi(value, ACTOR, NOTE))).code).toBe('NOTE_CLEANUP_REPLY_REFUSED')
    expect(reported).toEqual([expect.objectContaining({ code: 'NOTE_CLEANUP_REPLY_REFUSED', replyText: reply, messages: sent[0]!.messages })])
    expect(audits[0]!.newJson).toMatchObject({ failed: 'NOTE_CLEANUP_REPLY_REFUSED' })
  })

  it('refuses a reply that lost a token or made up a number (NOTE_CLEANUP_REPLY_REFUSED)', async () => {
    const lost = deps({ reply: JSON.stringify({ note: 'Called her about the trust. She will send the draft by Friday.', mentions: [] }) })
    expect((await refusal(tidyNoteWithAi(lost.value, ACTOR, NOTE))).code).toBe('NOTE_CLEANUP_REPLY_REFUSED')
    const madeUp = deps({ reply: JSON.stringify({ note: 'Called ⟦1⟧ about the trust. She will send the draft by Friday at 3.', mentions: [] }) })
    const error = await refusal(tidyNoteWithAi(madeUp.value, ACTOR, NOTE))
    expect(error.reason).toMatch(/number/)
  })
})

describe('testNoteCleanup (API patch 134)', () => {
  const testDeps = (reply: string) => {
    const { value, sent } = deps({ reply })
    const audits: AuditEntry[] = []
    return { sent, audits, value: { listModels: value.listModels, connectionByCode: value.connectionByCode, generate: value.generate, audit: async (entry: AuditEntry) => void audits.push(entry), clock: () => 1000 } }
  }

  it('sends the sample with the built-in instructions only, no retry, and answers the reply read and checked', async () => {
    const { value, sent, audits } = testDeps(JSON.stringify(TIDY))
    const data = await testNoteCleanup(value, ACTOR, { text: NOTE })
    expect(sent[0]).toMatchObject({ retry: false, moduleName: 'krhomebase/firm-settings/note-cleanup-test' })
    expect(sent[0]!.messages).toEqual(buildNoteCleanupMessages(NOTE))
    expect(data).toMatchObject({ result: { note: TIDY.note }, problem: null, outcome: 'success', model: { gptCode: 'ABC1234' } })
    expect(audits[0]).toMatchObject({ resource: 'firm_details', action: 'NOTE_CLEANUP_TEST', targetId: 'ABC1234' })
  })

  it('answers an unreadable or refused reply instead of refusing, and refuses an unknown model', async () => {
    expect(await testNoteCleanup(testDeps('Sure!').value, ACTOR, { text: NOTE })).toMatchObject({ result: null, replyText: 'Sure!' })
    const lost = await testNoteCleanup(testDeps(JSON.stringify({ note: 'Called her about the trust.', mentions: [] })).value, ACTOR, { text: NOTE })
    expect(lost.problem).toBeTruthy()
    expect((await refusal(testNoteCleanup(testDeps('x').value, ACTOR, { gptCode: 'ZZZ9999', text: NOTE }))).code).toBe('NOTE_CLEANUP_NO_MODEL')
  })
})
