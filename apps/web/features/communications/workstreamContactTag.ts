// file: apps/web/features/communications/workstreamContactTag.ts
/**
 * The lines `++` shows (web patch 635; the requester, Dec 2, 2026): every contact, whatever it is, so the person needs no
 * other prefix. Each pick makes the same chip the other tags make:
 *  - a client account: "077 Ann Example" (opens the client, and becomes the entry's client when none is chosen);
 *  - a lead: "L007 Dee Lead";
 *  - another person, or a business: its name (opens the contact by its ICID or ECID).
 *
 * Also the chip for a contact just created in the New contact box. Pure functions.
 */

import type { ContactCreateData } from '@krhomebase/contracts'
import type { KRContactRecord } from '@/features/contacts/types'
import { contactSearchText } from './workStreamContacts'
import { scoreTagMatch, type WorkstreamTagCandidate, type WorkstreamTagLead } from './workstreamTags'

/** At most this many lines, as the other tags. */
const MAX_LINES = 6

/** One contact's line: a client, a lead, a person or a business. */
export function contactTagCandidate(contact: KRContactRecord, leadByPerson: ReadonlyMap<string, WorkstreamTagLead>): WorkstreamTagCandidate {
  if (contact.isClient && contact.clientId) {
    const name = contact.clientDisplayName?.trim() || contact.displayName
    return { kind: 'client', key: `client:${contact.clientId}`, label: [contact.clientNumber, name].filter(Boolean).join(' '), meta: 'Client', target: { kind: 'client', code: contact.clientNumber ?? contact.clientId }, contact }
  }
  if (contact.kind === 'entity') {
    return { kind: 'entity', key: `entity:${contact.id}`, label: contact.displayName, meta: ['Business', contact.ecid].filter(Boolean).join(' · '), target: { kind: 'contact', code: contact.ecid ?? contact.id } }
  }
  const lead = leadByPerson.get(contact.id)
  if (lead) return leadCandidate(lead, contact.displayName)
  return { kind: 'person', key: `person:${contact.id}`, label: contact.displayName, meta: ['Non-client', contact.icid].filter(Boolean).join(' · '), target: { kind: 'contact', code: contact.icid ?? contact.id } }
}

/** A lead's line and chip. */
function leadCandidate(lead: Pick<WorkstreamTagLead, 'id' | 'lcid'>, name: string): WorkstreamTagCandidate {
  return { kind: 'person', key: `lead:${lead.id}`, label: [lead.lcid, name].filter(Boolean).join(' '), meta: 'Lead', target: { kind: 'lead', code: lead.lcid ?? lead.id }, lead: { id: lead.id, lcid: lead.lcid, displayName: name } }
}

/** The best lines for what was typed after `++`, at most six; a joint client shows once, found by either person's name. */
export function contactTagCandidates(query: string, sources: { contacts: readonly KRContactRecord[]; leads: readonly WorkstreamTagLead[] }): WorkstreamTagCandidate[] {
  const words = query.trim().toLowerCase()
  const leadByPerson = new Map(sources.leads.map((lead) => [lead.individualId, lead]))
  const best = new Map<string, { candidate: WorkstreamTagCandidate; value: number }>()
  const add = (candidate: WorkstreamTagCandidate, value: number): void => {
    const current = best.get(candidate.key)
    if (value > 0 && (!current || value > current.value)) best.set(candidate.key, { candidate, value })
  }
  for (const contact of sources.contacts) {
    const candidate = contactTagCandidate(contact, leadByPerson)
    const search = `${contactSearchText(contact)} ${candidate.target.code}`.toLowerCase()
    const names = [contact.displayName, contact.clientDisplayName?.trim()].filter((name): name is string => Boolean(name))
    add(candidate, Math.max(...names.map((name) => scoreTagMatch(words, name, candidate.target.code, search))))
  }
  // Leads whose person the browser's contact list does not hold.
  const listed = new Set(sources.contacts.map((contact) => contact.id))
  for (const lead of sources.leads) {
    if (listed.has(lead.individualId)) continue
    add(leadCandidate(lead, lead.displayName), scoreTagMatch(words, lead.displayName, lead.lcid, [lead.displayName, lead.lcid, lead.email, lead.phone].filter(Boolean).join(' ').toLowerCase()))
  }
  return [...best.values()]
    .sort((left, right) => right.value - left.value || left.candidate.label.localeCompare(right.candidate.label))
    .slice(0, MAX_LINES)
    .map((line) => line.candidate)
}

/** The chip for a lead just added. */
export function createdLeadCandidate(lead: { id: string; lcid: string | null; displayName: string }): WorkstreamTagCandidate {
  return leadCandidate(lead, lead.displayName)
}

/** The chip for a contact just added. `contact` is its full record when it could be read (a new client sets the entry's client). */
export function createdContactCandidate(saved: ContactCreateData, contact: KRContactRecord | null): WorkstreamTagCandidate {
  if (contact) return contactTagCandidate(contact, new Map())
  if (saved.clientId) return { kind: 'client', key: `client:${saved.clientId}`, label: [saved.clientNumber, saved.displayName].filter(Boolean).join(' '), meta: 'Client', target: { kind: 'client', code: saved.clientNumber ?? saved.clientId } }
  return { kind: saved.kind === 'entity' ? 'entity' : 'person', key: `contact:${saved.contactId}`, label: saved.displayName, meta: 'Contact', target: { kind: 'contact', code: saved.recordCode || saved.contactId } }
}
