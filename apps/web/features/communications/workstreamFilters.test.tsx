// file: apps/web/features/communications/workstreamFilters.test.tsx
/**
 * The WorkStream's More filters and the person card's small parts (web patch 633). Made-up people and entries only.
 *
 * Run: pnpm --dir apps/web exec vitest run features/communications/workstreamFilters.test.tsx
 */

import type { WorkstreamActivity } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import CommunicationActivityFilters from './components/CommunicationActivityFilters.client'
import PersonCard, { shortDay } from './components/PersonCard.client'
import WorkstreamMoreFilters, { menuPlace } from './components/WorkstreamMoreFilters.client'
import { clientTabFilters, enteredByHref, isProposalNotice, matchesMoreFilters, moreFilterCount, moreFilterQuery, moreFilterWords, NO_MORE_FILTERS, readFilterAddress, sameMoreFilters, whenRange } from './workstreamFilters'

const NOW = new Date(2026, 11, 2, 15, 30)
const entry = (extra: Partial<WorkstreamActivity>): WorkstreamActivity => ({ performedByUserId: 'u1', assigneeUserId: null, noteHtml: null, activityAt: new Date(2026, 11, 1).toISOString(), tasks: [], ...extra }) as unknown as WorkstreamActivity

describe('More filters', () => {
  it('counts, names and asks for what is on, and nothing else', () => {
    expect([moreFilterCount(NO_MORE_FILTERS), moreFilterQuery(NO_MORE_FILTERS, 'me', NOW)]).toEqual([0, {}])
    const filters = { ...NO_MORE_FILTERS, enteredBy: 'u2', mentionsMe: true, assignedToMe: true, openTasks: true, when: { days: 14 as const } }
    expect(moreFilterCount(filters)).toBe(5)
    expect(moreFilterQuery(filters, 'me', NOW)).toEqual({ enteredByUserId: 'u2', mentionsUserId: 'me', assignedUserId: 'me', openTasks: 'true', from: new Date(2026, 10, 18).toISOString() })
    expect(moreFilterWords(filters, () => 'Ann Kim')).toEqual(['Entered by Ann Kim', 'Mentions me', 'Assigned to me', 'Last 2 weeks', 'Has open tasks'])
  })

  it('takes the whole last day of the person\'s own dates, and skips a date being typed', () => {
    expect(whenRange({ from: '2026-11-01', to: '2026-11-03' }, NOW)).toEqual({ from: new Date(2026, 10, 1).toISOString(), to: new Date(2026, 10, 4).toISOString() })
    expect(whenRange({ from: '0002-11-01', to: '' }, NOW)).toEqual({})
    // The same all day, so the list is not read again and again.
    expect(whenRange({ days: 30 }, NOW)).toEqual(whenRange({ days: 30 }, new Date(2026, 11, 2, 23, 59)))
  })

  it('knows whether an entry just saved belongs to the list', () => {
    const fits = (activity: WorkstreamActivity, filters: Partial<typeof NO_MORE_FILTERS>) => matchesMoreFilters(activity, { ...NO_MORE_FILTERS, ...filters }, 'me', NOW)
    expect(fits(entry({}), {})).toBe(true)
    expect([fits(entry({}), { enteredBy: 'u1' }), fits(entry({}), { enteredBy: 'u2' })]).toEqual([true, false])
    expect([fits(entry({ noteHtml: '<span data-ws-tag="user" data-ws-code="me">' }), { mentionsMe: true }), fits(entry({}), { mentionsMe: true })]).toEqual([true, false])
    const tasks = [{ status: 'open', assignees: [{ userId: 'me' }] }] as never
    expect([fits(entry({ tasks }), { assignedToMe: true, openTasks: true }), fits(entry({}), { openTasks: true })]).toEqual([true, false])
    expect(fits(entry({ activityAt: new Date(2026, 8, 1).toISOString() }), { when: { days: 60 } })).toBe(false)
  })

  it('shows the proposal notices alone, or leaves out clients whose proposal is open (web patch 724)', () => {
    const titled = (title: string, subgroup = 'Notes') => entry({ title, subgroup } as Partial<WorkstreamActivity>)
    expect(['Proposal sent', 'Proposal sent to lead L012', 'Proposal accepted', 'Proposal declined'].map((title) => isProposalNotice(titled(title)))).toEqual([true, true, true, true])
    expect([isProposalNotice(titled('Proposal sent', 'Emails')), isProposalNotice(titled('Proposal for a new roof'))]).toEqual([false, false])
    const fits = (activity: WorkstreamActivity, filters: Partial<typeof NO_MORE_FILTERS>, open = false) => matchesMoreFilters(activity, { ...NO_MORE_FILTERS, ...filters }, 'me', NOW, null, open)
    expect([fits(titled('Proposal sent'), { proposals: true }), fits(titled('Phone call'), { proposals: true })]).toEqual([true, false])
    expect([fits(titled('Phone call'), { hideOpenProposals: true }, true), fits(titled('Phone call'), { hideOpenProposals: true }), fits(titled('Phone call'), {}, true)]).toEqual([false, true, true])
    expect(moreFilterQuery({ ...NO_MORE_FILTERS, proposals: true }, 'me', NOW)).toEqual({ proposalNotices: 'true' })
    expect(moreFilterQuery({ ...NO_MORE_FILTERS, hideOpenProposals: true }, 'me', NOW)).toEqual({ hideOpenProposals: 'true' })
  })

  it("filters a client's entries by matter; the .0 matter keeps entries saved without one (FB-0030)", () => {
    const fits = (activity: WorkstreamActivity, matterId: string) => matchesMoreFilters(activity, { ...NO_MORE_FILTERS, matterId }, 'me', NOW, 'm0')
    expect([fits(entry({ matterId: 'm1' }), 'm1'), fits(entry({ matterId: 'm0' }), 'm1')]).toEqual([true, false])
    expect([fits(entry({ matterId: null }), 'm0'), fits(entry({ matterId: null }), 'm1'), fits(entry({ matterId: 'm1' }), 'm0')]).toEqual([true, false, false])
    expect(moreFilterCount({ ...NO_MORE_FILTERS, matterId: 'm1' })).toBe(1)
    expect(moreFilterWords({ ...NO_MORE_FILTERS, matterId: 'm1' }, () => '', () => '090.1')).toEqual(['Matter 090.1'])
  })

  it('opens one person\'s entries by address', () => {
    expect(readFilterAddress(new URL(enteredByHref('user:1'), 'https://krh.test').searchParams.get('workstream'))).toEqual({ ...NO_MORE_FILTERS, enteredBy: 'user:1' })
    expect(readFilterAddress(null)).toBe(NO_MORE_FILTERS)
    expect(readFilterAddress('anything')).toBe(NO_MORE_FILTERS)
  })

  it('shows the number on the button, and All activity is not lit', () => {
    const staff = [{ id: 'u2', label: 'AK1 - Ann Kim' }]
    expect(renderToStaticMarkup(<WorkstreamMoreFilters filters={NO_MORE_FILTERS} staff={staff} onChange={() => {}} />)).toContain('data-kr-count="0"')
    const on = renderToStaticMarkup(<WorkstreamMoreFilters filters={{ ...NO_MORE_FILTERS, enteredBy: 'u2', openTasks: true }} staff={staff} onChange={() => {}} />)
    expect(on).toContain('More filters · 2')
    expect(on).toContain('Filters on: Entered by Ann Kim, Has open tasks')
    const bar = (unfiltered: boolean) => renderToStaticMarkup(<CommunicationActivityFilters collapsedView={false} selectedActivityTypes={[]} unfiltered={unfiltered} onChangeActivityTypes={() => {}} onToggleCollapsedView={() => {}} />)
    const all = (html: string) => /<button aria-pressed="(true|false)"[^>]*data-kr-workstream-activity-type="all"/.exec(html)?.[1]
    expect([all(bar(true)), all(bar(false))]).toEqual(['true', 'false'])
  })
})

describe('the person card', () => {
  it('offers the Employee File for oneself and to a super admin only, and an X where it is asked for', () => {
    const card = (viewer: { userId: string; role: string }, onClose?: () => void) => renderToStaticMarkup(<PersonCard name="Ann Kim" staffCode="AK1" userId="u2" viewer={viewer} onClose={onClose} />)
    expect(card({ userId: 'u2', role: 'staff' })).toContain('My Employee File')
    expect(card({ userId: 'u1', role: 'super_admin' })).toContain('Employee File (Users)')
    expect(card({ userId: 'u1', role: 'staff' })).not.toContain('Employee File')
    expect(card({ userId: 'u1', role: 'staff' })).not.toContain('person-card-close')
    expect(card({ userId: 'u1', role: 'staff' }, () => {})).toContain('person-card-close')
    expect([shortDay('2026-12-02T18:00:00.000Z', NOW), shortDay('2025-06-01T18:00:00.000Z', NOW), shortDay('x', NOW)]).toEqual(['12/2', '6/1/2025', ''])
  })
})

describe('a client\'s own WorkStream tab (web patch 706)', () => {
  it('starts with practice entries on for a practice account only, and keeps a matter asked for', () => {
    expect(clientTabFilters(false)).toEqual(NO_MORE_FILTERS)
    expect(clientTabFilters(true)).toEqual({ ...NO_MORE_FILTERS, practice: true })
    expect(clientTabFilters(true, 'm1')).toEqual({ ...NO_MORE_FILTERS, practice: true, matterId: 'm1' })
    expect(sameMoreFilters(clientTabFilters(true), { ...NO_MORE_FILTERS, practice: true })).toBe(true)
    expect(sameMoreFilters(clientTabFilters(true), NO_MORE_FILTERS)).toBe(false)
  })
})

describe('where the More filters menu opens (web patch 706)', () => {
  const view = { width: 1280, height: 720 }
  it('goes under the button, no taller than the room there', () => {
    expect(menuPlace({ left: 600, top: 100, bottom: 122 }, view)).toEqual({ left: 600, top: 125, maxHeight: 587 })
    // Half way down the window (the client tab before this patch): still under it, and it scrolls.
    expect(menuPlace({ left: 600, top: 338, bottom: 360 }, view)).toEqual({ left: 600, top: 363, maxHeight: 349 })
  })
  it('goes above it near the bottom, and never past the right edge', () => {
    expect(menuPlace({ left: 1200, top: 600, bottom: 622 }, view)).toEqual({ left: 1064, bottom: 123, maxHeight: 589 })
  })
})
