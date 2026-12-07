// file: apps/api/test/fakes.ts
/**
 * Stand-ins for the things outside this Worker, shared by the tests:
 *
 *  - `fakeSessionWorker(role)`: a Session Worker that accepts any cookie and returns a made-up person with
 *    the given role. Use it with `signedInEnv` and the `cookie` header from `SIGNED_IN_HEADERS`.
 *  - `createTestD1()`: a D1 database kept in memory, built on Node's own SQLite (`node:sqlite`, Node 22.13 or
 *    later). It runs the real migration file, so the tests check the SQL the requester will apply. With
 *    `{ fullSchema: true }` it also builds the whole Schema 8.0, so contact and permission queries run
 *    against the real tables.
 *
 * Only made-up people and values are used. No rows from `snapshots\` or the live databases.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const here = dirname(fileURLToPath(import.meta.url))

/** The whole KR Homebase schema (124 tables), as D1 reports it. Read from the repository's schema folder. */
export const SCHEMA_8_0 = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'schema_d1_v8_0.sql')

/** The migration that creates the outside-tool tables. */
export const WORKSPACE_TOOLS_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch016_11_09_workspace_tools.sql')
/** The user preference table (Settings plan, decision 1). It refers to `user`, so it is added only with the full schema. */
export const USER_PREFERENCE_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch026_11_11_user_preference.sql')
/** The image license columns of `content_asset` (Front End Publishing, D25). Added only with the full schema. */
export const CONTENT_ASSET_LICENSE_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch031_11_13_content_asset_license.sql')
/** The Homebase Feedback tables and the Internal Developer role set (plan 12, stage F1). Added only with the full schema. */
export const HOMEBASE_FEEDBACK_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch033_11_13_homebase_feedback.sql')
/** Migration 034: the deploy window columns on kr_maintenance_gate (repository patch 34). Built with fullSchema. */
export const DEPLOY_WINDOW_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch034_11_14_deploy_window.sql')
/** Migration 002 (repository 1.2.0 patch 2): `workstream_activity_type`, an entry's other activity types (FB-0016). Built with fullSchema; its repairs name live rows only, so they change nothing here. */
export const WORKSTREAM_TYPES_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch002_11_18_workstream_types.sql')
/** Migration 003 (repository 1.2.0 patch 3): `task_note`, a task's follow-up notes. Built with fullSchema. */
export const TASK_NOTES_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch003_11_18_task_notes.sql')
/** Migration 058: the outside tools' `local_only` and `developers_only` columns (repository patch 58). Always added. */
export const TOOL_VISIBILITY_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch058_11_17_tool_visibility.sql')
/** Migration 062: `employee_shift_status`, the per-shift Team Status notes (clock-out reads it). Built with fullSchema. */
export const TEAM_STATUS_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch062_11_18_team_status.sql')
/** Migration 073: the Outside Tools' permitted sign-in emails. Always added after the base tool table. */
export const TOOL_PERMITTED_USERS_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch073_11_21_tool_permitted_users.sql')
/** Migration 080: the Outside Tools' `sandbox_only` column. Added with the visibility columns (left out with them). */
export const TOOL_SANDBOX_ONLY_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch080_11_23_tool_sandbox_only.sql')
/** Migration 105: the Outside Tools' `show_in_menu` column (Show Tool). Added with the visibility columns (left out with them). */
export const TOOL_SHOW_IN_MENU_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch105_12_03_tool_show_in_menu.sql')
/** Migration 114: what watching found about a tool's list of calls. Left out with `withoutToolWatchMigration`. */
export const TOOL_WATCH_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch114_12_03_tool_watch.sql')
/** Migration 115: the lists read when a tool was opened, and a tool KR Homebase shut down. Left out with `withoutToolCheckMigration`. */
export const TOOL_CHECK_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch115_12_04_tool_call_check.sql')
/** Migration 077: the `lookup` row `lk_relationship_side_removed`, a related contact removed from one list only (FB-0023). Built with fullSchema. */
export const RELATIONSHIP_SIDE_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch077_11_23_relationship_side.sql')
/** Migration 078: `contact_photo`, a contact's photo and its circle (FB-0019). Built with fullSchema unless `withoutContactPhotoMigration`. */
export const CONTACT_PHOTO_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch078_11_23_contact_photo.sql')
/** Migration 096: Bill to (a bill titled to someone other than the client). Built with fullSchema. */
export const BILL_TO_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch096_12_02_bill_to.sql')
/** Migration 098: the entry a task belongs to, and the task a comment was written on. Built with fullSchema. */
export const TASK_ENTRY_LINK_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch098_12_02_task_entry_link.sql')
/** Migration 100: a task's description as HTML. Built with fullSchema. */
export const TASK_DESCRIPTION_HTML_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch100_12_02_task_description_html.sql')
/** Billing plans (progress billing of flat fees, repository patch 116). */
export const BILLING_PLAN_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch116_12_04_billing_plan.sql')
/** Migration 118: how a plan divides an amount, a plan billed as a whole, and the office of clients and invoices. Built with fullSchema. */
export const PLAN_INVOICES_OFFICE_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch118_12_04_plan_invoices_office.sql')
/** Migration 137: a person's date of death, the account roles (executor, trustee...), grandparent and executor lookup rows. Built with fullSchema. */
export const ACCOUNT_PEOPLE_MIGRATION = join(here, '..', '..', '..', 'docs', 'Schema_8.0', 'migrations', 'Migration_Patch137_12_07_account_people_date_of_death.sql')

/** A migration's statements without its own `kr_schema_migration` row, for a file that opens with the row (from 096). */
function withoutOpeningLogRow(sql: string): string {
  const rVal = sql.replace(/INSERT INTO kr_schema_migration[\s\S]*?'\);/, '')
  return rVal
}

/**
 * A migration's statements without its own `kr_schema_migration` row (the last statement, after the line
 * "-- Last statement"): the test database has no migration log unless a test builds one.
 */
function withoutLogRow(sql: string): string {
  const cut = sql.indexOf('-- Last statement')
  if (cut !== -1) return sql.slice(0, cut)
  // A migration written without the marker (062): cut at its log row instead.
  const logRow = sql.indexOf('INSERT OR IGNORE INTO kr_schema_migration')
  return logRow === -1 ? sql : sql.slice(0, logRow)
}

/** Headers that make the sign-in middleware ask the Session Worker. */
export const SIGNED_IN_HEADERS = { cookie: 'kr_session=test-session-token' } as const

/** A Session Worker stand-in that answers "valid" with a made-up person of the given role. */
export function fakeSessionWorker(role: string, userId = 'user-test-1', email = 'test.person@example.com'): Fetcher {
  return {
    fetch: async () =>
      new Response(
        JSON.stringify({
          ok: true,
          data: {
            valid: true,
            session: {
              sessionId: `session-${role}`,
              userId,
              displayName: 'Test Person',
              email,
              role,
              firmName: 'Test Firm',
              avatarInitials: 'TP',
              expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
              mfaVerified: true,
            },
          },
        }),
      ),
  } as unknown as Fetcher
}

/** Bindings for a signed-in call as `role`. Add `krhomebase` for routes that need the database. */
export function signedInEnv(role: string, extra: Record<string, unknown> = {}, userId = 'user-test-1', email = 'test.person@example.com') {
  return { SESSION_WORKER: fakeSessionWorker(role, userId, email), KR_SESSION_WORKER_SECRET: 'session-secret', ...extra } as unknown as Env
}

type Value = string | number | null

/** A prepared statement with D1's `bind`, `first`, `all` and `run`. */
class TestStatement {
  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string,
    private readonly values: Value[] = [],
  ) {}

  bind(...values: Value[]) {
    return new TestStatement(this.db, this.sql, values)
  }

  async first<T>() {
    return (this.db.prepare(this.sql).get(...this.values) ?? null) as T | null
  }

  async all<T>() {
    return { results: this.db.prepare(this.sql).all(...this.values) as T[], success: true, meta: {} }
  }

  async run() {
    const info = this.db.prepare(this.sql).run(...this.values)
    return { success: true, meta: { changes: Number(info.changes) }, results: [] }
  }

  /** What D1's batch returns for this statement: rows for a read, a change count for a write. */
  async forBatch() {
    return /^\s*(SELECT|WITH)\b/i.test(this.sql) ? this.all() : this.run()
  }
}

/**
 * Makes an in-memory D1 database with the outside-tool tables, from the real migration file. With
 * `{ fullSchema: true }` it first builds every table of `docs/Schema_8.0/schema_d1_v8_0.sql`, then the
 * `user_preference` table, the `content_asset` license columns and the Homebase Feedback tables from their migration
 * files, the deploy window columns (migration 034), `workstream_activity_type` (migration 002) and `task_note` (migration 003). Pass `withoutLicenseMigration: true` to leave the license columns out (a database before migration 031),
 * `withoutFeedbackMigration: true` to leave the feedback tables out (a database before migration 033), and
 * `withoutToolVisibilityMigration: true` to leave the tools' visibility columns out (a database before migration 058, so
 * before 080's `sandbox_only` too).
 *
 * @returns `db` (pass it as the `krhomebase` binding) and `sqlite` (to look at rows directly in a test).
 */
export function createTestD1(options: { fullSchema?: boolean; withoutLicenseMigration?: boolean; withoutFeedbackMigration?: boolean; withoutToolVisibilityMigration?: boolean; withoutContactPhotoMigration?: boolean; withoutToolWatchMigration?: boolean; withoutToolCheckMigration?: boolean } = {}) {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec('PRAGMA foreign_keys = ON;')
  // fullSchema: every table of Schema 8.0, for areas that read the firm's records (contacts, permissions).
  if (options.fullSchema) sqlite.exec(readFileSync(SCHEMA_8_0, 'utf8'))
  if (options.fullSchema) sqlite.exec(readFileSync(USER_PREFERENCE_MIGRATION, 'utf8'))
  if (options.fullSchema && !options.withoutLicenseMigration) sqlite.exec(readFileSync(CONTENT_ASSET_LICENSE_MIGRATION, 'utf8'))
  if (options.fullSchema && !options.withoutFeedbackMigration) sqlite.exec(readFileSync(HOMEBASE_FEEDBACK_MIGRATION, 'utf8'))
  if (options.fullSchema) sqlite.exec(readFileSync(DEPLOY_WINDOW_MIGRATION, 'utf8'))
  if (options.fullSchema) sqlite.exec(withoutLogRow(readFileSync(WORKSTREAM_TYPES_MIGRATION, 'utf8')))
  if (options.fullSchema) sqlite.exec(withoutLogRow(readFileSync(TASK_NOTES_MIGRATION, 'utf8')))
  if (options.fullSchema) sqlite.exec(withoutLogRow(readFileSync(TEAM_STATUS_MIGRATION, 'utf8')))
  if (options.fullSchema) sqlite.exec(withoutLogRow(readFileSync(RELATIONSHIP_SIDE_MIGRATION, 'utf8')))
  if (options.fullSchema && !options.withoutContactPhotoMigration) sqlite.exec(withoutLogRow(readFileSync(CONTACT_PHOTO_MIGRATION, 'utf8')))
  if (options.fullSchema) sqlite.exec(withoutOpeningLogRow(readFileSync(BILL_TO_MIGRATION, 'utf8')))
  if (options.fullSchema) sqlite.exec(withoutOpeningLogRow(readFileSync(TASK_ENTRY_LINK_MIGRATION, 'utf8')))
  if (options.fullSchema) sqlite.exec(withoutOpeningLogRow(readFileSync(TASK_DESCRIPTION_HTML_MIGRATION, 'utf8')))
  if (options.fullSchema) sqlite.exec(withoutOpeningLogRow(readFileSync(BILLING_PLAN_MIGRATION, 'utf8')))
  if (options.fullSchema) sqlite.exec(withoutOpeningLogRow(readFileSync(PLAN_INVOICES_OFFICE_MIGRATION, 'utf8')))
  if (options.fullSchema) sqlite.exec(withoutOpeningLogRow(readFileSync(ACCOUNT_PEOPLE_MIGRATION, 'utf8')))
  sqlite.exec(readFileSync(WORKSPACE_TOOLS_MIGRATION, 'utf8'))
  if (!options.withoutToolVisibilityMigration) sqlite.exec(withoutLogRow(readFileSync(TOOL_VISIBILITY_MIGRATION, 'utf8')))
  sqlite.exec(withoutLogRow(readFileSync(TOOL_PERMITTED_USERS_MIGRATION, 'utf8')))
  if (!options.withoutToolWatchMigration) sqlite.exec(withoutOpeningLogRow(readFileSync(TOOL_WATCH_MIGRATION, 'utf8')))
  if (!options.withoutToolVisibilityMigration) sqlite.exec(withoutLogRow(readFileSync(TOOL_SANDBOX_ONLY_MIGRATION, 'utf8')))
  if (!options.withoutToolVisibilityMigration) sqlite.exec(withoutOpeningLogRow(readFileSync(TOOL_SHOW_IN_MENU_MIGRATION, 'utf8')))
  if (!options.withoutToolWatchMigration && !options.withoutToolCheckMigration) sqlite.exec(withoutOpeningLogRow(readFileSync(TOOL_CHECK_MIGRATION, 'utf8')))
  const db = {
    prepare: (sql: string) => new TestStatement(sqlite, sql),
    batch: async (statements: TestStatement[]) => {
      sqlite.exec('BEGIN')
      try {
        const results = []
        for (const statement of statements) results.push(await statement.forBatch())
        sqlite.exec('COMMIT')
        return results
      } catch (error) {
        sqlite.exec('ROLLBACK')
        throw error
      }
    },
  }
  return { db: db as unknown as D1Database, sqlite }
}
