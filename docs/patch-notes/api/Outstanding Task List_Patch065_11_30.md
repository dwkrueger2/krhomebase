# Outstanding Task List: API Patch 65

<small>Version 1.0</small><br>
<small>Updated Nov 30, 2026 7:50pm</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 65  **Patch date:** 11-30
**Previous list:** `Outstanding Task List_Patch064_11_30.md`
**Same change set:** web patch 600 (`docs/patch-notes/web/Outstanding Task List_Patch600_11_30.md`). No migration.

## Completed by this patch

- **FB-0028, client release, stage 1:** two super-admin routes in `features/contact-maintenance`. The shapes are in `packages/contracts/src/contactEdits.ts` (`ClientReleaseBody`, `ClientReleasePreflightData`, `ClientReleaseData`).
  - **`POST /v1/contact-maintenance/client-release-preflight`** lists the history of the contact's client account and writes nothing.
    - **Counted as history:**
      - the account's own matters other than its General Matter;
      - rows in every table that points at the account (`CLIENT_HISTORY_TABLES`: every foreign key to `client` in Schema 8.0) or at its own matters (`MATTER_RECORD_TABLES` plus `matter_access` and `matter_staff_assignment`);
      - other parties on its matters, its party rows on other matters, and other members of the account.
    - **Not counted:** `audit_log`.
  - **`POST /v1/contact-maintenance/client-release`** (confirmation `RELEASE <number>`) runs one batch with the removal guard: the `client_release` audit row is inserted only while there is still no history, and every later statement runs only if that row exists. The batch:
    - sets `client_id` and `matter_id` to null on the account's earlier audit rows (they stay, still naming the account in `target_id`);
    - deletes the General Matter's party rows, the matter itself, the account's member rows and the account;
    - stamps the contact's `updated_at`, so every browser's delta read shows the change.
  - **Errors:** 409 `CONTACT_MAINTENANCE_CLIENT_RELEASE_BLOCKED` while there is history, 404 `CONTACT_MAINTENANCE_CLIENT_NOT_FOUND`, and 409 `CONTACT_MAINTENANCE_ELIGIBILITY_CHANGED`.
- Tests: `clientRelease.test.ts` (new, 4 tests) on the full Schema 8.0. It covers:
  - super admin only;
  - a release removes the right rows, keeps the audit row unlinked, and frees the number;
  - history is listed and the release refused;
  - a contact with no account.
- `openapi/openapi.json` rewritten. `apps/api/AGENTS.md` 1.67 (Contacts: contact-maintenance).

## Immediate (the requester)

- Deploy with web patch 600, API first: `pnpm.cmd deploy:hot`.

## Later

- Stage 2: force a Non Client over history by retiring the number (see the web task list, "Later").
