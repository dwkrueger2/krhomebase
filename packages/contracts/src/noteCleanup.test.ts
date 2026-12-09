// file: packages/contracts/src/noteCleanup.test.ts
/**
 * Tidy with AI's check of an answer against the note (`noteCleanupProblem`, API patch 122). Made-up words only.
 *
 * Run: pnpm --dir packages/contracts exec vitest run src/noteCleanup.test.ts
 */

import { describe, expect, it } from 'vitest'
import { noteCleanupProblem, noteCleanupTaskProblem, noteCleanupToken, noteCleanupTokens, noteCleanupWordCount } from './noteCleanup.ts'

const NOTE = `um so I called ${noteCleanupToken(1)} about the the trust and uh she said she'd send the draft by 12 on Friday see ${noteCleanupToken(2)}`
const TIDY = `Called ${noteCleanupToken(1)} about the trust. She will send the draft by 12 on Friday; see ${noteCleanupToken(2)}.`

describe('tokens', () => {
  it('finds the numbers in order', () => {
    expect(noteCleanupTokens(NOTE)).toEqual([1, 2])
  })

  it('counts a token as one word', () => {
    expect(noteCleanupWordCount(`Called ${noteCleanupToken(1)} today`)).toBe(3)
  })
})

describe('noteCleanupProblem', () => {
  it('takes a tidied note with every token once', () => {
    expect(noteCleanupProblem(NOTE, TIDY)).toBeNull()
  })

  it('refuses an empty answer', () => {
    expect(noteCleanupProblem(NOTE, '  ')).toMatch(/empty/)
  })

  it('refuses a lost, repeated or added token', () => {
    expect(noteCleanupProblem(NOTE, TIDY.replace(noteCleanupToken(2), 'the file'))).toMatch(/tag or link/)
    expect(noteCleanupProblem(NOTE, `${TIDY} ${noteCleanupToken(1)}`)).toMatch(/tag or link/)
    expect(noteCleanupProblem(NOTE, `${TIDY} ${noteCleanupToken(3)}`)).toMatch(/tag or link/)
  })

  it('refuses a number the note did not have', () => {
    expect(noteCleanupProblem(NOTE, TIDY.replace('by 12', 'by 12:30'))).toMatch(/number/)
  })

  it('refuses an address the note did not have', () => {
    expect(noteCleanupProblem(NOTE, `${TIDY} Write to someone@example.com.`)).toMatch(/address/)
  })

  it('keeps an address the note had', () => {
    const note = 'um email her at sam@example.com about the the draft and the trust tomorrow'
    expect(noteCleanupProblem(note, 'Email her at sam@example.com about the draft and the trust tomorrow.')).toBeNull()
  })

  it('refuses an answer far shorter or longer than the note', () => {
    expect(noteCleanupProblem(NOTE, `${noteCleanupToken(1)} ${noteCleanupToken(2)}`)).toMatch(/shorter or longer/)
    expect(noteCleanupProblem(NOTE, `${TIDY} ${'more words '.repeat(20)}`)).toMatch(/shorter or longer/)
  })
})

describe('noteCleanupTaskProblem (V3b, API patch 123)', () => {
  const task = (what: string, when = '', who = '', why = '') => ({ what, when, who, why })

  it("takes a task that uses the note's own tokens and numbers", () => {
    expect(noteCleanupTaskProblem(NOTE, task(`Get the draft from ${noteCleanupToken(1)}`, 'by 12 on Friday'))).toBeNull()
    expect(noteCleanupTaskProblem(NOTE, task('Call back about the trust'))).toBeNull()
  })

  it('refuses a token the note does not have', () => {
    expect(noteCleanupTaskProblem(NOTE, task(`Call ${noteCleanupToken(3)}`))).toMatch(/tag/)
  })

  it('refuses a made-up number or address, in any field', () => {
    expect(noteCleanupTaskProblem(NOTE, task('Send the draft', 'by 12/15'))).toMatch(/number/)
    expect(noteCleanupTaskProblem(NOTE, task('Email the draft', '', '', 'write to ann@example.com'))).toMatch(/address/)
  })
})
