// file: apps/api/scripts/toolCallTables.ts
/**
 * Finds the database tables each API call open to outside tools uses (reads or writes), from the source code itself
 * (API patch 96, stage 1 of the tool compatibility plan; the requester, Dec 3, 2026). Nobody keeps the list by hand,
 * so it cannot go stale: `write-tool-calls.ts` writes it into `openapi/tool-calls.json` and `test/toolCalls.test.ts`
 * fails when the two differ.
 *
 * How: for every route, start at the place where the route is registered (`app.openapi(route, handler)` or an area's
 * own `handle(app, route, ..., handler)`), and follow every function, constant and database method used from there,
 * with TypeScript's own knowledge of which declaration a name means. Only `queries.ts` files talk to the database
 * (`test/databaseAccess.test.ts`), so a table counts when it is named in text reached there:
 *
 *  - after FROM, JOIN, INTO or UPDATE;
 *  - as a text that is exactly a table's name (a table chosen at run time, `METHOD_TABLE[kind]`).
 *
 * It errs on the side of naming too many tables: a table reached only on some paths counts. A database method is
 * entered only when it is used, not when its factory (`createLeadQueries`) is.
 *
 * What it does not see: tables reached through another Worker (the crud, public inquiry and GPT Workers).
 *
 * Reads source files only. Development tooling: nothing here is bundled into the Worker.
 */

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { routeRegistry } from '../src/platform/defineRoute.ts'

const here = dirname(fileURLToPath(import.meta.url))
const apiRoot = join(here, '..')
const apiSource = join(apiRoot, 'src').replaceAll('\\', '/')
const schemaFolder = join(apiRoot, '..', '..', 'docs', 'Schema_9.0')

/** Every table name of the firm database: the schema file, and the tables migrations added. */
export function schemaTables(): Set<string> {
  const migrations = join(schemaFolder, 'migrations')
  const files = [join(schemaFolder, 'schema_d1_v9_0.sql'), ...readdirSync(migrations).filter((name) => name.endsWith('.sql')).map((name) => join(migrations, name))]
  return new Set(files.flatMap((file) => [...readFileSync(file, 'utf8').replace(/--.*$/gm, '').matchAll(/CREATE TABLE (?:IF NOT EXISTS )?["`]?(\w+)/gi)].map((match) => match[1]!)))
}

/** Adds the tables one piece of database text names. */
export function addTablesOf(text: string, tables: ReadonlySet<string>, found: Set<string>): void {
  if (tables.has(text.trim())) found.add(text.trim())
  for (const match of text.matchAll(/\b(?:FROM|JOIN|INTO|UPDATE)\s+["`]?(\w+)/gi)) if (tables.has(match[1]!)) found.add(match[1]!)
}

/** The key a call is known by: `POST /v1/leads`. */
export const callKey = (method: string, path: string) => `${method.toUpperCase()} ${path}`

/**
 * Works out the tables of every call open to outside tools.
 *
 * @returns The tables by call key, and the tables every tool call uses before its own handler runs (sign-in, the tool's
 *   registration, permissions, the write gate).
 * @throws Error when a route's registration cannot be found, so no call is silently left without tables.
 */
export function toolCallTables(): { calls: Map<string, string[]>; everyCall: string[] } {
  const config = ts.readConfigFile(join(apiRoot, 'tsconfig.json'), ts.sys.readFile)
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, apiRoot)
  const program = ts.createProgram(
    parsed.fileNames.filter((name) => !/\.test\.ts$/.test(name)),
    { ...parsed.options, noEmit: true },
  )
  const checker = program.getTypeChecker()
  const tables = schemaTables()
  const isOurs = (node: ts.Node) => node.getSourceFile().fileName.startsWith(apiSource)
  const isQueries = (node: ts.Node) => isOurs(node) && node.getSourceFile().fileName.endsWith('/queries.ts')
  const sources = program.getSourceFiles().filter((file) => file.fileName.startsWith(apiSource) && !/\.test\.ts$/.test(file.fileName))

  /** A function kept as a member of an object in a queries.ts file: a database method. */
  const isDatabaseMethod = (node: ts.Node) =>
    isQueries(node) &&
    node.parent && ts.isObjectLiteralExpression(node.parent) &&
    (ts.isMethodDeclaration(node) || (ts.isPropertyAssignment(node) && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))))

  // Database methods by the interface they are written for (`LeadQueries`) and their name, so a call through the
  // interface finds its code.
  const methodsOf = new Map<ts.Symbol, Map<string, ts.Node[]>>()
  for (const file of sources.filter((entry) => entry.fileName.endsWith('/queries.ts'))) {
    const visit = (node: ts.Node): void => {
      if (isDatabaseMethod(node)) {
        const contextual = checker.getContextualType(node.parent as ts.ObjectLiteralExpression)
        const name = (node as ts.MethodDeclaration | ts.PropertyAssignment).name.getText()
        for (const type of contextual?.isUnion() ? contextual.types : contextual ? [contextual] : []) {
          const symbol = type.aliasSymbol ?? type.symbol
          if (!symbol) continue
          const byName = methodsOf.get(symbol) ?? new Map<string, ts.Node[]>()
          byName.set(name, [...(byName.get(name) ?? []), node])
          methodsOf.set(symbol, byName)
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(file)
  }

  /** Every declaration a name leads to, with imports followed and interface members turned into their code. */
  function declarationsOf(name: ts.Node): ts.Node[] {
    let symbol = checker.getSymbolAtLocation(name)
    if (!symbol) return []
    if (ts.isShorthandPropertyAssignment(name.parent)) symbol = checker.getShorthandAssignmentValueSymbol(name.parent) ?? symbol
    if (symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol)
    const found: ts.Node[] = []
    for (const declaration of symbol.declarations ?? []) {
      if (!isOurs(declaration)) continue
      if (ts.isMethodSignature(declaration) || ts.isPropertySignature(declaration)) {
        const owner = checker.getSymbolAtLocation((declaration.parent as ts.InterfaceDeclaration).name ?? declaration.parent)
        const methods = [...methodsOf].filter(([symbolOf]) => symbolOf === owner || symbolOf.declarations?.some((entry) => entry === declaration.parent || entry === declaration.parent.parent))
        for (const [, byName] of methods) found.push(...(byName.get(declaration.name.getText()) ?? []))
      } else if (ts.isFunctionDeclaration(declaration) || ts.isVariableDeclaration(declaration) || ts.isMethodDeclaration(declaration) || ts.isPropertyAssignment(declaration) || ts.isClassDeclaration(declaration)) {
        found.push(declaration)
      } else if (ts.isPropertyDeclaration(declaration)) {
        found.push(declaration)
      }
    }
    return found
  }

  /** Follows everything used from the starting nodes. */
  function trace(starts: readonly ts.Node[]): string[] {
    const found = new Set<string>()
    const seen = new Set<ts.Node>()
    const waiting = [...starts]
    const visit = (node: ts.Node, root: ts.Node): void => {
      // A database method is entered only when it is used by name.
      if (node !== root && isDatabaseMethod(node)) return
      // Route declarations hold contracts and words, never database work.
      if (ts.isCallExpression(node) && node.expression.getText() === 'defineRoute') return
      if (ts.isTypeNode(node)) return
      if (isQueries(node) && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) addTablesOf(node.text, tables, found)
      if (isQueries(node) && ts.isTemplateExpression(node)) {
        addTablesOf([node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join(' ?? '), tables, found)
      }
      if (ts.isIdentifier(node)) for (const declaration of declarationsOf(node)) if (!seen.has(declaration)) waiting.push(declaration)
      ts.forEachChild(node, (child) => visit(child, root))
    }
    while (waiting.length) {
      const node = waiting.pop()!
      if (seen.has(node)) continue
      seen.add(node)
      visit(node, node)
    }
    return [...found].sort()
  }

  // Where each route variable is declared, by call key.
  const openCalls = routeRegistry.filter((route) => route.meta.toolAccess).map((route) => callKey(route.config.method, route.config.path))
  const open = new Set(openCalls)
  const routeVariables = new Map<ts.Symbol, string>()
  /** The fixed text of an expression: written there, or a constant's (`const INVOICE_PATH = '/v1/...'`). */
  const literalText = (node: ts.Expression): string | null => {
    const type = checker.getTypeAtLocation(node)
    return ts.isStringLiteralLike(node) ? node.text : type.isStringLiteral() ? type.value : null
  }
  const textOf = (object: ts.ObjectLiteralExpression, key: string) => {
    const property = object.properties.find((entry) => ts.isPropertyAssignment(entry) && entry.name.getText() === key) as ts.PropertyAssignment | undefined
    return property ? literalText(property.initializer) : null
  }
  const allKeys = routeRegistry.map((route) => callKey(route.config.method, route.config.path))
  for (const file of sources) {
    const visit = (node: ts.Node): void => {
      if (ts.isVariableDeclaration(node) && node.initializer && ts.isCallExpression(node.initializer) && node.parent.parent.parent === file) {
        let path: string | null = null
        let method: string | null = null
        for (const argument of node.initializer.arguments) {
          if (ts.isObjectLiteralExpression(argument)) {
            path = textOf(argument, 'path') ?? path
            method = textOf(argument, 'method') ?? method
          } else {
            const text = literalText(argument)
            if (text?.startsWith('/v1/')) path = text
            else if (text && /^(get|post|put|patch|delete)$/.test(text)) method = text
          }
        }
        if (path) {
          // A helper (`infoRoute('/v1/...')`, `writeRoute({ path })`) may state the method inside itself.
          if (!method) {
            const helper = declarationsOf(node.initializer.expression)[0]
            method = /method: '(get|post|put|patch|delete)'/.exec(helper?.getText() ?? '')?.[1] ?? null
          }
          const keys = method ? [callKey(method, path)] : allKeys.filter((key) => key.endsWith(` ${path}`))
          if (keys.length !== 1) throw new Error(`toolCallTables: cannot tell which call ${node.name.getText()} (${path}) is.`)
          const symbol = checker.getSymbolAtLocation(node.name)
          if (symbol && open.has(keys[0]!)) routeVariables.set(symbol, keys[0]!)
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(file)
  }

  // Where each route is registered: the call that takes the route variable as an argument.
  const starts = new Map<string, ts.Node[]>()
  for (const file of sources) {
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node)) {
        for (const argument of node.arguments) {
          const symbol = ts.isIdentifier(argument) ? checker.getSymbolAtLocation(argument) : undefined
          const real = symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol
          const key = real ? routeVariables.get(real) : undefined
          if (!key) continue
          const found = [node.expression, ...node.arguments.filter((entry) => entry !== argument)]
          starts.set(key, [...(starts.get(key) ?? []), ...found])
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(file)
  }
  const missing = openCalls.filter((key) => !starts.has(key))
  if (missing.length) throw new Error(`toolCallTables: no registration found for ${missing.join(', ')}.`)

  // What runs before every call: the middleware app.ts puts on '*'.
  const before: ts.Node[] = []
  const appFile = sources.find((file) => file.fileName.endsWith('/src/app.ts'))!
  const findUse = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && node.expression.getText() === 'app.use') before.push(...node.arguments)
    ts.forEachChild(node, findUse)
  }
  findUse(appFile)

  return { calls: new Map([...starts].map(([key, nodes]) => [key, trace(nodes)])), everyCall: trace(before) }
}
