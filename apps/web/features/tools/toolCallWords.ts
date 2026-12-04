// file: apps/web/features/tools/toolCallWords.ts
/** The plain words for what KR Homebase found about a plugin's list of calls (`ToolCallWatchList`, the Calls badge). */

import type { ToolCallProblem, ToolCallWatchItem, ToolCallWatchRecord } from '@krhomebase/contracts'

/** The badge in the Plugins list and its tooltip. */
export const CALL_STATE_WORDS: Record<ToolCallWatchItem['state'], { badge: string; title: string }> = {
  ok: { badge: 'calls ok', title: 'KR Homebase would not stop this plugin.' },
  would_stop: { badge: 'would stop', title: 'KR Homebase would stop this plugin. It is not stopped now: KR Homebase only watches. Press Calls to see why.' },
  not_read: { badge: 'list not read', title: "The plugin's list of calls did not answer just now." },
  not_checked: { badge: 'not checked', title: "It runs on a developer's computer, which KR Homebase cannot reach." },
}

const KIND_WORDS: Record<ToolCallWatchRecord['problem'], string> = {
  ok: 'Used, and nothing was wrong',
  no_list: 'It has no list of calls',
  list_not_read: 'Its list of calls did not answer',
  number_changed: 'The call changed',
  call_closed: 'The call is closed to plugins',
  call_unknown: 'KR Homebase has no such call open to plugins',
  call_not_listed: 'It made a call that is not on its list',
}

/** The switch on the Plugins screen (stage 6). */
export const CALL_CHECK_MODE_WORDS = {
  watch: { label: 'Watch only', title: 'KR Homebase records which plugins it would stop, and stops none.' },
  stop: { label: 'Stop plugins', title: 'A plugin whose KR Homebase calls changed is shut down until a super admin turns it back on; a plugin whose list of calls cannot be read is paused.' },
} as const

/**
 * Why KR Homebase shut a plugin down, in one line.
 *
 * @param problems - The stored reasons.
 * @returns For example "GET /v1/a: The call changed (built for 1, now 2)".
 */
export function stoppedWords(problems: readonly Pick<ToolCallProblem, 'problem' | 'call' | 'listed' | 'current'>[]): string {
  if (!problems.length) return 'The calls it uses changed.'
  return problems.map((problem) => `${problem.call ? `${problem.call}: ` : ''}${callProblemWords(problem)}`).join('; ')
}

/**
 * The sentence for the last good list KR Homebase keeps.
 *
 * @param saved - The list, or null when none was kept.
 * @param time - Writes an ISO time for a person.
 */
export function savedListWords(saved: ToolCallWatchItem['savedList'], time: (iso: string) => string): string {
  if (!saved) return 'No good list is saved yet. KR Homebase saves one the next time someone uses the plugin and its list answers.'
  return `Last good list: ${saved.calls} ${saved.calls === 1 ? 'call' : 'calls'} (tool kit ${saved.kit}), read ${time(saved.readAt)}. KR Homebase uses it when the plugin's list does not answer.`
}

/**
 * The sentence for a finding.
 *
 * @param found - A problem now, or a recorded one.
 * @returns For example "The call changed (built for 1, now 2)".
 */
export function callProblemWords(found: Pick<ToolCallProblem | ToolCallWatchRecord, 'problem' | 'listed' | 'current'>): string {
  const words = KIND_WORDS[found.problem]
  return found.problem === 'number_changed' && found.listed !== null && found.current !== null ? `${words} (built for ${found.listed}, now ${found.current})` : words
}
