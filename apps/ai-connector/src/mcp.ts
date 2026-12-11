// file: apps/ai-connector/src/mcp.ts
/**
 * The MCP server at `POST /mcp` (Streamable HTTP, stateless, plain JSON replies; repository patch 159; plan
 * `docs/24_AI_Connector_Plan.md`). Written here without an MCP library: the server answers only these methods.
 *
 * | Method | Answer |
 * |---|---|
 * | `initialize` | Its name and version, tools and prompts, and the skill as `instructions` (so every AI gets it) |
 * | `notifications/*` | Nothing (HTTP 202) |
 * | `ping` | `{}` |
 * | `tools/list`, `tools/call` | The calls of `calls.ts`; a refusal from KR Homebase is a tool result with `isError` |
 * | `prompts/list`, `prompts/get` | One prompt, `krhomebase-workstream`: the skill |
 *
 * Sign-in is the person's AI key as `Authorization: Bearer krai_...`. Without a Bearer header the server answers 401;
 * the key itself is checked by the API on each call. OAuth (the claude.ai and Claude Desktop Connectors screens) is the
 * plan's open question (section 5) and not built.
 */

import { AI_CONNECTOR_SKILL, AI_CONNECTOR_SKILL_VERSION } from '@krhomebase/contracts'
import { CALLS, isCallName, runCall } from './calls.ts'
import { json, type Caller, type ConnectorEnv } from './forward.ts'

/** Protocol versions this server speaks, newest first. */
export const MCP_PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'] as const

/** The one prompt's name. */
export const SKILL_PROMPT = 'krhomebase-workstream'

interface RpcRequest {
  jsonrpc: '2.0'
  id?: string | number | null
  method: string
  params?: Record<string, unknown>
}

type RpcReply = { jsonrpc: '2.0'; id: string | number | null; result: unknown } | { jsonrpc: '2.0'; id: string | number | null; error: { code: number; message: string } }

const PARSE_ERROR = -32700
const INVALID_REQUEST = -32600
const METHOD_NOT_FOUND = -32601
const INVALID_PARAMS = -32602

const errorReply = (id: RpcReply['id'], code: number, message: string): RpcReply => ({ jsonrpc: '2.0', id, error: { code, message } })

/** The skill without its front matter, as the server's instructions. */
export function skillInstructions(): string {
  return AI_CONNECTOR_SKILL.replace(/^---[\s\S]*?---\s*/, '').trim()
}

/** Answers one JSON-RPC message; null for a notification. */
async function answer(env: ConnectorEnv, caller: Caller, message: unknown, serverVersion: string): Promise<RpcReply | null> {
  if (!message || typeof message !== 'object' || (message as RpcRequest).jsonrpc !== '2.0' || typeof (message as RpcRequest).method !== 'string') {
    return errorReply(null, INVALID_REQUEST, 'Not a JSON-RPC 2.0 request.')
  }
  const { id, method, params } = message as RpcRequest
  if (id === undefined) return null // A notification (initialized, cancelled): nothing to answer.
  switch (method) {
    case 'initialize': {
      const asked = typeof params?.protocolVersion === 'string' ? params.protocolVersion : ''
      const protocolVersion = (MCP_PROTOCOL_VERSIONS as readonly string[]).includes(asked) ? asked : MCP_PROTOCOL_VERSIONS[0]
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion,
          capabilities: { tools: { listChanged: false }, prompts: { listChanged: false } },
          serverInfo: { name: 'krhomebase', title: 'KR Homebase WorkStream', version: serverVersion },
          instructions: skillInstructions(),
        },
      }
    }
    case 'ping':
      return { jsonrpc: '2.0', id, result: {} }
    case 'tools/list':
      return {
        jsonrpc: '2.0',
        id,
        result: { tools: CALLS.map((call) => ({ name: call.name, title: call.title, description: call.description, inputSchema: call.inputSchema, annotations: { readOnlyHint: call.readOnly, destructiveHint: false, idempotentHint: true, openWorldHint: false } })) },
      }
    case 'tools/call': {
      const name = params?.name
      if (!isCallName(name)) return errorReply(id, INVALID_PARAMS, `Unknown tool: ${String(name)}.`)
      const args = params?.arguments && typeof params.arguments === 'object' ? (params.arguments as Record<string, unknown>) : {}
      const reply = await runCall(env, caller, name, args)
      if (reply.body?.ok) return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(reply.body.data) }], structuredContent: reply.body.data, isError: false } }
      const refusal = reply.body && !reply.body.ok ? reply.body.error : { code: 'UNEXPECTED_REPLY', message: `KR Homebase answered HTTP ${reply.status}.` }
      return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: `${refusal.code}: ${refusal.message}` }], isError: true } }
    }
    case 'prompts/list':
      return { jsonrpc: '2.0', id, result: { prompts: [{ name: SKILL_PROMPT, title: 'KR Homebase WorkStream skill', description: `How to add WorkStream entries for this person (skill version ${AI_CONNECTOR_SKILL_VERSION}).` }] } }
    case 'prompts/get':
      if (params?.name !== SKILL_PROMPT) return errorReply(id, INVALID_PARAMS, `Unknown prompt: ${String(params?.name)}.`)
      return { jsonrpc: '2.0', id, result: { description: 'KR Homebase WorkStream skill', messages: [{ role: 'user', content: { type: 'text', text: skillInstructions() } }] } }
    default:
      return errorReply(id, METHOD_NOT_FOUND, `Method not supported: ${method}.`)
  }
}

/**
 * Handles `POST /mcp`.
 *
 * @param request - The MCP client's request (already rate-checked).
 * @param env - The `API` binding.
 * @param caller - The key, address and request id.
 * @param serverVersion - The version the server reports (the API track).
 * @returns The JSON-RPC reply, 202 for notifications only, or 401 without a Bearer key.
 */
export async function handleMcp(request: Request, env: ConnectorEnv, caller: Caller, serverVersion: string): Promise<Response> {
  if (!/^Bearer\s+\S+/i.test(caller.authorization ?? '')) {
    return json(401, errorReply(null, INVALID_REQUEST, 'Send your KR Homebase AI key as Authorization: Bearer krai_... (KR Homebase: User Settings → AI keys).'), caller.requestId, {
      'www-authenticate': 'Bearer realm="KR Homebase AI connector"',
    })
  }
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json(400, errorReply(null, PARSE_ERROR, 'The body is not JSON.'), caller.requestId)
  }
  const messages = Array.isArray(body) ? body : [body]
  const replies = (await Promise.all(messages.map((message) => answer(env, caller, message, serverVersion)))).filter((reply): reply is RpcReply => reply !== null)
  if (!replies.length) return new Response(null, { status: 202, headers: { 'x-request-id': caller.requestId } })
  return json(200, Array.isArray(body) ? replies : replies[0], caller.requestId)
}
