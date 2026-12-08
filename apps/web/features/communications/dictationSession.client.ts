// file: apps/web/features/communications/dictationSession.client.ts
/**
 * One dictation session: the browser's speech recognition, **on this computer only** (voice notes stage V1, web patch
 * 683; `docs/20_Voice_Notes_Plan.md`). Loaded only when a microphone button is first pressed (`DictationButton`).
 *
 * The requester's decision (Dec 7, 2026): "I don't want to send things to the Browser servers. That needs to be avoided
 * for privacy reasons and our commitment to privacy." Chrome and Edge send the audio to Google's or Microsoft's servers
 * unless the page asks for on-device recognition, so this file:
 *  1. refuses a browser whose recognizer has no `processLocally` or no `SpeechRecognition.available` (it could not
 *     promise to keep the audio here; Safari and older Chrome), before the microphone is touched;
 *  2. asks `available({ langs, processLocally: true })`; "downloadable" asks the browser to download the language
 *     (`install`, which needs the press that started this); "downloading" and "unavailable" refuse;
 *  3. sets `processLocally = true` and reads it back before `start()`; a recognizer that does not keep it is never
 *     started;
 *  4. stops for good on `service-not-allowed` or `language-not-supported` (the on-device language went missing), and
 *     never tries a server instead.
 * Words are never logged; the log lines carry only what happened.
 *
 * The recognizer ends by itself after a pause; while the person has not stopped it, it is started again (at most three
 * quick ends in a row, so a broken microphone does not loop).
 */

import { L } from '@/lib/KRUtilities'
import { canDictateOnDevice, NO_ON_DEVICE_SPEECH, recognizerClassOf } from './dictationSupport'

/** The language dictated in. */
export const DICTATION_LANGUAGE = 'en-US'

/** The parts of the browser's recognizer this file uses (the Web Speech API, which TypeScript's DOM types lack). */
interface RecognitionResultList {
  readonly length: number
  [index: number]: { readonly isFinal: boolean; readonly length: number; [index: number]: { readonly transcript: string } }
}
interface RecognitionEvent {
  readonly resultIndex: number
  readonly results: RecognitionResultList
}
interface RecognitionErrorEvent {
  readonly error: string
}
export interface SpeechRecognizer {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  processLocally?: boolean
  onresult: ((event: RecognitionEvent) => void) | null
  onerror: ((event: RecognitionErrorEvent) => void) | null
  onend: (() => void) | null
  /** Speech began (before the first words are known); not in every browser. */
  onspeechstart?: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}
type Availability = 'available' | 'downloadable' | 'downloading' | 'unavailable'
interface AvailabilityOptions {
  langs: string[]
  processLocally: boolean
}
export interface SpeechRecognizerClass {
  new (): SpeechRecognizer
  prototype: object
  available?: (options: AvailabilityOptions) => Promise<Availability>
  install?: (options: AvailabilityOptions) => Promise<boolean>
}

/** The sentence for each error the recognizer can report; `null` means "keep listening". */
const ERROR_SENTENCES: Record<string, string | null> = {
  'no-speech': null,
  aborted: null,
  'audio-capture': 'No microphone was found. Check that one is connected and chosen in Windows.',
  'not-allowed': 'The microphone is blocked for KR Homebase. Allow it in the browser (the icon at the left of the address bar), then press the microphone again.',
  'service-not-allowed': NO_ON_DEVICE_SPEECH,
  'language-not-supported': 'English speech recognition is not installed on this computer, so dictation stopped. Nothing was sent anywhere.',
  'phrases-not-supported': null,
  network: 'Dictation stopped (the browser reported a network problem).',
}

/** What a session tells the button. */
export interface DictationCallbacks {
  /** Words heard so far that are not final yet (shown, not inserted). */
  onInterim: (words: string) => void
  /** A finished phrase, to clean and insert. */
  onFinal: (words: string) => void
  /** Listening started (after any download). */
  onListening: () => void
  /** The session is over; `problem` says why when it was not the person's own stop. */
  onStopped: (problem: string | null) => void
  /** The language is being downloaded to this computer. */
  onDownloading?: () => void
  /** A voice was heard just now (speech began, or words came in): the microphone's voice bar moves (web patch 684). */
  onVoice?: () => void
}

/** A running session. */
export interface DictationSession {
  stop: () => void
}

/** How quick an end counts as a failure to listen, and how many in a row stop the session. */
const QUICK_END_MS = 1500
const QUICK_ENDS_ALLOWED = 3

/**
 * Starts a session (the file comment's steps). Call it from the press of the microphone button, so a download may be
 * asked for.
 *
 * @returns The session, or null when it was refused (`onStopped` has been called with the reason).
 */
export async function startDictation(win: Window, callbacks: DictationCallbacks): Promise<DictationSession | null> {
  const Recognizer = recognizerClassOf<SpeechRecognizerClass>(win)
  if (!Recognizer || !canDictateOnDevice(win) || !Recognizer.available) {
    L('[DICTATION:122] refused: no on-device recognizer')
    callbacks.onStopped(NO_ON_DEVICE_SPEECH)
    return null
  }
  const options: AvailabilityOptions = { langs: [DICTATION_LANGUAGE], processLocally: true }
  let availability: Availability
  try {
    availability = await Recognizer.available(options)
  } catch {
    availability = 'unavailable'
  }
  if (availability === 'downloadable') {
    callbacks.onDownloading?.()
    let installed = false
    try {
      installed = Boolean(await Recognizer.install?.(options))
    } catch {
      installed = false
    }
    L(`[DICTATION:139] language download ${installed ? 'done' : 'refused'}`)
    if (!installed) {
      callbacks.onStopped('English speech recognition could not be downloaded to this computer, so dictation is off. Nothing was sent anywhere.')
      return null
    }
  } else if (availability === 'downloading') {
    callbacks.onStopped('English speech recognition is still downloading to this computer. Try again in a minute.')
    return null
  } else if (availability !== 'available') {
    L('[DICTATION:148] refused: on-device language unavailable')
    callbacks.onStopped(NO_ON_DEVICE_SPEECH)
    return null
  }

  const recognizer = new Recognizer()
  recognizer.lang = DICTATION_LANGUAGE
  recognizer.continuous = true
  recognizer.interimResults = true
  recognizer.maxAlternatives = 1
  recognizer.processLocally = true
  // Step 3: a recognizer that does not keep the setting would send the audio away.
  if (recognizer.processLocally !== true) {
    L('[DICTATION:161] refused: processLocally not kept')
    callbacks.onStopped(NO_ON_DEVICE_SPEECH)
    return null
  }

  let wanted = true
  let quickEnds = 0
  let startedAt = 0
  let problem: string | null = null

  function begin(): boolean {
    startedAt = Date.now()
    try {
      recognizer.start()
      return true
    } catch {
      return false
    }
  }

  function finish(reason: string | null): void {
    if (!wanted) return
    wanted = false
    problem = reason
    try {
      recognizer.abort()
    } catch {
      // Already ended.
    }
    callbacks.onInterim('')
    callbacks.onStopped(problem)
  }

  recognizer.onresult = (event) => {
    let interim = ''
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const result = event.results[index]
      const words = result?.[0]?.transcript ?? ''
      if (!result || !words) continue
      if (result.isFinal) callbacks.onFinal(words)
      else interim += words
    }
    quickEnds = 0
    callbacks.onVoice?.()
    callbacks.onInterim(interim)
  }
  recognizer.onspeechstart = () => callbacks.onVoice?.()
  recognizer.onerror = (event) => {
    const sentence = event.error in ERROR_SENTENCES ? ERROR_SENTENCES[event.error] : `Dictation stopped (${event.error}).`
    L(`[DICTATION:207] error ${event.error}`)
    if (sentence) finish(sentence)
  }
  recognizer.onend = () => {
    if (!wanted) return
    // Ended by itself after a pause: listen again, unless it keeps ending at once.
    quickEnds = Date.now() - startedAt < QUICK_END_MS ? quickEnds + 1 : 0
    if (quickEnds >= QUICK_ENDS_ALLOWED || !begin()) finish('Dictation stopped: the microphone kept closing. Press it again to try once more.')
  }

  if (!begin()) {
    callbacks.onStopped('Dictation could not start. Press the microphone again.')
    return null
  }
  L('[DICTATION:221] listening (on this computer)')
  callbacks.onListening()
  return {
    stop: () => {
      if (!wanted) return
      wanted = false
      try {
        // `stop` hands over the last words heard before it ends.
        recognizer.stop()
      } catch {
        // Already ended.
      }
      callbacks.onInterim('')
      callbacks.onStopped(null)
    },
  }
}
