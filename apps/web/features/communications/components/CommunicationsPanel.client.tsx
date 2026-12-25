'use client'
// file: apps/web/features/communications/components/CommunicationsPanel.client.tsx
/**
 * The Communications section (menu id `communications`): the WorkStream firm feed, or one client's or lead's entries,
 * with the activity filters and the composer. It replaces the "Module [TBD]" placeholder.
 *
 * Ported from the old `hb-components/KR-Communications/CommunicationsPanel.client.tsx` (plan 10, stage 2). Unchanged:
 * the dark chat look on the `--kr-theme-communication-*` tokens, the sticky filter row, Collapsed view, the thread
 * beside a 300px attribution panel on desktop (removed in web patch 590), the composer's activity types (Phone Call by default), slash commands
 * and natural-language cues, one draft saved once for each chosen type, the subject taken from `/sub:` or the first
 * line (160 characters at most), stored HTML kept only when no slash command had to be removed, the firm feed when no
 * owner is chosen, a chosen client becoming the list's owner, and the status line's sentences.
 *
 * Changed:
 * - Calls go through `../api.client.ts` (`fetchWorkstream`, `createWorkstreamEntry`, `fetchWorkstreamAssignees`) and
 *   `useCommunicationsFeed`; the old code used `fetchKRModuleApi` against `/krhomebase/api/workstream/{subgroup}`.
 * - Newest first, 50 at a time, with "Load older entries" and a sentence when more exist (D10). The composer sits
 *   above the thread, next to the newest entries (it sat below the oldest-first list, which scrolled to the bottom).
 * - A type filter reloads from the API with that type (it filtered the loaded entries).
 * - The context holds ids only (`clientId`, `leadId`, `matterId`); numbers are looked up for labels. Saving sends the
 *   ids (`communicationSaveTarget.ts`): the chosen matter, or none so the API uses the client's `.0` matter (D12);
 *   Internal saves to client 050, matter 050.1; a lead with a fixed lead context, or the lead chosen in the composer.
 * - Contacts come from the browser's data store (`useOptionalDataStore`), not a contacts request; the matter picker
 *   lists the chosen client's matters (`fetchClientMatters`).
 * - The viewer comes from `app/page.tsx` as `viewer` (it was the old session object `user`).
 * - Loading and saving show `RainbowBusySpinner`; diagnostics use `L` with `[COMMUNICATIONS_PANEL:line]`.
 * - Nov 18, 2026 (FB-0016, FB-0017, web patch 570): a draft is saved once, as one entry with every chosen type
 *   (it was saved once for each type, one entry and one WSID each). With Task chosen, the "Assignees" menu's people
 *   become the task's assignees on the Tasks screen (only the first was sent before, and no task was made).
 * - Nov 23, 2026 (FB-0026, web patch 588): the unsent entry is kept as a draft in this browser for this place (the
 *   feed, the client or the lead) and restored when the panel opens again (`useWorkstreamDraft`); a sent entry removes
 *   it, and Discard asks first.
 * - Nov 24, 2026 (web patch 590, the requester): the attribution panel beside the thread ("Awaiting selection", "Coming
 *   soon") is removed; it served no purpose. The composer and the thread take the whole width.
 * - Nov 30, 2026 (web patch 597, the requester: the feed should behave like the client tab): an entry opens in place
 *   in the thread (`WorkstreamEntryDialog` with `inline`): its full view, the pencil straight to the editor, Save,
 *   Reassign and (super admin) Delete entry, with no pop-up. One entry at a time; opening another while the open one
 *   holds an unsaved change asks "Leave without saving?" first.
 * - Nov 30, 2026 (web patch 601, the requester): **Entry Context** comes back beside the composer and the thread
 *   (`CommunicationAttributionPanel`, 300px, on screens 1024px wide and more). It lists the chosen client and what the
 *   note tags, with each person's details to copy or insert into the note; it reads the composer's HTML as it is typed.
 * - Dec 1, 2026 (web patch 602, the requester): emptying the note by hand lets go of the client and matter it chose
 *   (Cnt and Matter clear, Entry Context goes blank until something is tagged again); a send does not.
 * - Dec 7, 2026 (web patch 680, Leads stage B, the requester): the composer saves to a lead. A lead chip (`!!`, `++`, or a
 *   lead made with `+++`) while no client or lead is chosen, the `Lead:` cue or the Lead button's search chooses the lead
 *   (`composerLead`): the Lead button reads `Lead:L012 Ann Example`, the list shows that lead's entries, the draft keeps
 *   it, and emptying the note lets go of it as of a client. The firm feed's filter row has a **Leads** button
 *   (`leadsOnly`, sent as the feed's `owner=lead`, API patch 121): only the entries that belong to a lead; All clears it.
 * - Dec 7, 2026 (web patch 681, Leads stage D, the requester): the composer's state, draft and save moved unchanged into
 *   `useWorkstreamComposer` (`../useWorkstreamComposer.client.tsx`), so a client's WorkStream tab uses the same composer.
 *   The panel keeps the list, the status line and what a saved entry does to the list (`onSaved`).
 *
 * Web patch 650 (the requester, Dec 4, 2026): the section's three help tours (`useWorkstreamTours`): the editor, the
 * feed and Entry Context, each with its tour flag; only in the Workstream section itself.
 *
 * LeadStream (docs/28, web patch 723, the requester, Dec 24, 2026): a lead's own list is its LeadStream, by name and color; the feed's Leads button is
 *   called LeadStream.
 *
 * Web patch 706 (Dec 13, 2026, the requester: a client's WorkStream tab follows this screen): the two columns, the
 * composer in them, Entry Context, the person card and what pressing a name chip does moved unchanged into
 * `WorkstreamColumns` and `useWorkstreamColumns`, which the client's tab uses too. The panel keeps its list.
 *
 * Web patch 724 (Dec 24, 2026, docs/30, the requester: LeadStream should "look almost identical to the work stream"): with
 * `home="leadstream"` this is the LeadStream section's Recent activity tab (`features/leads/components/LeadsPanel`): the
 * feed's `owner=leadstream` (every lead's entries, and those of an account whose proposal is open), LeadStream's colors, a
 * composer that starts on Lead and waits for one, no LeadStream button, and `topLines` (new leads) over the entries.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { writeShellHistory } from '@/components/shell/shellHistory'
import { useSectionPlace } from '@/components/shell/shellNavigation'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import { usePreferences } from '@/features/preferences/PreferencesProvider.client'
import type { KRContactRecord } from '@/features/contacts/types'
import { L } from '@/lib/KRUtilities'
import type { WorkstreamActivity } from '@krhomebase/contracts'
import { deleteWorkstreamEntry, fetchWorkstreamAssignees, updateWorkstreamEntry, WorkstreamApiError } from '../api.client'
import { composerLeadLabel, type CommunicationsContext } from '../communicationSaveTarget'
import { communicationEntryFromActivity, communicationUserFromViewer, type CommunicationEntry, type CommunicationsViewer, type WorkstreamCommunicationActivityType } from '../communicationTypes'
import { useCommunicationsFeed } from '../useCommunicationsFeed.client'
import { matchesMoreFilters, moreFilterCount, moreFilterQuery, NO_MORE_FILTERS, readFilterAddress, showsWipView, withWipView, type WorkstreamMoreFilters as MoreFilters } from '../workstreamFilters'
import { useWorkstreamComposer } from '../useWorkstreamComposer.client'
import { useWorkstreamColumns } from '../useWorkstreamColumns.client'
import CommunicationActivityFilters from './CommunicationActivityFilters.client'
import WorkstreamWipView from './WorkstreamWipView.client'
import CommunicationThread from './CommunicationThread.client'
import { taskProblemSentence } from './ClientWorkstreamTab.client'
import WorkstreamColumns from './WorkstreamColumns.client'
import WorkstreamMoreFilters from './WorkstreamMoreFilters.client'
import WorkstreamEntryDialog, { type WorkstreamSummaryUpdate } from './WorkstreamEntryDialog.client'
import WorkstreamReassignDialog from './WorkstreamReassignDialog.client'
import { useWorkstreamTours } from '../useWorkstreamTours.client'
import type { WorkStreamRTEAssigneeOption } from './WorkStreamRTE.client'
// Read, not only imported: a CSS module imported for its side effect is left out of the production build (web patch 554).
import communicationColors from './Communications.module.css'

export type { CommunicationsContext } from '../communicationSaveTarget'

interface CommunicationsPanelProps {
  /** The signed-in person (from the session in `app/page.tsx`). Optional so the module-level panel list type-checks. */
  viewer?: CommunicationsViewer
  /** Optional client, lead, or matter ownership. Without it this is the firm feed. */
  context?: CommunicationsContext | null
  /** The LeadStream section (web patch 724), in place of the firm feed. */
  home?: 'leadstream'
  /** Lines over the entries while no one lead, client or filter is chosen; given the leads whose entries are listed. */
  topLines?: (listedLeadIds: ReadonlySet<string>) => ReactNode
}

const NO_CONTACTS: readonly KRContactRecord[] = []

/** Structural layout: the scrolling section (its two columns are `WorkstreamColumns`). */
const LAYOUT_STYLES = {
  panel: 'flex h-full min-h-0 min-w-0 flex-col overflow-x-hidden overflow-y-auto',
} as const

/** The dark chat surface and its text color. */
const STYLES = {
  panel: 'bg-(--kr-theme-communication-surface) text-(color:--kr-theme-communication-text)',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** The first client contact of a client account (for its number and name), or null. */
function contactForClient(contacts: readonly KRContactRecord[], clientId: string | null | undefined): KRContactRecord | null {
  return clientId ? contacts.find((contact) => contact.clientId === clientId) ?? null : null
}

/**
 * Renders the production communications panel. It loads the unified WorkStream activity ledger for the supplied
 * client/lead/matter context (or the firm feed), keeps the composer above the newest entries, and saves through
 * `POST /api/v1/workstream`.
 *
 * State it owns: the type filter and collapsed view, the selected entry, the composer's types, client state, chosen
 * client and matter, the status sentence and the saving flag. The feed hook owns the entries and paging; the editor
 * owns the draft.
 *
 * @param props.viewer - The signed-in person; their entries carry their name and initials.
 * @param props.context - A fixed owner, for the client and lead views that come later.
 * @param props.home - `leadstream` on the LeadStream section (web patch 724).
 * @param props.topLines - Lines over the entries, on the LeadStream section (its new leads).
 */
export default function CommunicationsPanel({ context, home, topLines, viewer }: CommunicationsPanelProps) {
  const inLeadStream = home === 'leadstream' && !context
  const currentUser = useMemo(() => communicationUserFromViewer(viewer), [viewer])
  const contacts = useOptionalDataStore()?.contacts ?? NO_CONTACTS
  // The types shown: the person's WorkStream view setting at first (User Settings → Preferences), then the filter row.
  const savedTypes = usePreferences().data.preferences.workstreamTypes
  const [threadFilterTypes, setThreadFilterTypes] = useState<WorkstreamCommunicationActivityType[]>(() => [...savedTypes])
  // More filters (web patch 633); a new tab may ask for one person's entries in its address.
  const ownsAddress = useSectionPlace()?.place === 'workspace'
  const [moreFilters, setMoreFilters] = useState<MoreFilters>(() => (ownsAddress && !context && !inLeadStream && typeof window !== 'undefined' ? readFilterAddress(new URLSearchParams(window.location.search).get('workstream')) : NO_MORE_FILTERS))
  const [reassignWsid, setReassignWsid] = useState<string | null>(null)
  // Web patch 597: the entry open in place in the thread (one at a time), whether it holds an unsaved change, and what
  // waits for "Leave without saving?". `count` starts the form again when the same entry is asked for once more.
  // Web patch 598: `reply` opens it with the cursor in its comment box.
  const [inPlace, setInPlace] = useState<{ wsid: string; edit: boolean; reply: boolean; count: number } | null>(null)
  const [inPlaceDirty, setInPlaceDirty] = useState(false)
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null)
  const [collapsedView, setCollapsedView] = useState(false)
  // The Leads button of the firm feed (web patch 680): only the entries that belong to a lead.
  const [leadsOnly, setLeadsOnly] = useState(false)
  const [selectedWsid, setSelectedWsid] = useState<string | null>(null)
  const [statusOverride, setStatusOverride] = useState<string | null>(null)
  const [assigneeOptions, setAssigneeOptions] = useState<WorkStreamRTEAssigneeOption[]>([])
  // The newest "Leave without saving?" guard of the entry open in place, for the composer's callbacks.
  const guardInPlaceRef = useRef<(go: () => void) => void>((go) => go())
  // The composer's state, draft and save (web patch 681: shared with a client's WorkStream tab).
  const composer = useWorkstreamComposer({
    context,
    home,
    viewer,
    currentUser,
    contacts,
    guard: (go) => guardInPlaceRef.current(go),
    onStatus: setStatusOverride,
    onSaved: ({ activity }) => {
      const entry: CommunicationEntry = communicationEntryFromActivity(activity, currentUser)
      const belongsToList = (threadFilterTypes.length === 0 || entry.activityTypes.some((type) => threadFilterTypes.includes(type))) && (!context?.matterId || activity.matterId === context.matterId) && matchesMoreFilters(activity, moreFilters, viewer?.userId ?? null, new Date(), null, hasOpenProposal(activity)) && (!leadsOnly || Boolean(activity.leadId) || Boolean(listClientId || listLeadId)) && (inLeadStreamList(activity) || Boolean(listClientId || listLeadId))
      if (belongsToList) feed.prepend([entry])
    },
  })
  const { clientState: composerClientState, owner: composerOwner, lead: composerLead, matter: composerMatter, ownerClientId, composerHtml, blockReason, saving } = composer

  // The list's owner: the fixed context, else the client or lead (web patch 680) chosen in the composer, else the firm feed.
  const listClientId = context?.clientId ?? (!context?.leadId && composerClientState === 'Client' ? composerOwner?.clientId ?? null : null)
  const listLeadId = context?.leadId ?? (!context?.clientId && composerClientState === 'Lead' ? composerLead?.leadId ?? null : null)
  const feed = useCommunicationsFeed({
    clientId: listClientId,
    leadId: listLeadId,
    matterId: context?.matterId ?? null,
    subgroups: threadFilterTypes,
    more: { ...moreFilterQuery(moreFilters, viewer?.userId ?? null, new Date()), ...(!listClientId && !listLeadId && (inLeadStream || leadsOnly) ? { owner: inLeadStream ? ('leadstream' as const) : ('lead' as const) } : {}) },
    currentUser,
    // Web patch 692: a quiet reload never touches the entry being edited in place, or one holding a change.
    keepWsid: inPlace && (inPlace.edit || inPlaceDirty) ? inPlace.wsid : null,
  })

  // Labels: the context's own, else the client's number from the contact list.
  const fixedClientContact = contactForClient(contacts, context?.clientId)
  const contextLabel = context?.contextLabel
    || (context?.clientId ? `Client ${fixedClientContact?.clientNumber ?? context.clientId}` : null)
    || (context?.leadId ? `Lead ${context.leadId}` : null)
    || (listClientId && composerOwner ? `Client ${composerOwner.clientNumber ?? composerOwner.displayName} · ${composerOwner.displayName}` : null)
    || (listLeadId && composerLead ? `Lead ${composerLeadLabel(composerLead)}` : null)
    || (inLeadStream ? 'Firm LeadStream' : 'Firm WorkStream feed')

  useEffect(() => {
    let cancelled = false
    fetchWorkstreamAssignees()
      .then((data) => { if (!cancelled) setAssigneeOptions(data.users.map((candidate) => ({ id: candidate.id, label: candidate.label || candidate.displayName || candidate.id }))) })
      .catch((error: unknown) => {
        if (cancelled) return
        setAssigneeOptions([])
        L(`[COMMUNICATIONS_PANEL:132] assignees failed code=${error instanceof WorkstreamApiError ? error.code : 'unknown'}`)
      })
    return () => { cancelled = true }
  }, [])

  // A new list: nothing is selected until an entry is clicked (Entry Context is the composer's until then), and the status
  // line returns to the load summary.
  useEffect(() => {
    setSelectedWsid((current) => (current && feed.entries.some((entry) => entry.wsid === current) ? current : null))
    setStatusOverride(null)
    // Only a finished first-page load should move the selection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed.loadCount])

  // The newest of it, for callbacks made once.
  guardInPlaceRef.current = guardInPlace

  const statusMessage = statusOverride
    ?? (feed.loading ? 'Loading communications...'
      : feed.error ? `Unable to load communications: ${feed.error}`
        : `${feed.entries.length} communication${feed.entries.length === 1 ? '' : 's'} loaded for ${contextLabel}.${blockReason ? ` ${blockReason}` : ''}`)

  // The right column's place, the person card and chip following, shared with a client's WorkStream tab (web patch 706).
  const composing = { clientId: ownerClientId, matterId: composerMatter?.id ?? context?.matterId ?? null }
  const columns = useWorkstreamColumns({
    contacts,
    staff: assigneeOptions,
    activityOf: (wsid) => feed.entries.find((entry) => entry.wsid === wsid)?.activity ?? null,
    composing: { ...composing, html: composerHtml },
    onSelectEntry: selectEntry,
  })
  const { openPerson, writerPhotos } = columns

  // The help tours (web patch 650): the Workstream section only, once its first page is read. LeadStream has its own tour.
  const tours = useWorkstreamTours({ host: columns.root, loaded: !context && !inLeadStream && feed.loadCount > 0, hasEntries: feed.entries.length > 0 })

  // The selected entry, for Entry Context.
  const selectedActivity = selectedWsid ? (feed.entries.find((entry) => entry.wsid === selectedWsid)?.activity ?? null) : null

  /** True while the entry's client has a proposal out (its stage on the contact list). */
  function hasOpenProposal(activity: WorkstreamActivity): boolean {
    return contactForClient(contacts, activity.clientId)?.clientStage === 'proposal_sent'
  }

  /** True when the entry belongs to the LeadStream's list (the API's `owner=leadstream`); any other list takes every entry. */
  function inLeadStreamList(activity: WorkstreamActivity): boolean {
    return !inLeadStream || Boolean(activity.leadId) || hasOpenProposal(activity)
  }

  /** A reassigned entry stays in a firm feed (with its new labels) and leaves a list fixed to another client or matter. */
  function stillListed(activity: WorkstreamActivity): boolean {
    return (!listClientId || activity.clientId === listClientId) && (!context?.matterId || activity.matterId === context.matterId) && !listLeadId && inLeadStreamList(activity)
  }

  /** Runs `go` at once, or after "Leave without saving?" while the entry open in place holds a change. */
  function guardInPlace(go: () => void): void {
    if (!inPlaceDirty) return go()
    setPendingLeave(() => () => {
      setInPlaceDirty(false)
      setInPlace(null)
      go()
    })
  }

  /** An entry was clicked: it is the selected one. Another entry being edited closes, and asks first when it was changed. */
  function selectEntry(wsid: string): void {
    if (!inPlace || inPlace.wsid === wsid) return setSelectedWsid(wsid)
    guardInPlace(() => {
      if (inPlace.edit) setInPlace(null)
      setSelectedWsid(wsid)
    })
  }

  /** Other filters; the address forgets the person a new tab was opened for. */
  function changeMoreFilters(next: MoreFilters): void {
    setMoreFilters(next)
    if (!ownsAddress) return
    const url = new URL(window.location.href)
    if (!url.searchParams.has('workstream')) return
    url.searchParams.delete('workstream')
    writeShellHistory('replace', url)
  }

  /** Opens an entry in place (web patch 597; `reply`, web patch 598); another entry's unsaved change is asked about first. */
  function openInPlace(wsid: string, edit: boolean, reply = false): void {
    const open = () => {
      setInPlaceDirty(false)
      setSelectedWsid(wsid)
      setInPlace((current) => ({ wsid, edit, reply, count: (current?.count ?? 0) + 1 }))
    }
    if (inPlaceDirty && inPlace && inPlace.wsid !== wsid) setPendingLeave(() => open)
    else if (!(inPlaceDirty && inPlace?.wsid === wsid)) open()
  }

  /** Saves an in-place edit and puts the changed entry in the thread; a task problem keeps the editor open. */
  async function updateInPlace(wsid: string, change: WorkstreamSummaryUpdate): Promise<void> {
    const { activity, taskError } = await updateWorkstreamEntry(wsid, change)
    feed.replace(communicationEntryFromActivity(activity, currentUser), true)
    setStatusOverride(`Saved ${activity.wsid}.`)
    if (taskError) {
      L(`[COMMUNICATIONS_PANEL:290] task not saved wsid=${wsid} code=${taskError}`)
      throw new Error(taskProblemSentence(taskError))
    }
  }

  /** Deletes the entry open in place (super admin) and takes it out of the thread. */
  async function deleteInPlace(wsid: string): Promise<void> {
    await deleteWorkstreamEntry(wsid)
    const entry = feed.entries.find((row) => row.wsid === wsid)
    if (entry) feed.replace(entry, false)
    setStatusOverride(`Deleted ${wsid}.`)
  }

  return (
    <section className={`${LAYOUT_STYLES.panel} ${STYLES.panel} ${communicationColors.panelColors} ${context?.leadId || inLeadStream ? communicationColors.leadStreamColors : ''}`} data-kr-id="communications-module-panel" ref={columns.rootRef} style={columns.style}>
      {/* Activity filters: this control owns thread filtering and is independent from the composer selector. */}
      <CommunicationActivityFilters barRef={columns.barRef} collapsedView={collapsedView} onChangeActivityTypes={(types) => guardInPlace(() => setThreadFilterTypes((current) => withWipView(current, types)))} onToggleCollapsedView={() => setCollapsedView((current) => !current)} selectedActivityTypes={threadFilterTypes} unfiltered={moreFilterCount(moreFilters) === 0} leadsOnly={leadsOnly} onToggleLeadsOnly={context || inLeadStream ? undefined : () => guardInPlace(() => setLeadsOnly((current) => !current))} onAll={() => guardInPlace(() => { setThreadFilterTypes([]); setLeadsOnly(false); changeMoreFilters(NO_MORE_FILTERS) })} moreFilters={<WorkstreamMoreFilters filters={moreFilters} staff={assigneeOptions} onChange={(next) => guardInPlace(() => changeMoreFilters(next))} />} />
      {/* The composer over the entries, with Entry Context beside them (web patch 706: shared with a client's tab) */}
      <WorkstreamColumns
        assigneeOptions={assigneeOptions}
        columns={columns}
        composer={composer}
        composing={composing}
        contacts={contacts}
        contextTourButton={tours.contextButton}
        currentUser={currentUser}
        editorTourButton={tours.editorButton}
        selected={selectedActivity}
        statusBusy={feed.loading || saving}
        statusMessage={statusMessage}
        viewer={viewer ?? null}
        onNewEntry={() => setSelectedWsid(null)}
      >
          {/* The LeadStream's new leads (web patch 724), while the list is everyone's and nothing filters it */}
          {topLines && !feed.loading && !listClientId && !listLeadId && !threadFilterTypes.length && !moreFilterCount(moreFilters) ? topLines(new Set(feed.entries.flatMap((entry) => (entry.activity?.leadId ? [entry.activity.leadId] : [])))) : null}
          {/* Communication log: newest activity at the top; older pages load at the bottom. */}
          {/* WIP is a view of its own (web patch 697): the billing entries made, grouped, in place of the entries. */}
          {showsWipView(threadFilterTypes) ? (
            <WorkstreamWipView clientId={listClientId} />
          ) : (
          <CommunicationThread
            tourButton={tours.feedButton}
            collapsedView={collapsedView}
            contextLabel={contextLabel}
            emptyMessage={moreFilterCount(moreFilters) || threadFilterTypes.length || leadsOnly ? 'No entries fit these filters.' : undefined}
            onOpenPerson={openPerson}
            hasOlder={feed.hasOlder}
            loading={feed.loading}
            loadingOlder={feed.loadingOlder}
            messages={feed.entries}
            onLoadOlder={feed.loadOlder}
            onReassign={setReassignWsid}
            onSelectMessage={selectEntry}
            photoOf={(userId) => writerPhotos.get(userId) ?? null}
            selectedWsid={selectedWsid}
            streamName={listLeadId || inLeadStream ? 'LeadStream' : 'WorkStream'}
            // Web patch 597: an entry opens in place, as on the client tab (no pop-up).
            inPlaceWsid={inPlace?.wsid ?? null}
            onOpenInPlace={openInPlace}
            renderInPlace={(message) =>
              message.activity ? (
                <WorkstreamEntryDialog
                  key={`${message.wsid}-${inPlace?.count ?? 0}`}
                  activity={message.activity}
                  assigneeOptions={assigneeOptions}
                  canDelete={viewer?.role === 'super_admin'}
                  clientNumber={message.activity.clientNumber}
                  contacts={contacts}
                  inline
                  viewerUserId={viewer?.userId ?? null}
                  startEditing={inPlace?.wsid === message.wsid && inPlace.edit}
                  focusComment={inPlace?.wsid === message.wsid && inPlace.reply}
                  // Web patch 598: a comment added here updates the entry's comment count in the thread.
                  onCommentsChange={(commented) => feed.replace(communicationEntryFromActivity(commented, currentUser), true)}
                  onClose={() => {
                    setInPlaceDirty(false)
                    setInPlace(null)
                  }}
                  onDelete={deleteInPlace}
                  onDirtyChange={setInPlaceDirty}
                  onNoteTagsChange={(html) => columns.noteTagsChanged(message.wsid, html)}
                  onReassigned={(activity) => {
                    feed.replace(communicationEntryFromActivity(activity, currentUser), stillListed(activity))
                    setStatusOverride(`Reassigned ${activity.wsid} to ${activity.matterNumber ?? 'the client'}.`)
                  }}
                  onUpdate={updateInPlace}
                />
              ) : null
            }
          />
          )}
      </WorkstreamColumns>
      {/* The open help tour, if any (web patch 650) */}
      {tours.overlays}
      {/* Reassign (D16): moves an entry, typically an Internal one on 050.1, to a client's matter */}
      <WorkstreamReassignDialog
        contacts={contacts}
        currentLabel={(() => { const entry = feed.entries.find((row) => row.wsid === reassignWsid); return entry ? `${entry.subject} · ${entry.sourceLabel}` : '' })()}
        wsid={reassignWsid}
        onCancel={() => setReassignWsid(null)}
        onReassigned={(activity) => {
          // Stays in a firm feed (with its new labels); leaves a list fixed to another client or matter.
          feed.replace(communicationEntryFromActivity(activity, currentUser), stillListed(activity))
          setStatusOverride(`Reassigned ${activity.wsid} to ${activity.matterNumber ?? 'the client'}.`)
          setReassignWsid(null)
        }}
      />
      {/* "Leave without saving?" before another entry replaces one holding an unsaved edit (web patch 597) */}
      <U6ConfirmationDialog
        cancelLabel="Stay"
        confirmLabel="Leave"
        description="Your changes to this entry have not been saved. Leaving throws them away."
        onCancel={() => setPendingLeave(null)}
        onConfirm={() => {
          const leave = pendingLeave
          setPendingLeave(null)
          leave?.()
        }}
        open={pendingLeave !== null}
        title="Leave without saving?"
      />
      {/* Discard draft (FB-0026): the unsent entry is thrown away, so ask first */}
      {composer.discardDialog}
    </section>
  )
}
