// file: apps/api/src/features/leads/rules.ts
/**
 * Business rules for Leads (plan 10, stage 3), ported from the old `kr-api-v1/leads` route and the crud Worker's
 * LCID rule. As-is record: `docs/API/WorkStream_AsIs_Reference.md` section 4.
 *
 * Kept from the old route: a lead is always a person; one lead per person (a repeat returns the person's lead with
 * `created: false`); a public inquiry makes at most one lead (a repeat returns it) and needs source `public_inquiry`;
 * a new person is created with their email and phone (now through `POST /v1/contacts`'s own rule, `createContact`,
 * and since API patch 111 in the same batch as the lead, so a person is never saved without it);
 * the summary starts with "Source detail: ..." when a source detail is given; LCID `L` and the highest number plus
 * one, at least three digits, retried on a clash (eight times).
 *
 * Changed (the requester's decisions of Nov 13, 2026):
 * - Lead notes are Workstream `Notes` entries on the lead (`POST /v1/workstream` with `leadId`); the old PATCH
 *   `noteText` appended them to the person's contact notes, where the old Leads screen never showed them.
 * - Conversion is new: the person becomes a client (`setClientStatus`, the contact screens' own rule: the next free
 *   number and its `.0` Client General Matters, or the person's existing account made active), the lead is marked
 *   Won and linked to it, and its Workstream entries move to the `.0` matter (D12). A second conversion is refused.
 * - Unknown source, status or urgency are refused by the contract (the old route silently replaced them).
 * - "Source detail" is not added a second time when the summary already starts with it (the old import doubled it).
 * - A change may clear the summary and practice area, and may set the assignee (an active staff user); the old one
 *   could do neither.
 *
 * Changed Dec 7, 2026 (API patch 120, the requester: "a Lead can't be created from an existing person. This should be
 * permitted", and clients may become leads):
 * - One **open** lead per person, not one lead ever: a person whose latest lead is Won, Lost, Archived or converted
 *   (`isOpenLead`) is given a new lead with its own LCID, so each inquiry keeps its own history. A person with an open
 *   lead still gets that lead back (`created: false`).
 * - A client may be a lead (nothing here ever refused one; the Leads screen did). Converting a client's lead opens no
 *   new account: `clientId` names the account (the person's own, or one they are a current member of), and without it
 *   the person's own account is used when they have one. An existing account keeps its name unless `displayName` is
 *   sent (the conversion renamed it to the person's name before). An inactive own account is made active.
 * - `matterId` sends the lead's Workstream entries to a matter of that client (for example a new matter for the work
 *   won) instead of the `.0`. The reply names the matter (`matterId`, `matterNumber`) and whether an account was
 *   opened or made active (`newAccount`).
 *
 * Changed Dec 24, 2026 (API patch 154, docs/28; the requester):
 * - Conversion moves no entries. They stay on the lead (its LeadStream); the client's WorkStream gets one entry, "Lead
 *   L114 converted to a client", on the `.0` or the matter chosen, whose lead chip opens the lead. The lead's open tasks
 *   get the client and that matter.
 * - Status `proposal` is Proposal Sent. It is set only by sending a proposal (`features/proposals`) and left only by
 *   accepting (or converting the lead, which is the same) or declining it.
 */

import { isOpenLead } from '@krhomebase/contracts'
import type { ContactCreateBody, ContactCreateData, ContactCreateLead, Lead, LeadConversionBody, LeadConvertedData, LeadCreateBody, LeadsData, LeadSavedData, LeadsQuery, LeadUpdateBody } from '@krhomebase/contracts'
import type { AuditEntry } from '../../platform/queries.ts'
import type { ContactEditQueries } from '../contact-edits/queries.ts'
import { ContactEditError, createContact, setClientStatus, type Actor, type ContactCreateExtra } from '../contact-edits/rules.ts'
import { accountEntry, leadChip, leadEntry, paragraph, withNewWsid } from '../workstream/accountEntry.ts'
import { isLcidClash, type LeadQueries, type LeadRow } from './queries.ts'

/** Office roles that may read leads (old `KR_API_V1_INTERNAL_READ_ROLES`). */
export const LEAD_READ_ROLES = ['super_admin', 'admin', 'attorney', 'paralegal', 'staff', 'employee', 'billing', 'front_end_author'] as const
/** Office roles that may change leads (old `KR_API_V1_INTERNAL_WRITE_ROLES`). */
export const LEAD_WRITE_ROLES = ['super_admin', 'admin', 'attorney', 'paralegal', 'staff', 'employee'] as const

const LCID_ATTEMPTS = 8

export class LeadError extends Error {
  constructor(
    readonly code: string,
    readonly status: 404 | 409 | 422,
    message: string,
  ) {
    super(message)
    this.name = 'LeadError'
  }
}

/** The signed-in person (from the checked session) and whether they hold contacts.create. */
export interface LeadActor extends Actor {
  canCreate: boolean
}

function name(preferred: string | null, first: string | null, last: string | null, fallback: string): string {
  return preferred?.trim() || [first, last].filter((part) => part?.trim()).join(' ').trim() || fallback
}

export function serializeLead(row: LeadRow): Lead {
  return {
    id: row.id,
    lcid: row.lcid,
    individualId: row.individual_id,
    displayName: name(row.preferred_name, row.first_name, row.last_name, 'Unnamed lead'),
    firstName: row.first_name,
    lastName: row.last_name,
    icid: row.icid,
    email: row.email,
    phone: row.phone,
    source: row.source as Lead['source'],
    status: row.status as Lead['status'],
    urgency: row.urgency as Lead['urgency'],
    summary: row.summary,
    practiceArea: row.practice_area,
    assignedToUserId: row.assigned_to_user_id,
    assignedToLabel: row.assigned_to_user_id ? name(row.assignee_preferred_name, row.assignee_first_name, row.assignee_last_name, row.assignee_email ?? row.assigned_to_user_id) : null,
    publicInquiryId: row.public_inquiry_id,
    receivedAt: row.received_at,
    lastActionAt: row.last_action_at,
    convertedClientId: row.converted_client_id,
    convertedClientNumber: row.converted_client_number,
    proposalClientId: row.proposal_client_id,
    proposalClientNumber: row.proposal_client_number,
    proposalSentAt: row.proposal_client_id ? row.proposal_sent_at : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

/** Refuses status `proposal` typed by hand: it would say a proposal went out with no account to bill (docs/28). */
function refuseProposalStatus(status: string | undefined): void {
  if (status === 'proposal') throw new LeadError('LEAD_PROPOSAL_STATUS', 422, 'Use Send proposal: it opens the client account and sets this status.')
}

/** `L` and the number, at least three digits (crud Worker rule). */
export function lcidFor(number: number): string {
  return `L${String(number).padStart(3, '0')}`
}

/** The summary saved for a new lead: "Source detail: X" first (once), then the inquiry text. */
export function leadSummary(inquirySummary: string | undefined, sourceDetail: string | undefined): string | null {
  const summary = inquirySummary?.trim() ?? ''
  const detail = sourceDetail?.trim()
  if (!detail || summary.toLowerCase().startsWith('source detail:')) return summary || null
  return [`Source detail: ${detail}`, summary].filter(Boolean).join('\n')
}

function encodeCursor(row: LeadRow): string {
  return btoa(JSON.stringify([row.received_at, row.id])).replace(/=+$/, '')
}

function decodeCursor(value: string | undefined): { receivedAt: string; id: string } | null {
  if (!value) return null
  try {
    const parsed: unknown = JSON.parse(atob(value + '='.repeat((4 - (value.length % 4)) % 4)))
    if (Array.isArray(parsed) && parsed.length === 2 && parsed.every((part) => typeof part === 'string')) return { receivedAt: parsed[0] as string, id: parsed[1] as string }
  } catch {
    // fall through
  }
  throw new LeadError('LEAD_CURSOR_INVALID', 422, 'That page position is not valid. Load the list again.')
}

async function requireLead(q: LeadQueries, idOrLcid: string): Promise<LeadRow> {
  const row = await q.lead(idOrLcid)
  if (!row) throw new LeadError('LEAD_NOT_FOUND', 404, 'No lead has that id or LCID.')
  return row
}

function auditFor(actor: Actor, action: string, leadId: string, newJson: unknown, clientId: string | null = null): AuditEntry {
  return { requestId: actor.requestId, actorUserId: actor.userId, actorEmail: actor.email, actorRole: actor.role, resource: 'leads', action, targetTable: 'lead', targetId: leadId, clientId, newJson }
}

/** Leads newest first, one page, and what the viewer may do. Writes nothing. */
export async function listLeads(q: LeadQueries, actor: LeadActor, query: LeadsQuery): Promise<LeadsData> {
  const rows = await q.list({ status: query.status, includeConverted: query.includeConverted === 'true' }, decodeCursor(query.cursor), query.limit)
  const pageRows = rows.slice(0, query.limit)
  const last = pageRows.at(-1)
  return {
    leads: pageRows.map(serializeLead),
    nextCursor: rows.length > query.limit && last ? encodeCursor(last) : null,
    viewer: { canWrite: (LEAD_WRITE_ROLES as readonly string[]).includes(actor.role), canCreate: actor.canCreate },
  }
}

export async function getLead(q: LeadQueries, idOrLcid: string): Promise<LeadSavedData> {
  return { lead: serializeLead(await requireLead(q, idOrLcid)), created: false }
}

/**
 * The rows of a new person's lead, saved in the person's own batch (API patch 111). The LCID is chosen again on each
 * try (`createContact` tries again when it was taken in between); `exhausted` is the refusal once every try clashed.
 */
function newLeadRows(q: LeadQueries, actor: Actor, fields: ContactCreateLead & { publicInquiryId?: string }, exhausted: () => Error) {
  const id = `lead_${crypto.randomUUID()}`
  const source = fields.source ?? 'manual'
  let lcid = ''
  const extra: ContactCreateExtra = {
    async statements(individualId, now) {
      lcid = lcidFor((await q.highestLcidNumber()) + 1)
      return q.insertStatements(
        {
          id,
          lcid,
          individualId,
          publicInquiryId: fields.publicInquiryId ?? null,
          source,
          status: fields.status ?? 'new',
          urgency: fields.urgency ?? 'normal',
          summary: leadSummary(fields.inquirySummary, fields.sourceDetail),
          practiceArea: fields.practiceArea?.trim() || null,
          now,
        },
        auditFor(actor, 'CREATE', id, { lcid, individualId, source, newPerson: true }),
      )
    },
    // API patch 113 (the requester, Dec 6, 2026): the new person's notes point to the lead, which holds the inquiry.
    contactNote: () => (lcid ? `See Lead ${lcid}` : null),
    retryOn: isLcidClash,
    exhausted,
  }
  return { id, extra, lcid: () => lcid }
}

/**
 * `POST /v1/contacts` with `lead` (API patch 111): the new person and their lead in one batch. The caller has checked
 * that the person may create contacts (the same check as `POST /v1/leads`).
 */
export async function createContactWithLead(contacts: ContactEditQueries, q: LeadQueries, body: ContactCreateBody, actor: Actor): Promise<ContactCreateData> {
  if (body.lead?.status === 'proposal') throw new ContactEditError('LEAD_PROPOSAL_STATUS', 422, 'Use Send proposal: it opens the client account and sets this status.')
  const lead = newLeadRows(q, actor, body.lead ?? {}, () => new ContactEditError('LEAD_LCID_EXHAUSTED', 409, 'An LCID could not be assigned. Try again.'))
  const created = await createContact(contacts, body, actor, lead.extra)
  return { ...created, leadId: lead.id, lcid: lead.lcid() }
}

/**
 * Creates a lead for an existing person or a new one. A repeat for the same person or the same public inquiry returns
 * the existing lead (`created: false`), as the old route did.
 */
export async function createLead(q: LeadQueries, contacts: ContactEditQueries, actor: Actor, body: LeadCreateBody, now: string): Promise<LeadSavedData> {
  const source = body.source ?? 'manual'
  refuseProposalStatus(body.status)
  if (body.publicInquiryId && source !== 'public_inquiry') throw new LeadError('LEAD_PUBLIC_INQUIRY_SOURCE', 422, 'A lead from a public inquiry must have the source "Public inquiry".')
  if (body.publicInquiryId) {
    const existing = await q.leadForPublicInquiry(body.publicInquiryId)
    if (existing) return { lead: serializeLead(existing), created: false }
  }

  let individualId = body.individualId ?? null
  if (individualId) {
    if (!(await q.individualExists(individualId))) throw new LeadError('LEAD_INDIVIDUAL_NOT_FOUND', 404, 'No person has that id.')
    // API patch 120: only an open lead is returned; a closed or converted one leaves room for a new lead.
    const existing = await q.leadForIndividual(individualId)
    if (existing && isOpenLead({ status: existing.status, convertedClientId: existing.converted_client_id })) return { lead: serializeLead(existing), created: false }
  } else {
    // API patch 111: the new person and the lead are one batch (`createContact` with the lead's rows), so a refused
    // lead no longer leaves a person behind. Every field of the person goes through, its address and duplicate check too.
    const lead = newLeadRows(q, actor, body, () => new LeadError('LEAD_LCID_EXHAUSTED', 409, 'An LCID could not be assigned. Try again.'))
    await createContact(contacts, { kind: 'individual', ...body.person! }, actor, lead.extra)
    return { lead: serializeLead(await requireLead(q, lead.id)), created: true }
  }

  const id = `lead_${crypto.randomUUID()}`
  for (let attempt = 0; attempt < LCID_ATTEMPTS; attempt += 1) {
    const lcid = lcidFor((await q.highestLcidNumber()) + 1)
    const saved = await q.insert(
      {
        id,
        lcid,
        individualId,
        publicInquiryId: body.publicInquiryId ?? null,
        source,
        status: body.status ?? 'new',
        urgency: body.urgency ?? 'normal',
        summary: leadSummary(body.inquirySummary, body.sourceDetail),
        practiceArea: body.practiceArea?.trim() || null,
        now,
      },
      auditFor(actor, 'CREATE', id, { lcid, individualId, source, newPerson: Boolean(body.person), personNote: `See Lead ${lcid}` }),
    )
    if (saved) return { lead: serializeLead(await requireLead(q, id)), created: true }
  }
  throw new LeadError('LEAD_LCID_EXHAUSTED', 409, 'An LCID could not be assigned. Try again.')
}

/** Changes the fields sent. */
export async function updateLead(q: LeadQueries, actor: Actor, idOrLcid: string, body: LeadUpdateBody, now: string): Promise<LeadSavedData> {
  const current = await requireLead(q, idOrLcid)
  if (body.status && body.status !== current.status) {
    refuseProposalStatus(body.status)
    if (current.status === 'proposal' && current.proposal_client_id) throw new LeadError('LEAD_PROPOSAL_OPEN', 409, 'A proposal is out. Accept or decline it to change the status.')
  }
  if (body.assignedToUserId && !(await q.activeStaffUser(body.assignedToUserId))) throw new LeadError('LEAD_ASSIGNEE_NOT_FOUND', 422, 'The assignee must be an active staff user.')
  const row = {
    id: current.id,
    status: body.status ?? current.status,
    urgency: body.urgency ?? current.urgency,
    summary: body.summary === undefined ? current.summary : body.summary?.trim() || null,
    practiceArea: body.practiceArea === undefined ? current.practice_area : body.practiceArea?.trim() || null,
    assignedToUserId: body.assignedToUserId === undefined ? current.assigned_to_user_id : body.assignedToUserId || null,
    now,
  }
  await q.update(row, auditFor(actor, 'UPDATE', current.id, { fields: Object.keys(body), status: row.status, urgency: row.urgency }))
  return { lead: serializeLead(await requireLead(q, current.id)), created: false }
}

/**
 * Converts a lead. The account: `clientId` when given (the person's own, or one they are a current member of), else
 * the person's own account, else a new one (the next free number, or the one given, with its `.0`). The person's own
 * account is made active when it was not (`setClientStatus`); an account of theirs that is active, or one they are a
 * member of, is used as it is. The lead is marked Won and linked; its entries stay on it, and the client's WorkStream
 * gets the entry that names it, on `matterId` (a matter of that client) or the `.0`. An account whose proposal is open
 * becomes engaged. The account is saved first (its own batch); running the conversion again after a failure finds that
 * account and finishes.
 */
export async function convertLead(q: LeadQueries, contacts: ContactEditQueries, actor: Actor, idOrLcid: string, body: LeadConversionBody, now: string): Promise<LeadConvertedData> {
  const current = await requireLead(q, idOrLcid)
  if (current.converted_client_id) throw new LeadError('LEAD_ALREADY_CONVERTED', 409, `This lead is already client ${current.converted_client_number ?? ''}.`.replace(' .', '.'))
  if (current.status === 'proposal' && current.proposal_client_id && body.clientId && body.clientId !== current.proposal_client_id) {
    throw new LeadError('LEAD_PROPOSAL_OPEN', 409, `The proposal is out on client ${current.proposal_client_number ?? ''}. Convert the lead into that account, or decline the proposal first.`)
  }
  // The account of the lead's open proposal comes before the person's own one (they are the same but for a joint account).
  const accountId = body.clientId ?? (current.status === 'proposal' ? current.proposal_client_id : null)
  const chosen = accountId ? await q.clientForPerson(accountId, current.individual_id) : await q.ownClient(current.individual_id)
  if (body.clientId && !chosen) throw new LeadError('LEAD_CONVERSION_CLIENT_MISMATCH', 422, "That client account is not this person's own account or one they are a member of.")

  let account: { clientId: string | null; clientNumber: string | null; generalMatterNumber: string | null }
  let newAccount = true
  if (chosen && (chosen.individual_id !== current.individual_id || (chosen.status === 'active' && !body.displayName?.trim()))) {
    // A client already: nothing to open (a member account is never changed here).
    account = { clientId: chosen.id, clientNumber: chosen.client_number, generalMatterNumber: `${chosen.client_number}.0` }
    newAccount = false
  } else if (chosen) {
    // The person's own account, made active (and renamed only when a name was sent).
    account = await setClientStatus(contacts, { contactId: current.individual_id, kind: 'individual', isClient: true, clientId: chosen.id, ...(body.displayName?.trim() ? { displayName: body.displayName.trim() } : {}) }, actor)
    newAccount = chosen.status !== 'active'
  } else {
    const displayName = body.displayName?.trim() || name(current.preferred_name, current.first_name, current.last_name, 'Client')
    account = await setClientStatus(contacts, { contactId: current.individual_id, kind: 'individual', isClient: true, displayName, clientNumber: body.clientNumber }, actor)
  }
  if (!account.clientId || !account.clientNumber) throw new LeadError('LEAD_CONVERSION_FAILED', 409, 'The client account could not be opened.')

  let matter: { id: string; matter_number: string }
  if (body.matterId) {
    const found = await q.matterOfClient(body.matterId, account.clientId)
    if (!found) throw new LeadError('LEAD_CONVERSION_MATTER_MISMATCH', 422, `That matter is not a matter of client ${account.clientNumber}.`)
    matter = found
  } else {
    const generalId = await q.generalMatterId(account.clientId)
    if (!generalId) throw new LeadError('LEAD_CONVERSION_FAILED', 409, 'The client has no .0 Client General Matters for the entry that names the lead.')
    matter = { id: generalId, matter_number: account.generalMatterNumber ?? `${account.clientNumber}.0` }
  }
  const clientId = account.clientId
  const lead = serializeLead(current)
  // Accepting an open proposal says so on both sides: on the account's entry and, as an entry of its own, on the lead (docs/30).
  const accepted = current.status === 'proposal' && Boolean(current.proposal_client_id)
  await withNewWsid((wsid) =>
    q.convert(
      current.id,
      clientId,
      matter.id,
      [
        accountEntry(actor, wsid, {
          clientId,
          matterId: matter.id,
          subject: `${accepted ? 'Proposal accepted: lead' : 'Lead'} ${lead.lcid ?? lead.displayName} converted to a client`,
          noteHtml: `<p>Lead ${leadChip(lead)} converted to a client. Its earlier entries are in its LeadStream: press the lead, or turn on LeadStream above this list.</p>`,
          now,
          from: 'lead conversion',
        }),
        ...(accepted
          ? [leadEntry(actor, { leadId: current.id, subject: 'Proposal accepted', noteHtml: paragraph(`Proposal accepted. This lead is now client ${account.clientNumber}.`), now, from: 'proposal accepted' })]
          : []),
      ],
      now,
      auditFor(actor, 'CONVERT', current.id, { clientId, clientNumber: account.clientNumber, matterId: matter.id, matterNumber: matter.matter_number, newAccount }, clientId),
    ),
  )
  return {
    lead: serializeLead(await requireLead(q, current.id)),
    clientId: account.clientId,
    clientNumber: account.clientNumber,
    generalMatterNumber: account.generalMatterNumber ?? `${account.clientNumber}.0`,
    matterId: matter.id,
    matterNumber: matter.matter_number,
    newAccount,
    movedWorkstreamEntries: 0,
  }
}
