// file: apps/web/features/gpt/gptOutcomeView.test.ts
/**
 * Tests for the GPT Performance Reports display rules (web patch 700): the outcome colors, and the kept reply laid out
 * one line at a time with each mismatch on its own line.
 * Run: `pnpm --dir apps/web exec vitest run features/gpt/gptOutcomeView.test.ts`.
 */

import type { GptSchemaMismatch } from '@krhomebase/contracts'
import { describe, expect, it } from 'vitest'
import { missingMismatches, mismatchWords, outcomeTone, percentOf, readReplyJson, replyLines } from '@/features/gpt/gptOutcomeView'

const typeMismatch: GptSchemaMismatch = { path: '$.mentions[0].kind', problem: 'enum', expected: '"person", "matter"', found: '"dog"', fatal: false }
const missingNote: GptSchemaMismatch = { path: '$.note', problem: 'missing', expected: 'string', found: 'nothing', fatal: true }
const wrongTasks: GptSchemaMismatch = { path: '$.tasks', problem: 'type', expected: 'array', found: 'string "none"', fatal: true }

describe('outcome colors and shares', () => {
  it('colors answered good, cut off, no text and not JSON as warnings, and the rest as failures', () => {
    expect(outcomeTone('success')).toBe('good')
    for (const outcome of ['cut_off', 'empty', 'not_json'] as const) expect(outcomeTone(outcome)).toBe('warn')
    for (const outcome of ['schema_mismatch', 'refused', 'provider_error', 'timeout'] as const) expect(outcomeTone(outcome)).toBe('bad')
  })

  it('gives a whole percent, or a dash for nothing', () => {
    expect(percentOf(1, 3)).toBe('33%')
    expect(percentOf(0, 0)).toBe('—')
  })
})

describe('replyLines', () => {
  it('reads a reply as the GPT Worker does: plain, in a ``` block, or between the braces', () => {
    expect(readReplyJson('{"note":"a"}')).toEqual({ ok: true, value: { note: 'a' } })
    expect(readReplyJson('```json\n{"note":"a"}\n```')).toEqual({ ok: true, value: { note: 'a' } })
    expect(readReplyJson('Here it is: {"note":"a"} thanks')).toEqual({ ok: true, value: { note: 'a' } })
    expect(readReplyJson('{"note":"a"')).toEqual({ ok: false })
  })

  it('prints JSON again and puts each mismatch on the line of its path, fatal before warnings', () => {
    const view = replyLines('{"mentions":[{"text":"Ann","kind":"dog"}],"tasks":"none"}', [typeMismatch, wrongTasks, missingNote], 'schema_mismatch')
    expect(view.json).toBe(true)
    expect(view.lines.map((line) => line.text)).toEqual(['{', '  "mentions": [', '    {', '      "text": "Ann",', '      "kind": "dog"', '    }', '  ],', '  "tasks": "none"', '}'])
    expect(view.lines.find((line) => line.path === '$.mentions[0].kind')?.marks).toEqual([typeMismatch])
    expect(view.lines.find((line) => line.path === '$.tasks')?.marks).toEqual([wrongTasks])
    // A missing field has no line of its own: it is listed apart.
    expect(view.lines.some((line) => line.marks.includes(missingNote))).toBe(false)
    expect(missingMismatches([typeMismatch, missingNote])).toEqual([missingNote])
  })

  it('shows a reply that does not read as written, and marks a cut-off reply', () => {
    const view = replyLines('{"note": "Called Ann about the', [], 'cut_off')
    expect(view.json).toBe(false)
    expect(view.cutOff).toBe(true)
    expect(view.lines.map((line) => line.text)).toEqual(['{"note": "Called Ann about the'])
  })

  it('says a mismatch in words', () => {
    expect(mismatchWords(missingNote)).toBe('$.note: missing (expected string; found nothing)')
  })
})
