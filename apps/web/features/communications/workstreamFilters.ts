// file: apps/web/features/communications/workstreamFilters.ts
/**
 * The WorkStream's More filters (web patch 633, the requester, Dec 2, 2026), pure: what is on, what is asked of the API,
 * whether an entry just saved belongs to the list, and the address that opens the list with a person's entries.
 */

import type { WorkstreamActivity } from '@krhomebase/contracts'

/** When the activity happened: the last days, or the person's own dates (`YYYY-MM-DD`, either may be ""). */
export type WorkstreamWhen = { days: 14 | 30 | 60 } | { from: string; to: string }

export interface WorkstreamMoreFilters {
  /** Entered by this user, or anyone. */
  enteredBy: string | null
  mentionsMe: boolean
  /** Assigned to me, or with a task I am on. */
  assignedToMe: boolean
  when: WorkstreamWhen | null
  openTasks: boolean
}

export const NO_MORE_FILTERS: WorkstreamMoreFilters = { enteredBy: null, mentionsMe: false, assignedToMe: false, when: null, openTasks: false }

/** What the API is asked for. */
export interface WorkstreamFilterQuery {
  enteredByUserId?: string
  mentionsUserId?: string
  assignedUserId?: string
  from?: string
  to?: string
  openTasks?: 'true'
}

/** How many filters are on. */
export function moreFilterCount(filters: WorkstreamMoreFilters): number {
  return [filters.enteredBy, filters.mentionsMe, filters.assignedToMe, filters.when, filters.openTasks].filter(Boolean).length
}

/** Midnight of a `YYYY-MM-DD` day here, plus days, as ISO; null for anything else. */
function dayStart(day: string, plus = 0): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  if (!match || Number(match[1]) < 2000) return null
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + plus).toISOString()
}

/** The first and last moment, or undefined where there is no limit. "Last 30 days" starts at a midnight, so it is the same all day. */
export function whenRange(when: WorkstreamWhen | null, now: Date): { from?: string; to?: string } {
  if (!when) return {}
  if ('days' in when) return { from: new Date(now.getFullYear(), now.getMonth(), now.getDate() - when.days).toISOString() }
  const from = dayStart(when.from)
  // The last day counts whole.
  const to = dayStart(when.to, 1)
  return { ...(from ? { from } : {}), ...(to ? { to } : {}) }
}

/** The API's query for these filters. */
export function moreFilterQuery(filters: WorkstreamMoreFilters, viewerId: string | null, now: Date): WorkstreamFilterQuery {
  return {
    ...(filters.enteredBy ? { enteredByUserId: filters.enteredBy } : {}),
    ...(filters.mentionsMe && viewerId ? { mentionsUserId: viewerId } : {}),
    ...(filters.assignedToMe && viewerId ? { assignedUserId: viewerId } : {}),
    ...whenRange(filters.when, now),
    ...(filters.openTasks ? { openTasks: 'true' as const } : {}),
  }
}

/** Whether an entry on hand (just saved) belongs to the list. The API's rule, in short. */
export function matchesMoreFilters(activity: WorkstreamActivity, filters: WorkstreamMoreFilters, viewerId: string | null, now: Date): boolean {
  if (filters.enteredBy && activity.performedByUserId !== filters.enteredBy) return false
  if (filters.mentionsMe && !(viewerId && activity.noteHtml?.includes('data-ws-tag="user"') && activity.noteHtml.includes(`data-ws-code="${viewerId}"`))) return false
  if (filters.assignedToMe && activity.assigneeUserId !== viewerId && !activity.tasks?.some((task) => task.assignees.some((person) => person.userId === viewerId))) return false
  if (filters.openTasks && !activity.tasks?.some((task) => task.status !== 'completed' && task.status !== 'cancelled')) return false
  const { from, to } = whenRange(filters.when, now)
  const at = Date.parse(activity.activityAt)
  return (!from || at >= Date.parse(from)) && (!to || at < Date.parse(to))
}

/** The words of what is on, for the button's tip. */
export function moreFilterWords(filters: WorkstreamMoreFilters, nameOf: (userId: string) => string): string[] {
  const words: string[] = []
  if (filters.enteredBy) words.push(`Entered by ${nameOf(filters.enteredBy)}`)
  if (filters.mentionsMe) words.push('Mentions me')
  if (filters.assignedToMe) words.push('Assigned to me')
  if (filters.when) words.push('days' in filters.when ? (filters.when.days === 14 ? 'Last 2 weeks' : `Last ${filters.when.days} days`) : `${filters.when.from || 'The start'} to ${filters.when.to || 'today'}`)
  if (filters.openTasks) words.push('Has open tasks')
  return words
}

/** The WorkStream with one person's entries (for a new tab). */
export function enteredByHref(userId: string): string {
  return `/?${new URLSearchParams({ section: 'communications', workstream: `entered:${userId}` })}`
}

/** The filters an address asks for. */
export function readFilterAddress(value: string | null): WorkstreamMoreFilters {
  const match = /^entered:(.{1,200})$/.exec(value?.trim() ?? '')
  return match ? { ...NO_MORE_FILTERS, enteredBy: match[1]! } : NO_MORE_FILTERS
}
