// file: src/tool.ts
/**
 * What this tool is, for KR Homebase and for its own code. The sandbox copy and the live copy are two registrations:
 * each trusts only its own KR Homebase address, so a page built for one can never talk to the other.
 */
import { defineTool, type ToolCallList, type ToolManifest } from '@krhomebase/tool-sdk/manifest'
import packageJson from '../package.json' with { type: 'json' }

export type ToolMode = 'sandbox' | 'live'

/** The KR Homebase addresses each copy trusts. `localhost:8794` is the tool sandbox run on this computer. */
export const HOST_ORIGINS: Record<ToolMode, string[]> = {
  sandbox: ['https://krhomebase-sandbox-api.dankrueger.workers.dev', 'http://localhost:8794'],
  live: ['https://krhomebase.com'],
}

/**
 * Every KR Homebase call in App.tsx, lib/homebase.ts and lib/run.ts, with the number it was built for (kit guide, section
 * 5.4). The kit refuses any other call before it is sent.
 */
export const CALLS = {
  'GET /v1/tools/context': 1,
  'GET /v1/clients': 1,
  // Call 2 (kit 1.4.1, Dec 23, 2026): covered work and costs are in the record. The tool only finds matters, staff,
  // rates, fees by BCID and entries already saved in it; it never totals hours or values, so nothing else changed.
  'GET /v1/billing/clients/{clientId}': 2,
  'GET /v1/billing/time-entry-batches': 1,
  'GET /v1/billing/time-entry-batches/{batchId}': 1,
  'POST /v1/billing/clients/{clientId}/time-entries': 1,
  'DELETE /v1/billing/clients/{clientId}/time-entries/{entryId}': 1,
} as const satisfies ToolCallList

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
    calls: CALLS,
  })
}
