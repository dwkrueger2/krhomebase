// file: apps/web/features/communications/communicationTypes.ts
/**
 * Production-facing data contracts shared by the communications components.
 *
 * Ported from the old `hb-components/KR-Communications/CommunicationTypes.ts`, plus the small helpers that sat at the
 * top of the old `CommunicationsPanel.client.tsx` (the user from the session, initials, the date label, the subject
 * from the first line). Unchanged: `parseWorkstreamSlashCommands`, the option labels
 * and their order, the Client / Lead / Internal states.
 *
 * Changed:
 * - The activity type is the contract's `WorkstreamSubgroup` (`@krhomebase/contracts`), the same seven values.
 * - Each option names an icon (`CommunicationActivityIconName`, drawn by `CommunicationActivityIcon`) instead of a
 *   text glyph (☎ ✉ ▤ ✓ ⇩ ⇧ ◌), which the icon rule no longer allows (apps/web/AGENTS.md, "Icons live in one place").
 * - `CommunicationEntry` drops the reactions and quotes, which the API has never stored, and gains `subject`,
 *   `attachments` (the entry's linked document) and `assigneeLabel`, which the API returns.
 * - `communicationEntryFromActivity` reads the new API's camelCase `WorkstreamActivity` instead of the old raw row,
 *   names the author from `performedByLabel`, and labels each entry with its client, matter or lead (the firm feed
 *   mixes every client).
 * - Nov 18, 2026 (FB-0016, web patch 570): an entry carries every type it has (`activityTypes`, the main one first);
 *   the task's assignee shows when Task is any of them.
 * - Nov 18, 2026 (web patch 571): an entry carries what its source label follows (`sourceTarget`: the client's detail,
 *   else the lead, with a hover naming the client: "Open Client 090 Best In Class"), so the thread draws a code link.
 * - Dec 3, 2026 (web patch 638): the note cleaner kept here is gone; contracts `cleanNoteHtml` is the one the API uses.
 */

import type { WorkstreamActivity, WorkstreamSubgroup } from '@krhomebase/contracts'

export type WorkstreamCommunicationActivityType = WorkstreamSubgroup
export type CommunicationClientState = 'Client' | 'Lead' | 'Internal'

/** The icon drawn beside an activity type (see `components/CommunicationActivityIcon.client.tsx`). */
export type CommunicationActivityIconName = 'phone' | 'mail' | 'note' | 'check' | 'download' | 'upload' | 'progress'

export interface ParsedWorkstreamSlashCommands {
  body: string
  activityType: WorkstreamCommunicationActivityType
  activityCommand: string | null
  subject: string | null
}

/** Interprets the compact commands supported by the WorkStream composer. */
export function parseWorkstreamSlashCommands(
  input: string,
  fallbackActivityType: WorkstreamCommunicationActivityType,
): ParsedWorkstreamSlashCommands {
  let body = input.trim()
  let activityType = fallbackActivityType
  let activityCommand: string | null = null
  let subject: string | null = null
  const subjectMatch = body.match(/^\/sub:\s*(?:\[([^\]]+)\]|([^\n]+))\s*/i)
  if (subjectMatch) {
    subject = (subjectMatch[1] ?? subjectMatch[2] ?? '').trim().slice(0, 160) || null
    body = body.slice(subjectMatch[0].length).trim()
  }
  const commandMatch = body.match(/^\/(email|pc|phonecall|note|n|t|task|received|sent|wip)\b\s*/i)
  if (commandMatch) {
    const command = commandMatch[1]!.toLowerCase()
    activityCommand = command
    activityType = command === 'email' ? 'Emails'
      : command === 'pc' || command === 'phonecall' ? 'PhoneCalls'
        : command === 't' || command === 'task' ? 'Tasks'
          : command === 'received' ? 'ReceivedFiles'
            : command === 'sent' ? 'SentFiles'
              : command === 'wip' ? 'WIP' : 'Notes'
    body = body.slice(commandMatch[0].length).trim()
  }
  return { body, activityType, activityCommand, subject }
}

/**
 * The saved subject: the `/sub:` subject when one was typed, otherwise the first line of the note (spaces folded),
 * otherwise "<type label> communication"; never longer than 160 characters. Moved unchanged from the old panel.
 */
export function subjectFromBody(body: string, activityType: WorkstreamCommunicationActivityType, explicitSubject?: string | null): string {
  if (explicitSubject) return explicitSubject
  const label = WORKSTREAM_COMMUNICATION_ACTIVITY_OPTIONS.find((option) => option.value === activityType)?.label ?? 'Communication'
  const firstLine = body.split(/\r?\n/, 1)[0]?.trim().replace(/\s+/g, ' ')
  return (firstLine || `${label} communication`).slice(0, 160)
}

export interface CommunicationUser {
  id: string
  name: string
  handle: string
  role: string
  initials: string
  avatarTone: 'gold' | 'blue' | 'teal' | 'rose'
}

/** A linked document shown under an entry (new: from the API's `documentUrl` and `documentLabel`). */
export interface CommunicationAttachment {
  label: string
  url: string
}

export interface CommunicationEntry {
  wsid: string
  author: CommunicationUser
  createdAt?: string
  createdLabel: string
  edited?: boolean
  /**
   * "internal" only for an entry saved on the firm's own account (client 050, `INTERNAL_CLIENT_NUMBER`); null for a
   * client's or a lead's entry. Before web patch 688 every entry said "Internal", also one saved on a client's matter
   * (the requester, Dec 8, 2026: "the workstream note continues to say internal when it should be attached to the
   * matter").
   */
  direction: 'inbound' | 'outbound' | 'internal' | null
  /** The main type. */
  activityType: WorkstreamCommunicationActivityType
  /** Every type of the entry, the main one first (FB-0016). */
  activityTypes: WorkstreamCommunicationActivityType[]
  /** The saved subject line (new; the old thread did not show it). */
  subject: string
  body: string
  bodyHtml?: string
  attachments: CommunicationAttachment[]
  /** Who a task is assigned to, as the API shows it (new). */
  assigneeLabel?: string
  sourceLabel: string
  /**
   * What the source label follows (web patch 571, "Following a code"): the client's detail (the requester: the client, not
   * Projects & Matters), else the lead; `title` is the hover ("Open Client 090 Best In Class").
   */
  sourceTarget?: { kind: 'client' | 'lead'; code: string; title: string } | null
  /** The API's record, for opening the entry in place in the thread (web patch 597). */
  activity?: WorkstreamActivity
}

/** The signed-in person as `app/page.tsx` hands it over from the session. */
export interface CommunicationsViewer {
  userId: string
  displayName: string
  email: string
  role: string
}

/** Shared activity choices mirror WorkstreamActivityLedger's filter vocabulary. */
export const WORKSTREAM_COMMUNICATION_ACTIVITY_OPTIONS: readonly { value: WorkstreamCommunicationActivityType; label: string; icon: CommunicationActivityIconName }[] = [
  { value: 'PhoneCalls', label: 'Phone Call', icon: 'phone' },
  { value: 'Emails', label: 'Email Note', icon: 'mail' },
  { value: 'Notes', label: 'Note', icon: 'note' },
  { value: 'Tasks', label: 'Task', icon: 'check' },
  { value: 'ReceivedFiles', label: 'Received files', icon: 'download' },
  { value: 'SentFiles', label: 'Sent files', icon: 'upload' },
  { value: 'WIP', label: 'WIP', icon: 'progress' }, // Web patch 697 (B003): "WIP", in the brighter yellow; it opens the WIP view.
]

export const COMMUNICATION_CLIENT_STATE_OPTIONS: readonly CommunicationClientState[] = [
  'Client',
  'Lead',
  'Internal',
]

/** The firm's own client account and matter that "Internal" entries are saved to. */
export const INTERNAL_CLIENT_NUMBER = '050'
export const INTERNAL_MATTER_NUMBER = '050.1'

/** Converts the authenticated session into the reusable communication user shape. */
export function communicationUserFromViewer(viewer: CommunicationsViewer | null | undefined): CommunicationUser {
  const name = normalizeCommunicationDisplayName(viewer?.displayName || viewer?.email || '') || 'KR User'
  return {
    id: viewer?.userId ?? '',
    name,
    handle: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    role: viewer?.role ?? '',
    initials: communicationInitials(name, viewer?.email ?? ''),
    avatarTone: 'teal',
  }
}

/** Removes adjacent duplicate name parts from an upstream session display value. */
export function normalizeCommunicationDisplayName(value: string): string {
  const words = value.trim().split(/\s+/).filter(Boolean)
  return words.filter((word, index) => index === 0 || word.toLocaleLowerCase() !== words[index - 1]?.toLocaleLowerCase()).join(' ')
}

/** Derives compact two-letter communication initials from the normalized name. */
export function communicationInitials(displayName: string, email: string): string {
  const words = displayName.trim().split(/\s+/).filter(Boolean)
  if (words.length >= 2) return `${words[0]![0] ?? ''}${words.at(-1)?.[0] ?? ''}`.toUpperCase()
  const fallback = words[0] || email.split('@')[0] || 'KR'
  return fallback.replace(/[^a-zA-Z]/g, '').slice(0, 2).toUpperCase() || 'KR'
}

/** "Nov 13, 2026, 9:30 AM", the raw text when it is not a date, or "Just now" when there is none. */
export function communicationDateLabel(value: unknown): string {
  if (typeof value !== 'string' || !value) return 'Just now'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value.slice(0, 16).replace('T', ' ')
  return `${parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}, ${parsed.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
}

/** Where an entry belongs, for the line above its bubble: "Matter 050.1 · Name", "Client 050 · Name" or "Lead L421". */
export function communicationOwnerLabel(activity: Pick<WorkstreamActivity, 'clientNumber' | 'clientDisplayName' | 'matterNumber' | 'lcid' | 'leadId'>): string {
  const name = activity.clientDisplayName ? ` · ${activity.clientDisplayName}` : ''
  if (activity.matterNumber) return `Matter ${activity.matterNumber}${name}`
  if (activity.clientNumber) return `Client ${activity.clientNumber}${name}`
  if (activity.lcid || activity.leadId) return `Lead ${activity.lcid ?? activity.leadId}`
  return 'WorkStream activity'
}

/** "Open Client 090 Best In Class": a client link's hover (the client's number and name, not the matter's). */
export function clientLinkTitle(activity: Pick<WorkstreamActivity, 'clientNumber' | 'clientDisplayName'>): string {
  return ['Open Client', activity.clientNumber, activity.clientDisplayName].filter(Boolean).join(' ')
}

/**
 * Turns one API entry into the thread's entry. The viewer's own entries carry the viewer's name and tone; other
 * people's entries are named from `performedByLabel` (the old code showed "WorkStream user" for everyone else).
 */
export function communicationEntryFromActivity(activity: WorkstreamActivity, currentUser: CommunicationUser): CommunicationEntry {
  const isMine = Boolean(currentUser.id) && activity.performedByUserId === currentUser.id
  const otherName = normalizeCommunicationDisplayName(activity.performedByLabel ?? '') || 'WorkStream user'
  const author: CommunicationUser = isMine
    ? currentUser
    : { id: activity.performedByUserId ?? 'workstream-user', name: otherName, handle: otherName.toLowerCase().replace(/[^a-z0-9]+/g, '-'), role: 'WorkStream', initials: communicationInitials(otherName, ''), avatarTone: 'blue' }
  const bodyHtml = activity.noteHtml?.trim() ? activity.noteHtml : undefined
  const activityTypes = activity.subgroups?.length ? activity.subgroups : [activity.subgroup]
  return {
    wsid: activity.wsid,
    author,
    createdAt: activity.activityAt,
    createdLabel: communicationDateLabel(activity.activityAt),
    edited: Boolean(activity.updatedAt),
    direction: activity.clientNumber === INTERNAL_CLIENT_NUMBER ? 'internal' : null,
    activityType: activity.subgroup,
    activityTypes,
    subject: activity.title,
    body: bodyHtml ? activity.note : activity.note || activity.title,
    bodyHtml,
    attachments: activity.documentUrl ? [{ label: activity.documentLabel || 'Linked document', url: activity.documentUrl }] : [],
    assigneeLabel: activityTypes.includes('Tasks') && activity.assigneeLabel ? activity.assigneeLabel : undefined,
    sourceLabel: communicationOwnerLabel(activity),
    sourceTarget: activity.clientId
      ? { kind: 'client', code: activity.clientId, title: clientLinkTitle(activity) }
      : activity.lcid || activity.leadId
        ? { kind: 'lead', code: (activity.lcid ?? activity.leadId)!, title: `Open Lead ${activity.lcid ?? activity.leadId}` }
        : null,
    activity,
  }
}

/** Whether the subject adds something the note's first line does not already say (then the thread shows it). */
export function subjectIsDistinct(entry: Pick<CommunicationEntry, 'subject' | 'body'>): boolean {
  const subject = entry.subject.trim().replace(/\s+/g, ' ')
  if (!subject) return false
  const firstLine = (entry.body.split(/\r?\n/, 1)[0] ?? '').trim().replace(/\s+/g, ' ')
  return !firstLine.startsWith(subject)
}
