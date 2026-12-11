// file: apps/api/src/features/billing-note/rules.ts
/**
 * The AI billing note's rules (API patch 72; the requester's plan, approved Dec 1, 2026; shapes in
 * `packages/contracts/src/billingNote.ts`).
 *
 * A suggestion, in order:
 *  1. The firm's settings: the feature must be on (409 `BILLING_NOTE_AI_OFF`), and the person under the hourly limit
 *     (429 `BILLING_NOTE_LIMIT`, counted from their own audit rows).
 *  2. The client must exist (404) and a chosen matter must be the client's (422).
 *  3. The model: the person's own (preference `aiModelCode`) when it still exists and can be used, else the firm
 *     default (`chooseGptModel`, contracts); none answers 409 `BILLING_NOTE_NO_MODEL`.
 *  4. What is sent: the built-in frame and the firm's instructions file (system), then the client and matter, the date,
 *     the types, the activity categories, the client's latest time entries (when Past billing is on) and the client's
 *     WorkStream notes for the months chosen, and the note itself (user). Each part has a size cap, so one request stays
 *     inside the GPT Worker's limits (60,000 characters a message).
 *  5. The model's JSON answer is read with `parseBillingNoteReply`; an answer without a description is 502
 *     `BILLING_NOTE_REPLY_UNREADABLE`.
 *  6. One audit row (resource `workstream`, action `BILLING_NOTE_SUGGEST`, target the client) with the choices and the
 *     counts, never the text. The usage row in the GPT usage database gets the same counts as metadata.
 *
 * Nothing here writes a time entry: the person creates it in the billing area's dialog.
 *
 * The test (`testBillingNote`; the requester, Dec 1, 2026): a super admin sends an editable sample note to a chosen
 * model with the firm's instructions and, if asked, made-up past entries; no client's records are read. The answer
 * carries the reply as written, the messages sent and the times, so a model that is slow or answers in another form can
 * be seen. One audit row (resource `firm_details`, action `BILLING_NOTE_TEST`); it does not count toward the hourly limit.
 *
 * Output limit and wait (Dec 1, 2026): a thinking model (Gemini 3, `openai/...` gateway models) counts its thinking
 * against the output limit, so 1,024 tokens could leave no room for the answer; both calls now allow
 * `BILLING_NOTE_MAX_OUTPUT_TOKENS`, and the routes wait `BILLING_NOTE_TIMEOUT_MS` for the GPT Worker (the client's
 * default is 30 seconds).
 *
 * API patch 134 (plan `docs/23_GPT_Failure_Tracking_Plan.md`; the requester, Dec 10, 2026): the GPT Worker checks the
 * reply against `BILLING_NOTE_REPLY_SCHEMA` and tries once more when it cannot be used. The reply is read before the
 * audit row is written; a reply that could not be read is marked `failed` there and the hourly limit leaves it out
 * (the requester: "failure should not count towards the hourly limit"). Its sentence follows the Worker's outcome.
 */

import {
  BILLING_NOTE_TEST_PAST_ENTRIES,
  BillingNoteAiSettings,
  chooseGptModel,
  DEFAULT_BILLING_NOTE_AI_SETTINGS,
  parseBillingNoteReply,
  TIME_ENTRY_ACTIVITY_CATEGORIES,
  type BillingNoteContextChoice,
  type BillingNoteSuggestionBody,
  type BillingNoteSuggestionData,
  type BillingNoteTestBody,
  type BillingNoteTestData,
  type GptChatMessage,
  gptUnusableReplyMessage,
  type GptOutcome,
  type GptModelChoicesData,
  type GptModelConnection,
  type WorkstreamSubgroup,
} from '@krhomebase/contracts'
import type { AiInstructionFile } from '../../platform/aiInstructions.ts'
import type { GptGenerateConnection, GptGenerateRequest, GptGenerateResult } from '../../platform/gptGenerate.ts'
import type { AuditEntry } from '../../platform/queries.ts'
import { BILLING_NOTE_SUGGEST_ACTION, BILLING_NOTE_TEST_ACTION, type BillingNoteQueries, type PastTimeEntry, type PastWorkstreamNote } from './queries.ts'

/** Output tokens a billing note may use; thinking models count their thinking in it (file comment). */
export const BILLING_NOTE_MAX_OUTPUT_TOKENS = 4096
/** How long the routes wait for the GPT Worker's answer (milliseconds). */
export const BILLING_NOTE_TIMEOUT_MS = 90_000

/**
 * The refusal for a reply with no readable JSON. Since API patch 134 the sentence follows the GPT Worker's outcome
 * (`gptUnusableReplyMessage`): a cut-off reply and an empty reply each say so.
 */
function unreadableReply(text: string, outcome: GptOutcome = 'not_json'): BillingNoteError {
  return new BillingNoteError('BILLING_NOTE_REPLY_UNREADABLE', 502, gptUnusableReplyMessage(outcome, Boolean(text.trim())))
}

/** A refusal with its stable code and HTTP status. */
export class BillingNoteError extends Error {
  constructor(
    readonly code: string,
    readonly status: 404 | 409 | 422 | 429 | 502,
    message: string,
  ) {
    super(message)
    this.name = 'BillingNoteError'
  }
}

/** The settings row's JSON read field by field: a missing or invalid field takes its default. */
export function readBillingNoteSettings(json: string | null | undefined): BillingNoteAiSettings {
  let stored: Record<string, unknown> = {}
  try {
    const parsed: unknown = json ? JSON.parse(json) : {}
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) stored = parsed as Record<string, unknown>
  } catch {
    stored = {}
  }
  const field = <K extends keyof BillingNoteAiSettings>(key: K): BillingNoteAiSettings[K] => {
    const checked = BillingNoteAiSettings.shape[key].safeParse(stored[key])
    return (checked.success ? checked.data : DEFAULT_BILLING_NOTE_AI_SETTINGS[key]) as BillingNoteAiSettings[K]
  }
  return { enabled: field('enabled'), pastEntries: field('pastEntries'), hourlyLimit: field('hourlyLimit') }
}

/** The JSON stored for the settings. */
export const settingsJson = (settings: BillingNoteAiSettings) => JSON.stringify({ schema: 'kr-billing-note-ai-v1', ...settings })

/** The types' words for the model (the composer's button names). */
const TYPE_WORDS: Record<WorkstreamSubgroup, string> = {
  PhoneCalls: 'Phone Call',
  Emails: 'Email',
  Notes: 'Note',
  Tasks: 'Task',
  ReceivedFiles: 'Received',
  SentFiles: 'Sent',
  WIP: 'WIP',
}

/** A stored WorkStream note as plain text: tags removed, the common entities read, spaces folded. */
export function plainNoteText(body: string | null, format: string): string {
  if (!body) return ''
  const text = format === 'html'
    ? body
        .replace(/<\s*(br|\/p|\/div|\/li|\/h[1-6])\s*\/?>/gi, '\n')
        .replace(/<[^>]*>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&')
    : body
  return text.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim()
}

/** The first day of WorkStream notes to send, as YYYY-MM-DD; null for all; undefined for none. */
export function workstreamSince(months: BillingNoteContextChoice['workstreamMonths'], now: Date): string | null | undefined {
  if (months === 'none') return undefined
  if (months === 'all') return null
  const since = new Date(now.getTime())
  since.setUTCMonth(since.getUTCMonth() - Number(months))
  return since.toISOString().slice(0, 10)
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 3)}...` : text)
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

/** Size caps (characters) that keep one request inside the Worker's limits (60,000 a message). */
export const BILLING_NOTE_CAPS = { entryDescription: 500, entriesSection: 15_000, noteBody: 1_500, userMessage: 58_000 } as const

/**
 * The built-in frame: what the model is for and the exact answer shape. The firm's own instructions follow it; they
 * decide the style, whether hours are suggested and what counts as a duplicate.
 */
export const BILLING_NOTE_FRAME = [
  'You write billing entries for a law firm from a staff member\'s WorkStream note.',
  'Write one billing description for the work in the note, in the firm\'s style: follow the firm instructions below and the wording of the past time entries when they are given. Use only facts in the note; never invent work, people or times.',
  'Hours: suggest hours (to 0.1) only when the firm instructions below give guidance for estimating hours. Otherwise set "hours" to null.',
  'Category: choose "activityCategory" from the list given, or null when none fits.',
  'Similar entries: when past time entries are given, list in "similarEntries" any that appear to describe the same work (a possible duplicate), with its date, matter number and a short reason. Use an empty list when none do. This is a warning for the staff member, who decides.',
  'Answer with one JSON object and nothing else:',
  '{"description": "...", "hours": 0.5 or null, "activityCategory": "Review" or null, "similarEntries": [{"date": "YYYY-MM-DD", "matterNumber": "306.1", "reason": "..."}]}',
].join('\n')

export interface BillingNotePrompt {
  messages: GptChatMessage[]
  sent: { pastEntries: number; workstreamNotes: number; instructions: boolean }
}

/** Builds the two messages (system, user) and counts what was sent. Pure; tested. */
export function buildBillingNoteMessages(input: {
  instructions: string | null
  client: { clientNumber: string; displayName: string }
  matter: { matterNumber: string; title: string } | null
  body: Pick<BillingNoteSuggestionBody, 'noteText' | 'workDate' | 'types'>
  pastEntries: PastTimeEntry[] | null
  workstreamNotes: PastWorkstreamNote[] | null
}): BillingNotePrompt {
  const instructions = input.instructions?.trim() ?? ''
  const system = instructions ? `${BILLING_NOTE_FRAME}\n\n# Firm instructions\n\n${instructions}` : BILLING_NOTE_FRAME

  const head = [
    `Client: ${input.client.clientNumber} ${input.client.displayName}`,
    `Matter: ${input.matter ? `${input.matter.matterNumber} ${input.matter.title}` : 'not chosen (the client\'s General Matter)'}`,
    `Date of the work: ${input.body.workDate}`,
    `Types: ${(input.body.types ?? []).map((type) => TYPE_WORDS[type]).join(', ') || 'not given'}`,
    `Activity categories: ${TIME_ENTRY_ACTIVITY_CATEGORIES.join(', ')}`,
  ].join('\n')
  const note = `# The note\n\n${input.body.noteText.trim()}`

  let entriesSection = ''
  let pastEntries = 0
  if (input.pastEntries) {
    const lines: string[] = []
    let size = 0
    for (const entry of input.pastEntries) {
      const line = `- ${entry.date} · ${entry.matterNumber ?? '—'} · ${entry.hours} h · ${entry.category || '—'} · ${clip(oneLine(entry.description), BILLING_NOTE_CAPS.entryDescription)}`
      if (size + line.length > BILLING_NOTE_CAPS.entriesSection) break
      lines.push(line)
      size += line.length + 1
    }
    pastEntries = lines.length
    entriesSection = `# Past time entries for this client, newest first\n\n${lines.join('\n') || '(none)'}`
  }

  let notesSection = ''
  let workstreamNotes = 0
  if (input.workstreamNotes) {
    const room = BILLING_NOTE_CAPS.userMessage - head.length - note.length - entriesSection.length - 200
    const lines: string[] = []
    let size = 0
    for (const item of input.workstreamNotes) {
      const text = clip(oneLine(plainNoteText(item.body, item.format)), BILLING_NOTE_CAPS.noteBody)
      const line = `- ${item.at.slice(0, 10)} · ${TYPE_WORDS[item.type as WorkstreamSubgroup] ?? item.type} · ${item.matterNumber ?? '—'} · ${oneLine(item.subject)}${text ? `: ${text}` : ''}`
      if (size + line.length > room) break
      lines.push(line)
      size += line.length + 1
    }
    workstreamNotes = lines.length
    notesSection = `# Earlier WorkStream notes for this client, newest first\n\n${lines.join('\n') || '(none)'}`
  }

  const user = [head, entriesSection, notesSection, note, 'Answer with the JSON object only.'].filter(Boolean).join('\n\n')
  return {
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    sent: { pastEntries, workstreamNotes, instructions: instructions.length > 0 },
  }
}

/** Who is asking (from the session). */
export interface BillingNoteActor {
  userId: string
  email: string | null
  role: string | null
  requestId: string
}

/** What a suggestion needs; the routes pass the real ones and the tests stand-ins. */
export interface BillingNoteDeps {
  queries: BillingNoteQueries
  /** The firm's instructions file, or null when none was uploaded (or storage is not bound). */
  readInstructions(): Promise<AiInstructionFile | null>
  listModels(): Promise<GptModelChoicesData>
  connectionByCode(gptCode: string): Promise<GptModelConnection | null>
  generate(request: GptGenerateRequest): Promise<GptGenerateResult>
  personalModelCode: string | null
  now: Date
  /** Tells the GPT Worker this feature refused a reply it called a success (API patch 134; `reportGptRefusal`). */
  reportRefusal?(refusal: { code: string; reason: string | null; replyText: string; messages: GptChatMessage[]; connection: GptGenerateConnection }): Promise<void>
}

/** Asks the model for one billing note suggestion (the steps in the file comment). */
export async function suggestBillingNote(deps: BillingNoteDeps, actor: BillingNoteActor, body: BillingNoteSuggestionBody): Promise<BillingNoteSuggestionData> {
  const { queries } = deps
  const settings = readBillingNoteSettings((await queries.settingsRow())?.description)
  if (!settings.enabled) throw new BillingNoteError('BILLING_NOTE_AI_OFF', 409, 'The AI billing note is switched off in Firm Settings → Billing Rates.')
  const hourAgo = new Date(deps.now.getTime() - 3_600_000).toISOString()
  if ((await queries.suggestionsSince(actor.userId, hourAgo)) >= settings.hourlyLimit) {
    throw new BillingNoteError('BILLING_NOTE_LIMIT', 429, `You have asked for ${settings.hourlyLimit} billing notes in the last hour, the firm's limit. Try again later.`)
  }

  const client = await queries.client(body.clientId)
  if (!client) throw new BillingNoteError('BILLING_NOTE_CLIENT_NOT_FOUND', 404, 'That client account was not found.')
  const matter = body.matterId ? await queries.clientMatter(client.id, body.matterId) : null
  if (body.matterId && !matter) throw new BillingNoteError('BILLING_NOTE_MATTER_NOT_FOR_CLIENT', 422, 'That matter does not belong to the client.')

  const choice = chooseGptModel((await deps.listModels()).models, deps.personalModelCode)
  if (!choice.model) throw new BillingNoteError('BILLING_NOTE_NO_MODEL', 409, 'No AI model is set up. Ask a super admin to choose a firm default model on the GPT Model Gateway.')
  const connection = await deps.connectionByCode(choice.model.gptCode)
  if (!connection) throw new BillingNoteError('BILLING_NOTE_NO_MODEL', 409, 'The chosen AI model no longer exists. Choose another in User Settings → Preferences.')

  const since = workstreamSince(body.context.workstreamMonths, deps.now)
  const [instructions, pastEntries, workstreamNotes] = await Promise.all([
    deps.readInstructions(),
    body.context.pastBilling ? queries.pastTimeEntries(client.id, settings.pastEntries) : Promise.resolve(null),
    since === undefined ? Promise.resolve(null) : queries.workstreamNotes(client.id, since, 200),
  ])
  const prompt = buildBillingNoteMessages({ instructions: instructions?.markdown ?? null, client, matter, body, pastEntries, workstreamNotes })

  const gptConnection = { connection: connection.connection, model: connection.model, krGptConnectionId: connection.krGptConnectionId, credentialName: connection.credentialName }
  const result = await deps.generate({
    requestId: actor.requestId,
    purpose: 'billing-note-suggestion',
    moduleName: 'krhomebase/workstream/billing-note',
    connection: gptConnection,
    messages: prompt.messages,
    maxOutputTokens: BILLING_NOTE_MAX_OUTPUT_TOKENS,
    metadata: {
      clientNumber: client.clientNumber,
      matterNumber: matter?.matterNumber ?? 'general',
      gptCode: choice.model.gptCode,
      pastBilling: body.context.pastBilling,
      workstreamMonths: body.context.workstreamMonths,
      pastEntries: prompt.sent.pastEntries,
      workstreamNotes: prompt.sent.workstreamNotes,
      instructions: prompt.sent.instructions,
    },
    requestedBy: { userId: actor.userId, ...(actor.email ? { email: actor.email } : {}) },
  })

  const suggestion = parseBillingNoteReply(result.text)
  const audit: AuditEntry = {
    requestId: actor.requestId,
    actorUserId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    resource: 'workstream',
    action: BILLING_NOTE_SUGGEST_ACTION,
    targetTable: 'client',
    targetId: client.id,
    clientId: client.id,
    newJson: {
      matterId: matter?.id ?? null,
      gptCode: choice.model.gptCode,
      context: body.context,
      sent: prompt.sent,
      totalTokens: result.usage.totalTokens,
      ...(result.attempts > 1 ? { attempts: result.attempts } : {}),
      // API patch 134: a reply that could not be read is marked, and the hourly limit leaves it out.
      ...(suggestion ? {} : { failed: 'BILLING_NOTE_REPLY_UNREADABLE', outcome: result.outcome }),
    },
  }
  await queries.audit(audit)
  if (!suggestion) {
    if (result.outcome === 'success') {
      await deps.reportRefusal?.({ code: 'BILLING_NOTE_REPLY_UNREADABLE', reason: 'The reply had no readable description.', replyText: result.text, messages: prompt.messages, connection: gptConnection })
    }
    throw unreadableReply(result.text, result.outcome === 'success' ? 'not_json' : result.outcome)
  }
  return {
    ...suggestion,
    model: { gptCode: choice.model.gptCode, name: choice.model.name },
    sent: prompt.sent,
    totalTokens: result.usage.totalTokens,
    totalCost: result.cost.total,
    modelMs: Math.round(result.latencyMs),
  }
}

/** The made-up client and matter a test names (no client's records are read). */
export const BILLING_NOTE_TEST_CLIENT = { clientNumber: '999', displayName: 'Sample Client (test)' } as const
export const BILLING_NOTE_TEST_MATTER = { matterNumber: '999.1', title: 'Estate Plan (test)' } as const

/** What a test needs; the route passes the real ones and the tests stand-ins. */
export interface BillingNoteTestDeps {
  /** Told which model is about to be called, so a failure can be explained (API patch 75). */
  onAttempt?(attempt: { provider: string; model: string }): void
  readInstructions(): Promise<AiInstructionFile | null>
  listModels(): Promise<GptModelChoicesData>
  connectionByCode(gptCode: string): Promise<GptModelConnection | null>
  generate(request: GptGenerateRequest): Promise<GptGenerateResult>
  audit(entry: AuditEntry): Promise<void>
  /** Milliseconds, for the elapsed time (Date.now). */
  clock(): number
}

/** Tests the billing note on a chosen model (the file comment). A reply that cannot be read is answered, not refused. */
export async function testBillingNote(deps: BillingNoteTestDeps, actor: BillingNoteActor, body: BillingNoteTestBody): Promise<BillingNoteTestData> {
  const started = deps.clock()
  const { models } = await deps.listModels()
  const chosen = body.gptCode ? models.find((model) => model.gptCode === body.gptCode) : models.find((model) => model.isDefault)
  if (!chosen) {
    throw new BillingNoteError('BILLING_NOTE_NO_MODEL', 409, body.gptCode ? 'That model is not on the GPT Model Gateway any more.' : 'No firm default model is set. Choose one on the GPT Model Gateway, or pick a model here.')
  }
  if (!chosen.usable) throw new BillingNoteError('BILLING_NOTE_NO_MODEL', 409, `KR Homebase cannot call ${chosen.name} (only Gemini, OpenAI and Cloudflare AI Gateway connections).`)
  const connection = await deps.connectionByCode(chosen.gptCode)
  if (!connection) throw new BillingNoteError('BILLING_NOTE_NO_MODEL', 409, 'That model is not on the GPT Model Gateway any more.')

  const instructions = await deps.readInstructions()
  const prompt = buildBillingNoteMessages({
    instructions: instructions?.markdown ?? null,
    client: BILLING_NOTE_TEST_CLIENT,
    matter: BILLING_NOTE_TEST_MATTER,
    body: { noteText: body.noteText, workDate: body.workDate, types: [] },
    pastEntries: body.samplePastEntries ? BILLING_NOTE_TEST_PAST_ENTRIES.map((entry) => ({ ...entry })) : null,
    workstreamNotes: null,
  })
  deps.onAttempt?.({ provider: connection.connection, model: connection.model })
  const result = await deps.generate({
    requestId: actor.requestId,
    purpose: 'billing-note-suggestion',
    moduleName: 'krhomebase/firm-settings/billing-note-test',
    connection: { connection: connection.connection, model: connection.model, krGptConnectionId: connection.krGptConnectionId, credentialName: connection.credentialName },
    messages: prompt.messages,
    maxOutputTokens: BILLING_NOTE_MAX_OUTPUT_TOKENS,
    metadata: { test: true, gptCode: chosen.gptCode, pastEntries: prompt.sent.pastEntries, instructions: prompt.sent.instructions },
    requestedBy: { userId: actor.userId, ...(actor.email ? { email: actor.email } : {}) },
  })
  await deps.audit({
    requestId: actor.requestId,
    actorUserId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    resource: 'firm_details',
    action: BILLING_NOTE_TEST_ACTION,
    targetTable: 'gpt_model_connection',
    targetId: chosen.gptCode,
    newJson: { gptCode: chosen.gptCode, sent: prompt.sent, totalTokens: result.usage.totalTokens },
  })
  return {
    suggestion: parseBillingNoteReply(result.text),
    replyText: result.text,
    model: { gptCode: chosen.gptCode, name: chosen.name },
    route: result.route,
    sent: { pastEntries: prompt.sent.pastEntries, instructions: prompt.sent.instructions },
    messages: prompt.messages,
    inputTokens: result.usage.inputTokens,
    outputTokens: result.usage.outputTokens,
    totalTokens: result.usage.totalTokens,
    totalCost: result.cost.total,
    modelMs: Math.round(result.latencyMs),
    elapsedMs: Math.max(0, Math.round(deps.clock() - started)),
  }
}
