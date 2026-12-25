// file: apps/web/features/communications/workstreamFilters.ts
/**
 * The WorkStream's More filters (web patch 633, the requester, Dec 2, 2026), pure: what is on, what is asked of the API,
 * whether an entry just saved belongs to the list, and the address that opens the list with a person's entries.
 *
 * Dec 4, 2026 (FB-0030, web patch 649, the requester): a client's WorkStream tab has the same More filters, with one more,
 * **Matter** (`matterId`), offered only there (the menu lists the client's matters). The `.0` General Matter also takes
 * the client's older entries saved without a matter, as the API's matter filter does.
 *
 * Dec 9, 2026 (practice accounts, docs/19, web patch 698; the requester: "only allow the practice entries with the drop
 * down More Filters"): **Practice accounts** (`practice`) shows the entries of practice accounts, left out otherwise: the
 * feed asks the API for them (`practice=true`), and a practice client's WorkStream tab hides its own entries until it is on.
 *
 * Dec 13, 2026 (web patch 706, the requester: "have the default to 'show practice entries' as active on the filter"): on a
 * practice client's own tab Practice accounts starts **on** (`clientTabFilters`), so its entries show at once; a person may
 * turn it off. The Workstream section still leaves them out until it is turned on.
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
  /** One matter of the client (the client's WorkStream tab only), or every matter. */
  matterId: string | null
  /** Show practice accounts' entries too (docs/19); left out otherwise. */
  practice: boolean
  /** Only the notices about proposals: sent, accepted, declined (web patch 724; the firm feed only). */
  proposals: boolean
  /** Leave out the accounts whose proposal is still open (web patch 724; the firm feed only). */
  hideOpenProposals: boolean
}

export const NO_MORE_FILTERS: WorkstreamMoreFilters = { enteredBy: null, mentionsMe: false, assignedToMe: false, when: null, openTasks: false, matterId: null, practice: false, proposals: false, hideOpenProposals: false }

/**
 * What a client's WorkStream tab starts with, and goes back to with All activity and Clear these filters (web patch 706):
 * Practice accounts on for a practice client, nothing otherwise; and the matter asked for, if any.
 */
export function clientTabFilters(isPractice: boolean, matterId: string | null = null): WorkstreamMoreFilters {
  return isPractice || matterId ? { ...NO_MORE_FILTERS, matterId, practice: isPractice } : NO_MORE_FILTERS
}

/** Whether two sets of More filters are the same, for lighting All activity on a list that starts with one on. */
export function sameMoreFilters(left: WorkstreamMoreFilters, right: WorkstreamMoreFilters): boolean {
  return (
    left.enteredBy === right.enteredBy &&
    left.mentionsMe === right.mentionsMe &&
    left.assignedToMe === right.assignedToMe &&
    left.openTasks === right.openTasks &&
    left.matterId === right.matterId &&
    left.practice === right.practice &&
    left.proposals === right.proposals &&
    left.hideOpenProposals === right.hideOpenProposals &&
    JSON.stringify(left.when) === JSON.stringify(right.when)
  )
}

/** What the API is asked for. */
export interface WorkstreamFilterQuery {
  enteredByUserId?: string
  mentionsUserId?: string
  assignedUserId?: string
  from?: string
  to?: string
  openTasks?: 'true'
  /**
   * The firm feed's Leads button (web patch 680, API patch 121): only entries that belong to a lead. `leadstream` (API
   * patch 155): the LeadStream screen, which adds the accounts with an open proposal and the proposal notices.
   */
  owner?: 'lead' | 'client' | 'leadstream'
  /** Practice accounts' entries too (web patch 698, API patch 132; the feed only). */
  practice?: 'true'
  /** The proposal notices only, and without the open proposals (web patch 724, API patch 155; the feed only). */
  proposalNotices?: 'true'
  hideOpenProposals?: 'true'
}

/** How many filters are on. */
export function moreFilterCount(filters: WorkstreamMoreFilters): number {
  return [filters.enteredBy, filters.mentionsMe, filters.assignedToMe, filters.when, filters.openTasks, filters.matterId, filters.practice, filters.proposals, filters.hideOpenProposals].filter(Boolean).length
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
    ...(filters.practice ? { practice: 'true' as const } : {}),
    ...(filters.proposals ? { proposalNotices: 'true' as const } : {}),
    ...(filters.hideOpenProposals ? { hideOpenProposals: 'true' as const } : {}),
  }
}

/**
 * Whether an entry is a notice KR Homebase wrote about a proposal (sent, accepted, declined): the API's rule
 * (`PROPOSAL_NOTICE` in `workstream/queries.ts`), read from its type and title.
 */
export function isProposalNotice(activity: Pick<WorkstreamActivity, 'subgroup' | 'title'>): boolean {
  if (activity.subgroup !== 'Notes') return false
  const title = activity.title ?? ''
  return title === 'Proposal sent' || title === 'Proposal declined' || title.startsWith('Proposal sent to lead ') || title.startsWith('Proposal accepted')
}

/**
 * Whether an entry on hand belongs to the list: one just saved in the feed (the API's rule, in short), or every entry of a
 * client's WorkStream tab, which filters in the browser.
 *
 * @param generalMatterId - The client's `.0` matter: filtering by it also keeps entries saved without a matter.
 * @param hasOpenProposal - The entry's client has an open proposal (from the contact list), for `hideOpenProposals`.
 */
export function matchesMoreFilters(activity: WorkstreamActivity, filters: WorkstreamMoreFilters, viewerId: string | null, now: Date, generalMatterId: string | null = null, hasOpenProposal = false): boolean {
  if (activity.clientIsPractice && !filters.practice) return false
  if (filters.proposals && !isProposalNotice(activity)) return false
  if (filters.hideOpenProposals && hasOpenProposal) return false
  // A lead's entry has no matter and is on no matter, not even the .0 (docs/28).
  if (filters.matterId && activity.matterId !== filters.matterId && !(filters.matterId === generalMatterId && !activity.matterId && !activity.leadId)) return false
  if (filters.enteredBy && activity.performedByUserId !== filters.enteredBy) return false
  if (filters.mentionsMe && !(viewerId && activity.noteHtml?.includes('data-ws-tag="user"') && activity.noteHtml.includes(`data-ws-code="${viewerId}"`))) return false
  if (filters.assignedToMe && activity.assigneeUserId !== viewerId && !activity.tasks?.some((task) => task.assignees.some((person) => person.userId === viewerId))) return false
  if (filters.openTasks && !activity.tasks?.some((task) => task.status !== 'completed' && task.status !== 'cancelled')) return false
  const { from, to } = whenRange(filters.when, now)
  const at = Date.parse(activity.activityAt)
  return (!from || at >= Date.parse(from)) && (!to || at < Date.parse(to))
}

/** The words of what is on, for the button's tip. */
export function moreFilterWords(filters: WorkstreamMoreFilters, nameOf: (userId: string) => string, matterNumberOf: (matterId: string) => string = () => 'one matter'): string[] {
  const words: string[] = []
  if (filters.matterId) words.push(`Matter ${matterNumberOf(filters.matterId)}`)
  if (filters.enteredBy) words.push(`Entered by ${nameOf(filters.enteredBy)}`)
  if (filters.mentionsMe) words.push('Mentions me')
  if (filters.assignedToMe) words.push('Assigned to me')
  if (filters.when) words.push('days' in filters.when ? (filters.when.days === 14 ? 'Last 2 weeks' : `Last ${filters.when.days} days`) : `${filters.when.from || 'The start'} to ${filters.when.to || 'today'}`)
  if (filters.openTasks) words.push('Has open tasks')
  if (filters.practice) words.push('Practice accounts')
  if (filters.proposals) words.push('Proposal notices only')
  if (filters.hideOpenProposals) words.push('Without open proposals')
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

/**
 * WIP is a view of its own (web patch 697, docs/21 stage B; the requester, Dec 9, 2026: "we should have a separate view
 * for WIP Button. Not make the billing entries part of the regular feed"). Choosing WIP shows only it; choosing
 * another type while WIP shows leaves WIP. Any other change passes as it is.
 *
 * @param before - The types shown before the press.
 * @param after - The types the buttons ask for.
 */
export function withWipView<T extends string>(before: readonly T[], after: readonly T[]): T[] {
  const wip = 'WIP' as T
  if (after.includes(wip) && !before.includes(wip)) return [wip]
  if (before.includes(wip) && after.includes(wip) && after.length > 1) return after.filter((type) => type !== wip)
  return [...after]
}

/** The WIP view shows (WIP is the one type chosen). */
export const showsWipView = (types: readonly string[]): boolean => types.length === 1 && types[0] === 'WIP'
