// file: packages/contracts/src/aiConnector.ts
/**
 * AI connector keys: a person's Claude or ChatGPT adds WorkStream entries for them (API patch 135, web patch 701,
 * migration 159; plan `docs/24_AI_Connector_Plan.md`; the requester, Dec 10, 2026).
 *
 * Each staff member makes their own keys (User Settings → AI keys). A key is shown once and only its SHA-256 is stored.
 * The AI calls the public door `krhomebase-ai-connector` (`ai.krhomebase.com`: MCP for Claude, actions for ChatGPT),
 * which forwards to the API with the header `x-kr-gateway: ai-connector`. The API checks the key, that its owner is an
 * active staff user who is **signed in to KR Homebase now** (the requester's rule: the person sees the entries arrive),
 * and the key's limits, then saves the entry by the WorkStream rules as its owner. Every entry a key made carries the
 * key's label as a badge ("AI · Dan's GPT").
 *
 *   Owner routes (the session; staff roles):
 *     GET    /v1/ai-keys                       the person's keys (a super admin: everyone's, `all=true`)
 *     POST   /v1/ai-keys                       makes a key; answers it once
 *     DELETE /v1/ai-keys/{keyId}               revokes a key (its owner or a super admin)
 *     GET    /v1/ai-keys/{keyId}/entries       the entries the key made, and which a person has changed since
 *     POST   /v1/ai-keys/{keyId}/wipe          the report (`confirm: false`), or removes the entries (`confirm: true`)
 *
 *   Connector routes (the key, through the connector Worker only):
 *     GET    /v1/ai/connector                  who the key belongs to, its label and limits, the skill's version
 *     GET    /v1/ai/clients?q=                 up to 8 clients by name or number, with their matters
 *     POST   /v1/ai/workstream-entries         adds one entry; a client is required
 */

import { z } from 'zod'

/** Every key starts with this, so a pasted key is easy to recognize (and to find if it leaks). */
export const AI_KEY_PREFIX = 'krai_'
/** The value of `x-kr-gateway` the connector Worker sets; the web app strips the header from browser requests. */
export const AI_CONNECTOR_GATEWAY = 'ai-connector'
/** The public door's address. */
export const AI_CONNECTOR_ORIGIN = 'https://ai.krhomebase.com'

export const AI_KEY_LABEL_MIN = 2
/** Kept short: the label is drawn on every entry the key makes (the requester: "keep this label really pretty short"). */
export const AI_KEY_LABEL_MAX = 24
/** How long a new key lasts, in days. */
export const AI_KEY_DAYS = [30, 90, 180] as const
export const AI_KEY_DEFAULT_DAYS = 90
/** Open keys a person may hold at once. */
export const AI_KEY_MAX_OPEN = 5
/** Entries a key may make in an hour and in a day. */
export const AI_KEY_HOURLY_LIMIT = 20
export const AI_KEY_DAILY_LIMIT = 100
/** Refused calls in an hour that stop a key (revoked, reason `runaway`). */
export const AI_KEY_RUNAWAY_REFUSALS = 30

/** The entry types a key may add: Email, Phone call, Note. */
export const AI_CONNECTOR_TYPES = ['Emails', 'PhoneCalls', 'Notes'] as const
export const AiConnectorType = z.enum(AI_CONNECTOR_TYPES)
export type AiConnectorType = z.infer<typeof AiConnectorType>
/** The words the AI uses for each type. */
export const AI_CONNECTOR_TYPE_WORDS: Record<AiConnectorType, string> = { Emails: 'email', PhoneCalls: 'phone call', Notes: 'note' }

export const AI_ENTRY_SUBJECT_MAX = 200
export const AI_ENTRY_NOTE_MAX = 4000
/** How far back an entry's time may be, in days. */
export const AI_ENTRY_MAX_DAYS_BACK = 7
/** Clients answered by one search. */
export const AI_CLIENT_SEARCH_MAX = 8

/** Why a key is no longer usable. */
export const AI_KEY_REVOKED_REASONS = ['owner', 'super_admin', 'runaway'] as const
export const AiKeyRevokedReason = z.enum(AI_KEY_REVOKED_REASONS)

/** A label: trimmed, 2 to 24 characters, no line breaks. */
export const AiKeyLabel = z
  .string()
  .trim()
  .min(AI_KEY_LABEL_MIN)
  .max(AI_KEY_LABEL_MAX)
  .regex(/^[^\r\n\t<>]+$/, 'One line, without < or >.')
  .describe(`Shown on every entry the key makes, for example "Dan's GPT" (${AI_KEY_LABEL_MIN} to ${AI_KEY_LABEL_MAX} characters).`)

/** The AI's own key for one request: a retry with the same key never saves a second entry. */
export const AiRequestKey = z
  .string()
  .trim()
  .min(6)
  .max(80)
  .regex(/^[A-Za-z0-9_-]+$/, 'Letters, digits, - and _ only.')
  .describe('A key the AI makes for this entry (letters, digits, - and _). Sent again with a retry, it answers the entry already saved.')

// ---------------------------------------------------------------------------------------------------------------------
// Owner routes
// ---------------------------------------------------------------------------------------------------------------------

export const AiKeyState = z.enum(['active', 'expired', 'revoked'])

export const AiKey = z.object({
  id: z.string().describe('Key id (`aik_<uuid>`), never the key itself.'),
  label: z.string().describe('The label drawn on its entries.'),
  hint: z.string().describe('The key\'s last four characters.'),
  state: AiKeyState.describe('active, expired or revoked.'),
  createdAt: z.string().describe('When it was made (ISO time).'),
  expiresAt: z.string().describe('When it stops working (ISO time).'),
  revokedAt: z.string().nullable().describe('When it was revoked, or null.'),
  revokedReason: AiKeyRevokedReason.nullable().describe('owner, super_admin or runaway (stopped for too many refused calls).'),
  lastUsedAt: z.string().nullable().describe('When the AI last used it, or null.'),
  entryCount: z.number().int().min(0).describe('Entries it made that still exist.'),
  entriesLastHour: z.number().int().min(0).describe('Entries it made in the last hour.'),
  ownerUserId: z.string().describe('Whose key it is.'),
  ownerName: z.string().describe('Their name.'),
})
export type AiKey = z.infer<typeof AiKey>

export const AiKeyLimits = z.object({
  hourly: z.number().int().describe('Entries a key may make in an hour.'),
  daily: z.number().int().describe('Entries a key may make in a day.'),
  maxOpen: z.number().int().describe('Open keys a person may hold.'),
  labelMax: z.number().int().describe('The longest label.'),
})

export const AiKeysQuery = z.object({
  all: z.enum(['true', 'false']).optional().describe('A super admin: true lists everyone\'s keys.'),
})

export const AiKeysData = z.object({
  keys: z.array(AiKey).describe('The keys, newest first.'),
  limits: AiKeyLimits,
  connectorOrigin: z.string().describe('The public door\'s address, for the setup steps.'),
  isSuperAdmin: z.boolean().describe('Whether the viewer may list and revoke everyone\'s keys.'),
})
export type AiKeysData = z.infer<typeof AiKeysData>

export const CreateAiKeyBody = z.object({
  label: AiKeyLabel,
  days: z
    .union([z.literal(30), z.literal(90), z.literal(180)])
    .optional()
    .describe(`How long the key lasts: 30, 90 or 180 days (default ${AI_KEY_DEFAULT_DAYS}).`),
})
export type CreateAiKeyBody = z.infer<typeof CreateAiKeyBody>

export const AiKeyCreatedData = z.object({
  key: AiKey,
  token: z.string().describe('The key itself. Shown this once; KR Homebase keeps only its SHA-256.'),
})
export type AiKeyCreatedData = z.infer<typeof AiKeyCreatedData>

export const AiKeyParams = z.object({ keyId: z.string().trim().min(1).max(80).describe('Key id (`aik_<uuid>`).') })

export const AiKeyRevokedData = z.object({ key: AiKey })

/** One entry a key made. */
export const AiKeyEntry = z.object({
  wsid: z.string().describe('The entry\'s WSID.'),
  clientNumber: z.string().nullable().describe('Its client number.'),
  clientName: z.string().nullable().describe('Its client\'s name.'),
  subgroup: z.string().describe('Its main type.'),
  title: z.string().describe('Its subject.'),
  createdAt: z.string().describe('When the key made it (ISO time).'),
  keptBecause: z
    .array(z.enum(['edited', 'comments', 'time-entry', 'task']))
    .describe('Why a wipe keeps it: a person edited it, commented on it, made a time entry from it or gave it a task. Empty: a wipe removes it.'),
})
export type AiKeyEntry = z.infer<typeof AiKeyEntry>

export const AiKeyEntriesData = z.object({
  key: AiKey,
  entries: z.array(AiKeyEntry).describe('Newest first, at most 500.'),
})
export type AiKeyEntriesData = z.infer<typeof AiKeyEntriesData>

export const AiKeyWipeBody = z.object({
  since: z.string().datetime().nullable().optional().describe('Only entries the key made at or after this time (ISO); left out or null: all of them.'),
  confirm: z.boolean().describe('false: the report only. true: remove the entries the report says are removed.'),
})
export type AiKeyWipeBody = z.infer<typeof AiKeyWipeBody>

export const AiKeyWipeData = z.object({
  confirmed: z.boolean().describe('Whether entries were removed (false: this is the report).'),
  removed: z.array(AiKeyEntry).describe('Entries removed, or that would be.'),
  kept: z.array(AiKeyEntry).describe('Entries kept because a person changed them, with why.'),
})
export type AiKeyWipeData = z.infer<typeof AiKeyWipeData>

// ---------------------------------------------------------------------------------------------------------------------
// Connector routes
// ---------------------------------------------------------------------------------------------------------------------

export const AiConnectorWhoData = z.object({
  person: z.string().describe('Whose key it is (their name).'),
  label: z.string().describe('The key\'s label, drawn on its entries.'),
  expiresAt: z.string().describe('When the key stops working.'),
  limits: AiKeyLimits,
  types: z.array(AiConnectorType).describe('The entry types the key may add.'),
  skillVersion: z.string().describe('The version of the skill the connector serves.'),
})
export type AiConnectorWhoData = z.infer<typeof AiConnectorWhoData>

export const AiClientSearchQuery = z.object({
  q: z.string().trim().min(1).max(80).describe('A name (or part of one) or a client number.'),
})

export const AiClientMatch = z.object({
  clientId: z.string().describe('Client account id; send it back with the entry.'),
  clientNumber: z.string().describe('Client number, for example 107.'),
  name: z.string().describe('The client\'s name.'),
  matters: z
    .array(z.object({
        matterId: z.string().describe('Matter id; send it back with the entry.'),
        matterNumber: z.string().describe('Matter number, for example 107.2.'),
        title: z.string().nullable().describe('Its title.'),
      }))
    .describe('Its open matters (number and title), the general matter (.0) first.'),
})
export type AiClientMatch = z.infer<typeof AiClientMatch>

export const AiClientSearchData = z.object({
  matches: z.array(AiClientMatch).describe(`Up to ${AI_CLIENT_SEARCH_MAX} clients, best first. More than one: ask the person which.`),
})
export type AiClientSearchData = z.infer<typeof AiClientSearchData>

export const AiEntryBody = z.object({
  client: z.string().trim().min(1).max(120).describe('The client: its id from find_client, or its client number. Required.'),
  matter: z.string().trim().min(1).max(120).optional().describe('The matter: its id or number (107.2). Left out: the client\'s general matter (.0).'),
  type: AiConnectorType.describe('Emails (an email sent or received), PhoneCalls or Notes.'),
  subject: z.string().trim().min(1).max(AI_ENTRY_SUBJECT_MAX).describe('A short subject line.'),
  note: z.string().trim().min(1).max(AI_ENTRY_NOTE_MAX).describe('What happened, in plain text. No passwords or Social Security numbers.'),
  activityAt: z.string().datetime().optional().describe(`When it happened (ISO time), not in the future and at most ${AI_ENTRY_MAX_DAYS_BACK} days back. Left out: now.`),
  requestKey: AiRequestKey,
})
export type AiEntryBody = z.infer<typeof AiEntryBody>

export const AiEntryData = z.object({
  wsid: z.string().describe('The entry\'s WSID.'),
  created: z.boolean().describe('false: this request key was already used, and this is the entry it saved.'),
  clientNumber: z.string().nullable().describe('Its client number.'),
  clientName: z.string().nullable().describe('Its client\'s name.'),
  matterNumber: z.string().nullable().describe('Its matter number.'),
  label: z.string().describe('The badge drawn on it.'),
})
export type AiEntryData = z.infer<typeof AiEntryData>

/** The AI badge of a WorkStream entry a key made (`WorkstreamActivity.aiKey`). */
export const WorkstreamAiKey = z.object({
  id: z.string().describe('The key\'s id.'),
  label: z.string().describe('Its label ("Dan\'s GPT").'),
  ownerUserId: z.string().describe('Whose key it is.'),
})
export type WorkstreamAiKey = z.infer<typeof WorkstreamAiKey>

/** The words of the badge: "AI · Dan's GPT". */
export function aiBadgeWords(label: string): string {
  return `AI · ${label}`
}

/** The state of a key at `now`. */
export function aiKeyState(key: { revokedAt: string | null; expiresAt: string }, now: Date): z.infer<typeof AiKeyState> {
  if (key.revokedAt) return 'revoked'
  return Date.parse(key.expiresAt) <= now.getTime() ? 'expired' : 'active'
}

/** Whether a text looks like an AI connector key (`krai_` and 43 base64url characters). */
export function looksLikeAiKey(value: string): boolean {
  return /^krai_[A-Za-z0-9_-]{43}$/.test(value)
}

// ---------------------------------------------------------------------------------------------------------------------
// The skill
// ---------------------------------------------------------------------------------------------------------------------

/** Raised whenever the skill's words change, so `whoami` and the setup page show which one an AI has. */
export const AI_CONNECTOR_SKILL_VERSION = '1.0.0'

/**
 * The skill the connector gives every AI: as the MCP server's instructions (sent on every connect), as an MCP prompt,
 * as `SKILL.md` to download, and in the ChatGPT setup. Kept here so the API, the Worker and the tests read one text.
 */
export const AI_CONNECTOR_SKILL = `---
name: krhomebase-workstream
description: Records emails, phone calls and notes in the KR Homebase WorkStream for the person using this AI, through the KR Homebase connector. Use it after sending an email for them, after a call they describe, or when they dictate a note about a client.
---

# KR Homebase WorkStream (skill version ${AI_CONNECTOR_SKILL_VERSION})

You can add entries to the KR Homebase WorkStream for the person you are helping, through the KR Homebase connector
tools \`find_client\`, \`log_workstream_entry\` and \`whoami\`. Every entry is saved as theirs, with the label of their key
on it, and they see it arrive on their WorkStream screen.

## When to add an entry

- After you send an email for them about a client's matter: type \`Emails\`.
- After they tell you about a phone call with or about a client: type \`PhoneCalls\`.
- When they dictate a note about a client: type \`Notes\`.
- Only when the work is about a client of the firm. Never for personal matters.

## How

1. Find the client with \`find_client\` (a name or a client number). Never guess a client and never make one up.
2. One match: use it. Several: ask the person which one, naming each with its number. None: tell them, and add nothing.
3. Choose the matter only when the person named one (a number such as 107.2); otherwise leave it out and the client's
   general matter is used.
4. Call \`log_workstream_entry\` with the client, the type, a short subject (under 80 characters is best) and a plain note
   of what happened: who, what, and any next step. For an email, say who it went to and what it said in a sentence or two.
5. Make a new \`requestKey\` for each entry (for example the date and a few random letters). If a call fails and you try
   again, send the same \`requestKey\`, so the entry is not saved twice.
6. Tell the person the entry was added and give its WSID.

## Never

- Never put passwords, Social Security numbers, bank or card numbers in a subject or a note.
- Never add the same entry twice, and never add entries the person did not ask for or describe.
- Never add more than a few entries in a row without the person asking.

## When KR Homebase refuses

Say plainly why, in the person's words:
- **Signed out** (\`AI_KEY_OWNER_SIGNED_OUT\`): "Sign in to KR Homebase and open the WorkStream, then ask me again."
- **No client** or **client not found**: ask which client it is.
- **Limit reached** (\`AI_KEY_LIMIT\`): say when it opens again; add nothing more until then.
- **Key not valid** (\`AI_KEY_INVALID\`): the key was revoked or has ended; they make a new one in KR Homebase under
  User Settings → AI keys.
`
