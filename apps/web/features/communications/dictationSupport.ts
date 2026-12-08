// file: apps/web/features/communications/dictationSupport.ts
/**
 * Whether this browser can keep speech on the computer (voice notes stage V1, web patch 683; the requester, Dec 7, 2026:
 * no audio to the browser makers' servers). Small on purpose: `DictationButton` reads it when drawn, to grey the
 * microphone, while the session itself (`dictationSession.client.ts`) is downloaded only on the first press.
 */

/** The parts of the browser's recognizer class the support check reads. */
export interface SpeechRecognizerClassShape {
  prototype: object
  available?: unknown
}

/** The browser's recognizer class (`SpeechRecognition`, or Chrome's `webkitSpeechRecognition`), if it has one. */
export function recognizerClassOf<T extends SpeechRecognizerClassShape>(win: Window): T | null {
  const scope = win as unknown as { SpeechRecognition?: T; webkitSpeechRecognition?: T }
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null
}

/**
 * True when the browser can promise recognition on this computer: its recognizer has `processLocally` and
 * `available`. Without them (Safari, older Chrome, Firefox has no recognizer) dictation is never offered, because the
 * audio could leave the computer. Cheap: touches neither the microphone nor the language.
 */
export function canDictateOnDevice(win: Window): boolean {
  const Recognizer = recognizerClassOf(win)
  return Boolean(Recognizer && typeof Recognizer.available === 'function' && 'processLocally' in Recognizer.prototype)
}

/** The sentence shown when this browser cannot keep speech on the computer. */
export const NO_ON_DEVICE_SPEECH = 'Dictation needs speech recognition that runs on this computer. This browser does not offer it, so nothing was sent anywhere.'
