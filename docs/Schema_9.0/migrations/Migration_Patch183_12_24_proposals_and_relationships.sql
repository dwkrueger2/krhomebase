-- file: docs/Schema_9.0/migrations/Migration_Patch183_12_24_proposals_and_relationships.sql
--
-- Migration 183 (repository patch 183, Dec 24, 2026): Proposal Sent, and the types of related contacts (the requester,
-- Dec 24, 2026; docs/28_Relationships_Proposal_LeadStream_Plan.md, sections 5 and 6, plan approved).
--
-- What changes:
--   client   proposal_sent_at, proposal_declined_at (ISO times) and proposal_prior_status. An account is "Proposal Sent"
--            when proposal_sent_at is set and prospect_status is 'proposed'. The status alone never says so: every
--            account opened before API patch 154 was saved as 'proposed'. proposal_prior_status remembers a past
--            client's status, so a declined proposal puts it back.
--   lead     proposal_client_id: the account opened for the lead's proposal, while it is open and after a decline.
--   lookup   the new relationship types, three roles of a person at a business (Employee, Advisor, Advises) and the
--            advisors' occupations (a new category, advisor_occupation).
--   individual_relationship, entity_contact   occupation_lookup_id and occupation_other (an advisor link only).
--   entity_relationship   new table: two businesses, a type for each direction, as individual_relationship.
--
-- LeadStream needs no change here: a lead's entries now stay on the lead when it becomes a client.
--
-- Expected starting state. Check first (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('174', '183') ORDER BY id; SELECT COUNT(*) AS has_column FROM pragma_table_info('client') WHERE name = 'proposal_sent_at'; SELECT COUNT(*) AS has_table FROM sqlite_schema WHERE name = 'entity_relationship';"
--     must list 174 only, has_column = 0 and has_table = 0.
--
-- Rows preserved: no row is changed or removed. The new columns are empty on every row; lookup only gains rows.
-- Nothing is dropped or renamed. The API of patch 153 keeps working after it.
--
-- Deploy order: this migration first, then the API of patch 154 (it reads and writes the columns), then the web app.
--
-- Apply (the requester; PowerShell):
--   $SetLocation = "D:\Repos\krhomebase"
--   $Api  = Join-Path $SetLocation "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $SetLocation "docs\Schema_9.0\migrations\Migration_Patch183_12_24_proposals_and_relationships.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '183'; SELECT name FROM pragma_table_info('client') WHERE name LIKE 'proposal%'; SELECT category, COUNT(*) AS n FROM lookup WHERE category IN ('relationship_type', 'entity_contact_role', 'advisor_occupation') GROUP BY category; SELECT COUNT(*) AS n FROM entity_relationship;"
--     must list 183; the three client columns; advisor_occupation 12, entity_contact_role 9, relationship_type 28; and 0.
--
-- Afterwards, regenerate the Schema 9.0 pages (docs/Schema_9.0/README.md, "Regenerating").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('183', 'Migration_Patch183_12_24_proposals_and_relationships.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'Proposal Sent on client and lead; relationship types, advisor occupations and entity_relationship.');

ALTER TABLE client ADD COLUMN proposal_sent_at TEXT;
ALTER TABLE client ADD COLUMN proposal_declined_at TEXT;
ALTER TABLE client ADD COLUMN proposal_prior_status TEXT;
ALTER TABLE lead ADD COLUMN proposal_client_id TEXT REFERENCES client(id);
CREATE INDEX idx_lead_proposal_client ON lead(proposal_client_id);
CREATE INDEX IF NOT EXISTS idx_lead_converted_client ON lead(converted_client_id);

-- See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").
-- The same list as packages/contracts/src/relationships.ts, which gives each type its group and its opposite.
INSERT OR IGNORE INTO lookup (id, category, value, label, description, sort_order, is_active, created_at, updated_at) VALUES
  ('lk_relationship_domestic_partner', 'relationship_type', 'domestic_partner', 'Domestic Partner', NULL, 15, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_relationship_stepparent', 'relationship_type', 'stepparent', 'Stepparent', NULL, 34, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_relationship_stepchild', 'relationship_type', 'stepchild', 'Stepchild', NULL, 44, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_relationship_aunt_uncle', 'relationship_type', 'aunt_uncle', 'Aunt or Uncle', NULL, 51, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_relationship_niece_nephew', 'relationship_type', 'niece_nephew', 'Niece or Nephew', NULL, 52, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_relationship_cousin', 'relationship_type', 'cousin', 'Cousin', NULL, 53, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_relationship_parent_in_law', 'relationship_type', 'parent_in_law', 'Parent-in-law', NULL, 54, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_relationship_child_in_law', 'relationship_type', 'child_in_law', 'Child-in-law', NULL, 55, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_relationship_sibling_in_law', 'relationship_type', 'sibling_in_law', 'Sibling-in-law', NULL, 56, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_relationship_other_family', 'relationship_type', 'other_family', 'Other Family', NULL, 57, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_relationship_employer', 'relationship_type', 'employer', 'Employer', NULL, 82, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_relationship_employee', 'relationship_type', 'employee', 'Employee', NULL, 83, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_relationship_advisor', 'relationship_type', 'advisor', 'Advisor', 'The kind of advisor is the link''s occupation (advisor_occupation).', 84, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_relationship_advisee', 'relationship_type', 'advisee', 'Advises', 'The other side of an advisor link: this one advises that one.', 85, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_relationship_parent_company', 'relationship_type', 'parent_company', 'Parent Company', 'Two businesses only (entity_relationship).', 86, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_relationship_subsidiary', 'relationship_type', 'subsidiary', 'Subsidiary', 'Two businesses only (entity_relationship).', 87, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_relationship_affiliate', 'relationship_type', 'affiliate', 'Affiliate', 'Two businesses only (entity_relationship).', 88, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_entity_contact_role_employee', 'entity_contact_role', 'employee', 'Employee', NULL, 70, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_entity_contact_role_advisor', 'entity_contact_role', 'advisor', 'Advisor', 'The person advises the business.', 80, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_entity_contact_role_advisee', 'entity_contact_role', 'advisee', 'Advises', 'The business advises the person.', 90, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_advisor_occupation_cpa', 'advisor_occupation', 'cpa', 'CPA', NULL, 10, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_advisor_occupation_bookkeeper', 'advisor_occupation', 'bookkeeper', 'Bookkeeper', NULL, 20, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_advisor_occupation_financial_advisor', 'advisor_occupation', 'financial_advisor', 'Financial Advisor', NULL, 30, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_advisor_occupation_insurance_agent', 'advisor_occupation', 'insurance_agent', 'Insurance Agent', NULL, 40, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_advisor_occupation_banker', 'advisor_occupation', 'banker', 'Banker', NULL, 50, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_advisor_occupation_attorney', 'advisor_occupation', 'attorney', 'Attorney', NULL, 60, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_advisor_occupation_real_estate_agent', 'advisor_occupation', 'real_estate_agent', 'Real Estate Agent', NULL, 70, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_advisor_occupation_therapist', 'advisor_occupation', 'therapist', 'Therapist', NULL, 80, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_advisor_occupation_doctor', 'advisor_occupation', 'doctor', 'Doctor', NULL, 90, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_advisor_occupation_caregiver', 'advisor_occupation', 'caregiver', 'Caregiver', NULL, 100, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_advisor_occupation_clergy', 'advisor_occupation', 'clergy', 'Clergy', NULL, 110, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_advisor_occupation_other', 'advisor_occupation', 'other', 'Other', 'The occupation is typed (occupation_other).', 120, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL);

ALTER TABLE individual_relationship ADD COLUMN occupation_lookup_id TEXT REFERENCES lookup(id);
ALTER TABLE individual_relationship ADD COLUMN occupation_other TEXT;
ALTER TABLE entity_contact ADD COLUMN occupation_lookup_id TEXT REFERENCES lookup(id);
ALTER TABLE entity_contact ADD COLUMN occupation_other TEXT;

CREATE TABLE entity_relationship (
    id                             TEXT PRIMARY KEY,
    entity_a_id                    TEXT NOT NULL,
    entity_b_id                    TEXT NOT NULL,
    a_to_b_relationship_lookup_id  TEXT NOT NULL,
    b_to_a_relationship_lookup_id  TEXT NOT NULL,
    occupation_lookup_id           TEXT,
    occupation_other               TEXT,
    valid_to                       TEXT,
    notes                          TEXT,
    created_at                     TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at                     TEXT,
    CHECK (entity_a_id <> entity_b_id),
    FOREIGN KEY (entity_a_id)                   REFERENCES entity(id),
    FOREIGN KEY (entity_b_id)                   REFERENCES entity(id),
    FOREIGN KEY (a_to_b_relationship_lookup_id) REFERENCES lookup(id),
    FOREIGN KEY (b_to_a_relationship_lookup_id) REFERENCES lookup(id),
    FOREIGN KEY (occupation_lookup_id)          REFERENCES lookup(id)
);
CREATE INDEX idx_entity_relationship_a ON entity_relationship(entity_a_id);
CREATE INDEX idx_entity_relationship_b ON entity_relationship(entity_b_id);
