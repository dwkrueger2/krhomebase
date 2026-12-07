// file: docs/Schema_9.0/_source/build_schema_docs.mjs
/**
 * Builds a KR Homebase schema documentation folder (Schema 9.0 and later) from a read-only wrangler export of the
 * live database, keeping the hand-written text of the previous version's pages.
 *
 * Inputs:
 *  - `_source/live_schema.json` of the new folder: `SELECT type, name, tbl_name, sql FROM sqlite_schema ...` (--json).
 *  - The previous folder (for example docs/Schema_8.0): its table pages give each table's description, developer
 *    notes, column descriptions, table-check explanations, usage notes and any hand-written section; its
 *    `_source/live_schema.json` (or the file named by --prevSource) tells which tables and columns are new.
 *    To refresh a folder in place after a migration, pass the folder as both --prev and --out and its kept copy of
 *    the previous export as --prevSource (Schema 9.0: _source/live_schema_8_0.json).
 *  - `_source/notes_<version>.json` of the new folder: text for what the previous pages do not describe (new tables,
 *    new columns, new domains, where a new table sits) and the migration that added each.
 *
 * Writes every page of the new folder: index.html, schema_full.html, table_<name>.html, changes_<old>_to_<new>.html,
 * schema_review.html, schema_d1_v<version>.sql, schema_d1_v<version>_mermaid.md and sidebar.js. style.css and docs.js are
 * copied. README.md and the migrations folder are not touched. Reads no database: run the export first.
 *
 * Run from the repository root (Node 22.13 or later, for node:sqlite):
 *   node docs/Schema_9.0/_source/build_schema_docs.mjs --prev docs/Schema_8.0 --out docs/Schema_9.0 --version 9.0 --prevVersion 8.0 --date 2026-12-07
 */

import { readFileSync, writeFileSync, copyFileSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

// ---------------------------------------------------------------------------------------------------------------
// Arguments
// ---------------------------------------------------------------------------------------------------------------

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, value, index, all) => (value.startsWith('--') ? [...pairs, [value.slice(2), all[index + 1]]] : pairs), []),
)
const PREV = args.prev
const OUT = args.out
const VERSION = args.version
const PREV_VERSION = args.prevVersion
const DATE = args.date
const DB_NAME = args.db ?? 'krhomebase'
if (!PREV || !OUT || !VERSION || !PREV_VERSION || !DATE) throw new Error('Usage: --prev <folder> --out <folder> --version 9.0 --prevVersion 8.0 --date YYYY-MM-DD')

const V_ = VERSION.replace('.', '_')
const PV_ = PREV_VERSION.replace('.', '_')
const SQL_FILE = `schema_d1_v${V_}.sql`
const MERMAID_FILE = `schema_d1_v${V_}_mermaid.md`
const CHANGES_FILE = `changes_${PV_}_to_${V_}.html`
const notes = JSON.parse(readFileSync(join(OUT, '_source', `notes_${V_}.json`), 'utf8'))

// ---------------------------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------------------------

/** HTML text escape, the same form the earlier pages use (' as &#x27;). */
const esc = (text) =>
  String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')

/** Plain text of an HTML fragment, lower case, for data-search attributes. */
const searchText = (html) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()

const firstSentence = (html) => {
  const plain = html.replace(/<[^>]+>/g, '')
  const match = plain.match(/^(.+?[.!?])(\s|$)/)
  return match ? match[1] : plain
}

const code = (text) => `<code>${esc(text)}</code>`
const normalizeSql = (text) => String(text).replace(/\s+/g, ' ').trim()

function loadExport(path) {
  const parsed = JSON.parse(readFileSync(path, 'utf8').replace(/^﻿/, ''))
  return parsed[0].results
}

// ---------------------------------------------------------------------------------------------------------------
// SQL reading: the stored DDL, split into column definitions and table constraints, with their comments
// ---------------------------------------------------------------------------------------------------------------

/** Index of the parenthesis that closes the one at `open`, skipping quotes and comments. */
function closingParen(text, open) {
  let depth = 0
  for (let i = open; i < text.length; i++) {
    const c = text[i]
    if (c === "'" || c === '"' || c === '`') {
      const end = text.indexOf(c, i + 1)
      i = end === -1 ? text.length : end
    } else if (c === '-' && text[i + 1] === '-') {
      const end = text.indexOf('\n', i)
      i = end === -1 ? text.length : end
    } else if (c === '(') depth++
    else if (c === ')') {
      depth--
      if (depth === 0) return i
    }
  }
  return -1
}

/**
 * The items of a CREATE TABLE body. Each is { code, comments }: `code` without comments, `comments` the `--` comments
 * written before it, inside it, or after its comma on the same line.
 */
function tableItems(createSql) {
  const open = createSql.indexOf('(')
  const close = closingParen(createSql, open)
  const body = createSql.slice(open + 1, close)
  const items = []
  let current = { code: '', comments: [] }
  let depth = 0
  let afterComma = false
  for (let i = 0; i < body.length; i++) {
    const c = body[i]
    if (c === '-' && body[i + 1] === '-') {
      const end = body.indexOf('\n', i)
      const comment = body.slice(i + 2, end === -1 ? body.length : end).trim()
      if (depth === 0 && afterComma && items.length) items[items.length - 1].comments.push(comment)
      else if (depth === 0) current.comments.push(comment)
      i = end === -1 ? body.length : end - 1
      continue
    }
    if (c === '\n') afterComma = false
    if (c === "'" || c === '"' || c === '`') {
      const end = body.indexOf(c, i + 1)
      current.code += body.slice(i, end + 1)
      i = end
      continue
    }
    if (c === '(') depth++
    if (c === ')') depth--
    if (c === ',' && depth === 0) {
      items.push(current)
      current = { code: '', comments: [] }
      afterComma = true
      continue
    }
    if (!/\s/.test(c)) afterComma = false
    current.code += c
  }
  items.push(current)
  return items.map((item) => ({ code: item.code.replace(/\s+/g, ' ').trim(), comments: item.comments.filter(Boolean) })).filter((item) => item.code)
}

const CONSTRAINT_WORDS = /^(CONSTRAINT|PRIMARY|UNIQUE|CHECK|FOREIGN)\b/i

/** Every CHECK (...) expression in a piece of SQL. */
function checkExpressions(text) {
  const found = []
  const pattern = /\bCHECK\s*\(/gi
  let match
  while ((match = pattern.exec(text))) {
    const open = match.index + match[0].length - 1
    const close = closingParen(text, open)
    found.push(text.slice(open + 1, close).trim())
    pattern.lastIndex = close
  }
  return found
}

const unquote = (name) => name.replace(/^["`[]|["`\]]$/g, '')

/** Allowed values when a CHECK is `col IN (...)` or `col IS NULL OR col IN (...)`; otherwise null. */
function enumValues(expression, column) {
  const pattern = new RegExp(`^(?:${column}\\s+IS\\s+NULL\\s+OR\\s+)?"?${column}"?\\s+IN\\s*\\(([^()]*)\\)$`, 'i')
  const match = expression.replace(/\s+/g, ' ').trim().match(pattern)
  if (!match) return null
  const values = [...match[1].matchAll(/'((?:[^']|'')*)'|(-?\d+(?:\.\d+)?)/g)].map((m) => (m[1] !== undefined ? m[1] : m[2]))
  return values.length ? values : null
}
const isBoolean = (values) => values && values.length === 2 && values.includes('0') && values.includes('1')

// ---------------------------------------------------------------------------------------------------------------
// The schema: built in memory from the export, read with PRAGMA
// ---------------------------------------------------------------------------------------------------------------

function buildSchema(rows) {
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys = OFF')
  const order = { table: 0, index: 1, view: 2, trigger: 3 }
  for (const row of [...rows].sort((a, b) => order[a.type] - order[b.type])) if (row.sql) db.exec(row.sql)
  const tables = new Map()
  for (const row of rows.filter((r) => r.type === 'table')) {
    const name = row.name
    const columns = db.prepare(`PRAGMA table_info("${name}")`).all()
    const fks = db.prepare(`PRAGMA foreign_key_list("${name}")`).all()
    const indexList = db.prepare(`PRAGMA index_list("${name}")`).all()
    const items = tableItems(row.sql)
    const columnItems = new Map()
    const tableChecks = []
    for (const item of items) {
      if (CONSTRAINT_WORDS.test(item.code)) {
        if (/^(CONSTRAINT\s+\S+\s+)?CHECK\b/i.test(item.code)) tableChecks.push(...checkExpressions(item.code))
      } else {
        const columnName = unquote(item.code.split(/\s+/)[0])
        columnItems.set(columnName, item)
      }
    }
    const uniques = []
    for (const index of indexList.filter((i) => i.origin === 'u')) {
      uniques.push(db.prepare(`PRAGMA index_info("${index.name}")`).all().map((c) => c.name))
    }
    const explicitIndexes = rows
      .filter((r) => r.type === 'index' && r.tbl_name === name && r.sql)
      .map((r) => {
        const info = indexList.find((i) => i.name === r.name) ?? { unique: /UNIQUE/i.test(r.sql) ? 1 : 0, partial: /\bWHERE\b/i.test(r.sql) ? 1 : 0 }
        const cols = db.prepare(`PRAGMA index_xinfo("${r.name}")`).all().filter((c) => c.key).map((c) => c.name ?? '(expression)')
        const where = (r.sql.match(/\bWHERE\b([\s\S]*)$/i) || [])[1]
        return { name: r.name, sql: r.sql, unique: !!info.unique, columns: cols, where: where ? where.trim() : null }
      })
      .sort((a, b) => a.name.localeCompare(b.name))
    tables.set(name, {
      name,
      sql: row.sql,
      columns: columns.map((c) => {
        const item = columnItems.get(c.name) ?? { code: '', comments: [] }
        const checks = checkExpressions(item.code)
        return {
          name: c.name,
          type: c.type || '',
          notnull: !!c.notnull,
          dflt: c.dflt_value,
          pk: c.pk,
          checks,
          comments: item.comments,
          uniqueAlone: /\bUNIQUE\b/i.test(item.code.replace(/'[^']*'/g, '')),
        }
      }),
      fks: groupForeignKeys(fks),
      uniques,
      tableChecks,
      indexes: explicitIndexes,
    })
  }
  const views = rows.filter((r) => r.type === 'view').sort((a, b) => a.name.localeCompare(b.name))
  const triggers = rows.filter((r) => r.type === 'trigger').sort((a, b) => a.name.localeCompare(b.name))
  return { tables, views, triggers, indexCount: rows.filter((r) => r.type === 'index' && r.sql).length }
}

/** PRAGMA foreign_key_list rows grouped by constraint id, in declaration order. */
function groupForeignKeys(rows) {
  const byId = new Map()
  for (const row of rows) {
    if (!byId.has(row.id)) byId.set(row.id, { table: row.table, from: [], to: [], onDelete: row.on_delete, onUpdate: row.on_update })
    byId.get(row.id).from.push(row.from)
    byId.get(row.id).to.push(row.to ?? 'id')
  }
  // PRAGMA lists constraints last-declared first; declaration order reads better.
  return [...byId.entries()].sort((a, b) => b[0] - a[0]).map(([, fk]) => fk)
}

// ---------------------------------------------------------------------------------------------------------------
// The previous version's pages: the hand-written text
// ---------------------------------------------------------------------------------------------------------------

function sectionPieces(html) {
  // Splits the main column into [title, content] pairs at each section title.
  const pieces = []
  const pattern = /<div class="section-title"[^>]*>([\s\S]*?)<\/div>/g
  let match
  let last = null
  while ((match = pattern.exec(html))) {
    if (last) last.content = html.slice(last.end, match.index)
    last = { title: match[1].replace(/<[^>]+>/g, '').trim(), full: match[0], end: pattern.lastIndex, start: match.index }
    pieces.push(last)
  }
  if (last) last.content = html.slice(last.end)
  return pieces
}

function readPreviousPage(path) {
  if (!existsSync(path)) return null
  const html = readFileSync(path, 'utf8')
  const page = { description: null, intro: '', fields: new Map(), tableChecks: new Map(), indexPurposes: new Map(), usage: [], inferred: null, extras: [] }
  const description = html.match(/<p class="page-description">([\s\S]*?)<\/p>/)
  if (description) page.description = description[1].trim()
  // Callouts and paragraphs between the meta cards and the first section, without the old "since" callouts.
  const introMatch = html.match(/<div class="meta-grid">[\s\S]*?<\/div><\/div>([\s\S]*?)<div class="section-title">/)
  if (introMatch) {
    page.intro = introMatch[1]
      .replace(/<div class="callout callout-info"><strong>(Columns added since Schema [\d.]+|New since Schema [\d.]+\.)[\s\S]*?<\/div>/g, '')
      .replace(/<div class="callout callout-info callout-since">[\s\S]*?<\/div>/g, '')
      .trim()
  }
  for (const row of html.matchAll(/<tr[^>]*><td><span class="field-name">([^<]+)<\/span><\/td>([\s\S]*?)<\/tr>/g)) {
    const desc = row[2].match(/<span class="field-desc">([\s\S]*?)<\/span>/)
    if (desc) page.fields.set(row[1], desc[1].trim())
    else {
      const cells = [...row[2].matchAll(/<td>([\s\S]*?)<\/td>/g)].map((m) => m[1])
      if (cells.length === 3 && !/^idx_|^ux_/.test(row[1])) page.fields.set(row[1], cells[2].trim())
    }
  }
  for (const check of html.matchAll(/<li><strong>Table check:<\/strong> <code>([\s\S]*?)<\/code> &mdash; ([\s\S]*?)<\/li>/g)) {
    page.tableChecks.set(normalizeSql(searchTextKeepCase(check[1])), check[2].trim())
  }
  const pieces = sectionPieces(html.split('<div class="pager">')[0])
  for (const piece of pieces) {
    if (piece.title === 'Indexes') {
      for (const row of piece.content.matchAll(/<tr><td><span class="field-name">([^<]+)<\/span><\/td><td>[^<]*<\/td><td>[\s\S]*?<\/td><td>([\s\S]*?)<\/td><\/tr>/g)) page.indexPurposes.set(row[1], row[2].trim())
    } else if (piece.title === 'Common usage notes') {
      const list = piece.content.match(/<ul class="technical-list">([\s\S]*)<\/ul>/)
      if (list) page.usage = splitListItems(list[1])
    } else if (piece.title.startsWith('Likely application-level relationships')) {
      page.inferred = piece.full + piece.content.trimEnd()
    } else if (!['Fields', 'Relationship map', 'Relationships', 'Constraints', 'Indexes', 'Raw SQL', 'Constraints and indexes'].includes(piece.title)) {
      page.extras.push(piece.full + piece.content.trimEnd())
    }
  }
  return page
}

function searchTextKeepCase(html) {
  return html.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;/g, "'")
}

/** The top-level <li> items of a list's inner HTML. */
function splitListItems(inner) {
  const items = []
  let depth = 0
  let start = -1
  const pattern = /<(\/?)(li|ul|ol)\b[^>]*>/g
  let match
  while ((match = pattern.exec(inner))) {
    const closing = match[1] === '/'
    if (match[2] === 'li' && !closing && depth === 0) start = match.index
    if (!closing) depth++
    else depth--
    if (match[2] === 'li' && closing && depth === 0 && start !== -1) {
      items.push(inner.slice(start, pattern.lastIndex))
      start = -1
    }
  }
  return items
}

function readPreviousDomains(prevIndex) {
  const html = readFileSync(prevIndex, 'utf8')
  const domains = []
  for (const block of html.matchAll(/<section class="group-block" id="([^"]+)"><h2 class="group-title">([^<]+?) <span[\s\S]*?<\/span><\/h2><p class="group-desc">([\s\S]*?)<\/p><div class="card-grid">([\s\S]*?)<\/div><\/section>/g)) {
    const tables = [...block[4].matchAll(/href="table_([^"]+)\.html"/g)].map((m) => m[1])
    domains.push({ id: block[1], title: block[2].trim(), desc: block[3], tables })
  }
  return domains
}

// ---------------------------------------------------------------------------------------------------------------
// Build the model
// ---------------------------------------------------------------------------------------------------------------

const liveRows = loadExport(join(OUT, '_source', 'live_schema.json'))
// The previous version's export: --prevSource, else the previous folder's own (a refresh in place passes the kept copy).
const prevRows = loadExport(args.prevSource ?? join(PREV, '_source', 'live_schema.json'))
const schema = buildSchema(liveRows)
const prevSchema = buildSchema(prevRows)

// Domains: the previous order and members, new domains placed after a named one, new tables after a named table.
const domains = readPreviousDomains(join(PREV, 'index.html'))
for (const domain of notes.newDomains ?? []) {
  if (domains.some((d) => d.id === domain.id)) continue // already there (a refresh in place)
  const at = domains.findIndex((d) => d.id === domain.after)
  domains.splice(at + 1, 0, { id: domain.id, title: domain.title, desc: domain.desc, tables: [] })
}
for (const domain of domains) domain.tables = domain.tables.filter((t) => schema.tables.has(t))
for (const [table, place] of Object.entries(notes.placement ?? {})) {
  for (const domain of domains) domain.tables = domain.tables.filter((t) => t !== table)
  const domain = domains.find((d) => d.id === place.domain)
  if (!domain) throw new Error(`Unknown domain ${place.domain} for ${table}`)
  const at = place.after ? domain.tables.indexOf(place.after) : -1
  if (place.after && at === -1) throw new Error(`Anchor ${place.after} not in ${place.domain}`)
  domain.tables.splice(place.after ? at + 1 : domain.tables.length, 0, table)
}
const domainOf = new Map()
for (const domain of domains) for (const t of domain.tables) domainOf.set(t, domain)
const missing = [...schema.tables.keys()].filter((t) => !domainOf.has(t))
if (missing.length) throw new Error(`Tables without a domain (add them to placement): ${missing.join(', ')}`)
const ordered = domains.flatMap((d) => d.tables)

// Incoming foreign keys.
const incoming = new Map([...schema.tables.keys()].map((t) => [t, []]))
for (const table of schema.tables.values()) for (const fk of table.fks) if (incoming.has(fk.table) && fk.table !== table.name) incoming.get(fk.table).push({ from: table.name, fk })
for (const list of incoming.values()) list.sort((a, b) => a.from.localeCompare(b.from))

// What is new since the previous version.
const newTables = ordered.filter((t) => !prevSchema.tables.has(t))
const addedColumns = new Map()
const changedTables = []
for (const t of ordered) {
  if (!prevSchema.tables.has(t)) continue
  const before = prevSchema.tables.get(t)
  const after = schema.tables.get(t)
  const added = after.columns.map((c) => c.name).filter((c) => !before.columns.some((b) => b.name === c))
  if (added.length) addedColumns.set(t, added)
  if (normalizeSql(before.sql) !== normalizeSql(after.sql)) changedTables.push(t)
}
const prevIndexes = new Map(prevRows.filter((r) => r.type === 'index' && r.sql).map((r) => [r.name, r.sql]))
const liveIndexes = liveRows.filter((r) => r.type === 'index' && r.sql)
const newIndexes = liveIndexes.filter((r) => !prevIndexes.has(r.name))
const changedIndexes = liveIndexes.filter((r) => prevIndexes.has(r.name) && normalizeSql(prevIndexes.get(r.name)) !== normalizeSql(r.sql))
const droppedTables = [...prevSchema.tables.keys()].filter((t) => !schema.tables.has(t))

// Previous pages and the descriptions that apply now.
const prevPages = new Map(ordered.map((t) => [t, readPreviousPage(join(PREV, `table_${t}.html`))]))
const missingText = []

function tableDescription(t) {
  return notes.tables?.[t]?.description ?? prevPages.get(t)?.description ?? (missingText.push(`table ${t}`), '')
}

function columnDescription(table, column) {
  const key = `${table.name}.${column.name}`
  if (notes.columns?.[key]) return notes.columns[key]
  const prev = prevPages.get(table.name)?.fields.get(column.name)
  if (prev) return prev
  if (column.comments.length) return esc(column.comments.join(' '))
  const fk = table.fks.find((f) => f.from.length === 1 && f.from[0] === column.name)
  if (column.name === 'id' && column.pk) return 'Primary key. Application-generated text identifier for this row.'
  if (column.name === 'created_at') return 'Timestamp recording when this row was created.'
  if (column.name === 'updated_at') return 'Timestamp of the most recent update.'
  if (fk) return `References <code>${esc(fk.table)}.${esc(fk.to[0])}</code>.`
  missingText.push(key)
  return ''
}

// ---------------------------------------------------------------------------------------------------------------
// Page frame
// ---------------------------------------------------------------------------------------------------------------

const BADGE = `<span class="version-badge">v${VERSION} - ${DATE}</span><span class="updated-badge">Live schema read from ${DB_NAME}</span>`
const FOOTER = `<footer class="page-footer"><span>KR_DatabaseSchema v${VERSION} - rebuilt from the live D1 schema (${DB_NAME}) on ${DATE}</span><span>&#169; Daniel W. Krueger. All rights reserved.</span></footer>`

function page(title, breadcrumb, main) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title} - KR Database Schema ${VERSION}</title>
<link rel="stylesheet" href="style.css">
</head>
<body>
<header class="site-header">
  <span class="logo">KR<span>_</span>DatabaseSchema</span>
  <div class="header-sep"></div>
  <span class="header-title">Database Schema</span>
  <div class="header-right">${BADGE}</div>
</header>
<div class="layout">
  <nav class="sidebar" id="sidebar"><noscript><a class="sidebar-link" href="index.html">Schema ${VERSION} index</a></noscript></nav>
  <main class="main">
    <div class="breadcrumb"><a href="index.html">KR_DatabaseSchema</a><span class="sep">/</span>${breadcrumb}</div>
${main}
    ${FOOTER}
  </main>
</div>
<script src="sidebar.js"></script>
<script src="docs.js"></script>
</body>
</html>
`
}

// ---------------------------------------------------------------------------------------------------------------
// Table pages
// ---------------------------------------------------------------------------------------------------------------

function columnTech(table, column) {
  const parts = [column.type]
  const singlePk = column.pk && table.columns.filter((c) => c.pk).length === 1
  if (singlePk) parts.push('PRIMARY KEY')
  if (column.notnull) parts.push('NOT NULL')
  if (column.uniqueAlone) parts.push('UNIQUE')
  if (column.dflt !== null && column.dflt !== undefined) {
    // PRAGMA drops the parentheses an expression default needs: DEFAULT (datetime('now')).
    const expression = /^[A-Za-z_]+\s*\(/.test(column.dflt)
    parts.push(`DEFAULT ${expression ? `(${column.dflt})` : column.dflt}`)
  }
  const fk = table.fks.find((f) => f.from.length === 1 && f.from[0] === column.name)
  if (fk) parts.push(`REFERENCES ${fk.table}(${fk.to[0]})`)
  return parts.filter(Boolean).join(' ')
}

function fieldRows(table) {
  return table.columns
    .map((column) => {
      const fk = table.fks.some((f) => f.from.includes(column.name))
      const singleUnique = column.uniqueAlone || table.uniques.some((u) => u.length === 1 && u[0] === column.name)
      const badges = []
      if (column.pk) badges.push('<span class="badge badge-pk">PK</span>')
      if (fk) badges.push('<span class="badge badge-fk">FK</span>')
      badges.push(column.notnull || column.pk ? '<span class="badge badge-req">Required</span>' : '<span class="badge">Optional</span>')
      if (singleUnique && !column.pk) badges.push('<span class="badge badge-uq">Unique</span>')
      if (column.checks.length) badges.push('<span class="badge">Check</span>')
      if (column.dflt !== null && column.dflt !== undefined) badges.push('<span class="badge">Default</span>')
      const desc = columnDescription(table, column)
      const values = column.checks.map((c) => enumValues(c, column.name)).find((v) => v && !isBoolean(v))
      const chips = values ? `<div class="enum-list">${values.map((v) => `<span class="enum-val">${esc(v)}</span>`).join('')}</div>` : ''
      return `<tr data-search="${esc(searchText(`${column.name} ${desc}`))}"><td><span class="field-name">${esc(column.name)}</span></td><td><span class="field-type">${esc(column.type)}</span></td><td>${badges.join('')}</td><td><span class="field-desc">${desc}</span>${chips}<span class="field-tech">${esc(columnTech(table, column))}</span></td></tr>`
    })
    .join('')
}

function relationshipMap(table) {
  const left = new Map()
  for (const { from, fk } of incoming.get(table.name)) {
    if (!left.has(from)) left.set(from, [])
    left.get(from).push(...fk.from)
  }
  const right = new Map()
  for (const fk of table.fks) {
    if (!right.has(fk.table)) right.set(fk.table, [])
    right.get(fk.table).push(...fk.from)
  }
  if (!left.size && !right.size) return '<p class="group-desc">This table has no declared relationships.</p>'
  const leftAll = [...left.entries()]
  const rightAll = [...right.entries()]
  const leftShown = leftAll.slice(0, 10)
  const rightShown = rightAll.slice(0, 10)
  const rows = Math.max(leftShown.length, rightShown.length)
  const more = leftAll.length - leftShown.length
  const moreRight = rightAll.length - rightShown.length
  const height = 21 + 54 * rows + 9 + (more || moreRight ? 20 : 0)
  const centerY = 42 + 27 * (rows - 1)
  const label = (cols) => {
    const text = [...new Set(cols)].join('; ')
    return text.length > 36 ? `${text.slice(0, 34)}..` : text
  }
  // The shorter side is centered on the taller one.
  const box = (x, i, name, cols) =>
    `<a href="table_${name}.html"><rect class="box" x="${x}" y="${(21 + 54 * i).toFixed(1)}" width="250" height="42" rx="5"/><text x="${x + 125}" y="${(38 + 54 * i).toFixed(1)}" text-anchor="middle">${esc(name)}</text><text class="lbl" x="${x + 125}" y="${(54 + 54 * i).toFixed(1)}" text-anchor="middle">${esc(label(cols))}</text></a>`
  const leftShift = (rows - leftShown.length) / 2
  const rightShift = (rows - rightShown.length) / 2
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 ${height}" width="900" role="img" aria-label="Relationship map for ${esc(table.name)}"><defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrow" d="M0,0 L10,5 L0,10 z"/></marker></defs>`
  leftShown.forEach(([name, cols], i) => {
    svg += box(15, i + leftShift, name, cols) + `<line x1="265" y1="${(42 + 54 * (i + leftShift)).toFixed(1)}" x2="375.0" y2="${centerY.toFixed(1)}" marker-end="url(#ar)"/>`
  })
  rightShown.forEach(([name, cols], i) => {
    svg += box(635, i + rightShift, name, cols) + `<line x1="525.0" y1="${centerY.toFixed(1)}" x2="635" y2="${(42 + 54 * (i + rightShift)).toFixed(1)}" marker-end="url(#ar)"/>`
  })
  svg += `<rect class="box center" x="375.0" y="${(centerY - 17).toFixed(1)}" width="150" height="34" rx="5"/><text x="450.0" y="${(centerY + 4).toFixed(1)}" text-anchor="middle" style="font-weight:600">${esc(table.name.length > 20 ? `${table.name.slice(0, 18)}..` : table.name)}</text>`
  const moreText = [more ? `+${more} more referencing tables` : '', moreRight ? `+${moreRight} more referenced tables` : ''].filter(Boolean).join(', ')
  if (moreText) svg += `<text class="lbl" x="450" y="${height - 6}" text-anchor="middle">${moreText} (see Relationships)</text>`
  svg += '</svg>'
  return `<div class="relmap">${svg}</div><p class="diagram-note" style="margin-top:6px;font-size:12px;color:var(--text-muted)">Arrows point from the table holding the foreign key to the table it references. Left: tables that reference this table. Right: tables this table references. Declared foreign keys only.</p>`
}

const deleteTag = (action) => (action && action !== 'NO ACTION' ? ` <span class="tag">ON DELETE ${esc(action)}</span>` : '')

function relationshipList(table) {
  const items = []
  if (!table.fks.length) items.push('<div class="rel-item"><span class="rel-text">No outgoing foreign keys are declared for this table.</span></div>')
  for (const fk of table.fks) {
    items.push(
      `<div class="rel-item"><span class="rel-direction">&rarr;</span><span class="rel-text"><span class="field-name">${esc(fk.from.join(', '))}</span> references <a href="table_${fk.table}.html">${esc(fk.table)}</a>.<span class="field-name">${esc(fk.to.join(', '))}</span>${deleteTag(fk.onDelete)}</span></div>`,
    )
  }
  const inc = incoming.get(table.name)
  for (const { from, fk } of inc) {
    items.push(
      `<div class="rel-item"><span class="rel-direction">&larr;</span><span class="rel-text"><a href="table_${from}.html">${esc(from)}</a>.<span class="field-name">${esc(fk.from.join(', '))}</span> references this table${deleteTag(fk.onDelete)}</span></div>`,
    )
  }
  if (!inc.length) items.push('<div class="rel-item"><span class="rel-text">No other table declares a foreign key to this table.</span></div>')
  return `<div class="rel-list">${items.join('')}</div>`
}

function constraintList(table) {
  const prev = prevPages.get(table.name)
  const items = []
  const pk = table.columns.filter((c) => c.pk).sort((a, b) => a.pk - b.pk).map((c) => c.name)
  items.push(`<li><strong>Primary key:</strong> ${pk.length ? `<code>${esc(pk.join(', '))}</code>` : 'none declared (SQLite rowid)'}</li>`)
  for (const unique of table.uniques) {
    items.push(`<li><strong>Unique:</strong> <code>${esc(unique.join(', '))}</code> must be unique${unique.length > 1 ? ' as a combination' : ''}.</li>`)
  }
  for (const fk of table.fks) {
    const action = fk.onDelete && fk.onDelete !== 'NO ACTION' ? `ON DELETE ${esc(fk.onDelete)}` : 'no ON DELETE action declared (default NO ACTION)'
    items.push(`<li><strong>Foreign key:</strong> <code>${esc(fk.from.join(', '))}</code> &rarr; <code>${esc(fk.table)}(${esc(fk.to.join(', '))})</code> &mdash; ${action}</li>`)
  }
  const flags = []
  for (const column of table.columns) {
    for (const check of column.checks) {
      const values = enumValues(check, column.name)
      if (isBoolean(values) && !/IS\s+NULL/i.test(check)) flags.push(column.name)
      else if (values && !/IS\s+NULL/i.test(check)) items.push(`<li><strong>Check:</strong> <code>${esc(column.name)}</code> must be one of ${values.map((v) => code(v)).join(', ')}.</li>`)
      else items.push(`<li><strong>Check:</strong> <code>${esc(normalizeSql(check))}</code></li>`)
    }
  }
  for (const check of table.tableChecks) {
    const desc = notes.tableChecks?.[`${table.name}:${normalizeSql(check)}`] ?? prev?.tableChecks.get(normalizeSql(check))
    items.push(`<li><strong>Table check:</strong> <code>${esc(normalizeSql(check))}</code>${desc ? ` &mdash; ${desc}` : ''}</li>`)
  }
  if (flags.length) items.push(`<li><strong>Boolean flags</strong> (CHECK IN (0,1)): ${flags.map((f) => code(f)).join(', ')}.</li>`)
  return `<ul class="technical-list">${items.join('')}</ul>`
}

function indexPurpose(table, index) {
  const prev = prevPages.get(table.name)?.indexPurposes.get(index.name)
  if (notes.indexPurposes?.[index.name]) return notes.indexPurposes[index.name]
  const cols = index.columns.join(', ')
  const where = index.where ? ` Applies only to rows where ${esc(normalizeSql(index.where))}.` : ''
  if (index.unique) return `Enforces uniqueness of ${esc(cols)}.${where}`
  const fk = index.columns.length === 1 && table.fks.find((f) => f.from.length === 1 && f.from[0] === index.columns[0])
  const generated = fk ? `Supports joins from ${esc(table.name)} to ${esc(fk.table)} and filtering by ${esc(cols)}.${where}` : `Supports lookup or filtering by ${esc(cols)}.${where}`
  // Keep a hand-written purpose; regenerate the standard sentence (the columns may have changed).
  return prev && !/^(Supports joins|Supports lookup|Enforces uniqueness)/.test(prev) ? prev : generated
}

function indexTable(table) {
  if (!table.indexes.length) return '<ul class="technical-list"><li>No secondary indexes. Lookups use the primary key and any unique constraints.</li></ul>'
  const rows = table.indexes
    .map(
      (index) =>
        `<tr><td><span class="field-name">${esc(index.name)}</span></td><td>${index.unique ? 'Unique' : 'Index'}</td><td><code>${esc(index.columns.join(', '))}</code>${index.where ? ` <br><span class="field-tech">WHERE ${esc(normalizeSql(index.where))}</span>` : ''}</td><td>${indexPurpose(table, index)}</td></tr>`,
    )
    .join('')
  return `<table class="field-table compact-table"><thead><tr><th>Name</th><th>Kind</th><th>Columns</th><th>Purpose</th></tr></thead><tbody>${rows}</tbody></table>`
}

function usageNotes(table) {
  const prev = prevPages.get(table.name)
  const controlled = table.columns.filter((c) => c.checks.some((ch) => { const v = enumValues(ch, c.name); return v && !isBoolean(v) })).map((c) => c.name)
  const controlledItem = controlled.length
    ? `<li>Controlled values are enforced by CHECK constraints on: ${controlled.map((c) => code(c)).join(', ')}. Update the constraint (table rebuild in SQLite/D1) when adding a value.</li>`
    : null
  let items = []
  if (prev && prev.usage.length) {
    items = prev.usage.filter((item) => !item.startsWith('<li>Controlled values are enforced by CHECK constraints'))
    if (controlledItem) {
      const at = prev.usage.findIndex((item) => item.startsWith('<li>Controlled values are enforced'))
      items.splice(at === -1 ? items.length : at, 0, controlledItem)
    }
  } else {
    if (controlledItem) items.push(controlledItem)
    const json = table.columns.filter((c) => /_json$/.test(c.name)).map((c) => c.name)
    if (json.length) items.push(`<li>JSON text columns (${json.map((c) => code(c)).join(', ')}) are stored as TEXT; the API reads and writes them as JSON.</li>`)
  }
  for (const note of notes.tables?.[table.name]?.usage ?? []) if (!items.includes(`<li>${note}</li>`)) items.push(`<li>${note}</li>`)
  return items.length ? `\n    <div class="section-title">Common usage notes</div><ul class="technical-list">${items.join('')}</ul>` : ''
}

function sinceCallout(t) {
  const note = notes.tables?.[t]
  if (!prevSchema.tables.has(t)) {
    const added = note?.addedBy ? ` Added by ${note.addedBy}.` : ''
    return `<div class="callout callout-info callout-since"><strong>New since Schema ${PREV_VERSION}.</strong> This table was not part of the ${PREV_VERSION} documentation.${added}</div>`
  }
  const parts = []
  const added = addedColumns.get(t)
  if (added) {
    parts.push(
      `<strong>Columns added since Schema ${PREV_VERSION}:</strong> ${added
        .map((c) => {
          const by = notes.columnMigrations?.[`${t}.${c}`]
          return `${code(c)}${by ? ` (migration ${by})` : ''}`
        })
        .join(', ')}.`,
    )
  }
  if (note?.changed) parts.push(note.changed)
  return parts.length ? `<div class="callout callout-info callout-since">${parts.join(' ')}</div>` : ''
}

function tablePage(t, position) {
  const table = schema.tables.get(t)
  const domain = domainOf.get(t)
  const prev = prevPages.get(t)
  const note = notes.tables?.[t] ?? {}
  const description = tableDescription(t)
  const intro = [sinceCallout(t), note.intro ?? prev?.intro ?? ''].filter(Boolean).join('')
  const refBy = new Set(incoming.get(t).map((i) => i.from)).size
  const addedBy = note.addedBy ? `<br><strong>Added by:</strong> ${note.addedBy}` : ''
  const prevName = ordered[position - 1]
  const nextName = ordered[position + 1]
  const indexSql = table.indexes.length
    ? `<details class="sqlbox"><summary>Index SQL (${table.indexes.length})</summary><div class="raw-sql"><button class="copy-btn" type="button">Copy</button><pre><code>${table.indexes.map((i) => esc(i.sql) + ';').join('\n')}</code></pre></div></details>`
    : ''
  const extras = (note.extras ?? prev?.extras ?? []).map((e) => `\n    ${e}`).join('')
  const main = `    <div class="page-hero"><span class="table-tag">Table definition &middot; ${esc(domain.title)}</span><h1 class="page-title">${esc(t)}</h1><p class="page-description">${description}</p></div>
    <div class="meta-grid"><div class="meta-card"><strong>Domain:</strong> ${esc(domain.title)}<br><strong>Columns:</strong> ${table.columns.length} &middot; <strong>Indexes:</strong> ${table.indexes.length}<br><strong>Outgoing FKs:</strong> ${table.fks.length} &middot; <strong>Referenced by:</strong> ${refBy} tables</div><div class="meta-card"><strong>Source:</strong> live D1 (${DB_NAME}), read ${DATE}<br><strong>Canonical SQL:</strong> <a href="${SQL_FILE}">${SQL_FILE}</a><br><strong>Storage:</strong> Cloudflare D1 / SQLite${addedBy}</div></div>
    ${intro}
    <div class="section-title">Fields</div>
    <div class="filter-panel"><input type="search" placeholder="Filter fields (name or description)" data-filter="tr[data-search]" data-count="#fcount" aria-label="Filter fields"><span class="filter-count" id="fcount"></span></div>
    <table class="field-table fields-table"><colgroup><col class="c-name"><col class="c-type"><col class="c-cons"><col class="c-desc"></colgroup><thead><tr><th>Field</th><th>Type</th><th>Constraints</th><th>Human purpose / technical specification</th></tr></thead><tbody>${fieldRows(table)}</tbody></table>
    <div class="section-title">Relationship map</div>
    ${relationshipMap(table)}
    <div class="section-title">Relationships</div>${relationshipList(table)}
    ${note.inferred ?? prev?.inferred ?? ''}
    <div class="section-title">Constraints</div>${constraintList(table)}
    <div class="section-title">Indexes</div>${indexTable(table)}${usageNotes(table)}${extras}
    <div class="section-title">Raw SQL</div><div class="raw-sql"><button class="copy-btn" type="button">Copy</button><pre><code>${esc(table.sql)};</code></pre></div>${indexSql}
    <div class="pager"><span>${prevName ? `&larr; <a href="table_${prevName}.html">${prevName}</a>` : ''}</span><span><a href="schema_full.html">Full schema</a></span><span>${nextName ? `<a href="table_${nextName}.html">${nextName}</a> &rarr;` : ''}</span></div>`
  return page(
    `${t.toUpperCase()} Table Reference`,
    `<a href="index.html#${domain.id}">${esc(domain.title)}</a><span class="sep">/</span><span class="current">${esc(t)}</span>`,
    main,
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Index, sidebar, full schema, changes, review, SQL, Mermaid
// ---------------------------------------------------------------------------------------------------------------

const totals = (() => {
  let columns = 0
  let fks = 0
  let lists = 0
  for (const table of schema.tables.values()) {
    columns += table.columns.length
    fks += table.fks.length
    for (const c of table.columns) for (const ch of c.checks) { const v = enumValues(ch, c.name); if (v && !isBoolean(v)) lists++ }
  }
  return { tables: schema.tables.size, columns, fks, indexes: schema.indexCount, views: schema.views.length, triggers: schema.triggers.length, lists, domains: domains.length }
})()

const newBadge = (t) => (newTables.includes(t) ? ` <span class="badge badge-fk">new in ${VERSION}</span>` : '')

function indexPage() {
  const groups = domains
    .map((domain) => {
      const cards = domain.tables
        .map((t) => {
          const table = schema.tables.get(t)
          const desc = tableDescription(t)
          return `<a class="table-card" href="table_${t}.html" data-search="${esc(searchText(`${t} ${desc} ${domain.title}`))}"><div class="table-card-name">${esc(t)}${newBadge(t)}</div><div class="table-card-desc">${esc(firstSentence(searchTextKeepCase(desc)))}</div><div class="table-card-count">${table.columns.length} columns &middot; ${table.indexes.length} indexes</div></a>`
        })
        .join('')
      return `<section class="group-block" id="${domain.id}"><h2 class="group-title">${esc(domain.title)} <span class="filter-count">(${domain.tables.length})</span></h2><p class="group-desc">${domain.desc}</p><div class="card-grid">${cards}</div></section>`
    })
    .join('')
  const viewsAndTriggers = [
    ...schema.views.map((v) => `<li><strong>View</strong> <code>${esc(v.name)}</code> &mdash; see <a href="schema_full.html#views">Full schema</a>.</li>`),
    ...schema.triggers.map((tr) => `<li><strong>Trigger</strong> <code>${esc(tr.name)}</code> on <a href="table_${tr.tbl_name}.html">${esc(tr.tbl_name)}</a>.</li>`),
  ].join('')
  const stat = (n, label) => `<div class="stat"><b>${n}</b><span>${label}</span></div>`
  const main = `    <div class="page-hero"><span class="table-tag">Schema ${VERSION}</span><h1 class="page-title">KR Homebase Database Schema ${VERSION}</h1>
      <p class="page-description">${notes.indexDescription}</p></div>
    <div class="schema-summary-grid">${stat(totals.tables, 'tables')}${stat(totals.columns, 'columns')}${stat(totals.fks, 'foreign keys')}${stat(totals.indexes, 'indexes')}${stat(totals.views, 'views')}${stat(totals.triggers, totals.triggers === 1 ? 'trigger' : 'triggers')}${stat(totals.lists, 'CHECK-controlled value lists')}${stat(totals.domains, 'domains')}</div>
    <div class="section-title">Source files</div>
    <div class="reference-links">
      <a href="README.md">README</a><a href="${SQL_FILE}">Canonical SQL (${SQL_FILE})</a><a href="${MERMAID_FILE}">Mermaid source</a><a href="schema_full.html">Full schema &amp; relationships</a>
      <a href="schema_review.html">Findings &amp; recommendations</a><a href="${CHANGES_FILE}">Changes since ${PREV_VERSION}</a><a href="migrations/">Migrations</a><a href="_source/live_schema.json">Raw wrangler export</a>
    </div>
    <div class="section-title">Other databases (separate documentation spaces)</div>
    <div class="reference-links"><a href="../Schema_Public_Inquiry_v2.0/index.html">Public Inquiry 2.0 (quarantined public intake)</a><a href="../Schema_GPT_Usage_1.1/index.html">GPT Usage 1.1 (GPT gateway)</a></div>
    <div class="callout callout-info"><strong>${newTables.length} new tables and ${changedTables.length} changed tables since ${PREV_VERSION}.</strong> New tables are tagged <span class="badge badge-fk">new in ${VERSION}</span>. See <a href="${CHANGES_FILE}">Changes since ${PREV_VERSION}</a>.</div>
    <div class="section-title">Table catalog</div>
    <div class="filter-panel"><input type="search" id="tableFilter" placeholder="Search tables by name, purpose, or domain ( / )" data-filter=".table-card" data-count="#tcount" aria-label="Search tables"><span class="filter-count" id="tcount"></span></div>
    ${groups}
    <div class="section-title">Views and triggers</div>
    <ul class="technical-list">${viewsAndTriggers}</ul>`
  return page(`Schema ${VERSION} Index`, `<span class="current">Schema ${VERSION}</span>`, main)
}

function sidebar() {
  const links = [
    `<input id="sidebarSearch" class="sidebar-search" type="search" placeholder="Filter tables ( / )" aria-label="Filter tables">`,
    '<div class="sidebar-label">Overview</div>',
    `<a class="sidebar-link" href="index.html">Schema ${VERSION} index</a>`,
    '<a class="sidebar-link" href="schema_full.html">Full schema &amp; relationships</a>',
    '<a class="sidebar-link" href="schema_review.html">Findings &amp; recommendations</a>',
    `<a class="sidebar-link" href="${CHANGES_FILE}">Changes since ${PREV_VERSION}</a>`,
    `<a class="sidebar-link" href="${SQL_FILE}">Canonical SQL</a>`,
    `<a class="sidebar-link" href="${MERMAID_FILE}">Mermaid source</a>`,
    '<div class="sidebar-label">Tables by domain</div>',
    ...domains.map(
      (d) => `<details><summary>${esc(d.title)} <span class="n">${d.tables.length}</span></summary>${d.tables.map((t) => `<a class="sidebar-link table-link" href="table_${t}.html">${t}</a>`).join('')}</details>`,
    ),
  ].join('\n')
  return `var sidebar = document.getElementById("sidebar");\nif (sidebar) {\n  sidebar.innerHTML = ${JSON.stringify(links)};\n}\n`
}

function mermaidFor(domain) {
  const lines = ['erDiagram']
  for (const t of domain.tables) {
    const table = schema.tables.get(t)
    lines.push(`  ${t} {`)
    for (const c of table.columns) {
      const isFk = table.fks.some((f) => f.from.includes(c.name))
      if (c.pk || isFk) lines.push(`    ${(c.type || 'ANY').replace(/\s+/g, '_')} ${c.name}${c.pk ? ' PK' : ''}${isFk ? ' FK' : ''}`)
    }
    lines.push('  }')
  }
  for (const t of domain.tables) {
    for (const fk of schema.tables.get(t).fks) if (domain.tables.includes(fk.table)) lines.push(`  ${fk.table} ||--o{ ${t} : "${fk.from.join(', ')}"`)
  }
  return lines.join('\n')
}

function fullSchemaPage() {
  const crossCounts = new Map()
  const sections = domains
    .map((domain) => {
      const list = domain.tables.map((t) => `<li><a href="table_${t}.html">${t}</a> &mdash; ${esc(firstSentence(searchTextKeepCase(tableDescription(t))))}</li>`).join('')
      const rows = []
      for (const t of domain.tables) {
        for (const fk of schema.tables.get(t).fks) {
          const target = domainOf.get(fk.table)
          if (target === domain) {
            rows.push(`<tr><td><a href="table_${t}.html">${t}</a></td><td><code>${esc(fk.from.join(', '))}</code></td><td><a href="table_${fk.table}.html">${fk.table}</a></td><td><code>${esc(fk.to.join(', '))}</code></td><td>${fk.onDelete && fk.onDelete !== 'NO ACTION' ? esc(fk.onDelete) : ''}</td></tr>`)
          } else if (target) {
            const key = `${domain.title}\u0000${target.title}`
            crossCounts.set(key, (crossCounts.get(key) ?? 0) + 1)
          }
        }
      }
      const table = rows.length
        ? `<table class="data-table"><thead><tr><th>From table</th><th>Column(s)</th><th>References</th><th>Column(s)</th><th>On delete</th></tr></thead><tbody>${rows.join('')}</tbody></table>`
        : '<p class="group-desc">No foreign keys between tables of this domain.</p>'
      return `<section class="group-block" id="${domain.id}"><h2 class="group-title">${esc(domain.title)}</h2><p class="group-desc">${domain.desc}</p><ul class="technical-list">${list}</ul>${table}<details class="sqlbox"><summary>Mermaid ERD source for this domain</summary><div class="raw-sql"><button class="copy-btn" type="button">Copy</button><pre><code>${esc(mermaidFor(domain))}</code></pre></div></details></section>`
    })
    .join('')
  const cross = [...crossCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([key, n]) => {
      const [from, to] = key.split('\u0000')
      return `<tr><td>${esc(from)}</td><td>${esc(to)}</td><td>${n}</td></tr>`
    })
    .join('')
  const views = schema.views.map((v) => `<h3 style="margin-top:16px">View <code>${esc(v.name)}</code></h3><div class="raw-sql"><button class="copy-btn" type="button">Copy</button><pre><code>${esc(v.sql)}</code></pre></div>`).join('')
  const triggers = schema.triggers
    .map((tr) => `<h3 style="margin-top:16px">Trigger <code>${esc(tr.name)}</code> on <a href="table_${tr.tbl_name}.html">${esc(tr.tbl_name)}</a></h3><div class="raw-sql"><button class="copy-btn" type="button">Copy</button><pre><code>${esc(tr.sql)}</code></pre></div>`)
    .join('')
  const main = `    <div class="page-hero"><span class="table-tag">Schema map</span><h1 class="page-title">Full Schema &amp; Relationships</h1>
    <p class="page-description">All ${totals.tables} tables grouped by domain, with every declared foreign key. A single drawn ERD of this size is unreadable, so relationships are shown per domain as tables, as Mermaid source you can paste into any Mermaid renderer, and as a relationship map on each table page. No external scripts are used.</p></div>
    <div class="reference-links">${domains.map((d) => `<a href="#${d.id}">${esc(d.title)}</a>`).join('')}</div>
    <div class="section-title">Domains</div>${sections}
    <div class="section-title">Cross-domain foreign keys</div>
    <table class="data-table"><thead><tr><th>From domain</th><th>To domain</th><th>FKs</th></tr></thead><tbody>${cross}</tbody></table>
    <div class="section-title" id="views">Views</div>${views}
    <div class="section-title">Triggers</div>${triggers}`
  return page('Full Schema', '<span class="current">Full schema</span>', main)
}

function changesPage() {
  const newRows = newTables
    .map((t) => `<tr><td><a href="table_${t}.html">${t}</a></td><td>${esc(domainOf.get(t).title)}</td><td>${notes.tables?.[t]?.addedBy ?? ''}</td><td>${esc(firstSentence(searchTextKeepCase(tableDescription(t))))}</td></tr>`)
    .join('')
  const colRows = [...addedColumns.entries()]
    .map(([t, cols]) => `<tr><td><a href="table_${t}.html">${t}</a></td><td>${cols.map((c) => `${code(c)}${notes.columnMigrations?.[`${t}.${c}`] ? ` (${notes.columnMigrations[`${t}.${c}`]})` : ''}`).join(', ')}</td></tr>`)
    .join('')
  const otherChanged = changedTables.filter((t) => !addedColumns.has(t))
  const otherRows = otherChanged.map((t) => `<tr><td><a href="table_${t}.html">${t}</a></td><td>${notes.tables?.[t]?.changed ?? 'The stored DDL changed.'}</td></tr>`).join('')
  const indexRows = [...newIndexes.map((r) => ({ ...r, kind: 'New' })), ...changedIndexes.map((r) => ({ ...r, kind: 'Changed' }))]
    .sort((a, b) => a.tbl_name.localeCompare(b.tbl_name) || a.name.localeCompare(b.name))
    .map((r) => `<tr><td><a href="table_${r.tbl_name}.html">${r.tbl_name}</a></td><td><code>${esc(r.name)}</code></td><td>${r.kind}</td></tr>`)
    .join('')
  const migrationRows = (notes.migrations ?? []).map((m) => `<tr><td>${esc(m.id)}</td><td><a href="migrations/${esc(m.file)}">${esc(m.file)}</a></td><td>${m.summary}</td></tr>`).join('')
  const main = `    <div class="page-hero"><span class="table-tag">Change summary</span><h1 class="page-title">Changes since Schema ${PREV_VERSION}</h1>
    <p class="page-description">${notes.changesDescription}</p></div>
    <div class="section-title">New tables (${newTables.length})</div>
    <table class="data-table"><thead><tr><th>Table</th><th>Domain</th><th>Added by</th><th>Purpose</th></tr></thead><tbody>${newRows}</tbody></table>
    <div class="section-title">Columns added to existing tables (${addedColumns.size} tables)</div>
    <table class="data-table"><thead><tr><th>Table</th><th>New columns (migration)</th></tr></thead><tbody>${colRows}</tbody></table>
    <div class="section-title">Other table changes</div>
    ${otherRows ? `<table class="data-table"><thead><tr><th>Table</th><th>What changed</th></tr></thead><tbody>${otherRows}</tbody></table>` : '<p class="group-desc">None.</p>'}
    <div class="section-title">Tables and columns removed</div>
    <p class="group-desc">${droppedTables.length ? droppedTables.map((t) => code(t)).join(', ') : `None. Every Schema ${PREV_VERSION} table and column is still in the live database.`}</p>
    <div class="section-title">Indexes added or changed (${newIndexes.length + changedIndexes.length})</div>
    <table class="data-table"><thead><tr><th>Table</th><th>Index</th><th>Change</th></tr></thead><tbody>${indexRows}</tbody></table>
    <div class="section-title">Migrations applied since Schema ${PREV_VERSION} (${(notes.migrations ?? []).length})</div>
    <table class="data-table"><thead><tr><th>Id</th><th>File</th><th>What it did</th></tr></thead><tbody>${migrationRows}</tbody></table>
    <div class="section-title">Notes</div>
    <ul class="technical-list">${(notes.changesNotes ?? []).map((n) => `<li>${n}</li>`).join('')}</ul>`
  return page(`Changes since ${PREV_VERSION}`, `<span class="current">Changes since ${PREV_VERSION}</span>`, main)
}

function reviewPage() {
  const real = []
  const deletes = {}
  const timestamps = { datetime: 0, strftime: 0 }
  const noCreated = []
  const sensitive = []
  for (const t of ordered) {
    const table = schema.tables.get(t)
    for (const c of table.columns) {
      if (c.type.toUpperCase() === 'REAL') real.push(`${t}.${c.name}`)
      if (/^(created_at|updated_at)$/.test(c.name) && c.dflt) {
        if (/datetime\('now'\)/i.test(c.dflt)) timestamps.datetime++
        else if (/strftime/i.test(c.dflt)) timestamps.strftime++
      }
      if (/(ssn|password|secret|token|routing|account_number|tax_identifier|\bein\b|^ein$|api_key|ip_hash)/i.test(c.name) && !/(_at|_id|_count|_kind|_type|_mode|_by)$/.test(c.name)) sensitive.push([t, c.name])
    }
    for (const fk of table.fks) deletes[fk.onDelete || 'NO ACTION'] = (deletes[fk.onDelete || 'NO ACTION'] ?? 0) + 1
    if (!table.columns.some((c) => c.name === 'created_at')) noCreated.push(t)
  }
  const deleteText = Object.entries(deletes).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k === 'NO ACTION' ? 'none declared' : k}`).join(', ')
  const main = `    <div class="page-hero"><span class="table-tag">Review</span><h1 class="page-title">Review Findings &amp; Recommendations</h1>
    <p class="page-description">Observations from rebuilding the documentation from the live schema of ${DB_NAME} on ${DATE}. Each item is a fact read from the database plus a suggested follow-up. Nothing here has been changed in the database.</p></div>
    <div class="section-title">1. Items that need a decision</div>
    <ul class="technical-list">${(notes.reviewDecisions ?? []).map((n) => `<li>${n}</li>`).join('')}</ul>
    <div class="section-title">2. Data-model observations</div>
    <ul class="technical-list">
      <li><strong>Money is stored as REAL.</strong> ${real.length} REAL columns exist, most of them amounts, rates, and balances. Floating point can drift in sums. Recommendation: for new money columns use integer cents; for existing ones, round at the API boundary and avoid comparing sums with equality.</li>
      <li><strong>Foreign-key delete behavior is mixed.</strong> Declared foreign keys use: ${deleteText}. A foreign key with no ON DELETE action means NO ACTION: deleting a referenced row fails while children exist.</li>
      <li><strong>Timestamp defaults are mixed.</strong> created_at/updated_at defaults: ${timestamps.datetime} datetime('now'), ${timestamps.strftime} strftime ISO-8601. Many newer tables have no default and are written by the API as ISO-8601 (with a T and Z). Sorting works within one style but mixing them in one query can surprise.</li>
      <li><strong>Columns appended after constraints.</strong> Tables changed with ALTER TABLE ADD COLUMN (for example <code>workspace_tool</code>, <code>task</code>, <code>invoice</code>) show the later columns at the end of the stored DDL. Recreating the database from <code>${SQL_FILE}</code> is still correct; the column order simply reflects history.</li>
      <li><strong>Tables without created_at:</strong> ${noCreated.map((t) => code(t)).join(', ')}.</li>
      ${(notes.reviewObservations ?? []).map((n) => `<li>${n}</li>`).join('\n      ')}
    </ul>
    <div class="section-title">3. Sensitive columns inventory</div>
    <p class="group-desc">Columns whose names suggest credentials, secrets, tokens, or personal/financial identifiers. Keep these out of logs, API responses, and AI prompts.</p>
    <table class="data-table"><thead><tr><th>Table</th><th>Column</th></tr></thead><tbody>${sensitive.map(([t, c]) => `<tr><td><a href="table_${t}.html">${t}</a></td><td><code>${esc(c)}</code></td></tr>`).join('')}</tbody></table>
    <div class="section-title">4. Documentation changes in ${VERSION}</div>
    <ul class="technical-list">${(notes.reviewDocChanges ?? []).map((n) => `<li>${n}</li>`).join('')}</ul>`
  return page('Findings', '<span class="current">Findings</span>', main)
}

/** Tables created before the tables they reference (a loop of foreign keys), as 'table -> referenced'. */
const forwardReferences = []

/** Tables in foreign-key dependency order (a table after every table it references), then by name. */
function dependencyOrder() {
  const names = [...schema.tables.keys()].sort()
  const done = new Set()
  const result = []
  while (result.length < names.length) {
    const ready = names.filter((t) => !done.has(t) && schema.tables.get(t).fks.every((fk) => fk.table === t || done.has(fk.table) || !schema.tables.has(fk.table)))
    if (!ready.length) {
      // A loop of foreign keys: take the table that waits for the fewest others (SQLite accepts a reference to a
      // table created later; the loop is named in the file's header).
      const waiting = names.filter((t) => !done.has(t)).map((t) => [t, schema.tables.get(t).fks.filter((fk) => fk.table !== t && !done.has(fk.table) && schema.tables.has(fk.table)).map((fk) => fk.table)])
      // Prefer a table in a direct loop (it waits for a table that waits for it).
      const inLoop = (entry) => entry[1].some((dep) => (waiting.find((w) => w[0] === dep)?.[1] ?? []).includes(entry[0]))
      waiting.sort((a, b) => Number(inLoop(b)) - Number(inLoop(a)) || a[1].length - b[1].length || a[0].localeCompare(b[0]))
      forwardReferences.push(`${waiting[0][0]} -> ${[...new Set(waiting[0][1])].join(', ')}`)
      ready.push(waiting[0][0])
    }
    for (const t of ready) {
      done.add(t)
      result.push(t)
    }
  }
  return result
}

function sqlFile() {
  const order = dependencyOrder()
  const parts = [
    `-- KR Homebase Schema ${VERSION} - canonical DDL`,
    `-- Source: live D1 database "${DB_NAME}", read with wrangler (sqlite_schema) on ${DATE}.`,
    '-- Statements are the stored DDL exactly as D1 reports them: tables (in foreign-key dependency order),',
    '-- then indexes, views, and triggers. Nothing has been reformatted or renamed.',
    `-- ${totals.tables} tables, ${totals.indexes} indexes, ${totals.views} views, ${totals.triggers} triggers.`,
    '-- Every statement starts on a line of its own after a "-- <kind>: <name>" comment line, so a test can take',
    '-- statements out by name (apps/api/test/fakes.ts).',
    ...(forwardReferences.length ? ['-- Loops of foreign keys: these tables are created before a table they reference (SQLite allows it):', ...forwardReferences.map((f) => `--   ${f}`)] : []),
    '',
  ]
  for (const t of order) {
    parts.push('-- ----------------------------------------------------------------------', `-- table: ${t} (${domainOf.get(t).title})`, `${schema.tables.get(t).sql};`, '')
  }
  parts.push('-- ----------------------------------------------------------------------', '-- indexes')
  for (const r of liveRows.filter((r) => r.type === 'index' && r.sql).sort((a, b) => a.tbl_name.localeCompare(b.tbl_name) || a.name.localeCompare(b.name))) {
    parts.push(`-- index: ${r.name} (table ${r.tbl_name})`, `${r.sql};`)
  }
  parts.push('', '-- ----------------------------------------------------------------------', '-- views')
  for (const v of schema.views) parts.push(`-- view: ${v.name}`, `${v.sql};`, '')
  parts.push('-- ----------------------------------------------------------------------', '-- triggers')
  for (const tr of schema.triggers) parts.push(`-- trigger: ${tr.name} (table ${tr.tbl_name})`, `${tr.sql};`, '')
  return parts.join('\n')
}

function mermaidFile() {
  return [`# Schema ${VERSION} Mermaid ERD source`, '', 'One diagram per domain. Paste a block into any Mermaid renderer.', '', ...domains.flatMap((d) => [`## ${d.title}`, '', '```mermaid', mermaidFor(d), '```', ''])].join('\n')
}

// ---------------------------------------------------------------------------------------------------------------
// Write
// ---------------------------------------------------------------------------------------------------------------

/** Paths in the carried-over text that name the previous folder now name this one; then each table's own replacements. */
function finishPage(t, html) {
  let out = html
    .split(`docs/Schema_${PREV_VERSION}/`).join(`docs/Schema_${VERSION}/`)
    .split(`schema_d1_v${PV_}`).join(`schema_d1_v${V_}`)
  for (const [from, to] of notes.tables?.[t]?.replace ?? []) {
    if (!out.includes(from)) {
      if (out.includes(to)) continue // already replaced (a refresh in place)
      throw new Error(`Replacement for ${t} not found: ${from}`)
    }
    out = out.split(from).join(to)
  }
  return out
}

ordered.forEach((t, i) => writeFileSync(join(OUT, `table_${t}.html`), finishPage(t, tablePage(t, i))))
writeFileSync(join(OUT, 'index.html'), indexPage())
writeFileSync(join(OUT, 'sidebar.js'), sidebar())
writeFileSync(join(OUT, 'schema_full.html'), fullSchemaPage())
writeFileSync(join(OUT, CHANGES_FILE), changesPage())
writeFileSync(join(OUT, 'schema_review.html'), reviewPage())
writeFileSync(join(OUT, SQL_FILE), sqlFile())
writeFileSync(join(OUT, MERMAID_FILE), mermaidFile())
if (join(PREV, 'style.css') !== join(OUT, 'style.css')) copyFileSync(join(PREV, 'style.css'), join(OUT, 'style.css'))
writeFileSync(join(OUT, 'docs.js'), readFileSync(join(PREV, 'docs.js'), 'utf8').replace(/Schema [\d.]+ - shared/, `Schema ${VERSION} - shared`))

// The SQL must build an empty database with the same objects as the export.
const check = new DatabaseSync(':memory:')
check.exec(readFileSync(join(OUT, SQL_FILE), 'utf8'))
const counts = check.prepare("SELECT type, count(*) AS n FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND sql IS NOT NULL GROUP BY type").all()
console.log('SQL check:', JSON.stringify(counts), 'expected', JSON.stringify({ table: totals.tables, index: totals.indexes, view: totals.views, trigger: totals.triggers }))
const fkProblems = check.prepare('PRAGMA foreign_key_check').all()
if (fkProblems.length) console.log('foreign_key_check:', fkProblems)
console.log(`Wrote ${ordered.length} table pages; ${newTables.length} new tables, ${addedColumns.size} tables with new columns, ${changedTables.length} changed tables.`)
console.log('Totals:', JSON.stringify(totals))
if (missingText.length) console.log(`Missing text (${missingText.length}):\n  ${missingText.join('\n  ')}`)
const stale = readdirSync(OUT).filter((f) => /^table_.*\.html$/.test(f) && !schema.tables.has(f.slice(6, -5)))
if (stale.length) console.log('Pages for tables that no longer exist:', stale.join(', '))
