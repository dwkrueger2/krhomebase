-- file: docs/Schema_9.0/migrations/Migration_Patch138_12_07_yates_estate_091.sql
--
-- Migration 138 (repository patch 137, Dec 7, 2026): a data fix, no schema change. Needs migration 137 first (the
-- executor role and the grandparent rows). Client 091 becomes the estate account it really is (the requester, Dec 7,
-- 2026: "make the Yates estate the client. But technically the client is Clint - the executor"; recommendation
-- approved with the plan): the account of the Estate of Goldie Fay Yates, Deceased, with Clint Edward Yates recorded on
-- it as Independent Executor. The name is spelled as on the death certificate, "Goldie Fay Yates" (the requester,
-- Dec 7, 2026: "Death Certificate states Goldie's name as Goldie Fay Yates. I think the court record is inaccurate.");
-- the Letters Testamentary (Tarrant County Probate Court No. 2, Cause No. 2025-PR00080-2) say "Goldie Faye Yates",
-- and her notes record both.
--
-- What changes (only these rows):
--   entity ent_estate_goldie_fay_yates (new; ECID Y8EST91)
--       "Estate of Goldie Fay Yates, Deceased", subtype estate.
--   client cli_imp_20260907_091 (091)
--       group 'Clint Yates, Goldie Yates' -> entity account of the estate, display_name
--       'Estate of Goldie Fay Yates, Deceased'. The id, the number, the status and matter 091.0 do not change.
--   client_member on 091
--       Clint (ind_seed_carddetails_6c98551a392052d4)  primary -> executor (still is_primary 1, receives bills, signs
--                                                      the engagement), with the Letters in its notes.
--       Goldie (ind_seed_carddetails_ebec570be97f607c) ended (end_date today): she was entered as Clint's "spouse";
--                                                      she is his grandmother and the estate's decedent, not a member.
--   entity_contact (new) Clint is the estate's Executor (its primary contact), so the estate's card lists him.
--   individual
--       Clint 6c98  middle name Edward (the court's "Clint Edward Yates").
--       Goldie ebec notes: both spellings and where each comes from.
--   individual_relationship (new rows; a_to_b is what person b is to person a)
--       Goldie and Ralph Edward Yates     spouse both ways
--       Goldie -> Clint                   Clint is her grandchild; she is his grandparent
--       Ralph  -> Clint                   the same
--       Clint and Emily Yates             spouse both ways
--
-- Not changed here (done in KR Homebase by the requester, Contacts -> the contact -> Merge, super admin):
--   Merge "Clint Edward Yates" (ind_seed_carddetails_d62c47495b991e37, ICID S7PH5WJ) into Clint Yates (U9UR4HK, the one on
--   091), and "Goldie Faye Yates" (ind_seed_carddetails_81773557a90e4ba9, ICID M37O189) into Goldie Fay Yates (A15ETIS,
--   the one on 091 and 098). Account 098 (Goldie's own 2024 planning) stays as it is. The dates of death of Goldie and
--   Ralph are entered on their contacts once the API of patch 116 is live. Clint and Emily's own joint account is made
--   in KR Homebase later (the requester, Dec 7, 2026).
--
-- Expected starting state. Check first (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('137', '138') ORDER BY id; SELECT client_number, client_type, entity_id, display_name FROM client WHERE id = 'cli_imp_20260907_091'; SELECT individual_id, member_role, end_date FROM client_member WHERE client_id = 'cli_imp_20260907_091'; SELECT COUNT(*) AS taken FROM entity WHERE id = 'ent_estate_goldie_fay_yates' OR ecid = 'Y8EST91';"
--     must list 137 only; 091, group, null, Clint Yates, Goldie Yates; Goldie spouse and Clint primary, both open;
--     taken = 0.
--
-- Rows preserved: every row. Updated: one client, two client_member rows, two individual rows. Added: one entity, one
-- entity_contact, four individual_relationship rows. Foreign-key order: the entity is inserted before the client points
-- at it; the other new rows point at rows that exist. Every statement after the log row checks the starting values,
-- so it changes nothing when the state is not the expected one.
-- No deploy is needed for the account itself; the executor role shows with the API of patch 116.
--
-- Apply (the requester; PowerShell):
--   $SetLocation = "D:\Repos\krhomebase"
--   $Api  = Join-Path $SetLocation "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $SetLocation "docs\Schema_9.0\migrations\Migration_Patch138_12_07_yates_estate_091.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '138'; SELECT client_number, client_type, entity_id, display_name FROM client WHERE id = 'cli_imp_20260907_091'; SELECT i.first_name, cm.member_role, cm.is_primary, cm.receives_bills, cm.signs_engagement, cm.end_date FROM client_member cm JOIN individual i ON i.id = cm.individual_id WHERE cm.client_id = 'cli_imp_20260907_091'; SELECT role_lookup_id FROM entity_contact WHERE entity_id = 'ent_estate_goldie_fay_yates'; SELECT COUNT(*) AS links FROM individual_relationship WHERE id LIKE 'irel_138_%'; PRAGMA foreign_key_check;"
--     must list 138; 091, entity, ent_estate_goldie_fay_yates, Estate of Goldie Fay Yates, Deceased; Clint executor
--     1 1 1 open and Goldie spouse ended today; lk_entity_contact_role_executor; links = 4; no foreign-key problems.

-- First statement: this migration's own row. A second run stops here (AGENTS_06, "The migration log").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('138', 'Migration_Patch138_12_07_yates_estate_091.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'Data fix: 091 becomes the account of the Estate of Goldie Fay Yates, Deceased, with Clint Edward Yates as Independent Executor; Yates family links recorded.');

-- The estate.
INSERT INTO entity (id, ecid, legal_name, entity_subtype_legacy, entity_subtype, entity_status, state_of_formation, notes, created_at, updated_at)
SELECT 'ent_estate_goldie_fay_yates', 'Y8EST91', 'Estate of Goldie Fay Yates, Deceased', 'estate', 'estate', 'active', 'TX',
       'Probate: Tarrant County Probate Court No. 2, Cause No. 2025-PR00080-2. Letters Testamentary issued Jan 28, 2025 to Clint Edward Yates, Independent Executor (migration 138).',
       strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL
 WHERE EXISTS (SELECT 1 FROM client WHERE id = 'cli_imp_20260907_091' AND client_type = 'group');

-- The account becomes the estate's.
UPDATE client
   SET client_type = 'entity',
       entity_id = 'ent_estate_goldie_fay_yates',
       display_name = 'Estate of Goldie Fay Yates, Deceased',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE id = 'cli_imp_20260907_091'
   AND client_type = 'group'
   AND EXISTS (SELECT 1 FROM entity WHERE id = 'ent_estate_goldie_fay_yates');

-- Clint acts for the estate as its Independent Executor.
UPDATE client_member
   SET member_role = 'executor',
       is_primary = 1,
       receives_bills = 1,
       signs_engagement = 1,
       notes = 'Independent Executor of the Estate of Goldie Fay Yates, Deceased (Letters Testamentary, Tarrant County Probate Court No. 2, Cause No. 2025-PR00080-2, Jan 28, 2025). The firm represents him in that capacity (migration 138).',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE id = 'cmem_imp_20260907_091_41b91f33f6007853'
   AND client_id = 'cli_imp_20260907_091'
   AND individual_id = 'ind_seed_carddetails_6c98551a392052d4'
   AND EXISTS (SELECT 1 FROM client WHERE id = 'cli_imp_20260907_091' AND client_type = 'entity');

-- Goldie is the decedent, not a member of the estate's account.
UPDATE client_member
   SET end_date = strftime('%Y-%m-%d', 'now'),
       notes = 'Ended by migration 138: entered as Clint Yates''s spouse at import; she is his grandmother and the estate''s decedent.',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE id = 'cmem_imp_20260907_091_b5147d0a9ea8c7c1'
   AND client_id = 'cli_imp_20260907_091'
   AND individual_id = 'ind_seed_carddetails_ebec570be97f607c'
   AND end_date IS NULL
   AND EXISTS (SELECT 1 FROM client WHERE id = 'cli_imp_20260907_091' AND client_type = 'entity');

-- The estate's card lists its Executor. See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").
INSERT INTO entity_contact (id, entity_id, individual_id, role_lookup_id, is_primary, start_date, notes, created_at, updated_at)
SELECT 'ec_138_yates_executor', 'ent_estate_goldie_fay_yates', 'ind_seed_carddetails_6c98551a392052d4', 'lk_entity_contact_role_executor', 1, '2025-01-28',
       'Independent Executor (Letters Testamentary, Jan 28, 2025).', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL
 WHERE EXISTS (SELECT 1 FROM entity WHERE id = 'ent_estate_goldie_fay_yates');

-- Clint's name as the court gives it.
UPDATE individual
   SET middle_name = 'Edward',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE id = 'ind_seed_carddetails_6c98551a392052d4'
   AND middle_name IS NULL;

-- Goldie's name: the death certificate's spelling, with the court's noted.
UPDATE individual
   SET notes = COALESCE(notes || char(10), '') || 'Name: Goldie Fay Yates on the death certificate (used here); the Letters Testamentary (Cause No. 2025-PR00080-2) spell it Goldie Faye Yates (the requester, Dec 7, 2026). Her estate is client 091; her own planning is client 098.',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE id = 'ind_seed_carddetails_ebec570be97f607c'
   AND middle_name = 'Fay';

-- The family (a_to_b is what person b is to person a).
INSERT INTO individual_relationship (id, individual_a_id, individual_b_id, a_to_b_relationship_lookup_id, b_to_a_relationship_lookup_id, relationship_status, notes, created_at, updated_at) VALUES
  ('irel_138_goldie_ralph', 'ind_seed_carddetails_ebec570be97f607c', 'ind_seed_carddetails_a4d9280625efcc20', 'lk_relationship_spouse', 'lk_relationship_spouse', 'current', 'Married (migration 138).', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('irel_138_goldie_clint', 'ind_seed_carddetails_ebec570be97f607c', 'ind_seed_carddetails_6c98551a392052d4', 'lk_relationship_grandchild', 'lk_relationship_grandparent', 'current', 'Clint is Goldie''s grandson (migration 138).', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('irel_138_ralph_clint', 'ind_seed_carddetails_a4d9280625efcc20', 'ind_seed_carddetails_6c98551a392052d4', 'lk_relationship_grandchild', 'lk_relationship_grandparent', 'current', 'Clint is Ralph''s grandson (migration 138).', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('irel_138_clint_emily', 'ind_seed_carddetails_6c98551a392052d4', 'ind_seed_carddetails_fab667e010144139', 'lk_relationship_spouse', 'lk_relationship_spouse', 'current', 'Married (migration 138).', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL);
