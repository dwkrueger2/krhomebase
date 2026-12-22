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
 *     DELETE /v1/ai-keys/{keyId}               revokes a key (its owner or a super admin); with `permanent=true` deletes one
 *                                              that has no entries
 *     POST   /v1/ai-keys/{keyId}/skill-download  notes the version of the Claude skill just downloaded (its owner)
 *     GET    /v1/ai-keys/{keyId}/entries       the entries the key made, and which a person has changed since
 *     POST   /v1/ai-keys/{keyId}/wipe          the report (`confirm: false`), or removes the entries (`confirm: true`)
 *
 *   Connector routes (the key, through the connector Worker only):
 *     GET    /v1/ai/connector                  who the key belongs to, its label and limits, the skill's version
 *     GET    /v1/ai/clients?q=                 up to 8 clients by name or number, with their matters
 *     POST   /v1/ai/workstream-entries         adds one entry; a client is required
 */

import { z } from 'zod'
import { AI_ENTRY_LINKS_MAX, AiEntryLinkInput } from './aiEntryLinks.ts'
import { storedZip, utf8Bytes } from './storedZip.ts'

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
/** Open keys a person may hold at once (a key being replaced by Update skill is not counted). */
export const AI_KEY_MAX_OPEN = 5
/** After Update skill, the older key works until the new one is first used, and at most this many days. */
export const AI_KEY_REPLACE_DAYS = 7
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

/** Removing a key's entries together reaches back this many days (`aiKeyWipeWindow`). */
export const AI_KEY_WIPE_DAYS = 30
/** A revoked or ended key's entries may be removed together for this many days after it stopped. */
export const AI_KEY_WIPE_AFTER_END_DAYS = 7

export const AI_ENTRY_SUBJECT_MAX = 200
export const AI_ENTRY_NOTE_MAX = 4000
/** How far back an entry's time may be, in days. */
export const AI_ENTRY_MAX_DAYS_BACK = 7
/** Clients answered by one search. */
export const AI_CLIENT_SEARCH_MAX = 8

/** What calls the connector with a key: the downloaded Claude skill, MCP (Claude Code), or Actions (ChatGPT). */
export const AI_KEY_APPS = ['skill', 'mcp', 'actions'] as const
export const AiKeyApp = z.enum(AI_KEY_APPS)
export type AiKeyApp = z.infer<typeof AiKeyApp>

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
  lastUsedAt: z.string().nullable().describe('When the AI last used it (any call it was allowed), or null.'),
  skillDownloaded: z.string().nullable().describe('The version of the Claude skill downloaded with it, or null.'),
  lastApp: AiKeyApp.nullable().describe('What last used it: skill (the downloaded Claude skill), mcp (Claude Code) or actions (ChatGPT); null when not known yet.'),
  lastSkillVersion: z.string().nullable().describe('The version the downloaded skill reported on its last call, or null.'),
  replacedBy: z.string().nullable().describe('The id of the key made to replace it (Update skill), or null. While it is active it works until that key is first used.'),
  entryCount: z.number().int().min(0).describe('Entries it made that still exist.'),
  entriesLastHour: z.number().int().min(0).describe('Entries it made in the last hour.'),
  ownerUserId: z.string().describe('Whose key it is.'),
  ownerName: z.string().describe('Their name.'),
  wipeOpen: z.boolean().describe(`Whether its entries may be removed together now: while it is active, and for ${AI_KEY_WIPE_AFTER_END_DAYS} days after it was revoked or ended.`),
  wipeSince: z.string().describe(`Removing together reaches only entries made at or after this time (ISO; ${AI_KEY_WIPE_DAYS} days back).`),
  wipeClosesAt: z.string().nullable().describe('When removing together stops (ISO), or null while the key is active.'),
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
  suggestedLabel: z.string().describe('The label the form starts with: the viewer\'s first name, "API Key" and the next number ("Dan API Key_3").'),
})
export type AiKeysData = z.infer<typeof AiKeysData>

export const CreateAiKeyBody = z.object({
  label: AiKeyLabel,
  days: z
    .union([z.literal(30), z.literal(90), z.literal(180)])
    .optional()
    .describe(`How long the key lasts: 30, 90 or 180 days (default ${AI_KEY_DEFAULT_DAYS}).`),
  replaces: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .optional()
    .describe(`Update skill: the id of the person's own active key this one replaces. That key works until the new one is first used, and at most ${AI_KEY_REPLACE_DAYS} days.`),
})
export type CreateAiKeyBody = z.infer<typeof CreateAiKeyBody>

export const AiKeyCreatedData = z.object({
  key: AiKey,
  token: z.string().describe('The key itself. Shown this once; KR Homebase keeps only its SHA-256.'),
})
export type AiKeyCreatedData = z.infer<typeof AiKeyCreatedData>

export const AiKeyParams = z.object({ keyId: z.string().trim().min(1).max(80).describe('Key id (`aik_<uuid>`).') })

export const RevokeAiKeyQuery = z.object({
  permanent: z.enum(['true', 'false']).optional().describe('true: delete the key instead of revoking it. Only a key with no entries.'),
})

export const AiKeyRevokedData = z.object({
  key: AiKey.describe('The key after it was revoked, or as it was before it was deleted.'),
  deleted: z.boolean().describe('true: the key was deleted and is no longer in the list.'),
})
export type AiKeyRevokedData = z.infer<typeof AiKeyRevokedData>

/** The browser built and saved the Claude skill for a key. */
export const AiKeySkillDownloadBody = z.object({
  skillVersion: z
    .string()
    .regex(/^\d{1,4}\.\d{1,4}\.\d{1,4}$/, 'A version such as 1.1.1.')
    .describe('The version of the skill in the downloaded file.'),
})
export type AiKeySkillDownloadBody = z.infer<typeof AiKeySkillDownloadBody>

export const AiKeySkillDownloadData = z.object({ key: AiKey })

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
  skillNotice: z.string().optional().describe('Only for an out-of-date skill: what to tell the person.'),
})
export type AiConnectorWhoData = z.infer<typeof AiConnectorWhoData>

export const AiClientSearchQuery = z.object({
  q: z.string().trim().min(1).max(80).describe('A name (or part of one) or a client number.'),
})

export const AiClientMatch = z.object({
  clientId: z.string().describe('Client account id; send it back with the entry.'),
  clientNumber: z.string().describe('Client number, for example 107.'),
  name: z.string().describe('The client\'s name.'),
  practice: z.literal(true).optional().describe('True for a practice account: a made-up client for training, open to every staff member. Left out for a real client.'),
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
  note: z.string().trim().min(1).max(AI_ENTRY_NOTE_MAX).describe('What happened, in plain text. No passwords or Social Security numbers. Client 107 and Matter 107.2 become links to those records.'),
  activityAt: z.string().datetime().optional().describe(`When it happened (ISO time), not in the future and at most ${AI_ENTRY_MAX_DAYS_BACK} days back. Left out: now.`),
  links: z.array(AiEntryLinkInput).max(AI_ENTRY_LINKS_MAX).optional().describe(`Web addresses that belong to the entry (a Drive file, a Gmail message, a web page), at most ${AI_ENTRY_LINKS_MAX}; listed under the note.`),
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
  linkCount: z.number().int().min(0).describe('Links saved with it.'),
  openUrl: z.string().describe('The address that opens the entry in KR Homebase; give it to the person.'),
  skillNotice: z.string().optional().describe('Only for an out-of-date skill: what to tell the person.'),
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

/**
 * When a key's entries may be removed together (the requester, Dec 11, 2026: "If Key is revoked the user gets 1 Week
 * to delete entries in bulk, otherwise they can chose to delete entries in the last 30 days. Or they can delete the
 * entries manually"). Only entries made in the last `AI_KEY_WIPE_DAYS` days, and for a revoked or ended key only until
 * `AI_KEY_WIPE_AFTER_END_DAYS` days after it stopped. Older entries are removed one at a time in the WorkStream.
 */
export function aiKeyWipeWindow(key: { revokedAt: string | null; expiresAt: string }, now: Date): { open: boolean; since: string; closesAt: string | null } {
  const day = 24 * 60 * 60 * 1000
  const since = new Date(now.getTime() - AI_KEY_WIPE_DAYS * day).toISOString()
  const state = aiKeyState(key, now)
  if (state === 'active') return { open: true, since, closesAt: null }
  const ended = Date.parse(state === 'revoked' ? key.revokedAt! : key.expiresAt)
  const closesAt = new Date((Number.isNaN(ended) ? now.getTime() : ended) + AI_KEY_WIPE_AFTER_END_DAYS * day)
  return { open: now.getTime() < closesAt.getTime(), since, closesAt: closesAt.toISOString() }
}

/**
 * The label a new key starts with (the requester, Dec 11, 2026: "auto-populate a key suggested name and use the person's
 * first name API key and then call it _1, _2, etc."): "<first name> API Key_<n>", n one more than the highest number on
 * the person's labels of that form (revoked keys count, so a number is never used twice). A long name is cut so the label
 * keeps within `AI_KEY_LABEL_MAX`; no name gives "My API Key_<n>".
 */
export function suggestedAiKeyLabel(firstName: string | null | undefined, labels: readonly string[]): string {
  const name = (firstName ?? '').replace(/[\r\n\t<>]/g, '').trim().split(/\s+/)[0] || 'My'
  const numberOf = (label: string, base: string): number => {
    const match = label.trim().match(/_(\d+)$/)
    return match && label.trim().slice(0, -match[0].length).toLowerCase() === base.toLowerCase() ? Number(match[1]) : 0
  }
  const next = (base: string) => Math.max(0, ...labels.map((label) => numberOf(label, base))) + 1
  let base = `${name} API Key`
  let label = `${base}_${next(base)}`
  if (label.length > AI_KEY_LABEL_MAX) {
    base = `${name.slice(0, Math.max(1, AI_KEY_LABEL_MAX - ` API Key_${next(base)}`.length))} API Key`
    label = `${base}_${next(base)}`
  }
  return label
}

/** A label as it is compared with the person's other labels: capitals and extra spaces do not make it a different one. */
export function aiKeyLabelForm(label: string): string {
  return label.trim().replace(/\s+/g, ' ').toLowerCase()
}

/**
 * Why a label cannot be used for a new key, or null (the requester, Dec 12, 2026: "I don't want duplicate keys names").
 * Revoked and ended keys count, because their entries still show the label. Update skill is the one exception: the new
 * key takes the older key's label, so the badge on the person's entries stays the same.
 *
 * @param labels - Every label the person has.
 */
export function aiKeyLabelTaken(label: string, labels: readonly string[]): string | null {
  const form = aiKeyLabelForm(label)
  return labels.some((other) => aiKeyLabelForm(other) === form) ? `You already have a key named "${label.trim()}". Type another label (revoked keys count too).` : null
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

/**
 * Raised whenever the skill's words change, so `whoami` and the setup page show which one an AI has, and a downloaded
 * skill that is older is told so (`aiSkillNotice`). 1.1.0 (Dec 11, 2026): links, codes and the entry's address.
 * 1.1.1 (Dec 12, 2026): the sample entry holds a link, the script says what a refused entry got wrong, and an old skill
 * is updated with Update skill. 1.2.0 (Dec 12, 2026): every answer starts with the skill's version and the key used.
 */
export const AI_CONNECTOR_SKILL_VERSION = '1.2.0'

/** The header the connector Worker sets with the version of a downloaded skill (read from the script's User-Agent). */
export const AI_SKILL_VERSION_HEADER = 'x-kr-skill-version'

/** The header the connector Worker sets with what called it (`AiKeyApp`). */
export const AI_APP_HEADER = 'x-kr-ai-app'

/** The version in a downloaded skill's User-Agent (`krhomebase-skill/1.0.0`), or null for any other caller. */
export function aiSkillVersionOf(userAgent: string | null | undefined): string | null {
  return /\bkrhomebase-skill\/(\d{1,4}\.\d{1,4}\.\d{1,4})\b/.exec(userAgent ?? '')?.[1] ?? null
}

/** Whether a downloaded skill's version is older than the current one; false for anything that is not a version. */
export function aiSkillIsOlder(version: string | null | undefined): boolean {
  if (!version || !/^\d+\.\d+\.\d+$/.test(version)) return false
  const have = version.split('.').map(Number)
  const current = AI_CONNECTOR_SKILL_VERSION.split('.').map(Number)
  const at = have.findIndex((part, index) => part !== current[index])
  return at >= 0 && have[at]! < current[at]!
}

/**
 * The line an AI's answer starts with when it used this skill (the requester, Dec 12, 2026: a person with several keys
 * "won't know what is going on" otherwise): `KRHomebase-WorkStream Skill 1.2.0 - Key: "Dan API Key_3"`.
 */
export function aiSkillUseLine(label: string): string {
  return `KRHomebase-WorkStream Skill ${AI_CONNECTOR_SKILL_VERSION} - Key: "${label}"`
}

/**
 * What the AI tells the person when their downloaded skill is older than the current one, or undefined. A skill holds
 * its key, which KR Homebase shows only once, so the new skill comes with a new key (Update skill makes both). Claude by
 * MCP reads the current words at every connection and sends no version.
 *
 * @param label - The key's label, so a person with several keys knows which one to update.
 */
export function aiSkillNotice(version: string | null | undefined, label?: string): string | undefined {
  if (!aiSkillIsOlder(version)) return undefined
  return `Tell the person: your KR Homebase skill is version ${version}, and the current one is ${AI_CONNECTOR_SKILL_VERSION}. This one still works. To update it, open KR Homebase (User Settings, AI keys), press Update skill beside ${label ? `the key "${label}"` : 'this key'}, and upload the new file to Claude in place of this one.`
}

/** When to add an entry: the same words in both skills. */
const SKILL_WHEN = `## When to add an entry

- After you send an email for them about a client's matter: type \`Emails\`.
- After they tell you about a phone call with or about a client: type \`PhoneCalls\`.
- When they dictate a note about a client: type \`Notes\`.
- Only when the work is about a client of the firm. Never for personal matters.`

/** Links, codes and the answer: the same words in both skills. */
const SKILL_LINKS = `## Links and codes

- Put web addresses in \`links\`, not in the note: at most ${AI_ENTRY_LINKS_MAX}, each
  \`{"address": "https://...", "label": "Signed deed"}\`. Use the file's, email's or page's own address, from your tools or
  from the person. Never make an address up.
- Only https addresses are taken, and no short links (bit.ly and the like). When a link is refused
  (\`AI_LINK_NOT_ALLOWED\`) nothing was saved: tell the person why, ask for the right address, and try again.
- These words in a note become links to the record: \`Client 107\`, \`Matter 107.2\`, \`WS #SHZ7GWE\`, \`Task #T4K9QWS\`,
  \`Lead L012\`. Write one only when the person or KR Homebase gave it to you. Never guess a code.

## After it is saved

Tell the person the entry was added, with its WSID and its \`openUrl\` as a link: it opens the entry in KR Homebase. When
an answer holds \`skillNotice\`, tell them that once too.`

/** What never to do: the same words in both skills. */
const SKILL_NEVER = `## Never

- Never put passwords, Social Security numbers, bank or card numbers in a subject or a note.
- Never add the same entry twice, and never add entries the person did not ask for or describe.
- Never add more than a few entries in a row without the person asking.`

/** The refusals both skills explain; `keyInvalid` is the last line, which differs. */
function skillRefusals(keyInvalid: string): string {
  return `## When KR Homebase refuses

Say plainly why, in the person's words:
- **Signed out** (\`AI_KEY_OWNER_SIGNED_OUT\`): "Sign in to KR Homebase and open the WorkStream, then ask me again."
- **No client** or **client not found**: ask which client it is.
- **Limit reached** (\`AI_KEY_LIMIT\`): say when it opens again; add nothing more until then.
- **Key not valid** (\`AI_KEY_INVALID\`): ${keyInvalid}`
}

/**
 * The skill the connector gives every AI: as the MCP server's instructions (sent on every connect), as an MCP prompt,
 * as `SKILL.md` to download, and in the ChatGPT setup. Kept here so the API, the Worker and the tests read one text.
 * It holds no key; the personal skill (below) does.
 */
export const AI_CONNECTOR_SKILL = `---
name: krhomebase-workstream
description: Records emails, phone calls and notes in the KR Homebase WorkStream for the person using this AI, through the KR Homebase connector. Use it after sending an email for them, after a call they describe, or when they dictate a note about a client.
---

# KR Homebase WorkStream (skill version ${AI_CONNECTOR_SKILL_VERSION})

You can add entries to the KR Homebase WorkStream for the person you are helping, through the KR Homebase connector
tools \`find_client\`, \`log_workstream_entry\` and \`whoami\`. Every entry is saved as theirs, with the label of their key
on it, and they see it arrive on their WorkStream screen.

${SKILL_WHEN}

## How

1. Find the client with \`find_client\` (a name or a client number). Never guess a client and never make one up.
2. One match: use it. Several: ask the person which one, naming each with its number. None: tell them, and add nothing.
3. Choose the matter only when the person named one (a number such as 107.2); otherwise leave it out and the client's
   general matter is used.
4. Call \`log_workstream_entry\` with the client, the type, a short subject (under 80 characters is best) and a plain note
   of what happened: who, what, and any next step. For an email, say who it went to and what it said in a sentence or two.
5. Make a new \`requestKey\` for each entry (for example the date and a few random letters). If a call fails and you try
   again, send the same \`requestKey\`, so the entry is not saved twice.

${SKILL_LINKS}

Start that answer with the skill and the key you used, on a line of its own (\`label\` is in the answer of
\`log_workstream_entry\` and of \`whoami\`), because the person may have several keys:

${aiSkillUseLine('<label>')}

${SKILL_NEVER}

${skillRefusals(`the key was revoked or has ended; they make a new one in KR Homebase under
  User Settings → AI keys.`)}
`

// ---------------------------------------------------------------------------------------------------------------------
// The personal skill: a Claude skill that carries one person's key
// ---------------------------------------------------------------------------------------------------------------------
//
// The requester, Dec 11, 2026: the person downloads a skill with their key in it and uploads it to Claude ("You got
// agent skill, you got a private file inside of it. It's a little bit insecure, but I don't think it's a lot
// insecure"), with no notice to the owner and no approval list ("We still have the delete option in Workstream").
// Claude runs the skill's script in its code sandbox, which must be allowed to reach the connector's address. The
// browser builds the ZIP at the moment the key is shown (the key is never sent anywhere else). The API's checks are
// the protection: a copied skill works only while the key's owner is signed in to KR Homebase, within the limits, and
// stops the moment the key is revoked.

/** The folder inside the personal skill's ZIP (the skill's `name`). */
export const AI_PERSONAL_SKILL_FOLDER = 'krhomebase-workstream'

/**
 * The script inside the personal skill, `scripts/krhomebase.py`: Python's own library only, nothing to install. It prints
 * the skill and the key's label first, also before a refusal (`aiSkillUseLine`).
 */
export function aiPersonalSkillScript(origin: string, label: string): string {
  return `#!/usr/bin/env python3
"""KR Homebase WorkStream: find a client, or add an entry, with this skill's key.

  python3 krhomebase.py whoami
  python3 krhomebase.py find "Ann Client"        (a name, part of one, or a client number)
  python3 krhomebase.py log < entry.json         (one JSON object: client, type, subject, note, requestKey;
                                                  matter, activityAt and links are optional)

Prints the skill and the key it uses, then KR Homebase's answer as JSON. A refusal prints CODE: sentence and ends with 1; no connection ends with 2.
Skill version ${AI_CONNECTOR_SKILL_VERSION}.
"""
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

ORIGIN = "${origin}"
USING = ${JSON.stringify(aiSkillUseLine(oneLine(label)))}
KEY_FILE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "key.txt")


def read_key():
    with open(KEY_FILE, encoding="utf-8") as handle:
        return handle.read().strip()


def call(method, path, body=None):
    data = None if body is None else json.dumps(body).encode("utf-8")
    request = urllib.request.Request(ORIGIN + path, data=data, method=method)
    request.add_header("Authorization", "Bearer " + read_key())
    request.add_header("Accept", "application/json")
    request.add_header("User-Agent", "krhomebase-skill/${AI_CONNECTOR_SKILL_VERSION}")
    if data is not None:
        request.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as failure:
        try:
            answer = json.loads(failure.read().decode("utf-8"))
        except ValueError:
            answer = {}
        error = answer.get("error") or {}
        print(str(error.get("code") or "HTTP_" + str(failure.code)) + ": " + str(error.get("message") or "KR Homebase refused the call."))
        # What each field got wrong, when KR Homebase says (VALIDATION_FAILED).
        details = error.get("details")
        for issue in (details if isinstance(details, list) else [])[:5]:
            if isinstance(issue, dict) and issue.get("message"):
                print("- " + (".".join(str(part) for part in issue.get("path") or []) or "entry") + ": " + str(issue["message"]))
        sys.exit(1)
    except urllib.error.URLError as failure:
        print("NOT_REACHED: KR Homebase could not be reached (" + str(failure.reason) + "). Claude's settings may need to allow " + ORIGIN + " (Capabilities, network access).")
        sys.exit(2)


def main(arguments):
    command = arguments[1] if len(arguments) > 1 else ""
    if command in ("whoami", "find", "log"):
        print(USING, flush=True)
    if command == "whoami":
        answer = call("GET", "/actions/whoami")
    elif command == "find":
        words = " ".join(arguments[2:]).strip()
        if not words:
            print("Give a name or a client number to find.")
            sys.exit(2)
        answer = call("GET", "/actions/clients?q=" + urllib.parse.quote(words))
    elif command == "log":
        answer = call("POST", "/actions/workstream-entries", json.loads(sys.stdin.read()))
    else:
        print(__doc__)
        sys.exit(2)
    print(json.dumps(answer.get("data", answer), indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv)
`
}

/** A label on one line. */
function oneLine(label: string): string {
  return label.replace(/[\r\n]+/g, ' ').trim()
}

/** The personal skill's `SKILL.md`, naming the key's label. */
export function aiPersonalSkillMarkdown(label: string, origin: string): string {
  const named = oneLine(label)
  return `---
name: ${AI_PERSONAL_SKILL_FOLDER}
description: Records emails, phone calls and notes in the KR Homebase WorkStream for the person who uploaded this skill (key "${named}"), by running its script. Use it after sending an email for them, after a call they describe, or when they dictate a note about a client.
---

# KR Homebase WorkStream (skill version ${AI_CONNECTOR_SKILL_VERSION}, key "${named}")

This skill carries the KR Homebase key "${named}" of the person who uploaded it (\`key.txt\`). With it you can add
entries to their KR Homebase WorkStream. Every entry is saved as theirs, with the badge "${aiBadgeWords(named)}", and
they see it arrive on their WorkStream screen. Never show, print or repeat the key itself; its name may be shown.

## Say which key you used

Each time you use this skill, start your answer to the person with this line, then say what happened:

${aiSkillUseLine(named)}

The script prints the same line first. Give it also when KR Homebase refuses: the person may have several keys, each in
its own copy of this skill, and the line tells them which one you used.

${SKILL_WHEN}

## How

Run the script in this skill's folder, \`scripts/krhomebase.py\`, with Python 3 (nothing to install).

1. Find the client: \`python3 scripts/krhomebase.py find "Ann Client"\` (a name or a client number). Never guess a
   client and never make one up.
2. One match: use it. Several: ask the person which one, naming each with its number. None: tell them, and add nothing.
3. Choose the matter only when the person named one (a number such as 107.2); otherwise leave it out and the client's
   general matter is used.
4. Add the entry by giving the script one JSON object on its input:

   \`\`\`
   python3 scripts/krhomebase.py log <<'JSON'
   {"client": "107", "type": "PhoneCalls", "subject": "Call about the deed", "note": "Ann called about the deed; she wants a copy mailed by Friday.", "links": [{"address": "https://drive.google.com/file/d/abc/view", "label": "Signed deed"}], "requestKey": "2026-12-11-k7Qp"}
   JSON
   \`\`\`

   \`client\` is the client number or the \`clientId\` from find; \`type\` is \`Emails\`, \`PhoneCalls\` or \`Notes\`; keep the
   subject short (under 80 characters is best) and the note plain: who, what, and any next step. Add \`"matter"\` only
   as above, \`"activityAt"\` (ISO time) only when it happened earlier than now, and \`"links"\` only for real addresses
   (below); leave them out otherwise.
5. Make a new \`requestKey\` for each entry (the date and a few random letters). If the script fails and you run it
   again for the same entry, send the same \`requestKey\`, so the entry is not saved twice.

\`python3 scripts/krhomebase.py whoami\` says whose key this is, if you need to check.

${SKILL_LINKS}

${SKILL_NEVER}
- Never share this skill or copy it to another person's Claude: anyone with it can add entries in this person's
  name while they are signed in to KR Homebase.

${skillRefusals(`this key was revoked or has ended. Tell the person to make a new key in KR Homebase
  (User Settings → AI keys), press **Download Claude skill** there, remove this skill from Claude and upload the new
  one. If they updated the skill already, this is the old copy: they remove it from Claude and keep the new one.
- **Entry not understood** (\`VALIDATION_FAILED\`): the lines under it name each field and what is wrong. Correct it and
  send it again with the same \`requestKey\`; nothing was saved.`)}
- **Not reached** (\`NOT_REACHED\`): Claude's code cannot reach ${origin}. Tell the person to allow it in Claude's
  settings (Capabilities: code execution with network access, and ${origin.replace(/^https?:\/\//, '')} as an allowed
  domain; on a Team or Enterprise plan an owner sets this for the firm).
`
}

/** The personal skill's files, inside its folder. */
export function aiPersonalSkillFiles(input: { origin: string; token: string; label: string }): { path: string; bytes: Uint8Array }[] {
  return [
    { path: `${AI_PERSONAL_SKILL_FOLDER}/SKILL.md`, bytes: utf8Bytes(aiPersonalSkillMarkdown(input.label, input.origin)) },
    { path: `${AI_PERSONAL_SKILL_FOLDER}/scripts/krhomebase.py`, bytes: utf8Bytes(aiPersonalSkillScript(input.origin, input.label)) },
    { path: `${AI_PERSONAL_SKILL_FOLDER}/key.txt`, bytes: utf8Bytes(`${input.token}\n`) },
  ]
}

/** The personal skill as a ZIP, ready to upload to Claude. */
export function aiPersonalSkillZip(input: { origin: string; token: string; label: string }): Uint8Array<ArrayBuffer> {
  return storedZip(aiPersonalSkillFiles(input))
}

/** The download's file name: `krhomebase-workstream-dans-claude.zip`. */
export function aiPersonalSkillFileName(label: string): string {
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
  return `${AI_PERSONAL_SKILL_FOLDER}${slug ? `-${slug}` : ''}.zip`
}
