// file: apps/web/features/code-links/recordPanel.test.tsx
/**
 * The record panel (web patch 625): IDs found in plain text and in a note's HTML, an ID typed in the search, the addresses
 * its jumps open and how a new tab reads them back, the order of the open IDs, whose tasks a jump names, and the Tasks
 * address. Made-up people and ids only.
 *
 * Run: pnpm --dir apps/web exec vitest run features/code-links
 */

import type { WorkstreamActivity } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { recordPanelSlots, codeTextParts, onRecordPanelSlots, onShownCode, announceShownCode, NEW_TASK_CODE, registerRecordPanelSlot, searchedCode, type RecordPanelSlot } from '@/components/ui/codeLinks'
import KRCodeText from '@/components/ui/KRCodeText.client'
import { linkCodesInNoteHtml } from '@/features/communications/workstreamTags'
import type { KRContactRecord } from '@/features/contacts/types'
import { parseTaskFocus } from '@/features/tasks/taskRows'
import { leadHref, pageHref, readGo, recordHref, tasksHref, withoutGo } from './codeAddress'
import { RECORD_PANEL_DEPTH, contactForTarget, pushEntry, slotFor, staffName, type RecordPanelEntry } from './codeRecords'
import CodeJumps, { jumpLinks } from './components/CodeJumps.client'
import { PANEL_BODY_MARKERS, panelTitle } from './components/RecordPanel.client'
import { entryPeople } from './components/CodeRecordView.client'

describe('IDs in text', () => {
  it('finds task and WorkStream IDs, and leaves every other word', () => {
    expect(codeTextParts('See Task #T4K9QWS and ws#SHZ7GWE.')).toEqual(['See ', { target: { kind: 'task', code: 'T4K9QWS' }, label: 'Task #T4K9QWS' }, ' and ', { target: { kind: 'workstream', code: 'SHZ7GWE' }, label: 'ws#SHZ7GWE' }, '.'])
    expect(codeTextParts('Invoice #1234567, Task #abc1234, Task #T4K9QWS9')).toEqual(['Invoice #1234567, Task #abc1234, Task #T4K9QWS9'])
    // Web patch 669: a lead written as "Lead L012" (the API's note on a new lead's person).
    expect(codeTextParts('Met at the fair.\n\nSee Lead L012')).toEqual(['Met at the fair.\n\nSee ', { target: { kind: 'lead', code: 'L012' }, label: 'Lead L012' }])
    expect(codeTextParts('Leading L012, Lead l012, Lead L01')).toEqual(['Leading L012, Lead l012, Lead L01'])
    expect(codeTextParts('')).toEqual([])
    const html = renderToStaticMarkup(<KRCodeText text="Done with Task #T4K9QWS" />)
    expect(html).toContain('data-kr-code-kind="task"')
    expect(html.replace(/<[^>]+>/g, '')).toBe('Done with Task #T4K9QWS')
  })

  it('links IDs in a drawn note, but not inside a link or a tag', () => {
    const drawn = linkCodesInNoteHtml('<p>Task #T4K9QWS</p><a href="https://x.test">Task #T4K9QWS</a> <span data-ws-tag="client" data-ws-code="090">WS #SHZ7GWE</span> <span>WS #SHZ7GWE</span>')
    expect(drawn.match(/data-ws-tag="task"/g)).toHaveLength(1)
    expect(drawn.match(/data-ws-tag="workstream"/g)).toHaveLength(1)
    expect(drawn).toContain('<a href="https://x.test">Task #T4K9QWS</a>')
    expect(drawn).toContain('title="Open task T4K9QWS"')
    expect(linkCodesInNoteHtml('<p>No codes</p>')).toBe('<p>No codes</p>')
  })
})

describe('an ID typed in the search', () => {
  it('reads an ID, and not a name, a word or a phone number', () => {
    expect(searchedCode('T4K9QWS')).toEqual({ kind: 'any', code: 'T4K9QWS' })
    expect(searchedCode(' t4k9qws ')).toEqual({ kind: 'any', code: 'T4K9QWS' })
    expect(searchedCode('#abcdefg')).toEqual({ kind: 'any', code: 'ABCDEFG' })
    expect(searchedCode('ABCDEFG')).toEqual({ kind: 'any', code: 'ABCDEFG' })
    expect(searchedCode('task #T4K9QWS')).toEqual({ kind: 'task', code: 'T4K9QWS' })
    expect(searchedCode('WS SHZ7GWE')).toEqual({ kind: 'workstream', code: 'SHZ7GWE' })
    expect(searchedCode('l007')).toEqual({ kind: 'lead', code: 'L007' })
    for (const words of ['krueger', 'Example', '5550100', '090', 'Ann Example', 'task']) expect(searchedCode(words), words).toBeNull()
  })
})

describe('the jumps', () => {
  it('opens a person, then the client, then the page, each in a new tab', () => {
    const props = { people: [{ userId: 'u1', name: 'Dan Example' }, { userId: 'u2', name: 'Ann Kim' }], client: { clientId: 'cli 090', label: 'Client 090' }, page: { href: leadHref('L007'), label: 'Lead page' }, viewerId: 'u1' }
    expect(jumpLinks(props).map((link) => link.label)).toEqual(['My tasks', "Ann Kim's tasks", 'Client 090 tasks', 'Client 090 WorkStream', 'Lead page'])
    const html = renderToStaticMarkup(<CodeJumps {...props} />)
    expect(html.match(/target="_blank"/g)).toHaveLength(5)
    expect(html.match(/rel="noopener"/g)).toHaveLength(5)
    expect(renderToStaticMarkup(<CodeJumps client={null} people={[]} viewerId={null} />)).toBe('')
  })

  it('writes addresses a new tab reads back', () => {
    const read = (href: string, name: string) => new URL(href, 'https://krh.test').searchParams.get(name)
    expect(parseTaskFocus(read(tasksHref('client', 'cli:0 90'), 'tasks'))).toEqual({ kind: 'client', id: 'cli:0 90' })
    expect(parseTaskFocus(read(tasksHref('user', 'u1'), 'tasks'))).toEqual({ kind: 'user', id: 'u1' })
    expect(parseTaskFocus('everyone')).toBeNull()
    expect(parseTaskFocus(null)).toBeNull()
    const href = pageHref({ kind: 'client', code: 'cli_090' }, 'workstream')
    expect(readGo(new URL(href, 'https://krh.test').search)).toEqual({ kind: 'client', code: 'cli_090', clientId: null, tab: 'workstream' })
    expect(readGo(new URL(pageHref({ kind: 'matter', code: 'm1', clientId: 'cli_090' }), 'https://krh.test').search)).toEqual({ kind: 'matter', code: 'm1', clientId: 'cli_090', tab: null })
    expect(readGo('?go=task&goId=T4K9QWS')).toBeNull()
    // The address the API answers for an AI's entry (docs/25).
    expect(readGo('?go=workstream&goId=SHZ7GWE')).toEqual({ kind: 'workstream', code: 'SHZ7GWE', clientId: null, tab: null })
    expect(withoutGo('https://krh.test/?go=workstream&goId=SHZ7GWE').search).toBe('')
    // FB-0030: Entry Context's codes open a new tab: a client's or matter's WorkStream, a contact's page, a lead, a user's tasks.
    expect(readGo(new URL(recordHref({ kind: 'matter', code: 'm1', clientId: 'cli_090' }, 'workstream')!, 'https://krh.test').search)).toEqual({ kind: 'matter', code: 'm1', clientId: 'cli_090', tab: 'workstream' })
    expect(recordHref({ kind: 'client', code: '090' }, 'workstream')).toBe(pageHref({ kind: 'client', code: '090' }, 'workstream'))
    expect(recordHref({ kind: 'contact', code: 'IC12345' }, 'workstream')).toBe(pageHref({ kind: 'contact', code: 'IC12345' }))
    expect([recordHref({ kind: 'lead', code: 'L007' }), recordHref({ kind: 'user', code: 'u1' }), recordHref({ kind: 'task', code: 'T4K9QWS' })]).toEqual([leadHref('L007'), tasksHref('user', 'u1'), null])
    expect(withoutGo(`https://krh.test${href}`).search).toBe('?section=contacts')
  })

  it('names the people an entry is assigned to, else its writer', () => {
    const staff = [{ id: 'u2', label: 'AK1 - Ann Kim', displayName: 'Ann Kim', staffCode: 'AK1' }]
    const entry = (extra: Partial<WorkstreamActivity>) => ({ assigneeUserIds: [], performedByUserId: 'u1', performedByLabel: 'DE1 - Dan Example', ...extra }) as unknown as WorkstreamActivity
    expect(entryPeople(entry({ assigneeUserIds: ['u2', 'gone'] }), staff)).toEqual([{ userId: 'u2', name: 'Ann Kim' }])
    expect(entryPeople(entry({}), staff)).toEqual([{ userId: 'u1', name: 'Dan Example' }])
    expect(staffName('Ann Kim')).toBe('Ann Kim')
  })
})

describe('the open IDs', () => {
  const entry = (key: number, code: string): RecordPanelEntry => ({ key, target: { kind: 'task', code } })

  it('puts an ID on top, ignores the one already there, and keeps a limited number', () => {
    const one = pushEntry([], entry(1, 'T4K9QWS'))
    expect(pushEntry(one, entry(2, 't4k9qws'))).toEqual(one)
    expect(pushEntry(one, entry(3, 'OTHER12')).map((open) => open.key)).toEqual([1, 3])
    let many: RecordPanelEntry[] = []
    for (let key = 1; key <= RECORD_PANEL_DEPTH + 3; key += 1) many = pushEntry(many, entry(key, `CODE${key}`))
    expect(many).toHaveLength(RECORD_PANEL_DEPTH)
    expect(many[0]!.key).toBe(4)
  })

  it('titles the panel and finds the contact that shows a record', () => {
    expect(panelTitle({ kind: 'task', code: 'T4K9QWS' })).toBe('Task T4K9QWS')
    expect(panelTitle({ kind: 'task', code: NEW_TASK_CODE })).toBe('New task')
    expect(panelTitle({ kind: 'workstream', code: 'SHZ7GWE' })).toBe('WorkStream entry SHZ7GWE')
    expect(panelTitle({ kind: 'client', code: 'cli_1' })).toBe('Client')
    const contacts = [{ id: 'ent_1', isClient: true, clientId: 'cli_1', clientNumber: '090', relatedMatters: [{ id: 'm1' }] }] as unknown as KRContactRecord[]
    expect(contactForTarget(contacts, { kind: 'client', code: '090' })?.id).toBe('ent_1')
    expect(contactForTarget(contacts, { kind: 'matter', code: 'm1' })?.id).toBe('ent_1')
    expect(contactForTarget(contacts, { kind: 'matter', code: 'm2', clientId: 'cli_1' })?.id).toBe('ent_1')
    expect(contactForTarget(contacts, { kind: 'contact', code: 'nope' })).toBeNull()
  })
})

describe('where the panel goes (web patch 626)', () => {
  const page = {} as Document
  const slot = (inside: unknown, owner: Document): RecordPanelSlot => ({ owner: { contains: (element: unknown) => element === inside, ownerDocument: owner }, slot: {} }) as unknown as RecordPanelSlot

  it('marks a task with TaskDetail-KRModuleCard', () => {
    expect(PANEL_BODY_MARKERS.task).toBe('TaskDetail-KRModuleCard')
    expect(new Set(Object.values(PANEL_BODY_MARKERS)).size).toBe(8)
  })

  it('uses the place of the screen it was followed in, else the main window\'s, else none', () => {
    const row = {} as Element
    const main = slot('other', page)
    const popped = slot(row, {} as Document)
    expect(slotFor([main, popped], row, page)).toBe(popped)
    expect(slotFor([popped, main], null, page)).toBe(main)
    expect(slotFor([popped], null, page)).toBeNull()
  })

  it('tells when a place comes and goes, and what is on show', () => {
    let told = 0
    const stop = onRecordPanelSlots(() => (told += 1))
    const entry = slot(null, page)
    const release = registerRecordPanelSlot(entry)
    expect(recordPanelSlots()).toEqual([entry])
    release()
    expect([told, recordPanelSlots().length]).toEqual([2, 0])
    stop()
    const seen: Array<string | null> = []
    const end = onShownCode((target) => seen.push(target?.code ?? null))
    announceShownCode({ kind: 'task', code: 'T4K9QWS' })
    announceShownCode(null)
    end()
    expect(seen).toEqual([null, 'T4K9QWS', null])
  })
})
