-- file: docs/Schema_9.0/migrations/Migration_Patch150_12_09_member_role_employee.sql
--
-- Migration 150 (repository patch 150, Dec 9, 2026): Employee as a role on a client account's People list (the
-- requester, Dec 9, 2026: "Entities already have roles when we click People. Make sure we are not being redundant
-- here. ... But the data-kr-element="client-account-member-row" should have an Employee Entry.").
--
-- What changes:
--   client_member   Rebuilt so member_role also allows 'employee': a person who works for the business whose account
--                   it is (Von Hampton on Hampton & Hampton Public Accounting Inc., client 199). The other columns,
--                   their CHECKs, foreign keys and indexes are unchanged. SQLite cannot change a CHECK in place, so the
--                   table is copied, the old one dropped and the copy renamed (as migration 137 did).
--   Nothing else. No lookup row: client_member roles are a CHECK list, named in contracts CLIENT_MEMBER_ROLES.
--
-- Expected starting state. Check first (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('149', '150') ORDER BY id; SELECT COUNT(*) AS members FROM client_member; SELECT COUNT(*) AS incoming FROM sqlite_schema WHERE sql LIKE '%REFERENCES client_member%'; SELECT COUNT(*) AS has_employee FROM sqlite_schema WHERE name = 'client_member' AND sql LIKE '%''employee''%';"
--     must list 149 only; the member count (note it; 179 on Dec 9, 2026 1:40pm); incoming = 0 (no table points at
--     client_member, so dropping and renaming it breaks no foreign key); has_employee = 0.
--
-- Rows preserved: every row of client_member is copied with every column, the same ids and values. No row of any other
-- table changes. Foreign-key order: client_member points at client, individual and entity, which exist; nothing points
-- at client_member. defer_foreign_keys keeps the copy legal until the transaction ends.
-- Outside tools: client_member keeps every column, and its CHECK only allows one more value; no tool route reads it
-- (pnpm deploy:check-tools).
--
-- Deploy order: this migration first, then the API of patch 127 (its contracts accept the role 'employee'). An older
-- API never writes it; an older web app shows a saved Employee as the word "employee".
--
-- Apply (the requester; PowerShell):
--   $SetLocation = "D:\Repos\krhomebase"
--   $Api  = Join-Path $SetLocation "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $SetLocation "docs\Schema_9.0\migrations\Migration_Patch150_12_09_member_role_employee.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '150'; SELECT COUNT(*) AS members FROM client_member; SELECT COUNT(*) AS has_employee FROM sqlite_schema WHERE name = 'client_member' AND sql LIKE '%''employee''%'; SELECT name FROM sqlite_schema WHERE tbl_name = 'client_member' AND type = 'index' ORDER BY name; PRAGMA foreign_key_check(client_member);"
--     must list 150; the same member count as before; has_employee = 1; the three indexes idx_client_member_client,
--     idx_client_member_entity, idx_client_member_individual (with the primary key's own); and no foreign-key problems.
--
-- Afterwards, regenerate the Schema 9.0 pages (docs/Schema_9.0/README.md, "Regenerating").

-- First statement: this migration's own row. A second run stops here (AGENTS_06, "The migration log").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('150', 'Migration_Patch150_12_09_member_role_employee.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'client_member role employee (table rebuilt, every row kept).');

PRAGMA defer_foreign_keys = on;

-- client_member with the wider member_role CHECK. Same columns, same order.
CREATE TABLE client_member_150 (
    id                    TEXT PRIMARY KEY,
    client_id             TEXT NOT NULL,
    individual_id         TEXT,
    entity_id             TEXT,
    member_role           TEXT NOT NULL DEFAULT 'member'
                              CHECK (member_role IN ('primary','spouse','co_client','authorized_contact','billing_contact','member','other',
                                                     'executor','administrator','trustee','guardian','agent','employee')),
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

INSERT INTO client_member_150 (id, client_id, individual_id, entity_id, member_role, is_primary, receives_bills, signs_engagement, start_date, end_date, source_system, source_name_snapshot, notes, created_at, updated_at)
SELECT id, client_id, individual_id, entity_id, member_role, is_primary, receives_bills, signs_engagement, start_date, end_date, source_system, source_name_snapshot, notes, created_at, updated_at
  FROM client_member;

DROP TABLE client_member;
ALTER TABLE client_member_150 RENAME TO client_member;

CREATE INDEX idx_client_member_client ON client_member(client_id, is_primary);
CREATE INDEX idx_client_member_entity ON client_member(entity_id);
CREATE INDEX idx_client_member_individual ON client_member(individual_id);
