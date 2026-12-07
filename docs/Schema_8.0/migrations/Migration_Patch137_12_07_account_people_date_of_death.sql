-- file: docs/Schema_8.0/migrations/Migration_Patch137_12_07_account_people_date_of_death.sql
--
-- Migration 137 (repository patch 137, Dec 7, 2026): the joint-account plan's schema step (the requester, Dec 7, 2026:
-- "Plan otherwise approved"; "Yes we need Date of death as a recordable vital").
--
-- What changes:
--   individual.date_of_death   New column (TEXT, an ISO date such as 2024-05-17, or NULL). A person with a date of death
--                              is deceased; KR Homebase shows it on the contact and never suggests them as a recipient.
--   client_member              Rebuilt so member_role also allows the roles of a person acting for an account:
--                                executor        Executor of an estate account (Independent Executor in Texas)
--                                administrator   Administrator of an estate account
--                                trustee         Trustee of a trust account
--                                guardian        Guardian of a ward's account
--                                agent           Agent (attorney in fact) under a power of attorney
--                              The other columns, their CHECKs, foreign keys and indexes are unchanged. SQLite cannot
--                              change a CHECK in place, so the table is copied, the old one dropped and the copy renamed.
--   lookup                     Five new rows:
--                                lk_relationship_grandparent, lk_relationship_grandchild   (category relationship_type)
--                                lk_entity_contact_role_executor, lk_entity_contact_role_administrator,
--                                lk_entity_contact_role_trustee                            (category entity_contact_role)
--
-- Expected starting state. Check first (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('136', '137') ORDER BY id; SELECT COUNT(*) AS date_of_death FROM pragma_table_info('individual') WHERE name = 'date_of_death'; SELECT COUNT(*) AS members FROM client_member; SELECT COUNT(*) AS incoming FROM sqlite_schema WHERE sql LIKE '%REFERENCES client_member%';"
--     must list 136 only; date_of_death = 0; the member count (note it); incoming = 0 (no table points at
--     client_member, so dropping and renaming it breaks no foreign key).
--
-- Rows preserved: every row of client_member is copied with every column, the same ids and values. No row of any other
-- table changes; five lookup rows are added. Foreign-key order: client_member points at client, individual and entity,
-- which exist; nothing points at client_member. defer_foreign_keys keeps the copy legal until the transaction ends.
-- Outside tools: client_member keeps every column, and its CHECK only allows more values (pnpm deploy:check-tools).
--
-- Deploy order: this migration first, then the API of patch 116 (it reads individual.date_of_death and writes the new
-- roles). An older API reads and writes as before.
--
-- Apply (the requester; PowerShell):
--   $SetLocation = "D:\Repos\krhomebase"
--   $Api  = Join-Path $SetLocation "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $SetLocation "docs\Schema_8.0\migrations\Migration_Patch137_12_07_account_people_date_of_death.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '137'; SELECT COUNT(*) AS date_of_death FROM pragma_table_info('individual') WHERE name = 'date_of_death'; SELECT COUNT(*) AS members FROM client_member; SELECT sql FROM sqlite_schema WHERE name = 'client_member'; SELECT name FROM sqlite_schema WHERE tbl_name = 'client_member' AND type = 'index' ORDER BY name; SELECT id FROM lookup WHERE id IN ('lk_relationship_grandparent', 'lk_relationship_grandchild', 'lk_entity_contact_role_executor', 'lk_entity_contact_role_administrator', 'lk_entity_contact_role_trustee') ORDER BY id; PRAGMA foreign_key_check(client_member);"
--     must list 137; date_of_death = 1; the same member count as before; the CHECK naming executor; the three
--     indexes idx_client_member_client, idx_client_member_entity, idx_client_member_individual; the five lookup rows;
--     and no foreign-key problems.

-- First statement: this migration's own row. A second run stops here (AGENTS_06, "The migration log").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('137', 'Migration_Patch137_12_07_account_people_date_of_death.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'individual.date_of_death; client_member roles executor, administrator, trustee, guardian, agent (table rebuilt); lookup rows grandparent, grandchild and the executor, administrator and trustee entity roles.');

PRAGMA defer_foreign_keys = on;

-- A person's date of death (a vital record; the requester, Dec 7, 2026).
ALTER TABLE individual ADD COLUMN date_of_death TEXT;

-- client_member with the wider member_role CHECK. Same columns, same order.
CREATE TABLE client_member_137 (
    id                    TEXT PRIMARY KEY,
    client_id             TEXT NOT NULL,
    individual_id         TEXT,
    entity_id             TEXT,
    member_role           TEXT NOT NULL DEFAULT 'member'
                              CHECK (member_role IN ('primary','spouse','co_client','authorized_contact','billing_contact','member','other',
                                                     'executor','administrator','trustee','guardian','agent')),
    is_primary            INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0,1)),
    receives_bills        INTEGER NOT NULL DEFAULT 0 CHECK (receives_bills IN (0,1)),
    signs_engagement      INTEGER NOT NULL DEFAULT 0 CHECK (signs_engagement IN (0,1)),
    start_date            TEXT,
    end_date              TEXT,
    source_system         TEXT,
    source_name_snapshot  TEXT,
    notes                 TEXT,
    created_at            TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at            TEXT,
    CHECK (
        (individual_id IS NOT NULL AND entity_id IS NULL)
        OR
        (individual_id IS NULL AND entity_id IS NOT NULL)
    ),
    FOREIGN KEY (client_id)     REFERENCES client(id),
    FOREIGN KEY (individual_id) REFERENCES individual(id),
    FOREIGN KEY (entity_id)     REFERENCES entity(id)
);

INSERT INTO client_member_137 (id, client_id, individual_id, entity_id, member_role, is_primary, receives_bills, signs_engagement, start_date, end_date, source_system, source_name_snapshot, notes, created_at, updated_at)
SELECT id, client_id, individual_id, entity_id, member_role, is_primary, receives_bills, signs_engagement, start_date, end_date, source_system, source_name_snapshot, notes, created_at, updated_at
  FROM client_member;

DROP TABLE client_member;
ALTER TABLE client_member_137 RENAME TO client_member;

CREATE INDEX idx_client_member_client ON client_member(client_id, is_primary);
CREATE INDEX idx_client_member_entity ON client_member(entity_id);
CREATE INDEX idx_client_member_individual ON client_member(individual_id);

-- See the lookup table as described in Schema 8.0: docs/Schema_8.0/table_lookup.html (section "How KR Homebase uses this table").
INSERT INTO lookup (id, category, value, label, description, sort_order, is_active, created_at, updated_at) VALUES
  ('lk_relationship_grandparent', 'relationship_type', 'grandparent', 'Grandparent', 'The related person is a grandparent of the person whose list shows them (the other direction is lk_relationship_grandchild).', 32, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_relationship_grandchild', 'relationship_type', 'grandchild', 'Grandchild', 'The related person is a grandchild of the person whose list shows them (the other direction is lk_relationship_grandparent).', 42, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_entity_contact_role_executor', 'entity_contact_role', 'executor', 'Executor', 'The executor of an estate (Independent Executor in Texas): acts for the estate and is the firm''s client in that capacity.', 40, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_entity_contact_role_administrator', 'entity_contact_role', 'administrator', 'Administrator', 'The administrator of an estate: acts for the estate and is the firm''s client in that capacity.', 50, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('lk_entity_contact_role_trustee', 'entity_contact_role', 'trustee', 'Trustee', 'A trustee of a trust: acts for the trust and is the firm''s client in that capacity.', 60, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL);
