// file: apps/api/src/features/proposals/queries.ts
/**
 * SQL of Proposal Sent (docs/28, migration 183). Statement builders only: `rules.ts` puts them in one batch with the
 * account, the WorkStream entry and the audit rows (`ContactEditQueries.run`).
 */

import { auditStatement, type AuditEntry } from '../../platform/queries.ts'
import type { AccountEntry } from '../workstream/accountEntry.ts'
import { accountEntryStatements } from '../workstream/queries.ts'

export interface ProposalAccountRow {
  id: string
  client_number: string
  display_name: string
  individual_id: string | null
  entity_id: string | null
  prospect_status: string
  status: string
  is_practice: number | null
  proposal_sent_at: string | null
  proposal_declined_at: string | null
  proposal_prior_status: string | null
}

export interface ProposalQueries {
  account(clientId: string): Promise<ProposalAccountRow | null>
  /** A person's or business's name; null when there is no such contact. */
  contactName(kind: 'individual' | 'entity', contactId: string): Promise<string | null>
  /** The lead whose proposal is open on this account; null when there is none. */
  openLeadId(clientId: string): Promise<string | null>
  /** The account's invoices saved at or after the time given. */
  invoiceIdsSince(clientId: string, since: string): Promise<string[]>
  /** An account that was closed or declined becomes Proposal Sent again; `priorStatus` is what a decline puts back. */
  reopenAsProposal(clientId: string, priorStatus: string | null, now: string): D1PreparedStatement
  /** An active client gets a proposal for new work: it stays a client, and the date is kept. */
  noteProposalOnClient(clientId: string, now: string): D1PreparedStatement
  linkLead(leadId: string, clientId: string, now: string): D1PreparedStatement
  accept(clientId: string, now: string): D1PreparedStatement
  decline(clientId: string, close: boolean, now: string): D1PreparedStatement
  loseLead(leadId: string, now: string): D1PreparedStatement
  entry(entry: AccountEntry): D1PreparedStatement[]
  audit(entry: AuditEntry): D1PreparedStatement
}

export function createProposalQueries(db: D1Database): ProposalQueries {
  return {
    account: (clientId) =>
      db
        .prepare(
          `SELECT id, client_number, display_name, individual_id, entity_id, prospect_status, status, is_practice, proposal_sent_at, proposal_declined_at, proposal_prior_status
             FROM client WHERE id = ?1`,
        )
        .bind(clientId)
        .first<ProposalAccountRow>(),
    async contactName(kind, contactId) {
      const row = await db
        .prepare(
          kind === 'individual'
            ? "SELECT TRIM(COALESCE(NULLIF(TRIM(preferred_name), ''), first_name, '') || ' ' || COALESCE(last_name, '')) AS name FROM individual WHERE id = ?1"
            : 'SELECT legal_name AS name FROM entity WHERE id = ?1',
        )
        .bind(contactId)
        .first<{ name: string | null }>()
      return row ? row.name?.trim() || 'Client' : null
    },
    async openLeadId(clientId) {
      const row = await db.prepare("SELECT id FROM lead WHERE proposal_client_id = ?1 AND status = 'proposal' AND converted_client_id IS NULL ORDER BY received_at DESC LIMIT 1").bind(clientId).first<{ id: string }>()
      return row?.id ?? null
    },
    async invoiceIdsSince(clientId, since) {
      // datetime(): older rows are "YYYY-MM-DD HH:MM:SS", newer ones ISO.
      const rows = await db.prepare('SELECT id FROM invoice WHERE billed_to_client_id = ?1 AND datetime(created_at) >= datetime(?2)').bind(clientId, since).all<{ id: string }>()
      return (rows.results ?? []).map((row) => row.id)
    },
    reopenAsProposal: (clientId, priorStatus, now) =>
      db
        .prepare("UPDATE client SET status = 'active', prospect_status = 'proposed', proposal_sent_at = ?3, proposal_declined_at = NULL, proposal_prior_status = ?2, updated_at = ?3 WHERE id = ?1")
        .bind(clientId, priorStatus, now),
    noteProposalOnClient: (clientId, now) =>
      db.prepare("UPDATE client SET prospect_status = 'engaged', proposal_sent_at = ?2, proposal_declined_at = NULL, updated_at = ?2 WHERE id = ?1").bind(clientId, now),
    linkLead: (leadId, clientId, now) =>
      db.prepare("UPDATE lead SET status = 'proposal', proposal_client_id = ?2, last_action_at = ?3, updated_at = ?3 WHERE id = ?1").bind(leadId, clientId, now),
    accept: (clientId, now) =>
      db.prepare("UPDATE client SET status = 'active', prospect_status = 'engaged', proposal_declined_at = NULL, proposal_prior_status = NULL, updated_at = ?2 WHERE id = ?1").bind(clientId, now),
    // A past client's status before the proposal comes back when the account closes, so they read "Past Client" again.
    decline: (clientId, close, now) =>
      db
        .prepare(
          `UPDATE client SET proposal_declined_at = ?3, updated_at = ?3,
             status = CASE WHEN ?2 = 1 THEN 'inactive' ELSE status END,
             prospect_status = CASE WHEN ?2 = 1 THEN COALESCE(proposal_prior_status, prospect_status) ELSE prospect_status END,
             proposal_prior_status = CASE WHEN ?2 = 1 THEN NULL ELSE proposal_prior_status END
           WHERE id = ?1`,
        )
        .bind(clientId, close ? 1 : 0, now),
    loseLead: (leadId, now) => db.prepare("UPDATE lead SET status = 'lost', last_action_at = ?2, updated_at = ?2 WHERE id = ?1").bind(leadId, now),
    entry: (entry) => accountEntryStatements(db, entry),
    audit: (entry) => auditStatement(db, entry),
  }
}

export function proposalQueriesFor(env: { krhomebase?: D1Database } | undefined): ProposalQueries | null {
  return env?.krhomebase ? createProposalQueries(env.krhomebase) : null
}
