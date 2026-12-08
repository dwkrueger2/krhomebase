// file: apps/api/src/features/note-cleanup/noteCleanup.test.ts
/**
 * Tidy with AI (API patch 122): the settings, the reply reader and each step and refusal of `tidyNoteWithAi`, with
 * stand-in queries and a stand-in model. Made-up words only.
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/note-cleanup/noteCleanup.test.ts
 */

import type { GptModelChoice, GptModelConnection } from '@krhomebase/contracts'
import { describe, expect, it } from 'vitest'
import type { GptGenerateRequest, GptGenerateResult } from '../../platform/gptGenerate.ts'
import type { AuditEntry } from '../../platform/queries.ts'
import type { NoteCleanupQueries } from './queries.ts'
import { holdsUncoveredSsn, NoteCleanupError, readNoteCleanupReply, readNoteCleanupSettings, tidyNoteWithAi, type NoteCleanupDeps } from './rules.ts'

const NOTE = 'um so I called ⟦1⟧ about the the trust and uh she said she would send the draft by Friday'
const TIDY = { note: 'Called ⟦1⟧ about the trust. She will send the draft by Friday.', mentions: [{ text: 'the trust', kind: 'matter' }] }
const ACTOR = { userId: 'user-test-1', email: 'test.person@example.com', role: 'staff', requestId: 'req-test-1' }

const MODEL: GptModelChoice = { gptCode: 'ABC1234', name: 'Gemini · test-model', connection: 'gemini', model: 'test-model', isDefault: true, ready: true, usable: true }
const CONNECTION: GptModelConnection = {
  id: 'conn-1', krGptConnectionId: 'krgpt-1', connection: 'gemini', provider: 'Gemini', model: 'test-model', credentialName: 'api-key',
  config1: null, config2: null, config3: null, state: 'configured', enabled: true, gptCode: 'ABC1234', isDefault: true,
} as GptModelConnection

function deps(over: { settings?: string | null; used?: number; reply?: string; models?: GptModelChoice[] } = {}) {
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
  const result = (text: string): GptGenerateResult => ({ text, provider: 'gemini', model: 'test-model', latencyMs: 812.4, route: 'direct', gatewayId: null, usage: { inputTokens: 400, cachedTokens: 0, outputTokens: 120, totalTokens: 520 }, cost: { input: 0.0003, cached: 0, output: 0.0004, total: 0.0007 } })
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
  }
  return { value, audits, sent }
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
    expect(readNoteCleanupSettings(null)).toEqual({ enabled: true, hourlyLimit: 60 })
    expect(readNoteCleanupSettings('not json')).toEqual({ enabled: true, hourlyLimit: 60 })
    expect(readNoteCleanupSettings('{"enabled":false,"hourlyLimit":0}')).toEqual({ enabled: false, hourlyLimit: 60 })
  })
})

describe('readNoteCleanupReply', () => {
  it('reads a reply in a code block and keeps mentions found in the note', () => {
    const read = readNoteCleanupReply('```json\n{"note":"Called ⟦1⟧ about Sam Example.","mentions":[{"text":"Sam Example","kind":"person"},{"text":"Nobody Here","kind":"client"},{"text":"⟦1⟧","kind":"client"},{"text":"sam example","kind":"lead"}]}\n```')
    expect(read).toEqual({ note: 'Called ⟦1⟧ about Sam Example.', mentions: [{ text: 'Sam Example', kind: 'person' }] })
  })

  it('reads an unknown kind as person, and refuses a reply without a note', () => {
    expect(readNoteCleanupReply('{"note":"Met Sam Example.","mentions":[{"text":"Sam Example","kind":"vip"}]}')?.mentions).toEqual([{ text: 'Sam Example', kind: 'person' }])
    expect(readNoteCleanupReply('{"mentions":[]}')).toBeNull()
    expect(readNoteCleanupReply('no json at all')).toBeNull()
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
    expect(sent[0]?.metadata).toEqual({ gptCode: 'ABC1234', characters: NOTE.length, marks: 1 })
    expect(audits).toHaveLength(1)
    expect(audits[0]).toMatchObject({ resource: 'workstream', action: 'NOTE_CLEANUP' })
    expect(JSON.stringify(audits[0])).not.toContain('trust')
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
  })

  it('refuses a reply that lost a token or made up a number (NOTE_CLEANUP_REPLY_REFUSED)', async () => {
    const lost = deps({ reply: JSON.stringify({ note: 'Called her about the trust. She will send the draft by Friday.', mentions: [] }) })
    expect((await refusal(tidyNoteWithAi(lost.value, ACTOR, NOTE))).code).toBe('NOTE_CLEANUP_REPLY_REFUSED')
    const madeUp = deps({ reply: JSON.stringify({ note: 'Called ⟦1⟧ about the trust. She will send the draft by Friday at 3.', mentions: [] }) })
    const error = await refusal(tidyNoteWithAi(madeUp.value, ACTOR, NOTE))
    expect(error.reason).toMatch(/number/)
  })
})
