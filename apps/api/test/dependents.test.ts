// file: apps/api/test/dependents.test.ts
// The check after a deploy (repository patch 178): which Workers built from the API or the tool kit are behind.
import { describe, expect, it } from 'vitest'
import type { ItCatalogDependent } from '@krhomebase/contracts'
import { dependentsExitCode, dependentsReport, judgeDependent, reportedApi, reportedToolKit, type ChangedSince, type DependentHealth } from '../scripts/dependents.ts'

const SANDBOX: ItCatalogDependent = { worker: 'sandbox', builtFrom: ['api', 'tool-kit'], watch: ['apps/sandbox-api/src'], deployCommand: 'pnpm deploy:sandbox', why: 'x' }
const VIEWER: ItCatalogDependent = { worker: 'viewer', builtFrom: ['tool-kit'], watch: ['workers/feedback-viewer/src'], deployCommand: 'pnpm deploy:feedback-viewer', why: 'x' }
const health = (meta: Record<string, unknown>): DependentHealth => ({ state: 'read', body: { status: 'ok', version: '1', meta } })
const judge = (dependent: ItCatalogDependent, read: DependentHealth, changed: ChangedSince = { state: 'known', files: [] }) =>
  judgeDependent({ dependent, health: read, api: { version: '1.2.0', patchNum: '149' }, toolKit: '1.5.0', changedSince: () => changed })

describe('what a health answer says it was built from', () => {
  it('reads compatibility first, then an API track', () => {
    expect(reportedApi({ meta: { compatibility: { api: '1.2.0 p146' } } })).toEqual({ version: '1.2.0', patchNum: '146' })
    expect(reportedApi({ meta: { track: 'api', version: '1.2.0', patchNum: '139' } })).toEqual({ version: '1.2.0', patchNum: '139' })
    expect(reportedApi({ meta: { track: 'web', version: '1.2.0', patchNum: '139' } })).toBeNull()
    expect(reportedApi({ meta: { compatibility: { api: 'latest' } } })).toBeNull()
    expect(reportedToolKit({ meta: { compatibility: { toolKit: '1.5.0' } } })).toBe('1.5.0')
    expect(reportedToolKit({ status: 'ok' })).toBeNull()
  })
})

describe('judging a dependent', () => {
  it('is current when it matches this folder', () => {
    expect(judge(SANDBOX, health({ compatibility: { api: '1.2.0 p149', toolKit: '1.5.0' } }))).toMatchObject({ state: 'current', builtFrom: 'API 1.2.0 p149, tool kit 1.5.0', lines: [] })
  })

  it('is behind on an older API only when what it is built from changed since', () => {
    const older = health({ compatibility: { api: '1.2.0 p146', toolKit: '1.5.0' } })
    expect(judge(SANDBOX, older, { state: 'known', files: [] })).toMatchObject({ state: 'current', lines: ['Built from API p146; nothing it is built from changed since, so it stays as it is.'] })
    const changed = judge(SANDBOX, older, { state: 'known', files: ['apps/sandbox-api/src/routes.ts'] })
    expect(changed.state).toBe('behind')
    expect(changed.lines[0]).toContain('apps/sandbox-api/src/routes.ts')
    expect(judge(SANDBOX, older, { state: 'unknown', why: 'no commit' }).state).toBe('behind')
  })

  it('is behind on an older kit, or without one', () => {
    expect(judge(VIEWER, health({ compatibility: { toolKit: '1.4.2' } })).lines).toEqual(['Built with tool kit 1.4.2; the kit here is 1.5.0.'])
    expect(judge(VIEWER, { state: 'read', body: { status: 'ok', version: '1.8.1' } }).state).toBe('behind')
  })

  it('is not sure without a version or a health answer', () => {
    expect(judge(SANDBOX, { state: 'none' }).state).toBe('not_sure')
    expect(judge(SANDBOX, { state: 'unreadable', why: 'HTTP 500' }).lines).toEqual(['Its health route was not read (HTTP 500).'])
  })
})

describe('the answer', () => {
  it('names the commands to run, and gives the exit code', () => {
    const answers = [judge(SANDBOX, health({ compatibility: { api: '1.2.0 p149', toolKit: '1.5.0' } })), judge(VIEWER, health({ compatibility: { toolKit: '1.4.2' } }))]
    expect(dependentsExitCode(answers)).toBe(10)
    expect(dependentsReport(answers, 'here').at(-1)).toBe('Result: 1 to deploy again: pnpm deploy:feedback-viewer.')
    expect(dependentsExitCode([judge(SANDBOX, { state: 'none' })])).toBe(20)
    expect(dependentsExitCode([answers[0]!])).toBe(0)
  })
})
