// file: apps/web/features/communications/dictationSession.test.ts
/**
 * Dictation on this computer only (voice notes stage V1, web patch 683; the requester, Dec 7, 2026: no audio to the
 * browser makers' servers). A stand-in recognizer checks that a session never starts without `processLocally`, and that
 * phrases, stops and errors reach the button.
 */

import { describe, expect, it, vi } from 'vitest'
import { startDictation, type DictationCallbacks } from './dictationSession.client'
import { canDictateOnDevice, NO_ON_DEVICE_SPEECH } from './dictationSupport'

/** A stand-in for the browser's recognizer class; `local` false leaves `processLocally` off its prototype. */
function fakeWindow(availability: string, { local = true, install = true, keeps = true } = {}) {
  const made: FakeRecognizer[] = []
  class FakeRecognizer {
    lang = ''
    continuous = false
    interimResults = false
    maxAlternatives = 0
    onresult: ((event: unknown) => void) | null = null
    onerror: ((event: { error: string }) => void) | null = null
    onend: (() => void) | null = null
    startedLocally: boolean | undefined
    start = vi.fn(() => {
      this.startedLocally = this.processLocally
    })
    stop = vi.fn()
    abort = vi.fn()
    private local = false
    constructor() {
      made.push(this)
    }
    get processLocally(): boolean | undefined {
      return this.local
    }
    set processLocally(value: boolean | undefined) {
      // A recognizer that does not keep the setting (step 3 of the session's file comment).
      if (keeps) this.local = Boolean(value)
    }
    static available = vi.fn(async () => availability)
    static install = vi.fn(async () => install)
  }
  if (!local) Object.defineProperty(FakeRecognizer.prototype, 'processLocally', { value: undefined })
  const Recognizer = local ? FakeRecognizer : Object.assign(function Plain() {}, { prototype: {}, available: FakeRecognizer.available })
  return { win: { SpeechRecognition: Recognizer } as unknown as Window, made, Recognizer: FakeRecognizer }
}

function callbacks(): DictationCallbacks & { stopped: Array<string | null>; finals: string[]; interims: string[]; voices: number[] } {
  const voices: number[] = []
  const stopped: Array<string | null> = []
  const finals: string[] = []
  const interims: string[] = []
  return {
    stopped,
    finals,
    interims,
    voices,
    onVoice: () => voices.push(Date.now()),
    onInterim: (words) => interims.push(words),
    onFinal: (words) => finals.push(words),
    onListening: () => undefined,
    onStopped: (reason) => stopped.push(reason),
  }
}

describe('dictation on this computer only (web patch 683)', () => {
  it('is not offered without a recognizer that can stay on the computer', () => {
    expect(canDictateOnDevice({} as Window)).toBe(false)
    expect(canDictateOnDevice(fakeWindow('available', { local: false }).win)).toBe(false)
    expect(canDictateOnDevice(fakeWindow('available').win)).toBe(true)
  })

  it('never starts a recognizer without processLocally', async () => {
    const { win, made } = fakeWindow('available', { local: false })
    const heard = callbacks()
    expect(await startDictation(win, heard)).toBeNull()
    expect(made).toHaveLength(0)
    expect(heard.stopped).toEqual([NO_ON_DEVICE_SPEECH])
  })

  it('never starts when the recognizer does not keep processLocally', async () => {
    const { win, made } = fakeWindow('available', { keeps: false })
    const heard = callbacks()
    expect(await startDictation(win, heard)).toBeNull()
    expect(made[0]?.start).not.toHaveBeenCalled()
  })

  it('refuses when the on-device language is unavailable or still downloading', async () => {
    for (const availability of ['unavailable', 'downloading']) {
      const { win, made, Recognizer } = fakeWindow(availability)
      const heard = callbacks()
      expect(await startDictation(win, heard)).toBeNull()
      expect(made).toHaveLength(0)
      expect(Recognizer.available).toHaveBeenCalledWith({ langs: ['en-US'], processLocally: true })
      expect(heard.stopped[0]).toBeTruthy()
    }
  })

  it('downloads the language first when it can, and refuses when the download is refused', async () => {
    const ok = fakeWindow('downloadable')
    expect(await startDictation(ok.win, callbacks())).not.toBeNull()
    expect(ok.Recognizer.install).toHaveBeenCalled()
    expect(ok.made[0]?.startedLocally).toBe(true)
    const refused = fakeWindow('downloadable', { install: false })
    expect(await startDictation(refused.win, callbacks())).toBeNull()
    expect(refused.made).toHaveLength(0)
  })

  it('starts on the computer, hands over phrases, and stops', async () => {
    const { win, made } = fakeWindow('available')
    const heard = callbacks()
    const session = await startDictation(win, heard)
    const recognizer = made[0]!
    expect(recognizer.startedLocally).toBe(true)
    expect(recognizer.continuous).toBe(true)
    recognizer.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: 'called the bank' }], { isFinal: true }), Object.assign([{ transcript: 'and left' }], { isFinal: false })] })
    expect(heard.finals).toEqual(['called the bank'])
    expect(heard.interims.at(-1)).toBe('and left')
    // The microphone's voice bar hears of each delivery of words.
    expect(heard.voices).toHaveLength(1)
    session?.stop()
    expect(recognizer.stop).toHaveBeenCalled()
    expect(heard.stopped).toEqual([null])
  })

  it('stops for good when the on-device service goes away, and listens on after silence', async () => {
    const { win, made } = fakeWindow('available')
    const heard = callbacks()
    await startDictation(win, heard)
    const recognizer = made[0]!
    recognizer.onerror?.({ error: 'no-speech' })
    expect(heard.stopped).toEqual([])
    recognizer.onerror?.({ error: 'service-not-allowed' })
    expect(heard.stopped).toEqual([NO_ON_DEVICE_SPEECH])
    expect(recognizer.abort).toHaveBeenCalled()
  })
})
