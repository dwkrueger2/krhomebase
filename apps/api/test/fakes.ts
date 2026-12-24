// file: apps/api/test/fakes.ts
/**
 * Stand-ins for the things outside this Worker, shared by the tests:
 *
 *  - `fakeSessionWorker(role)`: a Session Worker that accepts any cookie and returns a made-up person with
 *    the given role. Use it with `signedInEnv` and the `cookie` header from `SIGNED_IN_HEADERS`.
 *  - `createTestD1()`: a D1 database kept in memory, built on Node's own SQLite (`node:sqlite`, Node 22.13 or
 *    later). It runs the real migration file, so the tests check the SQL the requester will apply. With
 *    `{ fullSchema: true }` it also builds the whole Schema 9.0, so contact and permission queries run
 *    against the real tables.
 *
 * Only made-up people and values are used. No rows from `snapshots\` or the live databases.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const here = dirname(fileURLToPath(import.meta.url))

/** The whole KR Homebase schema (142 tables), as D1 reports it. Read from the repository's schema folder. */
export const SCHEMA_9_0 = join(here, '..', '..', '..', 'docs', 'Schema_9.0', 'schema_d1_v9_0.sql')

/** The migration files, kept beside the schema since Schema 9.0 (repository patch 139). */
const MIGRATIONS = join(here, '..', '..', '..', 'docs', 'Schema_9.0', 'migrations')

/** The migration that creates the outside-tool tables. */
export const WORKSPACE_TOOLS_MIGRATION = join(MIGRATIONS, 'Migration_Patch016_11_09_workspace_tools.sql')
/** The user preference table (Settings plan, decision 1). It refers to `user`, so it is added only with the full schema. */
export const USER_PREFERENCE_MIGRATION = join(MIGRATIONS, 'Migration_Patch026_11_11_user_preference.sql')
/** The image license columns of `content_asset` (Front End Publishing, D25). Added only with the full schema. */
export const CONTENT_ASSET_LICENSE_MIGRATION = join(MIGRATIONS, 'Migration_Patch031_11_13_content_asset_license.sql')
/** The Homebase Feedback tables and the Internal Developer role set (plan 12, stage F1). Added only with the full schema. */
export const HOMEBASE_FEEDBACK_MIGRATION = join(MIGRATIONS, 'Migration_Patch033_11_13_homebase_feedback.sql')
/** Migration 034: the deploy window columns on kr_maintenance_gate (repository patch 34). Built with fullSchema. */
export const DEPLOY_WINDOW_MIGRATION = join(MIGRATIONS, 'Migration_Patch034_11_14_deploy_window.sql')
/** Migration 002 (repository 1.2.0 patch 2): `workstream_activity_type`, an entry's other activity types (FB-0016). Built with fullSchema; its repairs name live rows only, so they change nothing here. */
export const WORKSTREAM_TYPES_MIGRATION = join(MIGRATIONS, 'Migration_Patch002_11_18_workstream_types.sql')
/** Migration 003 (repository 1.2.0 patch 3): `task_note`, a task's follow-up notes. Built with fullSchema. */
export const TASK_NOTES_MIGRATION = join(MIGRATIONS, 'Migration_Patch003_11_18_task_notes.sql')
/** Migration 058: the outside tools' `local_only` and `developers_only` columns (repository patch 58). Always added. */
export const TOOL_VISIBILITY_MIGRATION = join(MIGRATIONS, 'Migration_Patch058_11_17_tool_visibility.sql')
/** Migration 062: `employee_shift_status`, the per-shift Team Status notes (clock-out reads it). Built with fullSchema. */
export const TEAM_STATUS_MIGRATION = join(MIGRATIONS, 'Migration_Patch062_11_18_team_status.sql')
/** Migration 073: the Outside Tools' permitted sign-in emails. Always added after the base tool table. */
export const TOOL_PERMITTED_USERS_MIGRATION = join(MIGRATIONS, 'Migration_Patch073_11_21_tool_permitted_users.sql')
/** Migration 080: the Outside Tools' `sandbox_only` column. Added with the visibility columns (left out with them). */
export const TOOL_SANDBOX_ONLY_MIGRATION = join(MIGRATIONS, 'Migration_Patch080_11_23_tool_sandbox_only.sql')
/** Migration 105: the Outside Tools' `show_in_menu` column (Show Tool). Added with the visibility columns (left out with them). */
export const TOOL_SHOW_IN_MENU_MIGRATION = join(MIGRATIONS, 'Migration_Patch105_12_03_tool_show_in_menu.sql')
/** Migration 114: what watching found about a tool's list of calls. Left out with `withoutToolWatchMigration`. */
export const TOOL_WATCH_MIGRATION = join(MIGRATIONS, 'Migration_Patch114_12_03_tool_watch.sql')
/** Migration 115: the lists read when a tool was opened, and a tool KR Homebase shut down. Left out with `withoutToolCheckMigration`. */
export const TOOL_CHECK_MIGRATION = join(MIGRATIONS, 'Migration_Patch115_12_04_tool_call_check.sql')
/** Migration 077: the `lookup` row `lk_relationship_side_removed`, a related contact removed from one list only (FB-0023). Built with fullSchema. */
export const RELATIONSHIP_SIDE_MIGRATION = join(MIGRATIONS, 'Migration_Patch077_11_23_relationship_side.sql')
/** Migration 078: `contact_photo`, a contact's photo and its circle (FB-0019). Built with fullSchema unless `withoutContactPhotoMigration`. */
export const CONTACT_PHOTO_MIGRATION = join(MIGRATIONS, 'Migration_Patch078_11_23_contact_photo.sql')
/** Migration 096: Bill to (a bill titled to someone other than the client). Built with fullSchema. */
export const BILL_TO_MIGRATION = join(MIGRATIONS, 'Migration_Patch096_12_02_bill_to.sql')
/** Migration 098: the entry a task belongs to, and the task a comment was written on. Built with fullSchema. */
export const TASK_ENTRY_LINK_MIGRATION = join(MIGRATIONS, 'Migration_Patch098_12_02_task_entry_link.sql')
/** Migration 100: a task's description as HTML. Built with fullSchema. */
export const TASK_DESCRIPTION_HTML_MIGRATION = join(MIGRATIONS, 'Migration_Patch100_12_02_task_description_html.sql')
/** Billing plans (progress billing of flat fees, repository patch 116). */
export const BILLING_PLAN_MIGRATION = join(MIGRATIONS, 'Migration_Patch116_12_04_billing_plan.sql')
/** Migration 118: how a plan divides an amount, a plan billed as a whole, and the office of clients and invoices. Built with fullSchema. */
export const PLAN_INVOICES_OFFICE_MIGRATION = join(MIGRATIONS, 'Migration_Patch118_12_04_plan_invoices_office.sql')
/** Migration 137: a person's date of death, the account roles (executor, trustee...), grandparent and executor lookup rows. Built with fullSchema. */
export const ACCOUNT_PEOPLE_MIGRATION = join(MIGRATIONS, 'Migration_Patch137_12_07_account_people_date_of_death.sql')
/** Migration 149: `user_timer`, the top bar timers with their notes (API patch 126). Built with fullSchema until Schema 9.0 is regenerated with it. */
export const USER_TIMER_MIGRATION = join(MIGRATIONS, 'Migration_Patch149_12_09_user_timer.sql')
/** Migration 150: the account role `employee` (client_member rebuilt). Built with fullSchema until Schema 9.0 is regenerated with it. */
export const MEMBER_ROLE_EMPLOYEE_MIGRATION = join(MIGRATIONS, 'Migration_Patch150_12_09_member_role_employee.sql')
/** Migration 154: `time_entry.workstream_activity_id`, the WorkStream entry a time entry came from (API patch 131). Built with fullSchema until Schema 9.0 is regenerated with it. */
export const TIME_ENTRY_WORKSTREAM_MIGRATION = join(MIGRATIONS, 'Migration_Patch154_12_09_time_entry_workstream_link.sql')
/** Migration 155: `client.is_practice` and `client.practice_owner_user_id` (practice accounts, API patch 132); its account inserts find no users here and add nothing. Built with fullSchema until Schema 9.0 is regenerated with it. */
export const PRACTICE_ACCOUNTS_MIGRATION = join(MIGRATIONS, 'Migration_Patch155_12_09_practice_accounts.sql')
/** Migration 159: `ai_connector_key` and `ai_connector_entry`, the AI connector keys (API patch 135). Built with fullSchema until Schema 9.0 is regenerated with it. */
export const AI_CONNECTOR_MIGRATION = join(MIGRATIONS, 'Migration_Patch159_12_10_ai_connector.sql')

/** Migration 161: `ai_connector_entry.links_json`, the links of an AI entry (API patch 137). Built after 159 until Schema 9.0 is regenerated with it. */
export const AI_ENTRY_LINKS_MIGRATION = join(MIGRATIONS, 'Migration_Patch161_12_11_ai_entry_links.sql')

/** Migration 162: the skill and app columns of `ai_connector_key` (API patch 138). Built after 159 until Schema 9.0 is regenerated with it. */
export const AI_KEY_SKILL_MIGRATION = join(MIGRATIONS, 'Migration_Patch162_12_12_ai_key_skill_use.sql')

/** Migration 169: `time_entry.included_in_entry_id`, the flat fee a Flat Fee Work entry is included in (API patch 141, docs/26 stage A1). Built with fullSchema until Schema 9.0 is regenerated with it. */
export const FLAT_FEE_WORK_MIGRATION = join(MIGRATIONS, 'Migration_Patch169_12_21_flat_fee_work.sql')
/** Migration 170: `matter.included_work_view` and `invoice.included_work_view`, what a client sees of Flat Fee Work (API patch 142, docs/26 stage A2). Built with fullSchema until Schema 9.0 is regenerated with it. */
export const FLAT_FEE_WORK_VIEW_MIGRATION = join(MIGRATIONS, 'Migration_Patch170_12_21_flat_fee_work_view.sql')
/** Migration 171: `time_entry.entry_kind`, Expense Recovery (API patch 144). Built with fullSchema until Schema 9.0 is regenerated with it. */
export const EXPENSE_RECOVERY_MIGRATION = join(MIGRATIONS, 'Migration_Patch171_12_22_expense_recovery.sql')
/** Migration 174 (docs/26 stage A7): the work one invoice leaves out. */
export const INCLUDED_WORK_OMITTED_MIGRATION = join(MIGRATIONS, 'Migration_Patch174_12_23_included_work_omitted.sql')
/** Migration 183: Proposal Sent on client and lead, the relationship types and occupations, and entity_relationship. */
export const PROPOSALS_RELATIONSHIPS_MIGRATION = join(MIGRATIONS, 'Migration_Patch183_12_24_proposals_and_relationships.sql')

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

/** One statement of the Schema 9.0 SQL file: its kind, its name, the table it belongs to, and its text. */
interface SchemaStatement {
  kind: string
  name: string
  table: string
  sql: string
}

/**
 * The statements of `schema_d1_v9_0.sql`. Each one follows a line `-- <kind>: <name>` (an index or a trigger adds
 * `(table <name>)`), which the schema builder writes for this purpose (`docs/Schema_9.0/_source/build_schema_docs.mjs`).
 */
function schemaStatements(text: string): SchemaStatement[] {
  const rVal: SchemaStatement[] = []
  const parts = text.split(/^-- (table|index|view|trigger): (\w+)(?: \(([^)]*)\))?$/m)
  for (let at = 1; at + 3 < parts.length + 1; at += 4) {
    const kind = parts[at] ?? ''
    const name = parts[at + 1] ?? ''
    const extra = parts[at + 2] ?? ''
    const body = (parts[at + 3] ?? '').replace(/^-- -+$/gm, '').trim()
    const table = kind === 'table' || kind === 'view' ? name : (/^table (\w+)$/.exec(extra)?.[1] ?? '')
    rVal.push({ kind, name, table, sql: body })
  }
  return rVal
}

/**
 * Takes columns out of one `CREATE TABLE` statement (a database before the migration that added them): the column
 * definitions, and any table constraint naming one of them. Splits only at commas outside brackets and quotes.
 */
function withoutColumns(createSql: string, columns: string[]): string {
  const open = createSql.indexOf('(')
  const close = createSql.lastIndexOf(')')
  const inner = createSql.slice(open + 1, close)
  const pieces: string[] = []
  let depth = 0
  let quote = ''
  let start = 0
  for (let at = 0; at < inner.length; at += 1) {
    const ch = inner[at]
    if (quote) {
      if (ch === quote) quote = ''
    } else if (ch === "'" || ch === '"') quote = ch
    else if (ch === '-' && inner[at + 1] === '-') {
      const end = inner.indexOf('\n', at)
      at = end === -1 ? inner.length : end
    } else if (ch === '(') depth += 1
    else if (ch === ')') depth -= 1
    else if (ch === ',' && depth === 0) {
      pieces.push(inner.slice(start, at))
      start = at + 1
    }
  }
  pieces.push(inner.slice(start))
  const names = (piece: string) => piece.replace(/--[^\n]*/g, ' ').trim()
  const kept = pieces.filter((piece) => {
    const words = names(piece)
    const first = /^"?(\w+)"?/.exec(words)?.[1] ?? ''
    if (columns.includes(first)) return false
    // A table constraint (FOREIGN KEY (col) ..., UNIQUE (col, ...)) on a column taken out.
    const listed = /^(?:CONSTRAINT\s+\w+\s+)?(?:FOREIGN KEY|UNIQUE|PRIMARY KEY|CHECK)\s*\(([^)]*)\)/i.exec(words)
    return !(listed && columns.some((column) => new RegExp(`\\b${column}\\b`).test(listed[1] ?? '')))
  })
  return `${createSql.slice(0, open + 1)}${kept.join(',')}${createSql.slice(close)}`
}

/** The data rows a migration adds (`INSERT INTO <table>` statements for the tables named), without its log row. */
function seedRows(sql: string, tables: string[]): string {
  const rVal: string[] = []
  const start = new RegExp(`^INSERT (?:OR IGNORE )?INTO (${tables.join('|')})\\b`, 'gm')
  for (const found of sql.matchAll(start)) {
    const end = sql.indexOf(';\n', found.index)
    rVal.push(sql.slice(found.index, end === -1 ? undefined : end + 1))
  }
  return rVal.join('\n')
}

/** The content_asset license columns (migration 031). */
const LICENSE_COLUMNS = ['license_kind', 'license_source', 'license_reference', 'license_attribution', 'license_recorded_at', 'license_recorded_by_user_id']

/**
 * Makes an in-memory D1 database with the outside-tool tables, from the real migration files. With
 * `{ fullSchema: true }` it first builds every table of `docs/Schema_9.0/schema_d1_v9_0.sql` (the live database as
 * D1 reports it, every applied migration included), with the rows the migrations add that the code relies on: the
 * Internal Developer role set (033) and the `lookup` rows of 077 and 137. Left out of it: `kr_schema_migration` (the
 * test database has no migration log unless a test builds one) and the `workspace_tool*` tables, which are always built
 * from their migration files, as without the full schema. Options leave parts out, as a database before a migration:
 * `withoutLicenseMigration` the `content_asset` license columns (031), `withoutFeedbackMigration` the feedback tables
 * and the Internal Developer role set (033), `withoutContactPhotoMigration` `contact_photo` (078),
 * `withoutToolVisibilityMigration` the tools' visibility columns (058, so 080 and 105 too), `withoutToolWatchMigration`
 * migration 114 (so 115 too) and `withoutToolCheckMigration` migration 115.
 *
 * @returns `db` (pass it as the `krhomebase` binding) and `sqlite` (to look at rows directly in a test).
 */
export function createTestD1(options: { fullSchema?: boolean; withoutLicenseMigration?: boolean; withoutFeedbackMigration?: boolean; withoutToolVisibilityMigration?: boolean; withoutContactPhotoMigration?: boolean; withoutToolWatchMigration?: boolean; withoutToolCheckMigration?: boolean } = {}) {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec('PRAGMA foreign_keys = ON;')
  // fullSchema: every table of Schema 9.0, for areas that read the firm's records (contacts, permissions).
  if (options.fullSchema) {
    const leftOut = (table: string) =>
      table === 'kr_schema_migration' ||
      table.startsWith('workspace_tool') ||
      (Boolean(options.withoutFeedbackMigration) && table.startsWith('homebase_feedback')) ||
      (Boolean(options.withoutContactPhotoMigration) && table === 'contact_photo')
    const statements = schemaStatements(readFileSync(SCHEMA_9_0, 'utf8'))
      .filter((statement) => !leftOut(statement.table))
      .filter((statement) => !(options.withoutLicenseMigration && statement.kind === 'index' && LICENSE_COLUMNS.some((column) => statement.sql.includes(column))))
      .map((statement) =>
        options.withoutLicenseMigration && statement.kind === 'table' && statement.name === 'content_asset' ? withoutColumns(statement.sql, LICENSE_COLUMNS) : statement.sql,
      )
    sqlite.exec(statements.join('\n'))
    if (!options.withoutFeedbackMigration) sqlite.exec(seedRows(readFileSync(HOMEBASE_FEEDBACK_MIGRATION, 'utf8'), ['role_set', 'role_set_permission']))
    sqlite.exec(seedRows(readFileSync(RELATIONSHIP_SIDE_MIGRATION, 'utf8'), ['lookup']))
    sqlite.exec(seedRows(readFileSync(ACCOUNT_PEOPLE_MIGRATION, 'utf8'), ['lookup']))
    // Migration 149 is not in schema_d1_v9_0.sql until the pages are regenerated from the live database; then it is skipped.
    const hasTimers = sqlite.prepare("SELECT COUNT(*) AS n FROM sqlite_schema WHERE name = 'user_timer'").get() as { n: number }
    if (!hasTimers.n) sqlite.exec(withoutOpeningLogRow(readFileSync(USER_TIMER_MIGRATION, 'utf8')))
    // Migration 150, the same way: skipped once schema_d1_v9_0.sql already allows 'employee'.
    const hasEmployee = sqlite.prepare("SELECT COUNT(*) AS n FROM sqlite_schema WHERE name = 'client_member' AND sql LIKE '%''employee''%'").get() as { n: number }
    if (!hasEmployee.n) sqlite.exec(withoutOpeningLogRow(readFileSync(MEMBER_ROLE_EMPLOYEE_MIGRATION, 'utf8')))
    // Migration 154, the same way: skipped once time_entry already has the column.
    const hasEntryLink = sqlite.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('time_entry') WHERE name = 'workstream_activity_id'").get() as { n: number }
    if (!hasEntryLink.n) sqlite.exec(withoutOpeningLogRow(readFileSync(TIME_ENTRY_WORKSTREAM_MIGRATION, 'utf8')))
    // Migration 155, the same way: skipped once client already has the column.
    const hasPractice = sqlite.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('client') WHERE name = 'is_practice'").get() as { n: number }
    if (!hasPractice.n) sqlite.exec(withoutOpeningLogRow(readFileSync(PRACTICE_ACCOUNTS_MIGRATION, 'utf8')))
    // Migration 159, the same way: skipped once ai_connector_key exists.
    const hasAiKeys = sqlite.prepare("SELECT COUNT(*) AS n FROM sqlite_schema WHERE name = 'ai_connector_key'").get() as { n: number }
    if (!hasAiKeys.n) sqlite.exec(withoutOpeningLogRow(readFileSync(AI_CONNECTOR_MIGRATION, 'utf8')))
    const hasAiLinks = sqlite.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('ai_connector_entry') WHERE name = 'links_json'").get() as { n: number }
    if (!hasAiLinks.n) sqlite.exec(withoutOpeningLogRow(readFileSync(AI_ENTRY_LINKS_MIGRATION, 'utf8')))
    const hasSkillUse = sqlite.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('ai_connector_key') WHERE name = 'last_app'").get() as { n: number }
    if (!hasSkillUse.n) sqlite.exec(withoutOpeningLogRow(readFileSync(AI_KEY_SKILL_MIGRATION, 'utf8')))
    // Migration 169, the same way: skipped once time_entry already has the column.
    const hasIncludedIn = sqlite.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('time_entry') WHERE name = 'included_in_entry_id'").get() as { n: number }
    if (!hasIncludedIn.n) sqlite.exec(withoutOpeningLogRow(readFileSync(FLAT_FEE_WORK_MIGRATION, 'utf8')))
    // Migration 170, the same way: skipped once matter already has the column.
    const hasWorkView = sqlite.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('matter') WHERE name = 'included_work_view'").get() as { n: number }
    if (!hasWorkView.n) sqlite.exec(withoutOpeningLogRow(readFileSync(FLAT_FEE_WORK_VIEW_MIGRATION, 'utf8')))
    // Migration 171, the same way: skipped once time_entry has entry_kind.
    const hasEntryKind = sqlite.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('time_entry') WHERE name = 'entry_kind'").get() as { n: number }
    if (!hasEntryKind.n) sqlite.exec(withoutOpeningLogRow(readFileSync(EXPENSE_RECOVERY_MIGRATION, 'utf8')))
    // Migration 174, the same way: skipped once invoice has included_work_omitted_json.
    const hasOmitted = sqlite.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('invoice') WHERE name = 'included_work_omitted_json'").get() as { n: number }
    if (!hasOmitted.n) sqlite.exec(withoutOpeningLogRow(readFileSync(INCLUDED_WORK_OMITTED_MIGRATION, 'utf8')))
    // Migration 183, the same way: skipped once client has proposal_sent_at (its lookup rows are seeded either way).
    const hasProposal = sqlite.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('client') WHERE name = 'proposal_sent_at'").get() as { n: number }
    if (!hasProposal.n) sqlite.exec(withoutOpeningLogRow(readFileSync(PROPOSALS_RELATIONSHIPS_MIGRATION, 'utf8')))
    else sqlite.exec(seedRows(readFileSync(PROPOSALS_RELATIONSHIPS_MIGRATION, 'utf8'), ['lookup']))
  }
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
