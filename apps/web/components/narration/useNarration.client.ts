'use client'
// file: apps/web/components/narration/useNarration.client.ts
/**
 * Reads a walkthrough aloud and says which step is being read (web patch 702; the requester, Dec 11, 2026), so the
 * screen can light that step up as the reading reaches it.
 *
 * Two kinds of voice, both in the player's Voice list (the requester: "I like the OpenAI voices way better"):
 * - **The recorded voice**, first and chosen unless the person chose another: the guide's MP3 for its current version
 *   (`GET /v1/narrations/{id}`, made by `pnpm narrations:record`). It is loaded as a blob on the first Listen, so a
 *   jump to a step can seek without the server; the step follows the recording's own start seconds (`stepAtTime`).
 *   A guide whose words changed since it was recorded has no recording, and the list offers only browser voices.
 * - **The browser's own voices** (English, the most natural first), read a sentence at a time (one long utterance can
 *   stop part way in Chrome), so a pause, a new speed, a new voice or a jump starts again at the sentence it was on.
 *   An online voice (Edge's Natural voices, Google's) sends these help words to the browser's maker to be spoken.
 *
 * Shared by every screen that reads a guide aloud (AI keys; the billing Help tab's guides; a help tour with a spoken
 * script, web patch 721, which may leave steps out with `skipped`), moved here from
 * `features/ai-connector` in the same patch. The choice is kept in this browser (`localStorage` `kr.helpNarration.voice`). A recording that fails to load or play
 * falls back to the best browser voice. Only the walkthrough's own fixed words are read; nothing typed is spoken.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { NarrationId, NarrationRecording, NarrationStep } from '@krhomebase/contracts'
import { narrationSeconds, pickVoice, rankVoices, sentencesOf, stepAtTime, voiceLabel, type NarrationSpeed } from '@/components/narration/narrationText'
import { fetchNarration, fetchNarrationAudio } from '@/lib/narrations.client'
import { L } from '@/lib/KRUtilities'

const SKIP_NOTHING: ReadonlySet<number> = new Set()

const VOICE_STORAGE_KEY = 'kr.helpNarration.voice'

/** The Voice list's name for the recorded voice (no browser voice has it). */
export const RECORDED_VOICE = 'kr-recorded'

/** One voice the picker offers. */
export interface NarrationVoice {
  name: string
  label: string
}

export interface Narration {
  /** False when there is neither a recording nor a browser voice. */
  supported: boolean
  /** True while the recorded voice is the one in use. */
  recorded: boolean
  /** True while the recording is being loaded. */
  loading: boolean
  playing: boolean
  /** The step being read, or null while nothing has started (or the reading ended). */
  step: number | null
  speed: NarrationSpeed
  /** Seconds read so far and the whole length (exact for the recording, estimated for a browser voice). */
  elapsed: number
  total: number
  voices: NarrationVoice[]
  /** The voice in use, or null before any is known. */
  voiceName: string | null
  toggle: () => void
  /** Stops the reading where it is (a second guide on the same screen stops this one before it starts). */
  pause: () => void
  restart: () => void
  jumpTo: (step: number) => void
  setSpeed: (speed: NarrationSpeed) => void
  setVoice: (name: string) => void
}

function storedVoice(): string | null {
  try {
    return window.localStorage.getItem(VOICE_STORAGE_KEY)
  } catch {
    return null
  }
}

/** The recorded voice's line in the list: "KR Homebase voice: Coral (AI)". */
function recordedLabel(recording: NarrationRecording): string {
  return `KR Homebase voice: ${recording.voice.charAt(0).toUpperCase()}${recording.voice.slice(1)} (AI)`
}

/**
 * @param steps - The guide's steps, all of them, in the recording's order.
 * @param narrationId - The guide; null for a screen with nothing to read (a help tour with no script): not supported.
 * @param skipped - Steps never read, by index: a help tour leaves out the steps whose part is not on the screen. The
 *   recording holds every step, so the reading jumps over them. `total` still counts them.
 * @returns The reading's state and controls. `step` goes back to null only when the reading reaches the end.
 */
export function useNarration(steps: readonly NarrationStep[], narrationId: NarrationId | null, skipped: ReadonlySet<number> = SKIP_NOTHING): Narration {
  const [speechSupported, setSpeechSupported] = useState(false)
  const [recording, setRecording] = useState<NarrationRecording | null>(null)
  const [audioFailed, setAudioFailed] = useState(false)
  const [loading, setLoading] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [step, setStep] = useState<number | null>(null)
  const [speed, setSpeedState] = useState<NarrationSpeed>(1)
  const [elapsed, setElapsed] = useState(0)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [chosen, setChosen] = useState<string | null>(null)

  // The place to read next, and a number that makes a cancelled utterance's end do nothing.
  const placeRef = useRef({ step: 0, sentence: 0 })
  const turnRef = useRef(0)
  const speedRef = useRef<NarrationSpeed>(1)
  const chosenRef = useRef<string | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioUrlRef = useRef<string | null>(null)

  const useRecording = recording !== null && !audioFailed && (chosen === null || chosen === RECORDED_VOICE)
  const total = useRecording ? recording.seconds : narrationSeconds(steps)

  // The browser lists its voices late (Chrome after `voiceschanged`).
  useEffect(() => {
    chosenRef.current = storedVoice()
    setChosen(chosenRef.current)
    if (!narrationId || typeof window === 'undefined' || !('speechSynthesis' in window)) return
    setSpeechSupported(true)
    const read = () => setVoices(window.speechSynthesis.getVoices())
    read()
    window.speechSynthesis.addEventListener('voiceschanged', read)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', read)
  }, [narrationId])

  // Is the guide's current version recorded? A failure leaves the browser voices.
  useEffect(() => {
    if (!narrationId) return
    let live = true
    fetchNarration(narrationId)
      .then((data) => {
        if (live) setRecording(data.recording)
      })
      .catch((error: unknown) => L(`[NARRATIONS_PLAYER:115] recording_check_failed ${error instanceof Error ? error.message : 'unknown'}`))
    return () => {
      live = false
    }
  }, [narrationId])

  /** The step to read when `index` is asked for: itself, or the next one that is not left out (`steps.length`: none). */
  const readable = useCallback(
    (index: number): number => {
      let at = index
      while (at < steps.length && skipped.has(at)) at += 1
      return at
    },
    [skipped, steps.length],
  )

  /** The reading reached the end: back to the start, with no step lit. */
  const finish = useCallback(() => {
    setPlaying(false)
    setStep(null)
    setElapsed(0)
    placeRef.current = { step: 0, sentence: 0 }
    if (audioRef.current) audioRef.current.currentTime = 0
  }, [])

  const stopVoice = useCallback(() => {
    turnRef.current += 1
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
  }, [])

  const stopAll = useCallback(() => {
    stopVoice()
    audioRef.current?.pause()
  }, [stopVoice])

  /* ------------------------------ the browser voice ------------------------------ */

  const speakFrom = useCallback(
    (stepIndex: number, sentence: number) => {
      stopVoice()
      if (skipped.has(stepIndex)) {
        speakFrom(readable(stepIndex), 0)
        return
      }
      if (stepIndex >= steps.length) {
        finish()
        return
      }
      const parts = sentencesOf(steps[stepIndex]!.say)
      if (sentence >= parts.length) {
        speakFrom(stepIndex + 1, 0)
        return
      }
      placeRef.current = { step: stepIndex, sentence }
      setStep(stepIndex)
      const turn = turnRef.current
      const utterance = new SpeechSynthesisUtterance(parts[sentence]!)
      utterance.rate = speedRef.current
      const voice = pickVoice(window.speechSynthesis.getVoices(), chosenRef.current)
      if (voice) {
        utterance.voice = voice
        utterance.lang = voice.lang
      }
      utterance.onend = () => {
        if (turn === turnRef.current) speakFrom(stepIndex, sentence + 1)
      }
      utterance.onerror = (event) => {
        if (turn !== turnRef.current || event.error === 'interrupted' || event.error === 'canceled') return
        L(`[NARRATIONS_PLAYER:161] voice failed error=${event.error}`)
        setPlaying(false)
      }
      window.speechSynthesis.resume()
      window.speechSynthesis.speak(utterance)
    },
    [finish, readable, skipped, steps, stopVoice],
  )

  // The browser voice's elapsed time is an estimate: half-second ticks at the reading speed.
  useEffect(() => {
    if (!playing || useRecording) return
    const timer = window.setInterval(() => setElapsed((value) => Math.min(total, value + 0.5 * speedRef.current)), 500)
    return () => window.clearInterval(timer)
  }, [playing, total, useRecording])

  /* ------------------------------ the recording ------------------------------ */

  /** The audio element, loaded on first use. Null when it could not be loaded (the browser voice takes over). */
  const loadAudio = useCallback(async (): Promise<HTMLAudioElement | null> => {
    if (audioRef.current) return audioRef.current
    if (!recording || !narrationId) return null
    setLoading(true)
    try {
      const blob = await fetchNarrationAudio(narrationId, recording.version)
      const url = URL.createObjectURL(blob)
      audioUrlRef.current = url
      const audio = new Audio(url)
      audio.preservesPitch = true
      audio.ontimeupdate = () => {
        const now = stepAtTime(recording.starts, audio.currentTime)
        const read = readable(now)
        // A step left out: go on to the next one read, or end there when none is left.
        if (read >= steps.length) {
          audio.pause()
          finish()
          return
        }
        if (read !== now) {
          audio.currentTime = recording.starts[read]!
          return
        }
        setElapsed(audio.currentTime)
        setStep(now)
      }
      audio.onended = finish
      audio.onerror = () => {
        L('[NARRATIONS_PLAYER:198] recording_play_failed; using the browser voice')
        setAudioFailed(true)
        setPlaying(false)
      }
      audioRef.current = audio
      return audio
    } catch {
      setAudioFailed(true)
      return null
    } finally {
      setLoading(false)
    }
  }, [finish, narrationId, readable, recording, steps.length])

  const playRecording = useCallback(
    async (fromStep: number | null) => {
      const audio = await loadAudio()
      if (!audio) {
        setPlaying(false)
        return
      }
      if (fromStep !== null) audio.currentTime = recording!.starts[readable(fromStep)] ?? 0
      audio.playbackRate = speedRef.current
      setStep(stepAtTime(recording!.starts, audio.currentTime))
      try {
        await audio.play()
      } catch (error) {
        L(`[NARRATIONS_PLAYER:225] play_refused ${error instanceof Error ? error.name : 'unknown'}`)
        setPlaying(false)
      }
    },
    [loadAudio, readable, recording],
  )

  // Stop everything and let go of the loaded file when the walkthrough closes.
  useEffect(
    () => () => {
      stopAll()
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current)
    },
    [stopAll],
  )

  /* ------------------------------ the controls ------------------------------ */

  const supported = speechSupported || (recording !== null && !audioFailed)

  const play = useCallback(
    (fromStep: number | null) => {
      if (!supported) return
      setPlaying(true)
      if (useRecording) {
        void playRecording(fromStep)
        return
      }
      if (fromStep === null) speakFrom(placeRef.current.step, placeRef.current.sentence)
      else {
        // The estimate follows a jump: the words before that step.
        setElapsed(narrationSeconds(steps.slice(0, fromStep)))
        speakFrom(fromStep, 0)
      }
    },
    [playRecording, speakFrom, steps, supported, useRecording],
  )

  const pause = useCallback(() => {
    setPlaying(false)
    stopAll()
  }, [stopAll])

  const toggle = useCallback(() => (playing ? pause() : play(step === null ? 0 : null)), [pause, play, playing, step])
  const restart = useCallback(() => play(0), [play])
  const jumpTo = useCallback((index: number) => play(index), [play])

  const setSpeed = useCallback(
    (next: NarrationSpeed) => {
      speedRef.current = next
      setSpeedState(next)
      if (audioRef.current) audioRef.current.playbackRate = next
      // A browser voice cannot change a sentence part way: read the sentence again at the new speed.
      if (playing && !useRecording) speakFrom(placeRef.current.step, placeRef.current.sentence)
    },
    [playing, speakFrom, useRecording],
  )

  const setVoice = useCallback(
    (name: string) => {
      const wasRecording = useRecording
      chosenRef.current = name
      setChosen(name)
      try {
        window.localStorage.setItem(VOICE_STORAGE_KEY, name)
      } catch {
        // A browser that keeps nothing still uses the voice for this page.
      }
      if (!playing) return
      // Carry on at the same step in the other voice.
      const at = step ?? 0
      stopAll()
      if (name === RECORDED_VOICE && recording && !audioFailed) void playRecording(at)
      else if (wasRecording) {
        setElapsed(narrationSeconds(steps.slice(0, at)))
        speakFrom(at, 0)
      } else speakFrom(placeRef.current.step, placeRef.current.sentence)
    },
    [audioFailed, playRecording, playing, recording, speakFrom, step, steps, stopAll, useRecording],
  )

  const ranked = rankVoices(voices)
  const listed: NarrationVoice[] = [
    ...(recording && !audioFailed ? [{ name: RECORDED_VOICE, label: recordedLabel(recording) }] : []),
    ...ranked.map((voice) => ({ name: voice.name, label: voiceLabel(voice) })),
  ]
  return {
    supported,
    recorded: useRecording,
    loading,
    playing,
    step,
    speed,
    elapsed,
    total,
    voices: listed,
    voiceName: useRecording ? RECORDED_VOICE : (pickVoice(ranked, chosen)?.name ?? null),
    toggle,
    pause,
    restart,
    jumpTo,
    setSpeed,
    setVoice,
  }
}
