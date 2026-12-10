-- file: docs/Schema_9.0/migrations/Migration_Patch155_12_09_practice_accounts.sql
--
-- Migration 155 (repository patch 155, Dec 9, 2026): practice accounts (plan docs/19_Practice_Accounts_Plan.md,
-- section 7.1; the requester, Dec 9, 2026: "have the ability to create a practice client that can live in the
-- database, can do all the things ... but we always know that it's a practice client and it's automatically excluded
-- from like financial reports"; "In the migration create practice accounts for each current user").
--
-- What changes:
--   client   New column is_practice (INTEGER NOT NULL DEFAULT 0, CHECK 0 or 1): the account is a practice account.
--            New column practice_owner_user_id (TEXT, nullable, REFERENCES user(id) ON DELETE SET NULL): the staff
--            member it belongs to. New index idx_client_practice on is_practice (every cross-client financial read
--            filters on it) and the UNIQUE index ux_client_practice_owner on practice_owner_user_id where it is set
--            (one practice account per user, decision 2).
--   Santa Clause (client 304, cli_ad7b9638-...) is marked practice and given to Marcus (MER1). Its General Matter,
--            numbered 303.0 by an earlier import, becomes 304.0 (only when no 304.0 exists).
--   Seven new practice accounts, one for every other current user, each a person (individual, with an ICID), a
--            client account in the reserved block 901 to 907 and its General Matter (.0) with its primary-client
--            party, made the way POST /v1/contacts makes them: reindeer first name, the user's own first name as the
--            middle name, last name Clause (decision 2):
--              901 Rudolph Daniel Clause (DWK1)    902 Missus Brynn Clause (BJR1)    903 Dasher Davis Clause (DLM1)
--              904 Prancer Inger Clause (IAR1)     905 Comet Autumn Clause (006)     906 Dancer Daniel Clause (DWK2)
--              907 Vixen Dan-DevBIC Clause (DWK3)
--            Each insert runs only when its user (and then its person, client and matter) exists, so the file also
--            runs on an empty test database (it then only adds the columns).
--
-- Expected starting state. Check first (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('154', '155') ORDER BY id; SELECT COUNT(*) AS has_column FROM pragma_table_info('client') WHERE name = 'is_practice'; SELECT COUNT(*) AS taken FROM client WHERE client_number BETWEEN '901' AND '907'; SELECT COUNT(*) AS icids FROM individual WHERE icid IN ('WW3QCN8','HR2B7JS','JUFA9PB','4MGM9W7','5MHN26P','QPK6WEM','Q5ZY35Q');"
--     must list 154 only; has_column = 0; taken = 0; icids = 0 (checked read-only on Dec 9, 2026).
--
-- Rows preserved: no row is removed. ADD COLUMN keeps every client (each reads is_practice 0). Santa's matter keeps
-- its id; only its number changes. Nothing is dropped or renamed.
-- Foreign-key order: user exists; each new person goes in before its client, the client before its matter, the
-- matter before its party. practice_owner_user_id refers to user with a NULL default, which SQLite allows for ADD
-- COLUMN. Outside tools: the contact and client calls read client; the new columns are read only by the API's own
-- rules and nothing a tool sends changes, so no tool call changes (pnpm deploy:check-tools).
--
-- Deploy order: this migration first, then the API of patch 132 (it reads both columns on every contact, billing and
-- WorkStream read). Before it, the API of patch 132 would fail those reads.
--
-- Apply (the requester; PowerShell):
--   $SetLocation = "D:\Repos\krhomebase"
--   $Api  = Join-Path $SetLocation "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $SetLocation "docs\Schema_9.0\migrations\Migration_Patch155_12_09_practice_accounts.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '155'; SELECT c.client_number, c.display_name, c.is_practice, c.practice_owner_user_id, (SELECT group_concat(m.matter_number) FROM matter_party mp JOIN matter m ON m.id = mp.matter_id WHERE mp.client_id = c.id) AS matters FROM client c WHERE c.is_practice = 1 ORDER BY c.client_number; PRAGMA foreign_key_check(client); PRAGMA foreign_key_check(matter_party);"
--     must list 155; eight practice accounts (304 and 901 to 907), each with its owner and its .0 matter; and no
--     foreign-key problems.
--
-- Afterwards, regenerate the Schema 9.0 pages (docs/Schema_9.0/README.md, "Regenerating").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('155', 'Migration_Patch155_12_09_practice_accounts.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'client.is_practice and client.practice_owner_user_id; Santa Clause (304) marked practice; practice accounts 901 to 907 for the other users.');

ALTER TABLE client ADD COLUMN is_practice INTEGER NOT NULL DEFAULT 0 CHECK (is_practice IN (0, 1));

ALTER TABLE client ADD COLUMN practice_owner_user_id TEXT REFERENCES user(id) ON DELETE SET NULL;

CREATE INDEX idx_client_practice ON client(is_practice);

CREATE UNIQUE INDEX ux_client_practice_owner ON client(practice_owner_user_id) WHERE practice_owner_user_id IS NOT NULL;

-- Santa Clause (client 304): practice, Marcus's (MER1).
UPDATE client
   SET is_practice = 1,
       practice_owner_user_id = (SELECT id FROM user WHERE id = 'usr_fa48491b-ae65-4d17-aad9-c565225d905d'),
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE id = 'cli_ad7b9638-5983-46e9-ba33-2bbdcb903b13';

-- Santa's General Matter carries his own number (it was 303.0).
UPDATE matter
   SET matter_number = '304.0', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE matter_number = '303.0'
   AND id IN (SELECT matter_id FROM matter_party WHERE client_id = 'cli_ad7b9638-5983-46e9-ba33-2bbdcb903b13')
   AND NOT EXISTS (SELECT 1 FROM matter WHERE matter_number = '304.0');

-- DWK1: Rudolph Daniel Clause, client 901 (practice account of user DWK1).
INSERT INTO individual (id, icid, first_name, middle_name, last_name, is_minor, is_attorney, notes, created_at, updated_at)
  SELECT 'ind_5569e65a-709e-4f75-a7b3-85048aa4c51a', 'WW3QCN8', 'Rudolph', 'Daniel', 'Clause', 0, 0, 'Practice account (docs/19_Practice_Accounts_Plan.md, migration 155): a fictional person for DWK1''s practice. Never a real client; emails go only to staff and money only to the Stripe sandbox.', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   WHERE EXISTS (SELECT 1 FROM user WHERE id = 'usr_ee8ead6e-34fc-48b2-9849-217eb1422ba7');
INSERT INTO client (id, client_number, client_type, individual_id, entity_id, display_name, prospect_status, status, created_at, updated_at, is_practice, practice_owner_user_id)
  SELECT 'cli_b5819e08-ee0d-4331-96e6-9590bf78a683', '901', 'individual', 'ind_5569e65a-709e-4f75-a7b3-85048aa4c51a', NULL, 'Rudolph Daniel Clause', 'engaged', 'active', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1, 'usr_ee8ead6e-34fc-48b2-9849-217eb1422ba7'
   WHERE EXISTS (SELECT 1 FROM individual WHERE id = 'ind_5569e65a-709e-4f75-a7b3-85048aa4c51a');
INSERT INTO matter (id, matter_number, title, description, matter_type_label, practice_area_lookup_id, status_lookup_id, opened_date, primary_attorney_user_id, created_by_user_id, created_at, updated_at)
  SELECT 'mat_149b0b87-7869-42dc-8643-cb2a6b0b2f10', '901.0', 'Client General Matters', 'General Client work that has not been assigned to a specific Matter.', 'Client General Matter', 'lk_practice_area_miscellaneous', 'lk_matter_status_open', date('now'), 'usr_ee8ead6e-34fc-48b2-9849-217eb1422ba7', 'usr_ee8ead6e-34fc-48b2-9849-217eb1422ba7', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   WHERE EXISTS (SELECT 1 FROM client WHERE id = 'cli_b5819e08-ee0d-4331-96e6-9590bf78a683');
INSERT INTO matter_party (id, matter_id, client_id, individual_id, entity_id, party_role_lookup_id, is_primary_client, is_responsible_party, receives_bill, signs_engagement, added_date, notes)
  SELECT 'mpa_72666ae4-3bbb-4cfb-a1f7-08fda4f2f9db', 'mat_149b0b87-7869-42dc-8643-cb2a6b0b2f10', 'cli_b5819e08-ee0d-4331-96e6-9590bf78a683', NULL, NULL, 'lk_party_role_primary_client', 1, 1, 1, 1, date('now'), NULL
   WHERE EXISTS (SELECT 1 FROM matter WHERE id = 'mat_149b0b87-7869-42dc-8643-cb2a6b0b2f10');

-- BJR1: Missus Brynn Clause, client 902 (practice account of user BJR1).
INSERT INTO individual (id, icid, first_name, middle_name, last_name, is_minor, is_attorney, notes, created_at, updated_at)
  SELECT 'ind_47aee72a-2bc7-46d5-ba73-6aa4bcc77feb', 'HR2B7JS', 'Missus', 'Brynn', 'Clause', 0, 0, 'Practice account (docs/19_Practice_Accounts_Plan.md, migration 155): a fictional person for BJR1''s practice. Never a real client; emails go only to staff and money only to the Stripe sandbox.', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   WHERE EXISTS (SELECT 1 FROM user WHERE id = 'usr_97b2c479-5495-49a0-b0be-3039218dfc2e');
INSERT INTO client (id, client_number, client_type, individual_id, entity_id, display_name, prospect_status, status, created_at, updated_at, is_practice, practice_owner_user_id)
  SELECT 'cli_c17e5695-c8a4-447c-887f-dc9ce53813b8', '902', 'individual', 'ind_47aee72a-2bc7-46d5-ba73-6aa4bcc77feb', NULL, 'Missus Brynn Clause', 'engaged', 'active', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1, 'usr_97b2c479-5495-49a0-b0be-3039218dfc2e'
   WHERE EXISTS (SELECT 1 FROM individual WHERE id = 'ind_47aee72a-2bc7-46d5-ba73-6aa4bcc77feb');
INSERT INTO matter (id, matter_number, title, description, matter_type_label, practice_area_lookup_id, status_lookup_id, opened_date, primary_attorney_user_id, created_by_user_id, created_at, updated_at)
  SELECT 'mat_f9f07926-f903-429c-93c2-771360b2a024', '902.0', 'Client General Matters', 'General Client work that has not been assigned to a specific Matter.', 'Client General Matter', 'lk_practice_area_miscellaneous', 'lk_matter_status_open', date('now'), 'usr_97b2c479-5495-49a0-b0be-3039218dfc2e', 'usr_97b2c479-5495-49a0-b0be-3039218dfc2e', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   WHERE EXISTS (SELECT 1 FROM client WHERE id = 'cli_c17e5695-c8a4-447c-887f-dc9ce53813b8');
INSERT INTO matter_party (id, matter_id, client_id, individual_id, entity_id, party_role_lookup_id, is_primary_client, is_responsible_party, receives_bill, signs_engagement, added_date, notes)
  SELECT 'mpa_a929591f-2777-4fa3-8056-a35551116c6b', 'mat_f9f07926-f903-429c-93c2-771360b2a024', 'cli_c17e5695-c8a4-447c-887f-dc9ce53813b8', NULL, NULL, 'lk_party_role_primary_client', 1, 1, 1, 1, date('now'), NULL
   WHERE EXISTS (SELECT 1 FROM matter WHERE id = 'mat_f9f07926-f903-429c-93c2-771360b2a024');

-- DLM1: Dasher Davis Clause, client 903 (practice account of user DLM1).
INSERT INTO individual (id, icid, first_name, middle_name, last_name, is_minor, is_attorney, notes, created_at, updated_at)
  SELECT 'ind_c37213d6-c97b-4e44-9e00-44b1019dc3cc', 'JUFA9PB', 'Dasher', 'Davis', 'Clause', 0, 0, 'Practice account (docs/19_Practice_Accounts_Plan.md, migration 155): a fictional person for DLM1''s practice. Never a real client; emails go only to staff and money only to the Stripe sandbox.', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   WHERE EXISTS (SELECT 1 FROM user WHERE id = 'usr_93f7b1d1-c0dc-43fe-9c1c-f59bb6b5990b');
INSERT INTO client (id, client_number, client_type, individual_id, entity_id, display_name, prospect_status, status, created_at, updated_at, is_practice, practice_owner_user_id)
  SELECT 'cli_29506a15-9edc-4c87-91ce-a724a01b052f', '903', 'individual', 'ind_c37213d6-c97b-4e44-9e00-44b1019dc3cc', NULL, 'Dasher Davis Clause', 'engaged', 'active', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1, 'usr_93f7b1d1-c0dc-43fe-9c1c-f59bb6b5990b'
   WHERE EXISTS (SELECT 1 FROM individual WHERE id = 'ind_c37213d6-c97b-4e44-9e00-44b1019dc3cc');
INSERT INTO matter (id, matter_number, title, description, matter_type_label, practice_area_lookup_id, status_lookup_id, opened_date, primary_attorney_user_id, created_by_user_id, created_at, updated_at)
  SELECT 'mat_28e0daed-7eac-4090-b76a-7990de236a6b', '903.0', 'Client General Matters', 'General Client work that has not been assigned to a specific Matter.', 'Client General Matter', 'lk_practice_area_miscellaneous', 'lk_matter_status_open', date('now'), 'usr_93f7b1d1-c0dc-43fe-9c1c-f59bb6b5990b', 'usr_93f7b1d1-c0dc-43fe-9c1c-f59bb6b5990b', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   WHERE EXISTS (SELECT 1 FROM client WHERE id = 'cli_29506a15-9edc-4c87-91ce-a724a01b052f');
INSERT INTO matter_party (id, matter_id, client_id, individual_id, entity_id, party_role_lookup_id, is_primary_client, is_responsible_party, receives_bill, signs_engagement, added_date, notes)
  SELECT 'mpa_7193e681-d2c5-4e7b-885b-0568688238cf', 'mat_28e0daed-7eac-4090-b76a-7990de236a6b', 'cli_29506a15-9edc-4c87-91ce-a724a01b052f', NULL, NULL, 'lk_party_role_primary_client', 1, 1, 1, 1, date('now'), NULL
   WHERE EXISTS (SELECT 1 FROM matter WHERE id = 'mat_28e0daed-7eac-4090-b76a-7990de236a6b');

-- IAR1: Prancer Inger Clause, client 904 (practice account of user IAR1).
INSERT INTO individual (id, icid, first_name, middle_name, last_name, is_minor, is_attorney, notes, created_at, updated_at)
  SELECT 'ind_13f650ff-d68f-43ef-9de9-2945265ac63a', '4MGM9W7', 'Prancer', 'Inger', 'Clause', 0, 0, 'Practice account (docs/19_Practice_Accounts_Plan.md, migration 155): a fictional person for IAR1''s practice. Never a real client; emails go only to staff and money only to the Stripe sandbox.', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   WHERE EXISTS (SELECT 1 FROM user WHERE id = 'usr_61d039b4-0605-4247-89c9-15d4e10542a2');
INSERT INTO client (id, client_number, client_type, individual_id, entity_id, display_name, prospect_status, status, created_at, updated_at, is_practice, practice_owner_user_id)
  SELECT 'cli_efb1f13c-ce73-450b-84b9-71c90615a275', '904', 'individual', 'ind_13f650ff-d68f-43ef-9de9-2945265ac63a', NULL, 'Prancer Inger Clause', 'engaged', 'active', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1, 'usr_61d039b4-0605-4247-89c9-15d4e10542a2'
   WHERE EXISTS (SELECT 1 FROM individual WHERE id = 'ind_13f650ff-d68f-43ef-9de9-2945265ac63a');
INSERT INTO matter (id, matter_number, title, description, matter_type_label, practice_area_lookup_id, status_lookup_id, opened_date, primary_attorney_user_id, created_by_user_id, created_at, updated_at)
  SELECT 'mat_a2f5dc7a-d9bf-46ac-934f-406620c1254a', '904.0', 'Client General Matters', 'General Client work that has not been assigned to a specific Matter.', 'Client General Matter', 'lk_practice_area_miscellaneous', 'lk_matter_status_open', date('now'), 'usr_61d039b4-0605-4247-89c9-15d4e10542a2', 'usr_61d039b4-0605-4247-89c9-15d4e10542a2', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   WHERE EXISTS (SELECT 1 FROM client WHERE id = 'cli_efb1f13c-ce73-450b-84b9-71c90615a275');
INSERT INTO matter_party (id, matter_id, client_id, individual_id, entity_id, party_role_lookup_id, is_primary_client, is_responsible_party, receives_bill, signs_engagement, added_date, notes)
  SELECT 'mpa_442567d8-dac6-42a4-b4c4-ea63427639c3', 'mat_a2f5dc7a-d9bf-46ac-934f-406620c1254a', 'cli_efb1f13c-ce73-450b-84b9-71c90615a275', NULL, NULL, 'lk_party_role_primary_client', 1, 1, 1, 1, date('now'), NULL
   WHERE EXISTS (SELECT 1 FROM matter WHERE id = 'mat_a2f5dc7a-d9bf-46ac-934f-406620c1254a');

-- 006: Comet Autumn Clause, client 905 (practice account of user 006).
INSERT INTO individual (id, icid, first_name, middle_name, last_name, is_minor, is_attorney, notes, created_at, updated_at)
  SELECT 'ind_5bad5d9a-34b1-4f85-bd99-5dbe2b141543', '5MHN26P', 'Comet', 'Autumn', 'Clause', 0, 0, 'Practice account (docs/19_Practice_Accounts_Plan.md, migration 155): a fictional person for 006''s practice. Never a real client; emails go only to staff and money only to the Stripe sandbox.', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   WHERE EXISTS (SELECT 1 FROM user WHERE id = 'usr_ea36a44c-c5e2-497f-963b-73ffcc4d3837');
INSERT INTO client (id, client_number, client_type, individual_id, entity_id, display_name, prospect_status, status, created_at, updated_at, is_practice, practice_owner_user_id)
  SELECT 'cli_1444fc72-9cde-464a-b60d-d5463a7c5279', '905', 'individual', 'ind_5bad5d9a-34b1-4f85-bd99-5dbe2b141543', NULL, 'Comet Autumn Clause', 'engaged', 'active', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1, 'usr_ea36a44c-c5e2-497f-963b-73ffcc4d3837'
   WHERE EXISTS (SELECT 1 FROM individual WHERE id = 'ind_5bad5d9a-34b1-4f85-bd99-5dbe2b141543');
INSERT INTO matter (id, matter_number, title, description, matter_type_label, practice_area_lookup_id, status_lookup_id, opened_date, primary_attorney_user_id, created_by_user_id, created_at, updated_at)
  SELECT 'mat_f84dc3e9-e92f-4bca-8e2b-b279b959f746', '905.0', 'Client General Matters', 'General Client work that has not been assigned to a specific Matter.', 'Client General Matter', 'lk_practice_area_miscellaneous', 'lk_matter_status_open', date('now'), 'usr_ea36a44c-c5e2-497f-963b-73ffcc4d3837', 'usr_ea36a44c-c5e2-497f-963b-73ffcc4d3837', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   WHERE EXISTS (SELECT 1 FROM client WHERE id = 'cli_1444fc72-9cde-464a-b60d-d5463a7c5279');
INSERT INTO matter_party (id, matter_id, client_id, individual_id, entity_id, party_role_lookup_id, is_primary_client, is_responsible_party, receives_bill, signs_engagement, added_date, notes)
  SELECT 'mpa_f1fb6c55-e444-4768-a874-fd8367503b3a', 'mat_f84dc3e9-e92f-4bca-8e2b-b279b959f746', 'cli_1444fc72-9cde-464a-b60d-d5463a7c5279', NULL, NULL, 'lk_party_role_primary_client', 1, 1, 1, 1, date('now'), NULL
   WHERE EXISTS (SELECT 1 FROM matter WHERE id = 'mat_f84dc3e9-e92f-4bca-8e2b-b279b959f746');

-- DWK2: Dancer Daniel Clause, client 906 (practice account of user DWK2).
INSERT INTO individual (id, icid, first_name, middle_name, last_name, is_minor, is_attorney, notes, created_at, updated_at)
  SELECT 'ind_2890c728-a61b-4c85-881c-160ead1aa5da', 'QPK6WEM', 'Dancer', 'Daniel', 'Clause', 0, 0, 'Practice account (docs/19_Practice_Accounts_Plan.md, migration 155): a fictional person for DWK2''s practice. Never a real client; emails go only to staff and money only to the Stripe sandbox.', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   WHERE EXISTS (SELECT 1 FROM user WHERE id = 'usr_25553b86-57e8-4b65-b58f-7485084af8ab');
INSERT INTO client (id, client_number, client_type, individual_id, entity_id, display_name, prospect_status, status, created_at, updated_at, is_practice, practice_owner_user_id)
  SELECT 'cli_565f80eb-2b19-486f-b266-d323c5fba20d', '906', 'individual', 'ind_2890c728-a61b-4c85-881c-160ead1aa5da', NULL, 'Dancer Daniel Clause', 'engaged', 'active', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1, 'usr_25553b86-57e8-4b65-b58f-7485084af8ab'
   WHERE EXISTS (SELECT 1 FROM individual WHERE id = 'ind_2890c728-a61b-4c85-881c-160ead1aa5da');
INSERT INTO matter (id, matter_number, title, description, matter_type_label, practice_area_lookup_id, status_lookup_id, opened_date, primary_attorney_user_id, created_by_user_id, created_at, updated_at)
  SELECT 'mat_c65dee1e-5e20-48bd-a544-f68109cd2921', '906.0', 'Client General Matters', 'General Client work that has not been assigned to a specific Matter.', 'Client General Matter', 'lk_practice_area_miscellaneous', 'lk_matter_status_open', date('now'), 'usr_25553b86-57e8-4b65-b58f-7485084af8ab', 'usr_25553b86-57e8-4b65-b58f-7485084af8ab', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   WHERE EXISTS (SELECT 1 FROM client WHERE id = 'cli_565f80eb-2b19-486f-b266-d323c5fba20d');
INSERT INTO matter_party (id, matter_id, client_id, individual_id, entity_id, party_role_lookup_id, is_primary_client, is_responsible_party, receives_bill, signs_engagement, added_date, notes)
  SELECT 'mpa_39720e4d-2a03-4c55-8a3d-275407e60845', 'mat_c65dee1e-5e20-48bd-a544-f68109cd2921', 'cli_565f80eb-2b19-486f-b266-d323c5fba20d', NULL, NULL, 'lk_party_role_primary_client', 1, 1, 1, 1, date('now'), NULL
   WHERE EXISTS (SELECT 1 FROM matter WHERE id = 'mat_c65dee1e-5e20-48bd-a544-f68109cd2921');

-- DWK3: Vixen Dan-DevBIC Clause, client 907 (practice account of user DWK3).
INSERT INTO individual (id, icid, first_name, middle_name, last_name, is_minor, is_attorney, notes, created_at, updated_at)
  SELECT 'ind_c8c41ba0-ebd9-40b2-a2b1-60080acf4d60', 'Q5ZY35Q', 'Vixen', 'Dan-DevBIC', 'Clause', 0, 0, 'Practice account (docs/19_Practice_Accounts_Plan.md, migration 155): a fictional person for DWK3''s practice. Never a real client; emails go only to staff and money only to the Stripe sandbox.', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   WHERE EXISTS (SELECT 1 FROM user WHERE id = 'usr_49d2d720-8a88-4de0-bcd7-fc27fb0c1552');
INSERT INTO client (id, client_number, client_type, individual_id, entity_id, display_name, prospect_status, status, created_at, updated_at, is_practice, practice_owner_user_id)
  SELECT 'cli_28ee0eec-49a6-4f46-9fef-2a7b40c9fa34', '907', 'individual', 'ind_c8c41ba0-ebd9-40b2-a2b1-60080acf4d60', NULL, 'Vixen Dan-DevBIC Clause', 'engaged', 'active', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 1, 'usr_49d2d720-8a88-4de0-bcd7-fc27fb0c1552'
   WHERE EXISTS (SELECT 1 FROM individual WHERE id = 'ind_c8c41ba0-ebd9-40b2-a2b1-60080acf4d60');
INSERT INTO matter (id, matter_number, title, description, matter_type_label, practice_area_lookup_id, status_lookup_id, opened_date, primary_attorney_user_id, created_by_user_id, created_at, updated_at)
  SELECT 'mat_17d70260-9e5d-434d-ab35-5ad8cd21c988', '907.0', 'Client General Matters', 'General Client work that has not been assigned to a specific Matter.', 'Client General Matter', 'lk_practice_area_miscellaneous', 'lk_matter_status_open', date('now'), 'usr_49d2d720-8a88-4de0-bcd7-fc27fb0c1552', 'usr_49d2d720-8a88-4de0-bcd7-fc27fb0c1552', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   WHERE EXISTS (SELECT 1 FROM client WHERE id = 'cli_28ee0eec-49a6-4f46-9fef-2a7b40c9fa34');
INSERT INTO matter_party (id, matter_id, client_id, individual_id, entity_id, party_role_lookup_id, is_primary_client, is_responsible_party, receives_bill, signs_engagement, added_date, notes)
  SELECT 'mpa_f06d4873-38a8-4a64-b06e-68e60043aa0f', 'mat_17d70260-9e5d-434d-ab35-5ad8cd21c988', 'cli_28ee0eec-49a6-4f46-9fef-2a7b40c9fa34', NULL, NULL, 'lk_party_role_primary_client', 1, 1, 1, 1, date('now'), NULL
   WHERE EXISTS (SELECT 1 FROM matter WHERE id = 'mat_17d70260-9e5d-434d-ab35-5ad8cd21c988');

