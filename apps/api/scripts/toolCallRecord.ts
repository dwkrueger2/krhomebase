// file: apps/api/scripts/toolCallRecord.ts
/**
 * Reads the record of the calls open to tools as the code is now, and the committed one (API patch 96). Shared by
 * `write-tool-calls.ts` and `test/toolCalls.test.ts`.
 */

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp, openApiInfo } from '../src/app.ts'
import { routeRegistry } from '../src/platform/defineRoute.ts'
import { TOOL_CALL_CHANGES } from '../src/platform/toolCallChanges.ts'
import { buildToolCalls, type ToolCalls } from './toolCallShapes.ts'
import { callKey, toolCallTables } from './toolCallTables.ts'

export const TOOL_CALLS_FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'openapi', 'tool-calls.json')

/** The record of the code as it is. Takes a few seconds: it reads the whole API's source. */
export function currentToolCalls(): ToolCalls {
  const openapi = createApp().getOpenAPI31Document(openApiInfo)
  const numbers = new Map(routeRegistry.flatMap((route) => (route.meta.toolAccess ? [[callKey(route.config.method, route.config.path), route.meta.callNumber!] as const] : [])))
  return buildToolCalls(openapi, numbers, toolCallTables(), TOOL_CALL_CHANGES)
}

/** The committed record, or null before the first one. */
export function committedToolCalls(): ToolCalls | null {
  return existsSync(TOOL_CALLS_FILE) ? (JSON.parse(readFileSync(TOOL_CALLS_FILE, 'utf8')) as ToolCalls) : null
}
