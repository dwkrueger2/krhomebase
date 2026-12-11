// file: apps/web/components/narration/narrationText.ts
/**
 * The pure parts of the spoken guides' player (web patch 702; the requester, Dec 11, 2026; moved here from
 * `features/ai-connector/aiKeysWalkthrough.ts` when the billing Help tab became the second screen to read a guide aloud):
 * the step at a recording's second, the speeds, sentences for a browser voice, the estimated length, the voice
 * ranking and labels, and the clock words. The guides' words are in `packages/contracts/src/narrations/`.
 */

/** The step being read at this second of a recording, from the second each step starts. */
export function stepAtTime(starts: readonly number[], seconds: number): number {
  let step = 0
  starts.forEach((start, index) => {
    if (seconds >= start) step = index
  })
  return step
}

/** The speeds the player offers (the requester: "1.1, 1.5, 2.0 speed"), with normal speed first. */
export const NARRATION_SPEEDS = [1, 1.1, 1.5, 2] as const
export type NarrationSpeed = (typeof NARRATION_SPEEDS)[number]

/** A step's words cut into sentences, each read as one utterance (one long utterance can stop part way in Chrome). */
export function sentencesOf(text: string): string[] {
  return (text.match(/[^.!?]+[.!?]+["']?|[^.!?]+$/g) ?? []).map((part) => part.trim()).filter(Boolean)
}

/** About how long the guide takes to read at normal speed, in seconds (150 words a minute). */
export function narrationSeconds(steps: readonly { say: string }[]): number {
  const words = steps.reduce((sum, step) => sum + step.say.split(/\s+/).filter(Boolean).length, 0)
  return Math.round((words / 150) * 60)
}

/** How good a voice usually sounds: Natural (Edge) first, then Google's online voices, then the rest. */
function voiceRank(voice: { name: string; lang: string }): number {
  const us = voice.lang.toLowerCase() === 'en-us' ? 0 : 1
  if (/natural/i.test(voice.name)) return 0 + us
  if (/google/i.test(voice.name)) return 2 + us
  return 4 + us
}

/** The English voices, best first (then by name), for the voice picker. */
export function rankVoices<T extends { name: string; lang: string }>(voices: readonly T[]): T[] {
  return voices.filter((voice) => voice.lang.toLowerCase().startsWith('en')).sort((a, b) => voiceRank(a) - voiceRank(b) || a.name.localeCompare(b.name))
}

/** The voice to read with: the one chosen when the browser still has it, else the best English voice. */
export function pickVoice<T extends { name: string; lang: string }>(voices: readonly T[], chosen: string | null = null): T | null {
  const english = rankVoices(voices)
  return english.find((voice) => voice.name === chosen) ?? english[0] ?? null
}

/** A voice's name as the picker shows it: "Aria (natural, US)", "Google UK English Female", "Zira (US)". */
export function voiceLabel(voice: { name: string; lang: string }): string {
  const natural = /natural/i.test(voice.name)
  const name = voice.name
    .replace(/^Microsoft\s+/i, '')
    .replace(/\s*Online\s*\(Natural\)/i, '')
    .replace(/\s*-\s*English.*$/i, '')
    .trim()
  const place = voice.lang.split('-')[1]?.toUpperCase()
  const notes = [natural ? 'natural' : '', /google/i.test(voice.name) || !place ? '' : place].filter(Boolean)
  return notes.length ? `${name} (${notes.join(', ')})` : name
}

/** "2:30" from seconds. */
export function clockWords(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}
