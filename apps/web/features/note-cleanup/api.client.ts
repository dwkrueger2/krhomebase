'use client'
// file: apps/web/features/note-cleanup/api.client.ts
/**
 * Tidy with AI's calls to the API (web patch 685; voice notes stage V3; shapes and decisions in
 * `packages/contracts/src/noteCleanup.ts`). The note is sent only by `tidyNote`, only as tokens for its chips and links,
 * and is never logged here. The pattern is Read with AI's (`features/contact-reading/api.client.ts`).
 */

import { ErrorEnvelope, NoteCleanupData, NoteCleanupSettingsData, successEnvelope, type NoteCleanupSettings } from '@krhomebase/contracts'
import { useEffect, useState } from 'react'
import type { z } from 'zod'
import { L } from '@/lib/KRUtilities'

/** A refused or failed call. */
export class NoteCleanupApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'NoteCleanupApiError'
  }
}

const ERROR_SENTENCES: Record<string, string> = {
  MAINTENANCE_LOCKED: 'Changes are paused for maintenance. Try again later.',
  UNAUTHENTICATED: 'Your session has ended. Sign in again.',
  FORBIDDEN: 'You may not do this.',
  VALIDATION_FAILED: 'The note is too long to tidy (5,000 characters at most).',
}

async function send<T extends z.ZodTypeAny>(schema: T, method: 'GET' | 'PUT' | 'POST', path: string, body?: unknown, signal?: AbortSignal): Promise<z.infer<T>> {
  let response: Response
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    })
  } catch (caught) {
    if (signal?.aborted) throw caught
    L(`[NOTE_CLEANUP_API:44] no reply method=${method} path=${path}`)
    throw new NoteCleanupApiError('NETWORK_ERROR', 'KR Homebase could not be reached. Check the connection and try again.', 0)
  }
  const reply: unknown = await response.json().catch(() => null)
  const parsed = successEnvelope(schema).safeParse(reply)
  if (response.ok && parsed.success) return (parsed.data as { data: z.infer<T> }).data
  const refusal = ErrorEnvelope.safeParse(reply)
  const code = refusal.success ? refusal.data.error.code : 'UNEXPECTED_REPLY'
  L(`[NOTE_CLEANUP_API:52] refused method=${method} path=${path} status=${response.status} code=${code} requestId=${refusal.success ? (refusal.data.requestId ?? '-') : '-'}`)
  const own = refusal.success && code.startsWith('NOTE_CLEANUP_') ? refusal.data.error.message : null
  throw new NoteCleanupApiError(code, own ?? ERROR_SENTENCES[code] ?? 'Tidy with AI did not complete.', response.status)
}

const SETTINGS_PATH = '/api/v1/firm/note-cleanup'

/** The firm's settings. */
export const fetchNoteCleanupSettings = () => send(NoteCleanupSettingsData, 'GET', SETTINGS_PATH)
/**
 * Changes the settings, the firm's own instructions (part 2, stage V3b, web patch 687), or both (super admin). What is
 * left out stays as it is.
 */
export const saveNoteCleanupSettings = async (change: { settings?: NoteCleanupSettings; instructionsMarkdown?: string }) => {
  const saved = await send(NoteCleanupSettingsData, 'PUT', SETTINGS_PATH, change)
  switchedOn = saved.settings.enabled
  switchAsk = { at: Date.now(), answer: Promise.resolve(saved.settings.enabled) }
  return saved
}

/** Answers already received on this page, by the text sent: the same text pressed again calls nothing. */
const answers = new Map<string, NoteCleanupData>()
/** Most answers kept on one page. */
const ANSWERS_KEPT = 20

/** Has the AI model tidy one note (its chips and links already tokens). Changes nothing. */
export async function tidyNote(text: string, signal?: AbortSignal): Promise<NoteCleanupData> {
  const kept = answers.get(text)
  if (kept) return kept
  const data = await send(NoteCleanupData, 'POST', '/api/v1/workstream/note-cleanup', { text }, signal)
  if (answers.size >= ANSWERS_KEPT) answers.delete(answers.keys().next().value as string)
  answers.set(text, data)
  return data
}

/** Whether it is switched on, as last heard on this page; null until asked. */
let switchedOn: boolean | null = null
/** How long one answer about the switch is used before it is asked again. */
const SWITCH_ANSWER_MS = 60_000
/** The question being asked, or the last answer, and when it was asked. */
let switchAsk: { at: number; answer: Promise<boolean> } | null = null

/** Whether Tidy with AI is on, asked once a minute at most. A failed question is not kept. */
function cleanupSwitch(): Promise<boolean> {
  if (switchAsk && Date.now() - switchAsk.at < SWITCH_ANSWER_MS) return switchAsk.answer
  const ask = {
    at: Date.now(),
    answer: fetchNoteCleanupSettings().then(
      ({ settings }) => {
        switchedOn = settings.enabled
        return settings.enabled
      },
      () => {
        if (switchAsk === ask) switchAsk = null
        return switchedOn === true
      },
    ),
  }
  switchAsk = ask
  return ask.answer
}

/** True when Tidy with AI is switched on. Off until the API says so, so the wand never offers and then refuses. */
export function useNoteCleanupOn(): boolean {
  const [on, setOn] = useState(switchedOn === true)
  useEffect(() => {
    let cancelled = false
    void cleanupSwitch().then((enabled) => {
      if (!cancelled) setOn(enabled)
    })
    return () => {
      cancelled = true
    }
  }, [])
  return on
}
