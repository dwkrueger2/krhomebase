// file: src/tool.ts
/**
 * What this tool is, for KR Homebase and for its own code. The sandbox copy and the live copy are two registrations:
 * each trusts only its own KR Homebase address, so a page built for one can never talk to the other.
 */
import { defineTool, type ToolManifest } from '@krhomebase/tool-sdk/manifest'
import packageJson from '../package.json' with { type: 'json' }

export type ToolMode = 'sandbox' | 'live'

/** The KR Homebase addresses each copy trusts. `localhost:8794` is the tool sandbox run on this computer. */
export const HOST_ORIGINS: Record<ToolMode, string[]> = {
  sandbox: ['https://krhomebase-sandbox-api.dankrueger.workers.dev', 'http://localhost:8794'],
  live: ['https://krhomebase.com'],
}

/** The description of one copy (`defineTool` checks it). */
export function toolFor(mode: ToolMode): Readonly<ToolManifest> {
  return defineTool({
    name: mode === 'live' ? 'bulk-billing-entry' : 'bulk-billing-entry-sandbox',
    label: mode === 'live' ? 'Bulk Billing Entry' : 'Bulk Billing (Sandbox)',
    description: 'Checks a JSON file of Time & Fees entries and saves them to one client.',
    icon: 'billing',
    version: `${packageJson.version}`,
    entryUrl: mode === 'live' ? 'https://krhomebase-bulk-billing.dankrueger.workers.dev/' : 'https://krhomebase-bulk-billing-sandbox.dankrueger.workers.dev/',
    hostOrigins: HOST_ORIGINS[mode],
    // matters:read finds the client by number; billing:read gives its matters, staff and rates; billing:write saves.
    scopes: ['matters:read', 'billing:read', 'billing:write'],
    roles: ['super_admin', 'attorney', 'paralegal', 'staff', 'billing'],
    developersOnly: mode === 'sandbox',
    sandboxOnly: mode === 'sandbox',
    serverAccess: false,
  })
}
