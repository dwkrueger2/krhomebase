// file: apps/ai-connector/src/actions.ts
/**
 * The ChatGPT side of the connector (repository patch 159; plan `docs/24_AI_Connector_Plan.md`): a custom GPT imports
 * `GET /openapi.json` as its Actions, with API key authentication of the Bearer kind and the person's AI key.
 *
 * | Path | Call (`calls.ts`) |
 * |---|---|
 * | `GET /actions/whoami` | `whoami` |
 * | `GET /actions/clients?q=` | `find_client` |
 * | `POST /actions/workstream-entries` | `log_workstream_entry` |
 *
 * Each answers the API's status and envelope as they are. The OpenAPI file is built from the same contracts, so it
 * never drifts from what the API checks.
 */

import { AI_CONNECTOR_SKILL_VERSION, AiClientSearchData, AiConnectorWhoData, AiEntryBody, AiEntryData, successEnvelope } from '@krhomebase/contracts'
import { z } from 'zod'
import { CALLS, runCall, type CallName } from './calls.ts'
import { json, refuse, type Caller, type ConnectorEnv } from './forward.ts'

/** Action paths and the call each runs. */
const ACTION_PATHS: Record<string, { method: 'GET' | 'POST'; call: CallName }> = {
  '/actions/whoami': { method: 'GET', call: 'whoami' },
  '/actions/clients': { method: 'GET', call: 'find_client' },
  '/actions/workstream-entries': { method: 'POST', call: 'log_workstream_entry' },
}

/** Whether a path is one of the Actions. */
export function isActionPath(path: string): boolean {
  return path in ACTION_PATHS
}

const schema = (value: z.ZodType) => {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(value, { io: 'output' }) as Record<string, unknown>
  return rest
}
const inputSchema = (value: z.ZodType) => {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(value, { io: 'input' }) as Record<string, unknown>
  return rest
}
const describe = (name: CallName) => CALLS.find((call) => call.name === name)!.description

const ERROR_REPLY = {
  description: 'Refused, with a code and a plain sentence (for example AI_KEY_OWNER_SIGNED_OUT, AI_CLIENT_NOT_FOUND, AI_KEY_LIMIT).',
  content: { 'application/json': { schema: { type: 'object', properties: { ok: { type: 'boolean' }, error: { type: 'object', properties: { code: { type: 'string' }, message: { type: 'string' } } }, requestId: { type: 'string' } } } } },
}

/**
 * The OpenAPI 3.1 document ChatGPT imports.
 *
 * @param origin - This Worker's address (`https://ai.krhomebase.com`, or a local one).
 * @param version - The version the document reports (the API track).
 */
export function openApiDocument(origin: string, version: string): Record<string, unknown> {
  const ok = (data: z.ZodType) => ({ description: 'Done.', content: { 'application/json': { schema: schema(successEnvelope(data)) } } })
  return {
    openapi: '3.1.0',
    info: {
      title: 'KR Homebase WorkStream',
      version,
      description: `Adds Email, Phone call and Note entries to the KR Homebase WorkStream for the person whose AI key is used, while they are signed in to KR Homebase. Skill version ${AI_CONNECTOR_SKILL_VERSION}: ${origin}/skill`,
    },
    servers: [{ url: origin }],
    components: { securitySchemes: { krAiKey: { type: 'http', scheme: 'bearer', description: 'The person\'s KR Homebase AI key (krai_...), made in KR Homebase under User Settings → AI keys.' } }, schemas: {} },
    security: [{ krAiKey: [] }],
    paths: {
      '/actions/whoami': { get: { operationId: 'whoami', summary: 'Who is this key for', description: describe('whoami'), responses: { '200': ok(AiConnectorWhoData), default: ERROR_REPLY } } },
      '/actions/clients': {
        get: {
          operationId: 'find_client',
          summary: 'Find a client',
          description: describe('find_client'),
          parameters: [{ name: 'q', in: 'query', required: true, description: 'A name (or part of one) or a client number.', schema: { type: 'string', minLength: 1, maxLength: 80 } }],
          responses: { '200': ok(AiClientSearchData), default: ERROR_REPLY },
        },
      },
      '/actions/workstream-entries': {
        post: {
          operationId: 'log_workstream_entry',
          summary: 'Add a WorkStream entry',
          description: describe('log_workstream_entry'),
          'x-openai-isConsequential': true,
          requestBody: { required: true, content: { 'application/json': { schema: inputSchema(AiEntryBody) } } },
          responses: { '200': ok(AiEntryData), '201': ok(AiEntryData), default: ERROR_REPLY },
        },
      },
    },
  }
}

/**
 * Handles one Action.
 *
 * @param request - ChatGPT's request (already rate-checked).
 * @param env - The `API` binding.
 * @param caller - The key, address and request id.
 * @returns The API's status and envelope, or a refusal made here.
 */
export async function handleAction(request: Request, env: ConnectorEnv, caller: Caller): Promise<Response> {
  const url = new URL(request.url)
  const action = ACTION_PATHS[url.pathname]!
  if (request.method !== action.method) return refuse(405, 'METHOD_NOT_ALLOWED', `Use ${action.method} here.`, caller.requestId, { allow: action.method })
  let input: Record<string, unknown> = {}
  if (action.method === 'GET') input = Object.fromEntries(url.searchParams)
  else {
    const body = (await request.json().catch(() => null)) as unknown
    if (!body || typeof body !== 'object' || Array.isArray(body)) return refuse(400, 'BODY_NOT_JSON', 'Send the entry as a JSON object.', caller.requestId)
    input = body as Record<string, unknown>
  }
  const reply = await runCall(env, caller, action.call, input)
  if (!reply.body) return refuse(502, 'UNEXPECTED_REPLY', `KR Homebase answered HTTP ${reply.status}.`, caller.requestId)
  return json(reply.status, reply.body, caller.requestId)
}
