// file: apps/api/scripts/write-tool-calls.ts
/**
 * Rewrites `openapi/tool-calls.json`, the record of the API calls open to outside tools (`pnpm tool-calls`; API patch
 * 96), and the tool kit's copy of the call numbers (`kitCalls.ts`, API patch 97). Run it after `pnpm openapi`. It refuses, and changes nothing, while a change that could break a tool is not
 * settled (`toolCallShapes.ts`). Reads source files and writes those files.
 */

import { writeFileSync } from 'node:fs'
import { KIT_CALLS_FILE, KIT_CALLS_MODULE, kitCallsModule, kitCallsText, kitVersion } from './kitCalls.ts'
import { TOOL_CALLS_FILE, committedToolCalls, currentToolCalls } from './toolCallRecord.ts'
import { toolCallsText, unsettledChanges } from './toolCallShapes.ts'

const before = committedToolCalls()
const after = currentToolCalls()
const problems = before ? unsettledChanges(before, after) : []
if (problems.length) {
  console.error(`[TOOL_CALLS:20] Not written. ${problems.length} change(s) to settle:\n${problems.map((problem) => `  - ${problem}`).join('\n')}`)
  process.exit(1)
}
writeFileSync(TOOL_CALLS_FILE, toolCallsText(after), 'utf8')
writeFileSync(KIT_CALLS_FILE, kitCallsText(after, kitVersion()), 'utf8')
writeFileSync(KIT_CALLS_MODULE, kitCallsModule(after), 'utf8')
console.log(`Wrote ${Object.keys(after.calls).length} calls into ${TOOL_CALLS_FILE}`)
