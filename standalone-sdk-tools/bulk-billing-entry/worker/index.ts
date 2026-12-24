// file: worker/index.ts
/**
 * The Worker that serves the tool. It holds no data, no secret and no link to KR Homebase: everything the tool reads or
 * saves goes through the signed-in KR Homebase page around it. It answers the health route and the calls route, and adds the headers that
 * let only the right KR Homebase address show the page.
 */
import { callsDocument, frameAncestors, healthDocument } from '@krhomebase/tool-sdk/manifest'
import packageJson from '../package.json' with { type: 'json' }
import { toolFor, type ToolMode } from '../src/tool.ts'

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> }
  TOOL_MODE?: string
  CF_VERSION_METADATA?: { id: string; timestamp: string }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const mode: ToolMode | null = env.TOOL_MODE === 'live' || env.TOOL_MODE === 'sandbox' ? env.TOOL_MODE : null
    if (!mode) return new Response('This Worker has no mode. Deploy it with --env sandbox or --env live.', { status: 500 })
    const url = new URL(request.url)
    const tool = toolFor(mode)

    if (url.pathname === '/health-check') {
      const build = (await (await env.ASSETS.fetch(new Request(new URL('/build.json', url)))).json().catch(() => null)) as { mode?: string } | null
      // A page built for the other place would look right and fail quietly, so the health route says so.
      if (build?.mode !== mode) return Response.json({ status: 'wrong_build', expected: mode, found: build?.mode ?? null }, { status: 500 })
      return Response.json(
        // Kit 1.5.0: the kit writes meta.compatibility.toolKit, which KR Homebase requires; the tool's own facts go beside it.
        healthDocument(tool, { mode, version: packageJson.version, patchNum: packageJson.patchNum, deploymentId: env.CF_VERSION_METADATA?.id ?? null, deployedAt: env.CF_VERSION_METADATA?.timestamp ?? null }),
        { headers: { 'cache-control': 'no-store' } },
      )
    }

    // The KR Homebase calls the tool uses (kit guide, section 5.4).
    if (url.pathname === '/tool-calls.json') return Response.json(callsDocument(tool), { headers: { 'cache-control': 'no-store' } })

    const asset = await env.ASSETS.fetch(request)
    const response = new Response(asset.body, asset)
    response.headers.set('content-security-policy', `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; ${frameAncestors(tool)}`)
    response.headers.set('x-content-type-options', 'nosniff')
    response.headers.set('referrer-policy', 'no-referrer')
    if (url.pathname.startsWith('/instructions/')) response.headers.set('cache-control', 'no-cache')
    return response
  },
}
