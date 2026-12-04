# Schema 8.0 - KR Homebase operational database
<small>Version 1.9</small><br>
<small>Updated Dec 4, 2026 1:07pm</small>

Definitive starting schema for the `krhomebase` repository. Rebuilt on 2026-10-24 from the live D1 schema of **krhomebase_dev** (read with `wrangler d1 execute ... --command "SELECT ... FROM sqlite_schema"`), using the Schema 7.0 documentation as the style and wording reference. It supersedes Schema 7.0.

Open `index.html` in a browser (works from a local file path or the WebStorm server).

| Count | Value |
|---|---|
| Tables | 124 |
| Columns | 1739 |
| Foreign keys | 325 |
| Indexes | 289 |
| Views | 3 |
| Triggers | 1 |

## Files

| File | Purpose |
|---|---|
| `index.html` | Landing page: counts, searchable catalog grouped by domain, source links. |
| `schema_full.html` | Domains, every foreign key, cross-domain links, views, triggers, Mermaid source. |
| `table_<name>.html` | One page per table (124 pages). |
| `schema_review.html` | Findings and recommendations from the rebuild. |
| `changes_7_0_to_8_0.html` | New tables and added columns since 7.0. |
| `schema_d1_v8_0.sql` | Canonical DDL exactly as D1 stores it, in dependency order. |
| `schema_d1_v8_0_mermaid.md` | Mermaid ERD source per domain. |
| `style.css`, `docs.js`, `sidebar.js` | Local assets. No CDN, fonts, or network calls. |
| `00_GPT_Instructions_Robust_Database_Schema_Documentation.md` | Documentation standard. |
| `_source/live_schema.json` | Raw wrangler export this documentation was built from. |

## What changed since 7.0

- 17 new tables: `contact_resolution`, `lead`, `client_lead_profile_legacy_orphan`, `workstream_activity`, `workstream_activity_comment`, `task_assignee`, `payment_request`, `payment_provider`, `user_role_set`, `role_set_permission_scope`, `employee_time_card`, `employee_time_punch`, `team`, `team_lead`, `team_member`, `kr_maintenance_gate`, `kr_crud_worker_smoke_test`.
- 12 existing tables gained columns (see `changes_7_0_to_8_0.html`).
- There is no 7.0-to-8.0 migration: 8.0 documents the database as it already exists.

## Regenerating

The pages are generated from `_source/live_schema.json`. To refresh after a schema change, re-run the read-only export and rebuild:

```powershell
$Repo = "D:\Repos\krhomebase"
$Src  = Join-Path $Repo "docs\Schema_8.0\_source"
$Sql  = "SELECT type, name, tbl_name, sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY type, name"
Set-Location $Repo
pnpm exec wrangler d1 execute krhomebase_dev --remote --json --command $Sql | Out-File -Encoding utf8 (Join-Path $Src "live_schema.json")
```

Descriptions are hand-written; new tables and columns need a description added before the pages are rebuilt.

## Migrations after 8.0 (`migrations/`)

Schema 8.0 documents the database as it was when this folder was written. Every change since then is a migration file in `migrations/`, applied by the requester (`AGENTS_06_d1-migration-procedures.md`).

Migration 073 adds `workspace_tool.permitted_users`, a JSON email list for each Outside Tools registration. Since repository patch 80 the API checks each email against the active accounts and a new registration naming none gets the accounts that hold `developer_tools` read (the column's own default still holds the three addresses it was created with). The admin form can narrow the list or leave it empty to deny all logins. API deployment must follow owner application of the migration.

Migration 080 (`Migration_Patch080_11_23_tool_sandbox_only.sql`) adds `workspace_tool.sandbox_only` (0 or 1, default 0): the Outside Tools option **Sandbox only**. Apply it before API patch 59.

Migration 096 (`Migration_Patch096_12_02_bill_to.sql`) adds Bill to: `matter.bill_to_json`, `invoice.bill_to_json`, `payment.payer_name` and `payment_request.link_scope`, and splits the one-open-email-link index in two. Apply it before API patch 81 and before `kr-pay-worker-live` of repository patch 96. Applied Dec 2, 2026 5:11pm; its `kr_schema_migration` row, columns and indexes were checked read-only at 5:17pm.

Migration 098 (`Migration_Patch098_12_02_task_entry_link.sql`) joins tasks and WorkStream entries: `task.workstream_activity_id` (the entry a task belongs to; one entry may have several tasks; ON DELETE SET NULL) and `workstream_activity_comment.task_id` (the task a comment was written on; used from stage 3 step 4 on). It links the tasks whose entry already names them. Apply it before API patch 82. Applied Dec 2, 2026 6:44pm.

Migration 100 (`Migration_Patch100_12_02_task_description_html.sql`) adds `task.description_html`: a task's description as cleaned HTML, or NULL when it is plain words (`task.description` keeps the words). Apply it before API patch 89. Not applied yet.

Migration 105 (`Migration_Patch105_12_03_tool_show_in_menu.sql`) adds `workspace_tool.show_in_menu` (0 or 1, default 1): the Outside Tools checkbox **Show Tool**. Apply it before API patch 93. Applied Dec 3, 2026.

Migration 114 (`Migration_Patch114_12_03_tool_watch.sql`) adds the tables `workspace_tool_watch` (which outside tools KR Homebase would stop because of the calls they use; watching only) and `workspace_tool_call_list` (the last list of calls read from each tool). Before or after API patch 99, in either order. Applied Dec 3, 2026.

Migration 115 (`Migration_Patch115_12_04_tool_call_check.sql`) adds the table `workspace_tool_open_list` (the list of calls read when each person opened an outside tool, or its server got a token) and the columns `workspace_tool.stopped_at` and `stopped_because` (when and why KR Homebase stopped a tool). Apply it before or after API patch 100; until it is applied the switch cannot be set to Stop plugins. Not applied yet.

Migration 116 (`Migration_Patch116_12_04_billing_plan.sql`) adds the tables `billing_plan` (a billing plan: the client, the matter, a title and staff notes) and `billing_plan_line` (each flat-fee `time_entry` on a plan, with its label and order; a time entry is on one plan at most). What each invoice billed of a line is not stored there: it is the invoice's own `invoice_line_item` for that time entry (visible, on an invoice that is not void). The discount stays the invoice's Write Off (`invoice.discount_amount`). **Apply it before API patch 101**, which reads both tables on every Billing record. Not applied yet.

- Each file is named `Migration_Patch<repository patch>_<MM>_<DD>_<topic>.sql`. It says at the top what it changes, what it expects first, and the commands to check, apply and verify it.
- Since migration 044, the live database records every applied migration in `kr_schema_migration`, and each new file ends by writing its own row there. To see what is applied (read-only, from `apps\api`):

  ```powershell
  pnpm.cmd exec wrangler d1 execute krhomebase --remote --config kr-api-wrangler.jsonc --command "SELECT id, file_name, applied_at FROM kr_schema_migration ORDER BY id;"
  ```

- The pages in this folder do not describe the migrations yet (for example `workspace_tool`, `user_preference`, `homebase_feedback`, the deploy window columns and `kr_schema_migration`). They are added when Schema 8.0 is next refreshed from the live database.
- Migration 073 (`Migration_Patch073_11_21_tool_permitted_users.sql`) adds `workspace_tool.permitted_users`, the registration's exact allowed email list. The owner reported it applied; on Nov 21, 2026 its `kr_schema_migration` row and the column were verified with read-only queries. Do not apply or rerun this migration.
