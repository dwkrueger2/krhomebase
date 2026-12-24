// file: apps/api/src/features/workstream/accountEntry.ts
/**
 * A WorkStream entry KR Homebase writes on a client account when something happens to the account itself (docs/28; the
 * requester, Dec 24, 2026: "make a work stream entry that says lead number 114 ... converted to a client. And that'll be
 * the very first entry"): a lead converted, a proposal sent, accepted or declined. It is an ordinary Notes entry, saved
 * in the same batch as the change it tells of (`accountEntryStatements` in `queries.ts`).
 */

import type { AuditEntry } from '../../platform/queries.ts'
import { generatePublicCode, type Actor } from '../contact-edits/rules.ts'

const ATTEMPTS = 5

export interface AccountEntry {
  id: string
  wsid: string
  clientId: string
  matterId: string
  subject: string
  noteHtml: string
  userId: string
  now: string
  audit: AuditEntry
}

const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Typed words as a safe paragraph. */
export const paragraph = (value: string): string => `<p>${escapeHtml(value).replace(/\r?\n/g, '<br>')}</p>`

/** The lead's chip as the note editor writes it: pressing it opens the lead, whose tab holds its LeadStream. */
export function leadChip(lead: { lcid: string | null; id: string; displayName: string }): string {
  const label = escapeHtml([lead.lcid, lead.displayName].filter(Boolean).join(' '))
  return `<span data-ws-tag="lead" data-ws-code="${escapeHtml(lead.lcid ?? lead.id)}" role="link" tabindex="0" title="Open lead ${label}">${label}</span>`
}

/** Builds the entry; its WSID is chosen by `withNewWsid`. */
export function accountEntry(actor: Actor, wsid: string, entry: { clientId: string; matterId: string; subject: string; noteHtml: string; now: string; from: string }): AccountEntry {
  const id = `wsa_${crypto.randomUUID()}`
  const subject = entry.subject.slice(0, 300)
  return {
    id,
    wsid,
    clientId: entry.clientId,
    matterId: entry.matterId,
    subject,
    noteHtml: entry.noteHtml,
    userId: actor.userId,
    now: entry.now,
    audit: {
      requestId: actor.requestId,
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      resource: 'workstream',
      action: 'CREATE',
      targetTable: 'workstream_activity',
      targetId: id,
      clientId: entry.clientId,
      newJson: { wsid, subgroup: 'Notes', subject, matterId: entry.matterId, from: entry.from },
    },
  }
}

/** Runs a save with a new WSID, and again with another when that one was taken in between. */
export async function withNewWsid<T>(save: (wsid: string) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await save(generatePublicCode())
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (attempt >= ATTEMPTS || !/UNIQUE constraint failed: workstream_activity\.wsid/i.test(message)) throw error
    }
  }
}
