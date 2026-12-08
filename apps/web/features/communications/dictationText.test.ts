// file: apps/web/features/communications/dictationText.test.ts
/** The free cleanup of dictated words (voice notes stage V1, web patch 683; `dictationText.ts`). */

import { describe, expect, it } from 'vitest'
import { cleanDictation, endsSentence, spokenPunctuation, withoutDoubledWords, withoutFillers } from './dictationText'

describe('dictated words (web patch 683)', () => {
  it('turns spoken punctuation into marks', () => {
    expect(spokenPunctuation('called the bank comma left a message period')).toBe('called the bank, left a message.')
    expect(spokenPunctuation('is the deed signed question mark')).toBe('is the deed signed?')
    expect(spokenPunctuation('first line new line second line')).toBe('first line\nsecond line')
    expect(spokenPunctuation('done period new paragraph next')).toBe('done.\n\nnext')
  })

  it('keeps "period" and "colon" as words inside a phrase', () => {
    expect(spokenPunctuation('the trial period ended today')).toBe('the trial period ended today')
    expect(spokenPunctuation('a colon screening')).toBe('a colon screening')
  })

  it('removes fillers and "you know" at either end', () => {
    expect(withoutFillers('um I called uh the client')).toBe(' I called the client')
    expect(withoutFillers('I called, um, the bank')).toBe('I called the bank')
    expect(withoutFillers('you know the deed is late')).toBe('the deed is late')
    expect(withoutFillers('the deed is late you know')).toBe('the deed is late')
    expect(withoutFillers('did you know the deed is late')).toBe('did you know the deed is late')
    expect(withoutFillers('the umbrella policy')).toBe('the umbrella policy')
  })

  it('keeps a doubled word once, except "had had", "that that" and numbers', () => {
    expect(withoutDoubledWords('sent the the will')).toBe('sent the will')
    expect(withoutDoubledWords('she had had enough')).toBe('she had had enough')
    expect(withoutDoubledWords('he said that that was fine')).toBe('he said that that was fine')
    expect(withoutDoubledWords('call 5 5 5')).toBe('call 5 5 5')
  })

  it('knows when the note before ends a sentence', () => {
    expect(endsSentence('')).toBe(true)
    expect(endsSentence('Called the bank. ')).toBe(true)
    expect(endsSentence('Called the bank')).toBe(false)
    expect(endsSentence('First line\n')).toBe(true)
  })

  it('cleans a phrase for the note: capital, space and "I"', () => {
    expect(cleanDictation('um i called the client period', '')).toBe('I called the client.')
    expect(cleanDictation('left a message', 'Called the bank.')).toBe(' Left a message')
    expect(cleanDictation('and the bank', 'Called John')).toBe(' and the bank')
    expect(cleanDictation('comma then the bank', 'Called John')).toBe(', then the bank')
    expect(cleanDictation('uh um', 'Called John')).toBe('')
    expect(cleanDictation('done period next step is the deed', '')).toBe('Done period next step is the deed')
    expect(cleanDictation('done period new line next', '')).toBe('Done.\nNext')
  })
})
