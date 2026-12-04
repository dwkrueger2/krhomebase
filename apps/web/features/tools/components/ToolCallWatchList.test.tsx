// file: apps/web/features/tools/components/ToolCallWatchList.test.tsx
// The Calls panel of the Plugins screen: what is wrong now, what was recorded, and that nothing is stopped.
import type { ToolCallWatchItem } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import ToolCallWatchList from '@/features/tools/components/ToolCallWatchList.client'
import { CALL_CHECK_MODE_WORDS, callProblemWords, stoppedWords } from '@/features/tools/toolCallWords'

const OK: ToolCallWatchItem = { toolId: 't1', state: 'ok', kit: '1.4.0', listedCalls: 1, savedList: null, problems: [], recorded: [] }
const html = (item: ToolCallWatchItem, recording = true) => renderToStaticMarkup(<ToolCallWatchList label="Viewer" item={item} recording={recording} onClose={() => {}} />)

describe('ToolCallWatchList', () => {
  it('says a plugin is fine, and that nothing is recorded yet', () => {
    const text = html(OK)
    expect(text).toContain('KR Homebase would not stop this plugin.')
    expect(text).toContain('Its list has 1 call (tool kit 1.4.0).')
    expect(text).toContain('Nothing recorded yet.')
  })

  it('names the call and the numbers of a plugin it would stop, and says it still works', () => {
    const problem = { problem: 'number_changed' as const, call: 'GET /v1/a', listed: 1, current: 2, what: ['The name moved.'] }
    const text = html({ ...OK, state: 'would_stop', problems: [problem], recorded: [{ ...problem, firstSeenAt: '2026-12-01T10:00:00Z', lastSeenAt: '2026-12-02T10:00:00Z' }] })
    expect(text).toContain('the plugin still works')
    expect(text).toContain('GET /v1/a')
    expect(text).toContain('The call changed (built for 1, now 2)')
    expect(text).toContain('The name moved.')
    expect(callProblemWords({ problem: 'no_list', listed: null, current: null })).toBe('It has no list of calls')
  })

  it('says which list is kept for when the plugin does not answer', () => {
    expect(html(OK)).toContain('No good list is saved yet.')
    const text = html({ ...OK, state: 'not_read', kit: null, listedCalls: null, savedList: { kit: '1.4.0', calls: 12, readAt: '2026-12-02T10:00:00Z' } })
    expect(text).toContain('Last good list: 12 calls (tool kit 1.4.0), read ')
    expect(html({ ...OK, state: 'not_checked' })).not.toContain('good list')
  })

  it('says why KR Homebase stopped a plugin, and what the switch does', () => {
    expect(stoppedWords([{ problem: 'number_changed', call: 'GET /v1/a', listed: 1, current: 2 }, { problem: 'no_list', call: null, listed: null, current: null }])).toBe(
      'GET /v1/a: The call changed (built for 1, now 2); It has no list of calls',
    )
    expect(stoppedWords([])).toBe('The calls it uses changed.')
    expect(CALL_CHECK_MODE_WORDS.stop.title).toContain('paused')
  })

  it('says when the migration is missing', () => {
    expect(html(OK, false)).toContain('migration 114 has not been applied')
  })
})
