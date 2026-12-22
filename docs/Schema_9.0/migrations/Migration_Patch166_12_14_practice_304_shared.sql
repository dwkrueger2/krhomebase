-- file: docs/Schema_9.0/migrations/Migration_Patch166_12_14_practice_304_shared.sql
--
-- Migration 166 (repository patch 166, Dec 14, 2026): Santa Clause (client 304) is everyone's practice account, and
-- Marcus (MER1) gets one of his own (plan docs/19_Practice_Accounts_Plan.md; the requester, Dec 14, 2026: "304 was
-- supposed to be available for everyone to see. I didn't mean for that to be Marcus's MER1's account. Lets make a new
-- practice account for Marcus.").
--
-- What changes (rows only; no table, column or index changes, so the Schema 9.0 pages need no new export):
--   client   Santa Clause (304, cli_ad7b9638-...): practice_owner_user_id becomes NULL. is_practice stays 1.
--   A new practice account for Marcus: the person Cupid Marcus Clause (the next unused name of PRACTICE_FIRST_NAMES),
--            client 908 and its General Matter 908.0 with the primary-client party, made as migration 155 and
--            POST /v1/users/{userId}/practice-account make them.
--   audit_log  One row for each of the two changes (source 'migration-166').
--
-- Expected starting state. Check first (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('155', '166'); SELECT client_number, practice_owner_user_id FROM client WHERE practice_owner_user_id = 'usr_fa48491b-ae65-4d17-aad9-c565225d905d'; SELECT COUNT(*) AS taken FROM client WHERE client_number = '908'; SELECT COUNT(*) AS icids FROM individual WHERE icid = '474J5QU';"
--     must list 155 only; 304 as Marcus's one practice account; taken = 0; icids = 0 (owner and number checked Dec 14, 2026).
--   If 908 was taken or Marcus was given another account since, a UNIQUE index stops the file and nothing changes.
--
-- Rows preserved: none is removed. Everything saved on 304 stays there.
-- Order: 304 is let go before the new account names Marcus, because ux_client_practice_owner allows one practice
-- account per user. The person goes in before the client, the client before its matter, the matter before its party.
-- Every insert asks that its parent exists, so the file also runs on an empty test database (it then changes nothing).
-- Outside tools: rows only, so no tool call changes.
--
-- Deploy order: any. It needs no new code, and the code of API patch 140 and web patch 708 needs nothing from it.
--
-- Apply (the requester; PowerShell):
--   $SetLocation = "D:\Repos\krhomebase"
--   $Api  = Join-Path $SetLocation "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $SetLocation "docs\Schema_9.0\migrations\Migration_Patch166_12_14_practice_304_shared.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '166'; SELECT c.client_number, c.display_name, c.is_practice, c.practice_owner_user_id, (SELECT group_concat(m.matter_number) FROM matter_party mp JOIN matter m ON m.id = mp.matter_id WHERE mp.client_id = c.id) AS matters FROM client c WHERE c.client_number IN ('304', '908'); PRAGMA foreign_key_check(client); PRAGMA foreign_key_check(matter_party);"
--     must list 166; 304 practice with no owner; 908 Cupid Marcus Clause, practice, Marcus's, with 908.0; and no
--     foreign-key problems.
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('166', 'Migration_Patch166_12_14_practice_304_shared.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'Santa Clause (304) is a practice account for everyone (no owner); practice account 908 Cupid Marcus Clause for MER1.');

-- Santa Clause (client 304): still practice, nobody's own.
UPDATE client
   SET practice_owner_user_id = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE id = 'cli_ad7b9638-5983-46e9-ba33-2bbdcb903b13' AND is_practice = 1;
INSERT INTO audit_log (id, source, resource, action, target_table, target_id, client_id, previous_json, new_json, success, created_at)
  SELECT 'aud_migration_166_304', 'migration-166', 'clients', 'PRACTICE', 'client', id, id, '{"isPractice":true,"ownerUserId":"usr_fa48491b-ae65-4d17-aad9-c565225d905d"}', '{"isPractice":true,"ownerUserId":null}', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    FROM client WHERE id = 'cli_ad7b9638-5983-46e9-ba33-2bbdcb903b13';

-- MER1: Cupid Marcus Clause, client 908 (practice account of user MER1).
INSERT INTO individual (id, icid, first_name, middle_name, last_name, is_minor, is_attorney, notes, created_at, updated_at)
  SELECT 'ind_117aff55-ac14-4826-a219-44477f431a29', '474J5QU', 'Cupid', 'Marcus', 'Clause', 0, 0, 'Practice account (docs/19_Practice_Accounts_Plan.md, migration 166): a fictional person for MER1''s practice. Never a real client; emails go only to staff and money only to the Stripe sandbox.', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   WHERE EXISTS (SELECT 1 FROM user WHERE id = 'usr_fa48491b-ae65-4d17-aad9-c565225d905d');
INSERT INTO client (id, client_number, client_type, individual_id, entity_id, display_name, prospect_status, status, created_at, updated_at, is_practice, practice_owner_user_id)
  SELECT 'cli_1b8b7623-0ddb-4a1a-a2a0-959ca0b8bad6', '908', 'individual', 'ind_117aff55-ac14-4826-a219-44477f431a29', NULL, 'Cupid Marcus Clause', 'engaged', 'active', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1, 'usr_fa48491b-ae65-4d17-aad9-c565225d905d'
   WHERE EXISTS (SELECT 1 FROM individual WHERE id = 'ind_117aff55-ac14-4826-a219-44477f431a29');
INSERT INTO matter (id, matter_number, title, description, matter_type_label, practice_area_lookup_id, status_lookup_id, opened_date, primary_attorney_user_id, created_by_user_id, created_at, updated_at)
  SELECT 'mat_4419d56c-b960-4f3f-9d17-0894dc4b156f', '908.0', 'Client General Matters', 'General Client work that has not been assigned to a specific Matter.', 'Client General Matter', 'lk_practice_area_miscellaneous', 'lk_matter_status_open', date('now'), 'usr_fa48491b-ae65-4d17-aad9-c565225d905d', 'usr_fa48491b-ae65-4d17-aad9-c565225d905d', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   WHERE EXISTS (SELECT 1 FROM client WHERE id = 'cli_1b8b7623-0ddb-4a1a-a2a0-959ca0b8bad6');
INSERT INTO matter_party (id, matter_id, client_id, individual_id, entity_id, party_role_lookup_id, is_primary_client, is_responsible_party, receives_bill, signs_engagement, added_date, notes)
  SELECT 'mpa_13685970-789a-4b65-a97e-6fae8247884a', 'mat_4419d56c-b960-4f3f-9d17-0894dc4b156f', 'cli_1b8b7623-0ddb-4a1a-a2a0-959ca0b8bad6', NULL, NULL, 'lk_party_role_primary_client', 1, 1, 1, 1, date('now'), NULL
   WHERE EXISTS (SELECT 1 FROM matter WHERE id = 'mat_4419d56c-b960-4f3f-9d17-0894dc4b156f');
INSERT INTO audit_log (id, source, resource, action, target_table, target_id, client_id, new_json, success, created_at)
  SELECT 'aud_migration_166_908', 'migration-166', 'clients', 'PRACTICE_CREATE', 'client', id, id, '{"clientNumber":"908","ownerUserId":"usr_fa48491b-ae65-4d17-aad9-c565225d905d","contactId":"ind_117aff55-ac14-4826-a219-44477f431a29","generalMatterNumber":"908.0"}', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    FROM client WHERE id = 'cli_1b8b7623-0ddb-4a1a-a2a0-959ca0b8bad6';
