'use client'
// file: apps/web/features/communications/components/ClientWorkstreamTab.client.tsx
/**
 * The WorkStream tab of an open client (plan 10, stage 4): loads the client's entries and the staff list, and draws
 * `WorkstreamActivityLedger` with the selected entry's `WorkstreamSummaryCard`, Add activity and Email. Replaces the
 * adapter and handlers in the old `modules/contacts/components/ContactDetailWorkspace.client.tsx`
 * (`buildContactWorkstreamProps`, `createContactWorkstreamActivity`, `updateWorkstreamActivity`, ...).
 *
 * Calls (`../api.client.ts`): `GET /v1/workstream?clientId=` (50 a page, newest first; a type filter adds
 * `subgroup`), `GET /v1/workstream/assignees`, `POST /v1/workstream`, `PATCH` and `DELETE /v1/workstream/{wsid}`, the
 * move route through `WorkstreamReassignDialog`, and the email routes through `WorkstreamEmailDialog`.
 *
 * Changes from the old tab:
 *  - One list call instead of seven (one per type); entries arrive newest first with their own matter (D10, D12).
 *  - A saved, changed, reassigned or emailed entry is put into the list from the API's reply (the old screen built a
 *    stand-in row with "Just now" labels); a reassigned entry that left this client leaves the list.
 *  - Every staff role may add and change entries (D9); Delete entry is for a super admin; Email for a client account.
 *  - The contacts feature passes the client's matters (`useClientMatters`), so the matter choices need no request.
 *
 * Saves go to the live database, also under `pnpm dev`.
 *
 * Changed Nov 18, 2026 (FB-0016, FB-0017, web patch 570): a row's double-click opens its full view; an edit sends
 * every type chosen and, with Task, the task's people; a task the API could not make or reassign (`taskError`)
 * keeps the saved entry and says so.
 *
 * Changed Nov 18, 2026 (web patch 571): the client's whole WorkStream loads once (100 a request until the last) and
 * the SHOW buttons filter it in the browser, so pressing one never shows the spinner; + AddActivity opens the entry
 * dialog (`WorkstreamEntryDialog`), empty, instead of the old Add activity dialog; the tab carries `panelColors`.
 *
 * Changed Nov 30, 2026 (web patch 596, the requester: edit without a pop-up):
 *  - An expanded row shows the entry's full view in place (`WorkstreamEntryDialog` with `inline`), with a pencil that
 *    goes straight to the editor. A row's double-click, the card's Open full view and its Edit note open the entry in
 *    its row (`showInPlace`); the edit pop-up is no longer used here (it stays for + AddActivity and a followed WSID).
 *  - A row being edited reports its unsaved change (`dirtyIds`); folding it from outside (its chevron, Single Line, a
 *    SHOW filter that would hide it) asks "Leave without saving?" (Leave, Stay) first.
 *  - The SHOW filter takes several types at once (the shared `WorkstreamTypeButtons`).
 *
 * Changed Dec 4, 2026 (FB-0030, web patch 649, the requester): the same **More filters** as the Workstream section, after
 * the SHOW buttons, with one more, **Matter** (the client's matters, `.0` first; the `.0` keeps the older entries saved
 * without a matter). All clears them. The list is filtered in the browser, as the SHOW buttons are. A matter code
 * followed from Entry Context opens this tab in a new browser tab filtered to that matter (`requestedMatter`).
 *
 * Changed Dec 7, 2026 (web patch 680, Leads stage E, the requester): Entry Context (`CommunicationAttributionPanel`)
 * under the selected entry's card, for that entry (its client, matter and tags, with Copy and Insert), and under the
 * editor while an entry is added or edited here (`entryContextClientId`). Layout polish is left for later.
 *
 * Changed Dec 7, 2026 (web patch 681, Leads stage D, the requester: "Go ahead with stage D"): the Workstream section's
 * composer (`CommunicationComposer` with `useWorkstreamComposer`) sits above the ledger, fixed to this client, in place
 * of the + AddActivity pop-up. It brings the browser draft for this client, the slash commands and help line, the
 * types, tasks, the date of the work and the matter list (this client's, `.0` first; no matter chosen saves to the
 * `.0`). While no entry is selected, the card's column shows the composer's Entry Context with its Billing note and
 * New contact box; working in the composer clears the selection, as in the Workstream section. The editor tour's flag
 * is on the composer. Email, the ledger, in-row editing and the entry dialog for edits stay.
 *
 * Changed Dec 13, 2026 (web patch 706, the requester: "We should have the client's workstream tab follow the WorkStream tab
 * where the right column is the Entry Context and the feed is below the composer"; "this should match DRY principles"):
 *  - The tab is now laid out as the Workstream section is, with the same parts: the filter row stays in view at the top
 *    (`CommunicationActivityFilters`, Email at its right end), then `WorkstreamColumns` (the composer with the list under
 *    it, and Entry Context at the right). Pressing a name chip, the person card and the help tours come from the same
 *    shared code (`useWorkstreamColumns`, `useWorkstreamTours`), limited to this client.
 *  - One-line rows stay (the requester). The selected entry's card sits over Entry Context, with the feed's own tools;
 *    the Hide / Details tab beside the rows is gone.
 *  - A practice account's tab starts with More filters, Practice accounts, on (`clientTabFilters`), so its entries show;
 *    All activity and Clear go back to that. Turning it off hides them, and the band says so.
 *  - Lead and Internal are greyed on its composer: an entry here goes to this client and its matters.
 *
 * LeadStream (docs/28, web patch 723, the requester, Dec 24, 2026): the entries written while the client was a lead stay on the lead and are read with the
 * client's (`leadStream`). The **LeadStream** toggle shows or hides them here, in the LeadStream colors: hidden at first
 * for a client, shown while a proposal is out (`leadStreamShown`). The client's own first entry says which lead it was.
 */

import type { Matter, WorkstreamActivity, WorkstreamAssignee } from '@krhomebase/contracts'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import { subscribeWorkstreamEntries } from '../workstreamEntryNews.client'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import type { KRContactRecord } from '@/features/contacts/types'
import { subscribeChanges } from '@/features/changes/changeFeed.client'
import { withTaskChange } from '@/features/tasks/entryTasks'
import { onTaskChanged } from '@/features/tasks/taskChanges'
import { L } from '@/lib/KRUtilities'
import { deleteWorkstreamEntry, fetchWorkstream, fetchWorkstreamAssignees, fetchWorkstreamEntry, updateWorkstreamEntry } from '../api.client'
import { mergeFreshEntries } from '../freshEntries'
import { communicationUserFromViewer, type CommunicationsViewer } from '../communicationTypes'
import { useWorkstreamComposer } from '../useWorkstreamComposer.client'
import { useWorkstreamColumns } from '../useWorkstreamColumns.client'
import { useWorkstreamTours } from '../useWorkstreamTours.client'
import { clientTabFilters, matchesMoreFilters, moreFilterCount, sameMoreFilters, showsWipView, withWipView, type WorkstreamMoreFilters as MoreFilters } from '../workstreamFilters'
import WorkstreamWipView from './WorkstreamWipView.client'
import { generalMatterNumber, isLeadStreamEntry, ledgerRowFromActivity, mergeSavedActivity, rowMatchesFilter, type LedgerActivityFilter, type LedgerActivityRow, type LedgerRowPresentation } from '../workstreamLedgerRows'
// Read, not only imported: a CSS module imported for its side effect is left out of the production build (web patch 554).
import communicationColors from './Communications.module.css'
import WorkstreamActivityLedger from './WorkstreamActivityLedger.client'
import WorkstreamEmailDialog, { type WorkstreamEmailSentResult } from './WorkstreamEmailDialog.client'
import CommunicationActivityFilters from './CommunicationActivityFilters.client'
import WorkstreamColumns from './WorkstreamColumns.client'
import WorkstreamEntryDialog from './WorkstreamEntryDialog.client'
import WorkstreamMoreFilters from './WorkstreamMoreFilters.client'
import { PracticeBand } from '@/components/ui/PracticeMark.client'
import WorkstreamSummaryCard, { type WorkstreamSummaryUpdate } from './WorkstreamSummaryCard.client'
import WorkstreamReassignDialog from './WorkstreamReassignDialog.client'

/** Which entry was last asked to open in its row, and how (the editor, or the comment box); counted so it can open again. */
interface InPlaceRequest {
  id: string
  edit: boolean
  reply: boolean
  count: number
}

/** Entries per request while the whole list loads (the API's most). */
export const CLIENT_WORKSTREAM_PAGE_SIZE = 100

/** At most this many requests for one client (10,000 entries), so a broken cursor can never loop for ever. */
export const CLIENT_WORKSTREAM_MAX_PAGES = 100

const NO_CONTACTS: readonly KRContactRecord[] = []

export interface ClientWorkstreamTabProps {
  clientId: string
  clientNumber: string | null
  /** The client account's name, for the header and the email greeting. */
  displayName: string
  /** The client's matters (from `useClientMatters`); empty while they load. */
  matters: readonly Matter[]
  /** The signed-in person (`app/page.tsx`); without it the default assignee is the API's (the person saving). */
  viewer?: CommunicationsViewer | null
  /** A matter to filter to (Entry Context's matter code, FB-0030); `count` grows with each request, so a repeat applies. */
  requestedMatter?: { matterId: string; count: number } | null
  /** The client is a practice account (web patch 698; docs/19): More filters, Practice accounts, starts on here (web patch 706). */
  isPractice?: boolean
  /** LeadStream entries show at first (docs/28): while a proposal is out. */
  leadStreamShown?: boolean
}

/** The matter's sequence after the point (`306.12` → 12), for `.0` first. */
function matterSequence(matter: Matter): number {
  const sequence = Number(matter.matterNumber.split('.').pop())
  return Number.isFinite(sequence) ? sequence : Number.MAX_SAFE_INTEGER
}

/** The error's own sentence (the API helpers give plain sentences), or a fallback. */
function reason(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

/** Spacing for the notices above the filter row, and Email in it. */
const LAYOUT_STYLES = {
  notice: 'mb-[4px]',
  email: 'px-[8px] py-[2px] gap-[4px] inline-flex items-center',
  emailIcon: 'size-[12px]',
} as const

/** The dark WorkStream surface, the task notice (a short warning line in the danger color) and Email. */
const STYLES = {
  panel: 'rounded-[4px] bg-(--kr-theme-communication-surface) text-(color:--kr-theme-communication-text)',
  email:
    'min-h-[22px] cursor-pointer rounded-[3px] border border-(--kr-theme-communication-accent-strong) bg-transparent text-[11px] font-[800] text-(color:--kr-theme-communication-accent) hover:bg-(--kr-theme-communication-reaction-surface) disabled:cursor-not-allowed disabled:opacity-50',
  notice: 'text-[11px] font-[700] text-(color:--kr-theme-danger)',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** The sentence for a saved entry whose task could not be made or reassigned (FB-0017). */
export function taskProblemSentence(taskError: string): string {
  return `The entry was saved, but its task on the Tasks screen was not (${taskError}). Save it again to try once more.`
}

/** Renders a client's WorkStream tab. */
export default function ClientWorkstreamTab({ clientId, clientNumber, displayName, isPractice = false, leadStreamShown = false, matters, requestedMatter = null, viewer = null }: ClientWorkstreamTabProps) {
  const contacts = useOptionalDataStore()?.contacts ?? NO_CONTACTS
  // The SHOW filter: the types shown, empty for All (web patch 596: several at once).
  const [filter, setFilter] = useState<LedgerActivityFilter>([])
  // More filters (FB-0030): the Workstream section's, with Matter; a requested matter starts it.
  const [moreFilters, setMoreFilters] = useState<MoreFilters>(() => clientTabFilters(isPractice, requestedMatter?.matterId))
  const [activities, setActivities] = useState<WorkstreamActivity[]>([])
  // The LeadStream toggle (docs/28); it follows the client's stage until the person presses it.
  const [leadStreamChoice, setLeadStreamChoice] = useState<boolean | null>(null)
  const leadStreamOn = leadStreamChoice ?? leadStreamShown
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [assignees, setAssignees] = useState<WorkstreamAssignee[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [presentation, setPresentation] = useState<LedgerRowPresentation>('SingleLine')
  const [overrides, setOverrides] = useState<Record<string, LedgerRowPresentation>>({})
  const [emailOpen, setEmailOpen] = useState(false)
  // Web patch 596: the entry last asked to open in its row (a double-click, or the card's tools).
  const [inPlace, setInPlace] = useState<InPlaceRequest>({ id: '', edit: false, reply: false, count: 0 })
  // Rows whose in-place edit holds an unsaved change, and what waits for "Leave without saving?".
  const [dirtyIds, setDirtyIds] = useState<ReadonlySet<string>>(() => new Set())
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null)
  // A new entry saved without its task (FB-0017): said above the ledger until the next save.
  const [taskNotice, setTaskNotice] = useState<string | null>(null)
  const requestRef = useRef(0)
  // The composer's status sentence (web patch 681).
  const [composerStatus, setComposerStatus] = useState<string | null>(null)
  // The selected entry's + Task and Reassign (web patch 706).
  const [addingTaskTo, setAddingTaskTo] = useState<string | null>(null)
  const [reassignId, setReassignId] = useState<string | null>(null)

  // A practice account's own tab shows its entries (the requester, web patch 706). It may be known only once they are read.
  const practice = isPractice || activities.some((activity) => activity.clientIsPractice)
  const tabFilters = useMemo(() => clientTabFilters(practice), [practice])
  useEffect(() => {
    if (practice) setMoreFilters((current) => (current.practice ? current : { ...current, practice: true }))
  }, [practice])

  const sortedMatters = useMemo(() => [...matters].sort((left, right) => matterSequence(left) - matterSequence(right)), [matters])
  const generalMatter = sortedMatters.find((matter) => matter.isGeneralMatter) ?? sortedMatters.find((matter) => matterSequence(matter) === 0) ?? null
  // The composer's matter list: this client's matters, `.0` first (web patch 681).
  const matterChoices = useMemo(() => sortedMatters.map((matter) => ({ id: matter.id, number: matter.matterNumber, label: matter.title })), [sortedMatters])
  const composerContext = useMemo(() => ({ clientId }), [clientId])
  const currentUser = useMemo(() => communicationUserFromViewer(viewer), [viewer])
  const composer = useWorkstreamComposer({
    context: composerContext,
    viewer,
    currentUser,
    contacts,
    matters: matterChoices,
    onStatus: setComposerStatus,
    onSaved: ({ activity, forBilling, taskError }) => {
      // A note sent by Create Billing Entry is not selected, so its billing dialog (in Entry Context) stays open.
      keep(activity, !forBilling)
      setTaskNotice(taskError ? taskProblemSentence(taskError) : null)
    },
  })

  // Every entry of the client, once (web patch 571): page after page until the last, so the SHOW buttons filter the
  // list in the browser and never ask again. Again only for another client or Try again (a later reply wins).
  useEffect(() => {
    const request = ++requestRef.current
    setLoading(true)
    setError(null)
    void (async () => {
      try {
        const all: WorkstreamActivity[] = []
        let cursor: string | undefined
        for (let page = 0; page < CLIENT_WORKSTREAM_MAX_PAGES; page += 1) {
          const data = await fetchWorkstream({ clientId, leadStream: 'true', limit: CLIENT_WORKSTREAM_PAGE_SIZE, cursor })
          if (request !== requestRef.current) return
          all.push(...data.activities.filter((activity) => !all.some((known) => known.wsid === activity.wsid)))
          if (!data.nextCursor) break
          cursor = data.nextCursor
        }
        setActivities(all)
        L(`[CLIENT_WORKSTREAM:140] loaded clientId=${clientId} entries=${all.length}`)
      } catch (caught) {
        if (request !== requestRef.current) return
        L(`[CLIENT_WORKSTREAM:143] list failed clientId=${clientId}`)
        setActivities([])
        setError(reason(caught, 'The WorkStream could not be read.'))
      } finally {
        if (request === requestRef.current) setLoading(false)
      }
    })()
  }, [clientId, reloadKey])

  // Web patch 692 (the requester, Dec 9, 2026: "the workstream was not getting updated without a refresh"): another
  // person's entry or task for this client is read again quietly: the first page (100 entries, newest first) merged
  // into the list, rows with an unsaved change in place left as they are. No spinner; nothing while a load runs.
  const quietRef = useRef({ loading: true, leads: false, keep: new Set<string>() as ReadonlySet<string> })
  const leadEntries = useMemo(() => activities.filter(isLeadStreamEntry), [activities])
  quietRef.current = { loading, leads: leadEntries.length > 0, keep: dirtyIds }
  useEffect(
    () =>
      subscribeChanges((news) => {
        const touches = news.everything || news.changes.some((change) => change.area === 'workstream' && (change.clientId === clientId || (!change.clientId && quietRef.current.leads)))
        if (!touches || quietRef.current.loading) return
        const request = requestRef.current
        fetchWorkstream({ clientId, leadStream: 'true', limit: CLIENT_WORKSTREAM_PAGE_SIZE })
          .then((data) => {
            if (request !== requestRef.current) return
            setActivities((current) => mergeFreshEntries(current, data.activities, quietRef.current.keep, !data.nextCursor))
            L(`[CLIENT_WORKSTREAM:quiet] reloaded clientId=${clientId} entries=${data.activities.length}`)
          })
          .catch(() => L(`[CLIENT_WORKSTREAM:quiet] quiet reload failed clientId=${clientId}`))
      }),
    [clientId],
  )

  // A task saved anywhere in this window shows under its entry; an entry moved to another client leaves (web patch 630).
  useEffect(
    () => onTaskChanged((task) => setActivities((current) => current.map((activity) => withTaskChange(activity, task)).filter((activity) => activity.clientId === clientId || isLeadStreamEntry(activity)))),
    [clientId],
  )

  // The staff list for the assignee choices, once.
  useEffect(() => {
    let cancelled = false
    fetchWorkstreamAssignees()
      .then((data) => {
        if (!cancelled) setAssignees(data.users)
      })
      .catch(() => {
        L(`[CLIENT_WORKSTREAM:121] assignees failed clientId=${clientId}`)
      })
    return () => {
      cancelled = true
    }
  }, [clientId])

  // A matter asked for again while the tab is open (another matter code followed).
  const requestCount = requestedMatter?.count ?? 0
  useEffect(() => {
    if (requestedMatter) setMoreFilters(clientTabFilters(practice, requestedMatter.matterId))
    // Only a new request applies; the matter id travels with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestCount])

  // The More filters work on the loaded list too (FB-0030); the .0 matter keeps the entries saved without a matter.
  const viewerId = viewer?.userId ?? null
  const shown = useMemo(() => {
    const listed = leadStreamOn || !leadEntries.length ? activities : activities.filter((activity) => !isLeadStreamEntry(activity))
    // Practice accounts (web patch 698): their entries show while More filters, Practice accounts, is on (here it starts on).
    if (!moreFilterCount(moreFilters) && !listed.some((activity) => activity.clientIsPractice)) return listed
    const now = new Date()
    return listed.filter((activity) => matchesMoreFilters(activity, moreFilters, viewerId, now, generalMatter?.id ?? null))
  }, [activities, generalMatter?.id, leadEntries, leadStreamOn, moreFilters, viewerId])
  const allRows = useMemo<LedgerActivityRow[]>(() => shown.map((activity) => ledgerRowFromActivity(activity, clientNumber)), [shown, clientNumber])
  // The SHOW filter works on the loaded list: an entry shows under each of its types.
  const rows = useMemo(() => allRows.filter((row) => rowMatchesFilter(row, filter)), [allRows, filter])
  const assigneeOptions = useMemo(() => assignees.map((user) => ({ id: user.id, label: user.label })), [assignees])
  // The selected entry, while it is listed; its card is not drawn while the entry is open in its own row.
  const selectedRow = rows.find((row) => row.id === selectedId) ?? null
  const selectedOpen = selectedRow !== null && (overrides[selectedRow.id] ?? presentation) === 'Expanded'

  // The right column's place, the person card and chip following, shared with the Workstream section (web patch 706).
  const composing = { clientId, matterId: composer.matter?.id ?? null }
  const columns = useWorkstreamColumns({
    contacts,
    staff: assigneeOptions,
    activityOf: (wsid) => activities.find((activity) => activity.wsid === wsid) ?? null,
    composing: { ...composing, html: composer.composerHtml },
    onSelectEntry: setSelectedId,
  })
  const tours = useWorkstreamTours({ host: columns.root, loaded: !loading, hasEntries: rows.length > 0 })

  /** Records whether a row's in-place edit holds an unsaved change (no new state when nothing changed). */
  const markDirty = useCallback((id: string, dirty: boolean) => {
    setDirtyIds((current) => {
      if (current.has(id) === dirty) return current
      const next = new Set(current)
      if (dirty) next.add(id)
      else next.delete(id)
      return next
    })
  }, [])

  /** Runs `action` at once, or after "Leave without saving?" when it would fold a row holding a change. */
  function guardFold(action: () => void, rowIds?: readonly string[]): void {
    const affected = (rowIds ?? [...dirtyIds]).filter((id) => dirtyIds.has(id))
    if (!affected.length) {
      action()
      return
    }
    setPendingLeave(() => () => {
      setDirtyIds((current) => new Set([...current].filter((id) => !affected.includes(id))))
      action()
    })
  }

  /** Opens an entry in its own row: expanded, selected, and with `edit` straight in the editor, `reply` in the comment box. */
  function showInPlace(id: string, edit: boolean, reply = false): void {
    setSelectedId(id)
    setOverrides((current) => ({ ...current, [id]: 'Expanded' }))
    // A row already holding a change keeps it (a new request would start the form again).
    if (dirtyIds.has(id)) return
    setInPlace((current) => ({ id, edit, reply, count: current.count + 1 }))
  }

  /** Folds one row back to its single line. */
  function fold(id: string): void {
    markDirty(id, false)
    setOverrides((current) => ({ ...current, [id]: 'SingleLine' }))
  }

  // An entry read again on this page (web patch 697: a billing entry saved from it) is put in place, not selected.
  useEffect(
    () =>
      subscribeWorkstreamEntries((activity) => {
        if (activity.clientId === clientId || isLeadStreamEntry(activity)) setActivities((current) => (current.some((entry) => entry.wsid === activity.wsid) ? mergeSavedActivity(current, activity, clientId) : current))
      }),
    [clientId],
  )

  /** Puts a saved entry into the list and selects it. */
  function keep(saved: WorkstreamActivity, select = true): void {
    setActivities((current) => mergeSavedActivity(current, saved, clientId))
    if (select && saved.clientId === clientId) setSelectedId(saved.wsid)
  }

  async function update(wsid: string, change: WorkstreamSummaryUpdate): Promise<void> {
    const { activity, taskError } = await updateWorkstreamEntry(wsid, change)
    keep(activity)
    setTaskNotice(null)
    if (taskError) {
      L(`[CLIENT_WORKSTREAM:180] task not saved wsid=${wsid} code=${taskError}`)
      // The entry is saved; the editor shows the sentence and stays open for another try.
      throw new Error(taskProblemSentence(taskError))
    }
  }

  async function remove(wsid: string): Promise<void> {
    await deleteWorkstreamEntry(wsid)
    setActivities((current) => current.filter((activity) => activity.wsid !== wsid))
    setSelectedId((current) => (current === wsid ? null : current))
  }

  /** A sent email's Emails entry is read back from the API so the row shows what was saved. */
  function emailed(result: WorkstreamEmailSentResult): void {
    setEmailOpen(false)
    if (!result.wsid) return
    fetchWorkstreamEntry(result.wsid)
      .then(({ activity }) => keep(activity))
      .catch(() => setReloadKey((key) => key + 1))
  }

  const reassignRow = reassignId ? (allRows.find((row) => row.id === reassignId) ?? null) : null
  const clientLabel = clientNumber ? `Client ${clientNumber}` : displayName
  const matterLine = sortedMatters.length ? sortedMatters.map((matter) => `Matter ${matter.matterNumber}`).join(' · ') : (generalMatterNumber(clientNumber) ? `Matter ${generalMatterNumber(clientNumber)}` : 'No matters attached')

  return (
    // panelColors: the WorkStream type colors for the filter buttons, the row letters and the card's type chips.
    <div className={`${STYLES.panel} ${communicationColors.panelColors}`} data-kr-id={`ClientWorkstreamTab-${clientNumber ?? clientId}`} ref={columns.rootRef} style={columns.style}>
      {/* A saved entry whose task was not made (FB-0017); Edit and save it again to try once more. */}
      {taskNotice ? (
        <p className={`${LAYOUT_STYLES.notice} ${STYLES.notice}`} data-kr-element="workstream-task-notice" role="alert">
          {taskNotice}
        </p>
      ) : null}
      {/* A practice account (web patch 698; docs/19): its entries show here from the start (web patch 706), and the
          striped band says why they are not in the firm's Workstream, or that the filter was turned off here. */}
      {practice ? (
        <div className={LAYOUT_STYLES.notice}>
          <PracticeBand element="client-workstream-practice-notice">
            {moreFilters.practice
              ? 'Its entries show here. The Workstream section hides them unless More filters, Practice accounts, is on. Emails go only to staff.'
              : 'Its entries are hidden: More filters, Practice accounts, is off. Turn it on to see them. Emails go only to staff.'}
          </PracticeBand>
        </div>
      ) : null}
      {/* The Workstream section's filter row, in view while the tab scrolls (web patch 706), with the client's LeadStream */}
      <CommunicationActivityFilters
        actions={
          <button className={`${LAYOUT_STYLES.email} ${STYLES.email}`} data-kr-element="workstream-email" type="button" onClick={() => setEmailOpen(true)}>
            <KRHomebaseIcons.Mail className={LAYOUT_STYLES.emailIcon} /> Email
          </button>
        }
        barRef={columns.barRef}
        collapsedView={presentation === 'SingleLine'}
        leadStream={{
          shown: leadStreamOn,
          count: leadEntries.length,
          onToggle: () =>
            guardFold(() => {
              setLeadStreamChoice(!leadStreamOn)
              setSelectedId(null)
            }),
        }}
        moreFilters={
          <WorkstreamMoreFilters
            clearTo={tabFilters}
            filters={moreFilters}
            matters={sortedMatters.map((matter) => ({ id: matter.id, number: matter.matterNumber, title: matter.title }))}
            staff={assigneeOptions}
            onChange={(next) =>
              guardFold(() => {
                setMoreFilters(next)
                setSelectedId(null)
              })
            }
          />
        }
        selectedActivityTypes={filter}
        unfiltered={sameMoreFilters(moreFilters, tabFilters)}
        onAll={() =>
          guardFold(() => {
            setFilter([])
            setMoreFilters(tabFilters)
            setSelectedId(null)
          })
        }
        onChangeActivityTypes={(next) =>
          guardFold(() => {
            // Web patch 697: WIP is a view of its own (the billing entries made), never mixed with other types.
            setFilter((current) => withWipView(current, next))
            setSelectedId(null)
          })
        }
        onToggleCollapsedView={() =>
          guardFold(() => {
            setPresentation((current) => (current === 'SingleLine' ? 'Expanded' : 'SingleLine'))
            setOverrides({})
          })
        }
      />
      {/* The composer, fixed to this client (web patch 681), over its entries, with Entry Context beside them */}
      <WorkstreamColumns
        assigneeOptions={assigneeOptions}
        columns={columns}
        composer={composer}
        composing={composing}
        contacts={contacts}
        contextTourButton={tours.contextButton}
        currentUser={currentUser}
        editorTourButton={tours.editorButton}
        selected={selectedRow?.activity ?? null}
        selectedCard={
          selectedRow && !selectedOpen ? (
            <WorkstreamSummaryCard key={selectedRow.id} row={selectedRow} onAddTask={() => setAddingTaskTo(selectedRow.id)} onReassign={() => setReassignId(selectedRow.id)} onShowInPlace={(edit, reply) => showInPlace(selectedRow.id, edit, reply)} />
          ) : null
        }
        statusBusy={composer.saving}
        statusMessage={composerStatus ?? `New entries go to ${clientLabel}; with no matter chosen, to its matter 0.`}
        viewer={viewer}
        onNewEntry={() => setSelectedId(null)}
      >
        <WorkstreamActivityLedger
          addingTaskTo={addingTaskTo}
          contextLabel={`${clientLabel} · ${matterLine}`}
          emptyMessage={practice && !moreFilters.practice ? 'Entries of this practice account are hidden. Turn on More filters, Practice accounts, to see them.' : activities.length ? 'No entries fit these filters.' : 'No WorkStream entries yet.'}
          error={error}
          listView={showsWipView(filter) ? <WorkstreamWipView clientId={clientId} /> : undefined}
          hasMore={false}
          loading={loading}
          loadingMore={false}
          presentation={presentation}
          presentationOverrides={overrides}
          renderExpanded={(row) => (
            // The entry's full view in its expanded row, with the pencil straight to the editor (web patch 596).
            <WorkstreamEntryDialog
              key={`${row.id}-${inPlace.id === row.id ? inPlace.count : 0}`}
              activity={row.activity}
              assigneeOptions={assigneeOptions}
              billingNoteClientId={isLeadStreamEntry(row.activity) ? undefined : clientId}
              canDelete={viewer?.role === 'super_admin'}
              clientNumber={clientNumber}
              contacts={contacts}
              focusComment={inPlace.id === row.id && inPlace.reply}
              inline
              viewerUserId={viewer?.userId ?? null}
              startEditing={inPlace.id === row.id && inPlace.edit}
              onClose={() => fold(row.id)}
              onDelete={remove}
              onDirtyChange={(dirty) => markDirty(row.id, dirty)}
              onNoteTagsChange={(html) => columns.noteTagsChanged(row.id, html)}
              // Web patch 598: a comment added in the row updates the row's comment count.
              onCommentsChange={(commented) => keep(commented, false)}
              onReassigned={(moved) => keep(moved, false)}
              onUpdate={update}
            />
          )}
          rows={rows}
          selectedId={selectedId}
          subtitle="Client-level history for work, communications, documents, notes, and tasks."
          title={`${clientLabel} WorkStream`}
          tourButton={tours.feedButton}
          onAddingTaskEnd={() => setAddingTaskTo(null)}
          onLoadMore={() => undefined}
          onOpen={(id) => showInPlace(id, false)}
          onOpenPerson={columns.openPerson}
          onRetry={() => setReloadKey((key) => key + 1)}
          onSelect={setSelectedId}
          onToggleRow={(row) =>
            guardFold(
              () =>
                setOverrides((current) => {
                  const effective = current[row.id] ?? presentation
                  return { ...current, [row.id]: effective === 'Expanded' ? 'SingleLine' : 'Expanded' }
                }),
              [row.id],
            )
          }
        />
      </WorkstreamColumns>
      {/* Reassign from the selected entry's card (D16): an entry moved to another client leaves the list */}
      <WorkstreamReassignDialog
        contacts={contacts}
        currentLabel={reassignRow ? `${reassignRow.title} · ${reassignRow.matterNumber}` : ''}
        wsid={reassignId}
        onCancel={() => setReassignId(null)}
        onReassigned={(moved) => {
          keep(moved, false)
          setReassignId(null)
          setComposerStatus(`Reassigned ${moved.wsid} to ${moved.matterNumber ?? 'the client'}.`)
        }}
      />
      {/* "Leave without saving?" before folding a row that holds an unsaved edit (web patch 596). */}
      {pendingLeave ? (
        <U6ConfirmationDialog
          krId="LeaveWorkstreamEntry"
          cancelLabel="Stay"
          confirmLabel="Leave"
          description="Your changes to this entry have not been saved. Leaving throws them away."
          open
          title="Leave without saving?"
          onCancel={() => setPendingLeave(null)}
          onConfirm={() => {
            const leave = pendingLeave
            setPendingLeave(null)
            leave()
          }}
        />
      ) : null}
      {/* Discard draft (FB-0026), and the open help tour */}
      {composer.discardDialog}
      {tours.overlays}
      {emailOpen ? (
        <WorkstreamEmailDialog
          clientDisplayName={displayName}
          clientId={clientId}
          clientNumber={clientNumber}
          defaultMatterId={generalMatter?.id ?? null}
          matterOptions={sortedMatters.map((matter) => ({ matterId: matter.id, matterNumber: matter.matterNumber, title: matter.title }))}
          senderDisplayName={viewer?.displayName || 'Krueger & Richard'}
          onCancel={() => setEmailOpen(false)}
          onSent={emailed}
        />
      ) : null}
    </div>
  )
}
