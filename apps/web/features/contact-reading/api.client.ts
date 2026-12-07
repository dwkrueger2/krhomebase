'use client'
// file: apps/web/features/contact-reading/api.client.ts
/**
 * Read with AI's calls to the API (web patch 636; shapes and decisions in `packages/contracts/src/contactReading.ts`).
 * The pasted text is sent only by `readTextWithAi` and `testContactReading`, and is never logged here.
 */

import { ContactReadingData, ContactReadingSettingsData, ContactReadingTestData, ErrorEnvelope, successEnvelope, type ContactReadingSettings, type ContactReadingTestBody, type GptDiagnosis } from '@krhomebase/contracts'
import { useEffect, useState } from 'react'
import type { z } from 'zod'
import { readDiagnosis } from '@/features/gpt/gptDiagnosis'
import { L } from '@/lib/KRUtilities'

/** A refused or failed call. */
export class ContactReadingApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
    /** The GPT Worker's reason code, when the API gave one. */
    readonly detail: string | null = null,
    readonly requestId: string | null = null,
    /** What went wrong, for the test only (super admin). */
    readonly diagnosis: GptDiagnosis | null = null,
  ) {
    super(message)
    this.name = 'ContactReadingApiError'
  }
}

const ERROR_SENTENCES: Record<string, string> = {
  MAINTENANCE_LOCKED: 'Changes are paused for maintenance. Try again later.',
  UNAUTHENTICATED: 'Your session has ended. Sign in again.',
  FORBIDDEN: 'You may not do this.',
  PERMISSION_REQUIRED: 'You need permission to add contacts.',
  VALIDATION_FAILED: 'One of the values was not accepted.',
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
  } catch {
    L(`[CONTACT_READING_API:51] no reply method=${method} path=${path}`)
    throw new ContactReadingApiError('NETWORK_ERROR', 'KR Homebase could not be reached. Check the connection and try again.', 0)
  }
  const reply: unknown = await response.json().catch(() => null)
  const parsed = successEnvelope(schema).safeParse(reply)
  if (response.ok && parsed.success) return (parsed.data as { data: z.infer<T> }).data
  const refusal = ErrorEnvelope.safeParse(reply)
  const code = refusal.success ? refusal.data.error.code : 'UNEXPECTED_REPLY'
  const requestId = refusal.success ? (refusal.data.requestId ?? null) : null
  L(`[CONTACT_READING_API:60] refused method=${method} path=${path} status=${response.status} code=${code} requestId=${requestId ?? '-'}`)
  const details = refusal.success ? (refusal.data.error.details as { reason?: unknown; workerError?: unknown } | undefined) : undefined
  const detail = typeof details?.reason === 'string' ? details.reason : typeof details?.workerError === 'string' ? details.workerError : null
  const own = refusal.success && code.startsWith('CONTACT_READING_') ? refusal.data.error.message : null
  throw new ContactReadingApiError(code, own ?? ERROR_SENTENCES[code] ?? 'Read with AI did not complete.', response.status, detail, requestId, readDiagnosis(refusal.success ? refusal.data.error.details : null))
}

const SETTINGS_PATH = '/api/v1/firm/contact-reading'

/** The firm's settings. */
export const fetchContactReadingSettings = () => send(ContactReadingSettingsData, 'GET', SETTINGS_PATH)
/** Changes the settings (super admin). */
export const saveContactReadingSettings = async (settings: ContactReadingSettings) => {
  const saved = await send(ContactReadingSettingsData, 'PUT', SETTINGS_PATH, { settings })
  switchedOn = saved.settings.enabled
  switchAsk = { at: Date.now(), answer: Promise.resolve(saved.settings.enabled) }
  return saved
}
/** Has the AI model read one pasted text. Creates nothing. */
export const readTextWithAi = (text: string, signal?: AbortSignal) => send(ContactReadingData, 'POST', '/api/v1/contacts/read-text', { text }, signal)
/** Tries it on a chosen model with a sample (super admin). */
export const testContactReading = (body: ContactReadingTestBody) => send(ContactReadingTestData, 'POST', `${SETTINGS_PATH}/test`, body)

/** Whether it is switched on, as last heard on this page; null until asked. */
let switchedOn: boolean | null = null

/** How long one answer about the switch is used before it is asked again (web patch 676). */
const SWITCH_ANSWER_MS = 60_000
/** The question being asked, or the last answer, and when it was asked. */
let switchAsk: { at: number; answer: Promise<boolean> } | null = null

/**
 * Whether Read with AI is on, asked once a minute at most (web patch 676: the contact editor asked on every opening,
 * twice). A failed question is not kept, so the next opening asks again.
 */
function readingSwitch(): Promise<boolean> {
  if (switchAsk && Date.now() - switchAsk.at < SWITCH_ANSWER_MS) return switchAsk.answer
  const ask = {
    at: Date.now(),
    answer: fetchContactReadingSettings().then(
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

/** True when Read with AI is switched on. Off until the API says so, so the button never appears and then refuses. */
export function useContactReadingOn(): boolean {
  const [on, setOn] = useState(switchedOn === true)
  useEffect(() => {
    let cancelled = false
    void readingSwitch().then((enabled) => {
      if (!cancelled) setOn(enabled)
    })
    return () => {
      cancelled = true
    }
  }, [])
  return on
}
