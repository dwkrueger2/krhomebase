// file: apps/ai-connector/src/calls.ts
/**
 * The three things an AI may do through the connector, shared by MCP (`mcp.ts`) and the ChatGPT Actions
 * (`actions.ts`), so both offer the same calls with the same words (plan `docs/24_AI_Connector_Plan.md`):
 *
 * | Call | API route | What it does |
 * |---|---|---|
 * | `whoami` | `GET /v1/ai/connector` | Whose key it is, its label, limits and the skill's version |
 * | `find_client` | `GET /v1/ai/clients?q=` | Up to eight clients matching a name or number, with their open matters |
 * | `log_workstream_entry` | `POST /v1/ai/workstream-entries` | Adds an Email, Phone call or Note entry for the key's owner |
 *
 * The input shapes are the contracts' (`AiClientSearchQuery`, `AiEntryBody`), turned into JSON Schema once.
 */

import { AiClientSearchQuery, AiEntryBody } from '@krhomebase/contracts'
import { z } from 'zod'
import { callApi, type ApiAnswer, type Caller, type ConnectorEnv } from './forward.ts'

export type CallName = 'whoami' | 'find_client' | 'log_workstream_entry'

/** One call: its name, words for the AI, and the JSON Schema of its input. */
export interface CallDefinition {
  name: CallName
  title: string
  description: string
  inputSchema: Record<string, unknown>
  /** Whether it changes anything (MCP's `readOnlyHint`). */
  readOnly: boolean
}

/** A contract as JSON Schema, without the `$schema` line (MCP and OpenAPI give their own). */
function schemaOf(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(schema, { io: 'input' }) as Record<string, unknown>
  return rest
}

/** The calls, in the order they are listed. */
export const CALLS: readonly CallDefinition[] = [
  {
    name: 'find_client',
    title: 'Find a client',
    description: 'Finds KR Homebase clients by name (or part of one) or client number, best first, each with its open matters. Use it before log_workstream_entry. More than one match: ask the person which. None: add nothing.',
    inputSchema: schemaOf(AiClientSearchQuery),
    readOnly: true,
  },
  {
    name: 'log_workstream_entry',
    title: 'Add a WorkStream entry',
    description: 'Adds an Emails, PhoneCalls or Notes entry to a client\'s KR Homebase WorkStream for the person whose key this is, shown with their key\'s label. Send a new requestKey for each entry and the same one when retrying. Web addresses go in links (https only, no short links), not in the note. Answers the entry\'s WSID and openUrl, the address that opens it: give both to the person.',
    inputSchema: schemaOf(AiEntryBody),
    readOnly: false,
  },
  {
    name: 'whoami',
    title: 'Who is this key for',
    description: 'Says whose KR Homebase AI key this is, its label, when it ends, its limits and the skill version. Changes nothing.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    readOnly: true,
  },
]

/**
 * Runs one call against the API.
 *
 * @param env - The `API` binding.
 * @param caller - The key, address and request id.
 * @param name - Which call.
 * @param input - The AI's arguments (checked by the API, not here).
 * @returns The API's answer.
 */
export function runCall(env: ConnectorEnv, caller: Caller, name: CallName, input: Record<string, unknown>): Promise<ApiAnswer> {
  if (name === 'whoami') return callApi(env, caller, 'GET', '/v1/ai/connector')
  if (name === 'find_client') {
    const q = typeof input.q === 'string' ? input.q : typeof input.query === 'string' ? input.query : ''
    return callApi(env, caller, 'GET', `/v1/ai/clients?q=${encodeURIComponent(q)}`)
  }
  return callApi(env, caller, 'POST', '/v1/ai/workstream-entries', input)
}

/** Whether a name is one of the calls. */
export function isCallName(name: unknown): name is CallName {
  return CALLS.some((call) => call.name === name)
}
