-- file: docs/Schema_8.0/migrations/Migration_Patch136_12_06_joint_account_291.sql
--
-- Migration 136 (repository patch 136, Dec 6, 2026): a data fix, no schema change. Client 291 becomes the joint
-- (group) account of Brian Yeang and his wife Jennifer Yeang before invoice 12 is sent (the requester, Dec 6, 2026:
-- "Stage 1. Fix Yeang 291 now, before invoice 12 is sent - Yes"; "lets solve these issues before sending Invoice 12").
--
-- What changes (only these rows):
--   client cli_8b8d77b3-782f-4215-9e98-274a5658c952 (291)
--       client_type 'individual' -> 'group', individual_id Brian -> NULL (the table's CHECK requires a group account to
--       point at no person), display_name 'Brian Yeang' -> 'Brian Yeang and Jennifer Yeang'.
--       The id, the number 291, the status, matter 291.0 and its primary party (the account), the 4 time entries and
--       draft invoice 12 (billed_to_client_id is the same account id) do not change.
--   client_member: two new rows (the people of the account, Client-and-Matter-Numbering.md "Shared Client accounts"):
--       Brian Yeang     primary, is_primary 1, receives_bills 1, signs_engagement 1
--       Jennifer Yeang  spouse,  is_primary 0, receives_bills 1, signs_engagement 1
--       (She signed the engagement letter: the requester set signs_engagement to 1 before applying, Dec 6, 2026.)
--   individual_relationship irel_9c338073-98df-4aac-aee8-26e470f6ab9e (Jennifer -> Brian)
--       'related contact' both ways -> 'spouse' both ways.
--
-- What it does in KR Homebase afterwards:
--   Both people show client number 291 in the Contact Ledger (a member with no account of their own shows the group's
--   number, contacts/rules.ts clientForContact) and the "Group Client" pill. The invoice prints the account name
--   "Brian Yeang and Jennifer Yeang". Send Invoice suggests both people's primary emails; the To field can be changed
--   before sending, and the WorkStream entry's title names every address the email went to.
--   The contact editor leaves the account alone unless Client status or the number is changed on Brian or Jennifer;
--   doing that is refused (VALIDATION_CLIENT_NOT_LINKED) until the members editor of the joint-account plan exists.
--
-- Expected starting state. Check first (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id = '136'; SELECT client_number, client_type, individual_id, display_name FROM client WHERE id = 'cli_8b8d77b3-782f-4215-9e98-274a5658c952'; SELECT COUNT(*) AS members FROM client_member WHERE client_id = 'cli_8b8d77b3-782f-4215-9e98-274a5658c952'; SELECT a_to_b_relationship_lookup_id, b_to_a_relationship_lookup_id FROM individual_relationship WHERE id = 'irel_9c338073-98df-4aac-aee8-26e470f6ab9e';"
--     must list no 136; 291, individual, ind_90873b95-ee97-4344-b049-ba16b0e4431c, Brian Yeang; members = 0; and the
--     relationship as lk_relationship_related_contact both ways.
--
-- Rows preserved: every row. One row of client and one of individual_relationship are updated; two rows are added to
-- client_member. Foreign-key order: client_member points at client and individual, which exist already.
-- Every UPDATE also checks the starting values, so it changes nothing when the state is not the expected one; the
-- verify query below then shows it.
-- No API or web deploy is needed: both already read group accounts (client 091 has been one since the import).
--
-- Apply (the requester; PowerShell):
--   $SetLocation = "D:\Repos\krhomebase"
--   $Api  = Join-Path $SetLocation "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $SetLocation "docs\Schema_8.0\migrations\Migration_Patch136_12_06_joint_account_291.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '136'; SELECT client_number, client_type, individual_id, display_name FROM client WHERE id = 'cli_8b8d77b3-782f-4215-9e98-274a5658c952'; SELECT i.first_name, cm.member_role, cm.is_primary, cm.receives_bills, cm.signs_engagement FROM client_member cm JOIN individual i ON i.id = cm.individual_id WHERE cm.client_id = 'cli_8b8d77b3-782f-4215-9e98-274a5658c952' ORDER BY cm.is_primary DESC; SELECT a_to_b_relationship_lookup_id, b_to_a_relationship_lookup_id FROM individual_relationship WHERE id = 'irel_9c338073-98df-4aac-aee8-26e470f6ab9e'; SELECT invoice_number, status, billed_to_client_id FROM invoice WHERE invoice_number = '12';"
--     must list 136; 291, group, null, Brian Yeang and Jennifer Yeang; Brian primary 1 1 1 and Jennifer spouse 0 1 1;
--     lk_relationship_spouse both ways; invoice 12 still draft on the same account id.
--
-- Applied by the requester on Dec 6, 2026 (recorded in repository patch 137).

-- First statement: this migration's own row. A second run stops here (AGENTS_06, "The migration log").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('136', 'Migration_Patch136_12_06_joint_account_291.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'Data fix: client 291 becomes the joint account of Brian Yeang (primary) and Jennifer Yeang (spouse); their relationship becomes spouse.');

-- The account: a group account points at no person.
UPDATE client
   SET client_type = 'group',
       individual_id = NULL,
       display_name = 'Brian Yeang and Jennifer Yeang',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE id = 'cli_8b8d77b3-782f-4215-9e98-274a5658c952'
   AND client_type = 'individual'
   AND individual_id = 'ind_90873b95-ee97-4344-b049-ba16b0e4431c';

-- The people of the account: exactly one primary.
INSERT INTO client_member (id, client_id, individual_id, entity_id, member_role, is_primary, receives_bills, signs_engagement, start_date, notes, created_at, updated_at)
SELECT 'cm_291_brian_yeang', 'cli_8b8d77b3-782f-4215-9e98-274a5658c952', 'ind_90873b95-ee97-4344-b049-ba16b0e4431c', NULL, 'primary', 1, 1, 1, '2026-12-04', 'Joint account with his wife Jennifer Yeang (migration 136).', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL
 WHERE EXISTS (SELECT 1 FROM client WHERE id = 'cli_8b8d77b3-782f-4215-9e98-274a5658c952' AND client_type = 'group');

INSERT INTO client_member (id, client_id, individual_id, entity_id, member_role, is_primary, receives_bills, signs_engagement, start_date, notes, created_at, updated_at)
SELECT 'cm_291_jennifer_yeang', 'cli_8b8d77b3-782f-4215-9e98-274a5658c952', 'ind_8ff7d48a-645c-439f-963e-4118519830ab', NULL, 'spouse', 0, 1, 1, '2026-12-04', 'Joint account with her husband Brian Yeang (migration 136).', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL
 WHERE EXISTS (SELECT 1 FROM client WHERE id = 'cli_8b8d77b3-782f-4215-9e98-274a5658c952' AND client_type = 'group');

-- Their relationship: spouse both ways.
UPDATE individual_relationship
   SET a_to_b_relationship_lookup_id = 'lk_relationship_spouse',
       b_to_a_relationship_lookup_id = 'lk_relationship_spouse',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE id = 'irel_9c338073-98df-4aac-aee8-26e470f6ab9e'
   AND a_to_b_relationship_lookup_id = 'lk_relationship_related_contact';
