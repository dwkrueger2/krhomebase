// file: scripts/print-registration.ts
// Prints what the super admin types in, for both copies of the tool: pnpm run registration
import { registrationSheet } from '@krhomebase/tool-sdk/manifest'
import { toolFor } from '../src/tool.ts'

for (const mode of ['sandbox', 'live'] as const) console.log(`--- ${mode} ---\n${registrationSheet(toolFor(mode))}\n`)
