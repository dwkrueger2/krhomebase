// file: workers/feedback-viewer/src/tool.test.ts
// Keeps this tool honest as an outside developer's tool:
//  1. its description passes the kit's own check, and README.md shows the registration sheet the kit prints;
//  2. its code (the page in src/ and the image script in worker/) uses only the kit's public entry points, never the
//     KR Homebase code (contracts or the apps).
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { toolCallOf } from '@krhomebase/tool-sdk/calls'
import type { ToolApi } from '@krhomebase/tool-sdk/frame'
import { callsDocument, checkToolIcon, healthDocument, registrationSheet } from '@krhomebase/tool-sdk/manifest'
import { describe, expect, it } from 'vitest'
import { feedbackApi } from './feedbackApi.ts'
import { tool } from './tool.ts'

const here = dirname(fileURLToPath(import.meta.url))
const KIT_ENTRY_POINTS = ['@krhomebase/tool-sdk/calls', '@krhomebase/tool-sdk/frame', '@krhomebase/tool-sdk/manifest', '@krhomebase/tool-sdk/types', '@krhomebase/tool-sdk/protocol', '@krhomebase/tool-sdk/server']

describe('the tool description', () => {
  it('asks only for the two feedback permissions and no server access', () => {
    expect(tool.scopes).toEqual(['homebase-feedback:read', 'homebase-feedback:write'])
    expect(tool.serverAccess).toBe(false)
    expect(new URL(tool.entryUrl).hostname.endsWith('krhomebase.com')).toBe(false)
  })

  it('serves the health route the kit writes, at /health-check', () => {
    const served = JSON.parse(readFileSync(join(here, '..', 'public', 'health-check'), 'utf8'))
    expect(served).toEqual(healthDocument(tool))
  })

  it('serves the list of calls it uses, at /tool-calls.json', () => {
    expect(JSON.parse(readFileSync(join(here, '..', 'public', 'tool-calls.json'), 'utf8'))).toEqual(callsDocument(tool))
  })

  it('lists exactly the calls its code makes', async () => {
    const made = new Set<string>()
    const record = (method: string) => async (path: string) => {
      made.add(toolCallOf(method, path) ?? `${method} ${path}`)
      return { ok: true, data: { items: [], viewer: {}, nextCursor: null }, requestId: '', status: 200 }
    }
    const api = feedbackApi({ get: record('GET'), patch: record('PATCH'), post: record('POST'), put: record('PUT'), delete: record('DELETE') } as unknown as ToolApi)
    // Every function of feedbackApi, so a new one cannot be forgotten.
    for (const [name, call] of Object.entries(api) as [string, (...args: unknown[]) => Promise<unknown>][]) await call(12, name === 'addNote' ? 'Looked at it.' : { status: 'new', priority: 'normal' })
    expect([...made].sort()).toEqual(Object.keys(tool.calls!).sort())
  })

  it('serves its own icon at /tool-icon.svg, and it passes the tool icon rules', () => {
    // The file is kept readable (spread over lines, with comments); KR Homebase stores the standard form checkToolIcon
    // writes, without the comments.
    const served = readFileSync(join(here, '..', 'public', 'tool-icon.svg'), 'utf8')
    expect(checkToolIcon(served)).toMatchObject({ ok: true })
  })

  it('matches the registration sheet in README.md', () => {
    const readme = readFileSync(join(here, '..', 'README.md'), 'utf8').replace(/\r\n/g, '\n')
    expect(readme).toContain(registrationSheet(tool))
  })
})

describe('only the tool kit', () => {
  it('imports nothing from KR Homebase but the kit entry points', () => {
    const worker = join(here, '..', 'worker')
    const files = [...readdirSync(here).map((name) => join(here, name)), ...readdirSync(worker).map((name) => join(worker, name))].filter((file) => file.endsWith('.ts'))
    for (const file of files) {
      const name = file.slice(here.length - 3)
      const source = readFileSync(file, 'utf8')
      for (const [, from] of source.matchAll(/(?:from|import)\s+['"]([^'"]+)['"]/g)) {
        const target = from!
        if (target.startsWith('./')) continue
        if (target.startsWith('@krhomebase/')) {
          expect(KIT_ENTRY_POINTS, `${name} imports ${target}`).toContain(target)
          continue
        }
        expect(['vitest', 'node:fs', 'node:path', 'node:url'], `${name} imports ${target}`).toContain(target)
      }
    }
  })
})
