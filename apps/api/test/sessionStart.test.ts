// file: apps/api/test/sessionStart.test.ts
/**
 * The session check that starts early (API patch 83): one request asks the Session Worker once, and two requests never share
 * a check.
 *
 * Run: pnpm --dir apps/api exec vitest run test/sessionStart.test.ts
 */

import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.ts'
import { clearDeployWindowCache } from '../src/platform/deployLock.ts'
import { clearSessionCache } from '../src/platform/sessionClient.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from './fakes.ts'

const app = createApp()
beforeEach(() => {
  clearDeployWindowCache()
  clearSessionCache()
})

/** An environment whose Session Worker counts its calls. */
function counting() {
  const env = signedInEnv('staff', { krhomebase: createTestD1({ fullSchema: true }).db }, 'u-staff') as unknown as { SESSION_WORKER: { fetch: (...args: unknown[]) => Promise<Response> } }
  const real = env.SESSION_WORKER
  const calls = { count: 0 }
  env.SESSION_WORKER = {
    fetch: async (...args) => {
      calls.count += 1
      // Slow enough that two requests overlap.
      await new Promise((resolve) => setTimeout(resolve, 30))
      return real.fetch(...args)
    },
  }
  return { env: env as never, calls }
}

describe('the early session check', () => {
  it('asks once for one request, with or without the deploy window in memory', async () => {
    const { calls, env } = counting()
    expect((await app.request('/v1/tasks', { headers: SIGNED_IN_HEADERS }, env)).status).toBe(200)
    expect(calls.count).toBe(1)
    clearSessionCache()
    expect((await app.request('/v1/tasks', { headers: SIGNED_IN_HEADERS }, env)).status).toBe(200)
    expect(calls.count).toBe(2)
  })

  it('asks for each of two requests at the same time, and not at all without a cookie or for a public route', async () => {
    const { calls, env } = counting()
    await Promise.all([app.request('/v1/tasks', { headers: SIGNED_IN_HEADERS }, env), app.request('/v1/tasks', { headers: SIGNED_IN_HEADERS }, env)])
    expect(calls.count).toBe(2)
    clearDeployWindowCache()
    expect((await app.request('/v1/tasks', {}, env)).status).toBe(401)
    expect((await app.request('/v1/health', { headers: SIGNED_IN_HEADERS }, env)).status).toBe(200)
    expect(calls.count).toBe(2)
  })
})
