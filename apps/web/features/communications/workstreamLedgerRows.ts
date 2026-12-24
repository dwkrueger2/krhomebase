// file: apps/web/features/communications/workstreamLedgerRows.ts
/**
 * Display helpers for the client WorkStream ledger (plan 10, stage 4): the Contact Detail WorkStream tab. Pure: no
 * requests, no React. Ported from the adapter in the old `modules/contacts/components/ContactDetailWorkspace.client.tsx`
 * (`workstreamActivityFromApiRow`, `CONTACT_WORKSTREAM_LABEL`) and the old `KR-WorkStream/WorkstreamActivity.types.ts`.
 *
 * Changes:
 *  - A row is built from the contract's `WorkstreamActivity` (camelCase, newest first from the API), not from raw
 *    snake_case rows, and keeps that activity so the detail card and its edits read the saved values.
 *  - The matter number is the entry's own (`matterNumber`); the old adapter showed every entry under the client's first
 *    matter (reference section 3.6, point 2). An older entry with no matter shows the client's `.0`.
 *  - The old "kind" names (`phone_call`, `work`) are gone: the filter uses the API's activity types (`subgroup`).
 *  - Nov 18, 2026 (FB-0016, web patch 570): an entry with several types is one row, labeled with every type
 *    ("Note · Task"), and a type filter finds it under each of them (the API matches any of its types).
 *  - Nov 18, 2026 (web patch 571): types are shown in a fixed priority order (`ACTIVITY_TYPE_PRIORITY`); a row's first
 *    column names the first in full (`LEDGER_SHORT_LABELS`) and the others by letter (`ACTIVITY_TYPE_LETTERS`); the
 *    ledger filters the loaded list itself (`rowMatchesFilter`) instead of asking the API again.
 *  - Nov 25, 2026 (web patch 594): a saved entry takes its place by the date of the work (`mergeSavedActivity`), so
 *    an entry written today for yesterday's call sits under today's entries, as the API orders them.
 *  - Dec 13, 2026 (web patch 706): a row knows whose name it shows (`actorUserId`), so a press on it opens their card.
 *  - LeadStream (docs/28, web patch 723, the requester, Dec 24, 2026): a lead's entry shows its LCID where a matter would be, and stays in a client's
 *    list while it belongs to one of that client's leads (`isLeadStreamEntry`, `mergeSavedActivity`).
 */

import type { WorkstreamActivity, WorkstreamSubgroup } from '@krhomebase/contracts'
import { communicationDateLabel } from './communicationTypes'

/** The ledger's wording for each activity type (the old client ledger's labels, kept). */
export const LEDGER_ACTIVITY_LABELS: Record<WorkstreamSubgroup, string> = {
  PhoneCalls: 'Phone call',
  Emails: 'Email Note',
  Notes: 'Note',
  Tasks: 'Task',
  ReceivedFiles: 'Received files',
  SentFiles: 'Sent files',
  WIP: 'Work in progress',
}

/**
 * The SHOW filter: the types shown, empty for All. Since web patch 596 the client tab's filter is the shared
 * `WorkstreamTypeButtons` (several types at once, as in the Workstream section); its own label list is gone.
 */
export type LedgerActivityFilter = readonly WorkstreamSubgroup[]

/** The add dialog's type choices (old order: Work in progress first, the old default). */
export const LEDGER_ADD_TYPE_OPTIONS: readonly { value: WorkstreamSubgroup; label: string }[] = [
  { value: 'WIP', label: 'Work in progress' },
  { value: 'Notes', label: 'Note' },
  { value: 'PhoneCalls', label: 'Phone call' },
  { value: 'Emails', label: 'Email Note' },
  { value: 'Tasks', label: 'Task' },
  { value: 'ReceivedFiles', label: 'Received files' },
  { value: 'SentFiles', label: 'Sent files' },
]

/** The two presentations of a ledger row (old names kept). */
export type LedgerRowPresentation = 'Expanded' | 'SingleLine'

/** One ledger row: what the row and the detail card show, and the saved entry behind it. */
export interface LedgerActivityRow {
  /** The public seven-character id (`wsid`): the row's key and the id every change uses. */
  id: string
  subgroup: WorkstreamSubgroup
  /** Every type of the entry, in priority order (`ACTIVITY_TYPE_PRIORITY`). */
  subgroups: WorkstreamSubgroup[]
  /** The types' full labels, joined in priority order: "Note · Task" (the hover and the context line). */
  kindLabel: string
  matterNumber: string
  occurredLabel: string
  actorLabel: string
  /** The user whose name `actorLabel` is (the person assigned, else the writer), or null when it is not known. */
  actorUserId: string | null
  title: string
  /** One-line preview (the plain note, or "No note entered."). */
  summary: string
  assigneeUserId: string | null
  activity: WorkstreamActivity
}

/** True for an entry of the LeadStream: it belongs to a lead, not to a client account (docs/28). */
export function isLeadStreamEntry(activity: Pick<WorkstreamActivity, 'clientId' | 'leadId'>): boolean {
  return !activity.clientId && Boolean(activity.leadId)
}

/**
 * The lead named by a client's first entry, "Lead L114 converted to a client" (the API writes that title); null for any
 * other entry. Its row then has a link to the lead's entries.
 */
export function convertedLeadCode(activity: Pick<WorkstreamActivity, 'clientId' | 'title'>): string | null {
  return activity.clientId ? (/^Lead (L\d+) converted to a client$/.exec(activity.title)?.[1] ?? null) : null
}

/** The `.0` matter number of a client, or null without a number. */
export function generalMatterNumber(clientNumber: string | null | undefined): string | null {
  const trimmed = (clientNumber ?? '').trim()
  return trimmed ? `${trimmed}.0` : null
}

/**
 * The order types are shown in (the requester, Nov 18, 2026, web patch 571): the first one present is the one named in
 * full in a row's first column, the others follow as letters.
 */
export const ACTIVITY_TYPE_PRIORITY: readonly WorkstreamSubgroup[] = ['PhoneCalls', 'Emails', 'Notes', 'Tasks', 'ReceivedFiles', 'SentFiles', 'WIP']

/** The first column's short names (only there; everywhere else the full labels above). "Phone Call" stays whole. */
export const LEDGER_SHORT_LABELS: Record<WorkstreamSubgroup, string> = {
  PhoneCalls: 'Phone Call',
  Emails: 'Email',
  Notes: 'Note',
  Tasks: 'Task',
  ReceivedFiles: 'Received',
  SentFiles: 'Sent',
  WIP: 'WIP',
}

/** The letter each further type shows as in the first column ("Note · ET": also an Email and a Task). */
export const ACTIVITY_TYPE_LETTERS: Record<WorkstreamSubgroup, string> = {
  PhoneCalls: 'P',
  Emails: 'E',
  Notes: 'N',
  Tasks: 'T',
  ReceivedFiles: 'R',
  SentFiles: 'S',
  WIP: 'W',
}

/** The entry's types (an entry from an older API carries only `subgroup`). */
export function activityTypesOf(activity: Pick<WorkstreamActivity, 'subgroup' | 'subgroups'>): WorkstreamSubgroup[] {
  return activity.subgroups?.length ? activity.subgroups : [activity.subgroup]
}

/** The types in priority order (`ACTIVITY_TYPE_PRIORITY`). */
export function typesByPriority(types: readonly WorkstreamSubgroup[]): WorkstreamSubgroup[] {
  return ACTIVITY_TYPE_PRIORITY.filter((type) => types.includes(type))
}

/** "Phone call · Note · Task": every type's ledger label, in priority order. */
export function activityTypesLabel(types: readonly WorkstreamSubgroup[]): string {
  return typesByPriority(types).map((type) => LEDGER_ACTIVITY_LABELS[type]).join(' · ')
}

/**
 * Builds the ledger row for one saved entry.
 *
 * @param activity - The entry as the API returns it.
 * @param clientNumber - The client's number, for an older entry that has no matter.
 */
export function ledgerRowFromActivity(activity: WorkstreamActivity, clientNumber: string | null | undefined): LedgerActivityRow {
  const note = activity.note.trim()
  const subgroups = typesByPriority(activityTypesOf(activity))
  return {
    id: activity.wsid,
    subgroup: activity.subgroup,
    subgroups,
    kindLabel: activityTypesLabel(subgroups),
    matterNumber: isLeadStreamEntry(activity) ? (activity.lcid ?? 'Lead') : activity.matterNumber ?? generalMatterNumber(activity.clientNumber ?? clientNumber) ?? '—',
    occurredLabel: communicationDateLabel(activity.activityAt),
    actorLabel: activity.assigneeLabel || activity.performedByLabel || 'WorkStream user',
    actorUserId: activity.assigneeLabel ? activity.assigneeUserId : activity.performedByUserId,
    title: activity.title,
    summary: note ? note.replace(/\s+/g, ' ') : 'No note entered.',
    assigneeUserId: activity.assigneeUserId,
    activity,
  }
}

/**
 * Whether a row shows under the SHOW filter: All (no type chosen), or any of its types among those chosen (web patch
 * 571: filtered in the browser; web patch 596: several types at once).
 */
export function rowMatchesFilter(row: Pick<LedgerActivityRow, 'subgroups'>, filter: LedgerActivityFilter): boolean {
  return filter.length === 0 || row.subgroups.some((type) => filter.includes(type))
}

/** "Client 306 · Matter 306.0 · Note · WSID AB12CD3", the detail card's context line (old wording). */
export function ledgerContextLine(row: LedgerActivityRow): string {
  if (isLeadStreamEntry(row.activity)) return `Lead ${row.matterNumber} · ${row.kindLabel} · WSID ${row.id}`
  const owner = row.activity.clientNumber ? `Client ${row.activity.clientNumber}` : (row.activity.clientDisplayName ?? 'Client')
  return `${owner} · Matter ${row.matterNumber} · ${row.kindLabel} · WSID ${row.id}`
}

/**
 * Puts a saved entry into the loaded list: replaced where it was, else first (it is the newest). An entry that no
 * longer belongs to this client (reassigned elsewhere) is taken out; one of the client's LeadStream entries stays while
 * it is still on the same lead.
 */
export function mergeSavedActivity(list: readonly WorkstreamActivity[], saved: WorkstreamActivity, clientId: string): WorkstreamActivity[] {
  const rest = list.filter((activity) => activity.wsid !== saved.wsid)
  const known = list.find((activity) => activity.wsid === saved.wsid)
  const stays = saved.clientId === clientId || (isLeadStreamEntry(saved) && known?.leadId === saved.leadId)
  if (!stays) return rest
  const index = list.findIndex((activity) => activity.wsid === saved.wsid)
  const copy = index < 0 ? [saved, ...rest] : [...list]
  if (index >= 0) copy[index] = saved
  // Newest work first, as the API lists them; entries with the same time keep their order (a stable sort).
  return copy.sort((a, b) => workTime(b) - workTime(a))
}

/** An entry's work time in milliseconds; an unreadable time sorts last. */
function workTime(activity: WorkstreamActivity): number {
  const time = Date.parse(activity.activityAt)
  return Number.isNaN(time) ? 0 : time
}

/** The first line of a note, trimmed to 160 characters: the subject when none is typed (old rule). */
export function titleFromNote(note: string): string {
  const firstLine = note.split(/\r?\n/, 1)[0]?.trim().replace(/\s+/g, ' ') ?? ''
  return firstLine.slice(0, 160)
}

/** Next steps typed one per line, blanks dropped (old rule). */
export function nextStepsFromText(text: string): string[] {
  return text
    .split('\n')
    .map((step) => step.trim())
    .filter(Boolean)
}
