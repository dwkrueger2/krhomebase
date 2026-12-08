// file: apps/web/features/communications/dictationText.ts
/**
 * The free cleanup of dictated words (voice notes stage V1, `docs/20_Voice_Notes_Plan.md`; the requester, Dec 7, 2026:
 * "send it to AI for cleanup on the note from all the ums and ahs", with as few GPT calls as possible). Each phrase the
 * speech recognizer finishes passes through `cleanDictation` before it goes into the note. Pure: no browser, no AI.
 *
 * What it does, in order:
 *  1. Spoken punctuation becomes punctuation: "comma", "question mark", "exclamation point" (or "mark"), "new line" and
 *     "new paragraph" anywhere; "period", "full stop", "colon" and "semicolon" only as the phrase's last word or before
 *     "new line" or "new paragraph", because "the trial period ended" means the word.
 *  2. Fillers go: um, uh, ah, er, erm, hmm (and their longer spellings), and "you know" at the start or end of a phrase
 *     ("did you know" stays).
 *  3. A word said twice in a row is kept once ("the the"), except "had had" and "that that", which are English, and
 *     numbers (a phone number may repeat a digit).
 *  4. Spaces are tidied; a lone "i" is "I"; a sentence starts with a capital, also the phrase's first word when the note
 *     before it ends a sentence or is empty.
 *  5. A space is put in front when the note before it needs one.
 */

/** Fillers removed wherever they stand, with a comma said around them ("I called, um, the bank"). */
const FILLER = /,?\s*\b(?:u+m+|u+h+|a+h+|e+r+|e+r+m+|h+m+|m+h*m+)\b[,.]?/gi
/** "You know" at the start or the end of a phrase. */
const YOU_KNOW_START = /^\s*you know\b[,]?\s*/i
const YOU_KNOW_END = /[,]?\s*\byou know\s*$/i
/** Words that may be said twice on purpose. */
const KEEP_DOUBLED = new Set(['had', 'that'])

/** Punctuation said anywhere in a phrase. */
const ANYWHERE: ReadonlyArray<readonly [RegExp, string]> = [
  [/\s*\bnew paragraph\b\s*/gi, '\n\n'],
  [/\s*\bnew line\b\s*/gi, '\n'],
  [/\s*\bquestion mark\b/gi, '?'],
  [/\s*\bexclamation (?:point|mark)\b/gi, '!'],
  [/\s*\bcomma\b/gi, ','],
]
/** Punctuation said only at the end of a phrase or before a new line (see the file comment). */
const AT_END: ReadonlyArray<readonly [string, string]> = [
  ['full stop', '.'],
  ['period', '.'],
  ['semicolon', ';'],
  ['colon', ':'],
]

/** Step 1: spoken punctuation (the file comment). */
export function spokenPunctuation(phrase: string): string {
  let text = phrase
  for (const [word, mark] of AT_END) {
    // The last word of the phrase, or a word just before a new line or paragraph (said or already turned).
    text = text.replace(new RegExp(`\\s*\\b${word}\\s*$`, 'i'), mark)
    text = text.replace(new RegExp(`\\s*\\b${word}(?=\\s*(?:\\bnew (?:line|paragraph)\\b|\\n))`, 'gi'), mark)
  }
  for (const [pattern, mark] of ANYWHERE) text = text.replace(pattern, mark)
  return text
}

/** Step 2: fillers (the file comment). */
export function withoutFillers(phrase: string): string {
  return phrase.replace(YOU_KNOW_START, '').replace(YOU_KNOW_END, '').replace(FILLER, '')
}

/** Step 3: a word said twice in a row is kept once (the file comment). */
export function withoutDoubledWords(phrase: string): string {
  return phrase.replace(/\b([A-Za-z']+)(?:\s+\1\b)+/gi, (whole: string, word: string) => (KEEP_DOUBLED.has(word.toLowerCase()) ? whole : word))
}

/** True when the note before the caret ends a sentence (or is empty), so the next word starts with a capital. */
export function endsSentence(before: string): boolean {
  const trimmed = before.replace(/[ \t ]+$/, '')
  return !trimmed || /[.!?]$/.test(trimmed) || /\n$/.test(trimmed)
}

/** Step 4: spaces, "I", and capitals (the file comment). */
export function tidyPhrase(phrase: string, capitalFirst: boolean): string {
  let text = phrase
    // Spaces and tabs folded; line breaks kept.
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    // No space before punctuation; one after it when words follow.
    .replace(/ +([,.;:?!])/g, '$1')
    .replace(/([,;:?!])(?=[A-Za-z])/g, '$1 ')
    .replace(/,{2,}/g, ',')
    // Spaces left at the start by a removed filler go (a comma said at the start stays: it ends the words before).
    .replace(/^ +/, '')
    .replace(/ +$/, '')
    .replace(/\bi\b/g, 'I')
  // A capital after the end of a sentence inside the phrase.
  text = text.replace(/([.!?]\s+|\n)([a-z])/g, (_whole: string, end: string, letter: string) => `${end}${letter.toUpperCase()}`)
  if (capitalFirst) text = text.replace(/^([a-z])/, (letter) => letter.toUpperCase())
  return text
}

/**
 * Cleans one finished phrase for the note.
 *
 * @param phrase What the recognizer heard.
 * @param before The note's text before the caret (for the capital and the space in front).
 * @returns The words to insert, or an empty string when nothing is left (only fillers were said).
 */
export function cleanDictation(phrase: string, before: string): string {
  const text = tidyPhrase(withoutDoubledWords(withoutFillers(spokenPunctuation(phrase))), endsSentence(before))
  if (!text.trim()) return ''
  // Step 5: a space between the note and the new words, unless one is there or the words start with punctuation.
  const needsSpace = Boolean(before) && !/\s$/.test(before) && !/^[,.;:?!\n]/.test(text)
  return `${needsSpace ? ' ' : ''}${text}`
}
