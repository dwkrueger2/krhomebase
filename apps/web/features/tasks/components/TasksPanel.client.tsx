'use client'
// file: apps/web/features/tasks/components/TasksPanel.client.tsx
/**
 * The Tasks screen (menu id `tasks`; plan `docs/10_WorkStream_Leads_Publishing_Plan.md`, stage 5; rebuilt Dec 2, 2026, web
 * patch 626, the requester). Always dark, like WorkStream. `app/page.tsx` places it in the workspace and the pop-out window
 * and passes the signed-in `viewer`.
 *
 * What it draws:
 *  - A one-line header: the name, how many are overdue, what was just done with **Undo**, and the count.
 *  - The filter bar: Mine / Everyone / one person, Open / Done, a search, "+ New task" and Expand View. Every open task is
 *    read once, so the filters and the search are worked out in the browser.
 *  - `TaskLedger`: the rows by date group, changed in place.
 *  - Beside it, the place of the record panel (`registerRecordPanelSlot`): a click on a row opens the task's card there
 *    (`TaskDetail-KRModuleCard`), which can pop out into a browser window or be closed. On screens under 1024px there is no
 *    room beside the list, so the panel opens over the page.
 *  - "+ New task" opens a new task in the same place (web patch 629, the requester; there is no task dialog).
 *
 * Data: `useTaskList`. Who (D9): every staff role reads and writes; there is no delete. Saves go to the live database, also
 * under `pnpm dev`.
 *
 * One person's or one client's tasks (web patch 625) come from the address (`?tasks=user:<id>`, `?tasks=client:<id>`; the ID
 * panel's jumps open a new tab) and show as a chip with a way out.
 *
 * Whose tasks (web patch 634, the requester, Dec 2, 2026): All, Clients, Leads or Firm. A lead's task is one on a lead's
 * WorkStream entry. With `client` the screen is the Tasks tab of one client: only its tasks, everyone's at first, and a
 * new task starts with that client.
 */

import type { TasksData } from '@krhomebase/contracts'
import { useCallback, useEffect, useRef, useState } from 'react'
import { writeShellHistory } from '@/components/shell/shellHistory'
import { useSectionPlace, useShellNavigation } from '@/components/shell/shellNavigation'
import { NEW_TASK_CODE, onShownCode, openKRCode, registerRecordPanelSlot } from '@/components/ui/codeLinks'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import workDark from '@/components/ui/WorkDark.module.css'
import type { CommunicationsViewer } from '@/features/communications/communicationTypes'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import { dueGroup, filterTasks, peopleOn } from '../taskGroups'
import { emptyTasksMessage, isTaskClosed, localToday, parseTaskFocus, type TaskFocus, type TaskOwnerKind, type TaskScope, type TaskView } from '../taskRows'
import { useTaskList } from '../useTaskList.client'
import { useTaskStaff } from '../useTaskStaff.client'
import TaskLedger, { type TaskPresentation } from './TaskLedger.client'

const SCOPE_CHOICES: ReadonlyArray<{ value: TaskScope; label: string; title: string }> = [
  { value: 'mine', label: 'Mine', title: 'Tasks you are assigned to' },
  { value: 'everyone', label: 'Everyone', title: "Everyone's tasks" },
]
const OWNER_CHOICES: ReadonlyArray<{ value: TaskOwnerKind | null; label: string; title: string }> = [
  { value: null, label: 'All', title: 'Client, lead and firm tasks' },
  { value: 'client', label: 'Clients', title: "Only clients' tasks" },
  { value: 'lead', label: 'Leads', title: "Only leads' tasks" },
  { value: 'firm', label: 'Firm', title: 'Only firm tasks (no client or lead)' },
]
const VIEW_CHOICES: ReadonlyArray<{ value: TaskView; label: string; title: string }> = [
  { value: 'open', label: 'Open', title: 'Open, in progress and waiting' },
  { value: 'done', label: 'Done', title: 'Completed and cancelled' },
]

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  shell: 'rounded-[4px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-(color:--kr-theme-text)',
  rule: 'border-(--kr-theme-line)',
  title: 'text-[14px] font-[800] leading-[1.2] text-(color:--kr-theme-text)',
  overdue: 'text-[11px] font-[700] text-(color:--kr-theme-danger)',
  count: 'rounded-[3px] bg-(--kr-theme-table-row-selected) text-[11px] font-[800] tabular-nums text-(color:--kr-theme-text)',
  status: 'min-w-0 truncate text-[11.5px] leading-[1.3] text-(color:--kr-theme-success)',
  problem: 'min-w-0 truncate text-[11.5px] font-[700] leading-[1.3] text-(color:--kr-theme-danger)',
  undo: 'min-h-[22px] cursor-pointer rounded-[3px] border border-(--kr-theme-accent) bg-transparent text-[11px] font-[900] text-(color:--kr-theme-accent) hover:bg-(--kr-theme-table-row-selected)',
  filterBar: 'bg-(--kr-theme-shell-surface)',
  filter: 'min-h-[22px] cursor-pointer rounded-[3px] border text-[11px] font-[700]',
  filterActive: 'border-(--kr-theme-accent) bg-(--kr-theme-accent) text-(color:--kr-theme-text-inverse)',
  filterIdle: 'border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-(color:--kr-theme-text) hover:border-(--kr-theme-accent)',
  option: 'bg-(--kr-theme-muted-surface) text-(color:--kr-theme-text)',
  search: 'h-[22px] rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] text-(color:--kr-theme-text) outline-none placeholder:text-(color:--kr-theme-text-muted) focus:border-(--kr-theme-accent)',
  focusChip: 'rounded-[3px] border border-(--kr-theme-orange) bg-(--kr-theme-card-surface) text-[11px] font-[700] text-(color:--kr-theme-text)',
  focusClear: 'cursor-pointer border-0 bg-transparent text-(color:--kr-theme-text-muted) hover:text-(color:--kr-theme-danger)',
  addButton: 'min-h-[24px] cursor-pointer rounded-[3px] border border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) text-[11px] font-[900] text-(color:--kr-theme-text-inverse) hover:bg-(--kr-theme-button-primary-hover-background)',
  viewButton: 'min-h-[22px] cursor-pointer border-0 bg-transparent text-[11px] font-[900] text-(color:--kr-theme-text-muted) hover:text-(color:--kr-theme-text)',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  // As tall as the working panel, so the screen is dark all the way down.
  root: 'flex min-h-full flex-col',
  shell: 'flex-1',
  text: 'm-0',
  // Room on the right for the section's pop-out button, which floats over the corner.
  header: 'py-[4px] pr-[40px] pl-[8px] gap-[8px] flex min-h-[32px] items-center border-b',
  // The result's place is always kept, so the rows never move under the pointer.
  result: 'gap-[6px] flex min-w-0 flex-1 items-center justify-end',
  undo: 'px-[8px] py-[1px]',
  count: 'px-[6px] py-[2px]',
  filterBar: 'px-[8px] py-[4px] gap-x-[8px] gap-y-[3px] flex flex-wrap items-center border-b',
  filterChoices: 'gap-x-[3px] flex items-center',
  filter: 'px-[6px] py-[1px]',
  person: 'max-w-[120px]',
  search: 'px-[6px] min-w-[120px] flex-1 md:max-w-[260px]',
  focusChip: 'px-[6px] min-h-[22px] gap-[4px] inline-flex items-center',
  focusClear: 'p-0',
  focusIcon: 'size-[10px]',
  actionGroup: 'ml-auto gap-[6px] flex shrink-0 items-center',
  addButton: 'px-[8px] py-[2px] gap-[4px] inline-flex items-center',
  body: 'p-[8px] gap-[8px] flex items-start',
  list: 'min-w-0 flex-1',
  // The record panel's place: not drawn until the panel is in it; stays in view while the rows scroll.
  slot: 'sticky top-[34px] w-[clamp(300px,32vw,460px)] shrink-0 self-start empty:hidden',
} as const

export interface TasksPanelProps {
  /** The signed-in person (`app/page.tsx`): Mine filters by this user id. Optional so the module-level panel list type-checks. */
  viewer?: CommunicationsViewer | null
  /** A first page given instead of loading one (tests draw the screen without the API). */
  initialData?: TasksData
  /** The client whose Tasks tab this is (web patch 634). */
  client?: { clientId: string; clientNumber: string | null; displayName: string } | null
}

/**
 * Renders the Tasks screen: header and filters, the task rows and the record panel's place.
 *
 * @param props - The signed-in `viewer`, the `client` of a client's tab and, for tests, a first page.
 */
export default function TasksPanel({ client = null, initialData, viewer = null }: TasksPanelProps) {
  const [scope, setScope] = useState<TaskScope>(viewer && !client ? 'mine' : 'everyone')
  const [ownerChoice, setOwnerChoice] = useState<TaskOwnerKind | null>(null)
  const [view, setView] = useState<TaskView>('open')
  const [search, setSearch] = useState('')
  // One person's or one client's tasks: from the address on arrival, a request while showing, or the Person list. Only the
  // workspace copy reads the address; one's own tasks are Mine.
  const navigation = useShellNavigation()
  const inPopout = useSectionPlace()?.place === 'popout'
  const ownsAddress = !inPopout && !client
  const ownFocus = useCallback((asked: TaskFocus | null): TaskFocus | null => (asked?.kind === 'user' && asked.id === viewer?.userId ? null : asked), [viewer?.userId])
  const [focus, setFocus] = useState<TaskFocus | null>(() => (typeof window === 'undefined' || !ownsAddress ? null : ownFocus(parseTaskFocus(new URLSearchParams(window.location.search).get('tasks')))))
  const seenRequest = useRef(navigation.subPageRequest?.nonce ?? 0)
  useEffect(() => {
    const request = navigation.subPageRequest
    if (client || !request || request.sectionId !== 'tasks' || request.nonce <= seenRequest.current) return
    seenRequest.current = request.nonce
    setFocus(ownFocus(parseTaskFocus(request.subPage)))
  }, [client, navigation.subPageRequest, ownFocus])

  // The staff: read when a row's people are opened, or to name the person in the address.
  const { staff, want: wantStaff } = useTaskStaff()
  useEffect(() => {
    if (focus?.kind === 'user') wantStaff()
  }, [focus, wantStaff])
  const focusClient = (useOptionalDataStore()?.contacts ?? []).find((contact) => focus?.kind === 'client' && contact.isClient && contact.clientId === focus.id)

  const assigneeUserId = focus ? (focus.kind === 'user' ? focus.id : null) : scope === 'mine' ? (viewer?.userId ?? null) : null
  const clientId = client?.clientId ?? (focus?.kind === 'client' ? focus.id : null)
  // One client's tasks are all of one kind.
  const owner = clientId ? null : ownerChoice
  const list = useTaskList({ view, assigneeUserId, clientId, initialData })
  const today = localToday()
  const shown = filterTasks(list.tasks, { assigneeUserId, clientId, owner, text: search })
  const overdue = view === 'open' ? shown.filter((task) => !isTaskClosed(task.status) && dueGroup(task.dueDate, today) === 'overdue').length : 0
  const people = peopleOn(client ? filterTasks(list.tasks, { assigneeUserId: null, clientId, text: '' }) : list.tasks, viewer?.userId ?? null)
  const focusLabel =
    focus?.kind === 'client'
      ? ['Client', focusClient?.clientNumber, focusClient?.clientDisplayName || focusClient?.displayName].filter(Boolean).join(' ')
      : focus
        ? (staff.find((user) => user.id === focus.id)?.displayName ?? people.find((person) => person.userId === focus.id)?.label ?? 'One person')
        : ''

  const [presentation, setPresentation] = useState<TaskPresentation>('SingleLine')
  const [overrides, setOverrides] = useState<Record<string, TaskPresentation>>({})

  // The record panel's place beside the rows, on screens wide enough for both, and the task it shows.
  const rootRef = useRef<HTMLDivElement>(null)
  const slotRef = useRef<HTMLDivElement>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  useEffect(() => onShownCode((target) => setSelectedId(target?.kind === 'task' ? target.code : null)), [])
  useEffect(() => {
    const owner = rootRef.current
    const slot = slotRef.current
    const wide = owner?.ownerDocument.defaultView?.matchMedia('(min-width: 1024px)')
    if (!owner || !slot || !wide) return undefined
    let release: (() => void) | null = null
    const offer = (): void => {
      if (wide.matches) release ??= registerRecordPanelSlot({ owner, slot })
      else {
        release?.()
        release = null
      }
    }
    offer()
    wide.addEventListener('change', offer)
    return () => {
      wide.removeEventListener('change', offer)
      release?.()
    }
  }, [])

  /** Back to Mine or Everyone; the address forgets the person or client. */
  function clearFocus(): void {
    if (!focus) return
    setFocus(null)
    if (!ownsAddress) return
    const url = new URL(window.location.href)
    url.searchParams.delete('tasks')
    writeShellHistory('replace', url)
  }

  function chooseScope(next: TaskScope): void {
    setScope(next)
    clearFocus()
  }

  return (
    <div className={`${LAYOUT_STYLES.root} ${workDark.scope}`} data-kr-id="TasksPanel" ref={rootRef}>
      <section className={`${LAYOUT_STYLES.shell} ${STYLES.shell} ${workDark.dark}`} data-kr-element="tasks-screen">
        {/* Header: the screen's name, what is overdue, the last result with Undo, and how many tasks show. */}
        <header className={`${LAYOUT_STYLES.header} ${STYLES.rule}`}>
          <h2 className={`${LAYOUT_STYLES.text} ${STYLES.title}`}>Tasks</h2>
          {overdue ? (
            <span className={STYLES.overdue} data-kr-element="tasks-overdue-count">
              {overdue} overdue
            </span>
          ) : null}
          <div className={LAYOUT_STYLES.result} data-kr-element="tasks-result">
            {list.problem ? (
              <p className={`${LAYOUT_STYLES.text} ${STYLES.problem}`} role="alert" title={list.problem}>
                {list.problem}
              </p>
            ) : list.undo ? (
              <>
                <p className={`${LAYOUT_STYLES.text} ${STYLES.status}`} role="status">
                  {list.undo.to === 'completed' ? 'Completed' : list.undo.to === 'cancelled' ? 'Cancelled' : 'Reopened'}: {list.undo.title}
                </p>
                <button className={`${LAYOUT_STYLES.undo} ${STYLES.undo}`} data-kr-action="undo-task" type="button" onClick={list.undoLast}>
                  Undo
                </button>
              </>
            ) : null}
          </div>
          <span aria-label={`${shown.length} tasks shown`} className={`${LAYOUT_STYLES.count} ${STYLES.count}`} data-kr-element="tasks-count">
            {shown.length}
          </span>
        </header>

        {/* Filter bar: whose tasks, open or done, the search, New task. */}
        <div aria-label="Task filters" className={`${LAYOUT_STYLES.filterBar} ${STYLES.filterBar} ${STYLES.rule}`} data-kr-element="tasks-filters">
          {/* Whose tasks: Mine needs the signed-in person. */}
          <div aria-label="Whose tasks" className={LAYOUT_STYLES.filterChoices} role="group">
            {viewer
              ? SCOPE_CHOICES.map((choice) => (
                  <button aria-pressed={!focus && scope === choice.value} className={`${LAYOUT_STYLES.filter} ${STYLES.filter} ${!focus && scope === choice.value ? STYLES.filterActive : STYLES.filterIdle}`} key={choice.value} title={choice.title} type="button" onClick={() => chooseScope(choice.value)}>
                    {choice.label}
                  </button>
                ))
              : null}
            <select
              aria-label="One person's tasks"
              className={`${LAYOUT_STYLES.filter} ${LAYOUT_STYLES.person} ${STYLES.filter} ${STYLES.filterIdle}`}
              data-kr-element="tasks-person"
              value={focus?.kind === 'user' ? focus.id : ''}
              onChange={(event) => (event.target.value ? setFocus({ kind: 'user', id: event.target.value }) : clearFocus())}
            >
              <option className={STYLES.option} value="">
                Person...
              </option>
              {focus?.kind === 'user' && !people.some((person) => person.userId === focus.id) ? (
                <option className={STYLES.option} value={focus.id}>
                  {focusLabel}
                </option>
              ) : null}
              {people.map((person) => (
                <option className={STYLES.option} key={person.userId} value={person.userId}>
                  {person.label}
                </option>
              ))}
            </select>
          </div>
          {/* One person's or one client's tasks, with its own way out. */}
          {focus ? (
            <span className={`${LAYOUT_STYLES.focusChip} ${STYLES.focusChip}`} data-kr-element="tasks-focus">
              {focusLabel}
              <button aria-label={`Stop showing only ${focusLabel}`} className={`${LAYOUT_STYLES.focusClear} ${STYLES.focusClear}`} title="Show my tasks again" type="button" onClick={clearFocus}>
                <KRHomebaseIcon className={LAYOUT_STYLES.focusIcon} name="close" />
              </button>
            </span>
          ) : null}
          {/* Clients', leads' or firm tasks */}
          {clientId ? null : (
            <div aria-label="Client, lead or firm tasks" className={LAYOUT_STYLES.filterChoices} data-kr-element="tasks-owner" role="group">
              {OWNER_CHOICES.map((choice) => (
                <button aria-pressed={owner === choice.value} className={`${LAYOUT_STYLES.filter} ${STYLES.filter} ${owner === choice.value ? STYLES.filterActive : STYLES.filterIdle}`} key={choice.label} title={choice.title} type="button" onClick={() => setOwnerChoice(choice.value)}>
                  {choice.label}
                </button>
              ))}
            </div>
          )}
          <div aria-label="Open or done" className={LAYOUT_STYLES.filterChoices} role="group">
            {VIEW_CHOICES.map((choice) => (
              <button aria-pressed={view === choice.value} className={`${LAYOUT_STYLES.filter} ${STYLES.filter} ${view === choice.value ? STYLES.filterActive : STYLES.filterIdle}`} key={choice.value} title={choice.title} type="button" onClick={() => setView(choice.value)}>
                {choice.label}
              </button>
            ))}
          </div>
          <input aria-label="Search these tasks" className={`${LAYOUT_STYLES.search} ${STYLES.search}`} data-kr-element="tasks-search" placeholder="Search tasks" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
          <div className={LAYOUT_STYLES.actionGroup} data-kr-element="tasks-actions">
            {list.canWrite ? (
              <button className={`${LAYOUT_STYLES.addButton} ${STYLES.addButton}`} data-kr-action="new-task" type="button" onClick={(event) => openKRCode({ kind: 'task', code: NEW_TASK_CODE, clientId: client?.clientId }, { fresh: true, from: event.currentTarget })}>
                + New task
              </button>
            ) : null}
            {/* Every row single line or expanded (as the WorkStream list); a row's chevron switches only that row. */}
            <button
              aria-pressed={presentation === 'Expanded'}
              className={STYLES.viewButton}
              data-kr-element="tasks-view-toggle"
              title={presentation === 'Expanded' ? 'Switch to single-line task rows' : 'Switch to expanded task rows'}
              type="button"
              onClick={() => {
                setPresentation(presentation === 'Expanded' ? 'SingleLine' : 'Expanded')
                setOverrides({})
              }}
            >
              {presentation === 'Expanded' ? 'Single Line' : 'Expand View'}
            </button>
          </div>
        </div>

        {/* Body: the task rows, and the record panel's place beside them (the panel puts itself in). */}
        <div className={LAYOUT_STYLES.body}>
          <div className={LAYOUT_STYLES.list}>
            <TaskLedger
              canWrite={list.canWrite}
              emptyMessage={emptyTasksMessage(focus ? 'everyone' : scope, view, search.trim() !== '', owner)}
              error={list.error}
              hasMore={list.hasMore}
              loading={list.loading}
              presentation={presentation}
              presentationOverrides={overrides}
              readCount={list.tasks.length}
              selectedId={selectedId}
              staff={staff}
              tasks={shown}
              today={today}
              view={view}
              onChangeFields={list.changeFields}
              onChangePeople={list.changePeople}
              onLoadMore={list.loadMore}
              onRetry={list.retry}
              onSelect={(task, row) => openKRCode({ kind: 'task', code: task.id }, { fresh: true, from: row })}
              onStaffWanted={wantStaff}
              onToggleRow={(task) => setOverrides((current) => ({ ...current, [task.id]: (current[task.id] ?? presentation) === 'Expanded' ? 'SingleLine' : 'Expanded' }))}
            />
          </div>
          <div className={LAYOUT_STYLES.slot} data-kr-element="tasks-panel-slot" ref={slotRef} />
        </div>
      </section>
    </div>
  )
}
