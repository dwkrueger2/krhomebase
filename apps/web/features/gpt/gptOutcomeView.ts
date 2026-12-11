// file: apps/web/features/gpt/gptOutcomeView.ts
/**
 * Display rules for GPT Performance Reports (web patch 700; the requester, Dec 10, 2026: "color tools to show how
 * the schema does not match", not a sentence saying it does not). Pure: no React, no API.
 *
 * - `outcomeTone` gives each outcome its color family (answered, warning, failed).
 * - `replyLines` lays a kept reply out one line at a time. A reply that reads as JSON (also inside a ``` block, or with
 *   words around the braces, as the GPT Worker reads it) is printed again with two-space indents, and each line knows
 *   its JSON path (`$.mentions[2].kind`, the Worker's own path words), so a mismatch at that path colors that line:
 *   red when KR Homebase could not use the reply because of it, amber when it is a warning. A reply that does not
 *   read is shown as written; a reply cut off is marked at its end.
 * - `missingMismatches` are the fields the schema asks for that the reply never had: they have no line, so the viewer
 *   lists them on their own.
 */

import type { GptOutcome, GptSchemaMismatch } from '@krhomebase/contracts'

/** The color family of an outcome. */
export type GptOutcomeTone = 'good' | 'warn' | 'bad'

/** One line of a kept reply, with the mismatches that point at it. */
export interface GptReplyLine {
  /** The line's text (indent included). */
  text: string
  /** The JSON path the line holds, or null (a closing brace, a line of plain text). */
  path: string | null
  /** Mismatches at this path, fatal first. */
  marks: GptSchemaMismatch[]
}

/** How a kept reply is drawn. */
export interface GptReplyView {
  /** True when the reply was read as JSON and printed again. */
  json: boolean
  lines: GptReplyLine[]
  /** True when the reply stopped part way (the outcome cut_off): the viewer marks its end. */
  cutOff: boolean
}

/** The color family of an outcome: answered good; cut off, no text and not JSON warnings; the rest failures. */
export function outcomeTone(outcome: GptOutcome): GptOutcomeTone {
  if (outcome === 'success') return 'good'
  if (outcome === 'cut_off' || outcome === 'empty' || outcome === 'not_json') return 'warn'
  return 'bad'
}

/** A whole-number percent, or a dash when there is nothing to divide. */
export function percentOf(part: number, whole: number): string {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : '—'
}

/** Reads a reply as the GPT Worker does: the whole text, a ``` block, or the text between the first { and the last }. */
export function readReplyJson(text: string): { ok: true; value: unknown } | { ok: false } {
  const trimmed = text.trim()
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed)
  const candidates = [fenced?.[1] ?? trimmed]
  const start = trimmed.indexOf('{')
  const end = trimmed.lastIndexOf('}')
  if (start >= 0 && end > start) candidates.push(trimmed.slice(start, end + 1))
  for (const candidate of candidates) {
    try {
      return { ok: true, value: JSON.parse(candidate) as unknown }
    } catch {
      // Try the next form.
    }
  }
  return { ok: false }
}

/** Fatal mismatches before warnings. */
function fatalFirst(marks: GptSchemaMismatch[]): GptSchemaMismatch[] {
  return [...marks].sort((a, b) => Number(b.fatal) - Number(a.fatal))
}

/** Prints a JSON value again, two spaces an indent, one line per value, each with its path. */
function printJson(value: unknown, path: string, indent: string, prefix: string, comma: string, out: { text: string; path: string | null }[]): void {
  if (Array.isArray(value)) {
    if (!value.length) {
      out.push({ text: `${indent}${prefix}[]${comma}`, path })
      return
    }
    out.push({ text: `${indent}${prefix}[`, path })
    value.forEach((item, index) => printJson(item, `${path}[${index}]`, `${indent}  `, '', index < value.length - 1 ? ',' : '', out))
    out.push({ text: `${indent}]${comma}`, path: null })
    return
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
    if (!entries.length) {
      out.push({ text: `${indent}${prefix}{}${comma}`, path })
      return
    }
    out.push({ text: `${indent}${prefix}{`, path })
    entries.forEach(([key, child], index) => printJson(child, `${path}.${key}`, `${indent}  `, `${JSON.stringify(key)}: `, index < entries.length - 1 ? ',' : '', out))
    out.push({ text: `${indent}}${comma}`, path: null })
    return
  }
  out.push({ text: `${indent}${prefix}${JSON.stringify(value)}${comma}`, path })
}

/**
 * Lays a kept reply out for the viewer.
 *
 * @param replyText - The reply exactly as written.
 * @param mismatches - What did not match, from the GPT Worker.
 * @param outcome - How the request ended.
 * @returns The lines, whether it was read as JSON, and whether it was cut off.
 */
export function replyLines(replyText: string, mismatches: readonly GptSchemaMismatch[], outcome: GptOutcome): GptReplyView {
  const cutOff = outcome === 'cut_off'
  const read = replyText.trim() ? readReplyJson(replyText) : { ok: false as const }
  if (!read.ok) return { json: false, cutOff, lines: replyText.split(/\r?\n/).map((text) => ({ text, path: null, marks: [] })) }
  const printed: { text: string; path: string | null }[] = []
  printJson(read.value, '$', '', '', '', printed)
  const lines = printed.map((line) => ({ ...line, marks: line.path ? fatalFirst(mismatches.filter((mismatch) => mismatch.problem !== 'missing' && mismatch.path === line.path)) : [] }))
  return { json: true, cutOff, lines }
}

/** The fields the reply never had (no line to color), fatal first. */
export function missingMismatches(mismatches: readonly GptSchemaMismatch[]): GptSchemaMismatch[] {
  return fatalFirst(mismatches.filter((mismatch) => mismatch.problem === 'missing'))
}

/** A mismatch in words: "$.note: missing (expected string)". */
export function mismatchWords(mismatch: GptSchemaMismatch): string {
  const problem = { missing: 'missing', type: 'wrong type', enum: 'not one of the choices', too_many: 'too many', too_long: 'too long' }[mismatch.problem]
  return `${mismatch.path}: ${problem} (expected ${mismatch.expected}; found ${mismatch.found})`
}
