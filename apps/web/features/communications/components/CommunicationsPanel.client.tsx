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
 *
 * Web patch 650 (the requester, Dec 4, 2026): the section's three help tours (`useWorkstreamTours`): the editor, the
 * feed and Entry Context, each with its tour flag; only in the Workstream section itself.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { writeShellHistory } from '@/components/shell/shellHistory'
import { useSectionPlace } from '@/components/shell/shellNavigation'
import { openKRCode, type KRCodeTarget } from '@/components/ui/codeLinks'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import { usePreferences } from '@/features/preferences/PreferencesProvider.client'
import type { KRContactRecord } from '@/features/contacts/types'
import { fetchClientMatters } from '@/features/matters/api.client'
import { newTaskInputs, newTaskRow, type NewTaskRow } from '@/features/tasks/entryTasks'
import { L } from '@/lib/KRUtilities'
import { createWorkstreamEntry, deleteWorkstreamEntry, fetchWorkstreamAssignees, updateWorkstreamEntry, WorkstreamApiError } from '../api.client'
import { composerLeadLabel, resolveCommunicationSaveTarget, saveTargetBlockReason, type CommunicationComposerLead, type CommunicationComposerOwner, type CommunicationsContext } from '../communicationSaveTarget'
import { communicationEntryFromActivity, WORKSTREAM_COMMUNICATION_ACTIVITY_OPTIONS, communicationUserFromViewer, parseWorkstreamSlashCommands, subjectFromBody, type CommunicationClientState, type CommunicationEntry, type CommunicationsViewer, type WorkstreamCommunicationActivityType } from '../communicationTypes'
import { useCommunicationsFeed } from '../useCommunicationsFeed.client'
import { matchesMoreFilters, moreFilterCount, moreFilterQuery, NO_MORE_FILTERS, readFilterAddress, type WorkstreamMoreFilters as MoreFilters } from '../workstreamFilters'
import { useWorkstreamDraft } from '../useWorkstreamDraft.client'
import { draftPlaceId, type WorkstreamDraft } from '../workstreamDrafts.client'
import { entryContextPlace, workstreamEntryContext, workstreamNoteChipKey } from '../workstreamEntryContext'
import { NoteTagFollowContext } from '../workstreamFollow.client'
import { writerPhotosOf } from '../writerPhotos'
import CommunicationActivityFilters from './CommunicationActivityFilters.client'
import CommunicationAttributionPanel from './CommunicationAttributionPanel.client'
import BillingNoteSuggestBlock from '@/features/billing-note/components/BillingNoteSuggestBlock.client'
import CommunicationComposer from './CommunicationComposer.client'
import CommunicationThread from './CommunicationThread.client'
import { taskProblemSentence } from './ClientWorkstreamTab.client'
import PersonCard from './PersonCard.client'
import WorkstreamMoreFilters from './WorkstreamMoreFilters.client'
import WorkstreamEntryDialog, { type WorkstreamSummaryUpdate } from './WorkstreamEntryDialog.client'
import WorkstreamReassignDialog from './WorkstreamReassignDialog.client'
import { useWorkstreamTours } from '../useWorkstreamTours.client'
import type { WorkStreamRTEAssigneeOption, WorkStreamRTEMatterOption } from './WorkStreamRTE.client'
// Read, not only imported: a CSS module imported for its side effect is left out of the production build (web patch 554).
import communicationColors from './Communications.module.css'

export type { CommunicationsContext } from '../communicationSaveTarget'

interface CommunicationsPanelProps {
  /** The signed-in person (from the session in `app/page.tsx`). Optional so the module-level panel list type-checks. */
  viewer?: CommunicationsViewer
  /** Optional client, lead, or matter ownership. Without it this is the firm feed. */
  context?: CommunicationsContext | null
}

const NO_CONTACTS: readonly KRContactRecord[] = []

/** Structural layout: the scrolling section, the two columns (Entry Context beside the composer since web patch 601), and the left column's stack. */
const LAYOUT_STYLES = {
  panel: 'flex h-full min-h-0 min-w-0 flex-col overflow-x-hidden overflow-y-auto',
  columns: 'p-[6px] gap-[6px] grid min-w-0 flex-1 lg:grid-cols-[minmax(0,1fr)_300px]',
  main: 'gap-[6px] flex min-w-0 flex-col self-start',
  // Entry Context needs the note's caret beside it, so it shows only where both fit side by side. The column is as tall as
  // the entries, so the panel in it stays in view while they scroll (web patch 631); the only scroll bar is the section's.
  aside: 'min-w-0 self-stretch max-lg:hidden',
  // Stays in view under the filter bar; as tall as what is left, then it scrolls inside itself.
  asideStack: 'gap-[6px] grid sticky top-(--WorkstreamAsideTop) max-h-(--WorkstreamAsideHeight) overflow-y-auto',
  personCard: 'overflow-hidden',
} as const

/** The dark chat surface and its text color. */
const STYLES = {
  panel: 'bg-(--kr-theme-communication-surface) text-(color:--kr-theme-communication-text)',
  personCard: 'border border-(--kr-theme-communication-line)',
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

/** The composer's starting types. */
const DEFAULT_COMPOSER_TYPES: WorkstreamCommunicationActivityType[] = ['PhoneCalls']
const ACTIVITY_TYPE_VALUES = new Set<string>(WORKSTREAM_COMMUNICATION_ACTIVITY_OPTIONS.map((option) => option.value))
const CLIENT_STATES = new Set<string>(['Client', 'Lead', 'Internal'])

function errorSentence(error: unknown): string {
  return error instanceof WorkstreamApiError || error instanceof Error ? error.message : 'Unknown save error.'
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
 */
export default function CommunicationsPanel({ context, viewer }: CommunicationsPanelProps) {
  const currentUser = useMemo(() => communicationUserFromViewer(viewer), [viewer])
  const contacts = useOptionalDataStore()?.contacts ?? NO_CONTACTS
  // FB-0019 (web patch 586): each writer's photo, from their linked contact.
  const fixedContext = Boolean(context?.clientId || context?.leadId)
  // The types shown: the person's WorkStream view setting at first (User Settings → Preferences), then the filter row.
  const savedTypes = usePreferences().data.preferences.workstreamTypes
  const [threadFilterTypes, setThreadFilterTypes] = useState<WorkstreamCommunicationActivityType[]>(() => [...savedTypes])
  // More filters (web patch 633); a new tab may ask for one person's entries in its address.
  const ownsAddress = useSectionPlace()?.place === 'workspace'
  const [moreFilters, setMoreFilters] = useState<MoreFilters>(() => (ownsAddress && !context && typeof window !== 'undefined' ? readFilterAddress(new URLSearchParams(window.location.search).get('workstream')) : NO_MORE_FILTERS))
  // The person whose card is open beside the entries.
  const [person, setPerson] = useState<{ userId: string; name: string } | null>(null)
  // The contact or client whose chip was pressed; its line opens in Entry Context (web patch 638).
  const [shownContact, setShownContact] = useState<{ target: KRCodeTarget; count: number } | null>(null)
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
  const [composerActivityTypes, setComposerActivityTypes] = useState<WorkstreamCommunicationActivityType[]>(DEFAULT_COMPOSER_TYPES)
  // The new tasks written with the entry (web patch 630).
  const [composerTasks, setComposerTasks] = useState<NewTaskRow[]>([])
  const [selectedWsid, setSelectedWsid] = useState<string | null>(null)
  const [statusOverride, setStatusOverride] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [composerClientState, setComposerClientState] = useState<CommunicationClientState>(context?.leadId ? 'Lead' : context?.clientId ? 'Client' : 'Internal')
  const [composerOwner, setComposerOwner] = useState<CommunicationComposerOwner | null>(null)
  // The lead chosen in the composer (web patch 680): a lead chip, the `Lead:` cue or the Lead button.
  const [composerLead, setComposerLead] = useState<CommunicationComposerLead | null>(null)
  const [composerMatter, setComposerMatter] = useState<WorkStreamRTEMatterOption | null>(null)
  const [assigneeOptions, setAssigneeOptions] = useState<WorkStreamRTEAssigneeOption[]>([])
  const [matterOptions, setMatterOptions] = useState<WorkStreamRTEMatterOption[]>([])
  // Where Entry Context draws the composer's New contact box (web patch 635).
  const [newContactSlot, setNewContactSlot] = useState<HTMLElement | null>(null)
  const writerPhotos = useMemo(
    // "SAM1 - Sam Staff": the staff code is before the dash.
    () => writerPhotosOf(contacts, new Map(assigneeOptions.flatMap((option) => (option.label.includes(' - ') ? [[option.id, option.label.split(' - ')[0]!] as const] : [])))),
    [assigneeOptions, contacts],
  )
  // Entry Context's place: under the filter bar, as tall as what is left of the section (web patch 631).
  const panelRef = useRef<HTMLElement>(null)
  // The help tours' host (web patch 650): the section, kept as state so the tours see it once drawn.
  const [tourHost, setTourHost] = useState<HTMLElement | null>(null)
  const [asidePlace, setAsidePlace] = useState<{ top: number; height: number } | null>(null)
  useEffect(() => {
    const panel = panelRef.current
    const view = panel?.ownerDocument.defaultView
    if (!panel || !view) return undefined
    const measure = (): void => {
      const top = ((panel.firstElementChild as HTMLElement | null)?.offsetHeight ?? 34) + 6
      setAsidePlace((current) => {
        const height = Math.max(120, Math.min(panel.clientHeight, view.innerHeight) - top - 6)
        return current?.top === top && current.height === height ? current : { top, height }
      })
    }
    measure()
    const observer = new view.ResizeObserver(measure)
    observer.observe(panel)
    if (panel.firstElementChild) observer.observe(panel.firstElementChild)
    return () => observer.disconnect()
  }, [])
  // The note's HTML for Entry Context (web patch 601), kept only when its chips change, so typing does not redraw the feed.
  const [composerHtml, setComposerHtml] = useState('')
  // The note's text and date of work as they are now, read by the billing note block when Suggest is pressed (web
  // patch 609); a ref, so typing does not redraw Entry Context.
  const composerNoteRef = useRef<{ text: string; activityAt: string | null }>({ text: '', activityAt: null })
  const composerChipKeyRef = useRef('')
  // Web patch 602 (the requester, Dec 1, 2026): whether the person has written in the note since it was last empty or
  // sent, so emptying it by hand lets go of the client and matter it chose, and a send does not.
  const composerHadTextRef = useRef(false)

  // FB-0026: the unsent entry, kept in this browser for this place and restored when the panel opens again.
  const restoreComposer = useCallback((draft: WorkstreamDraft | null): void => {
    const types = (draft?.activityTypes ?? []).filter((type): type is WorkstreamCommunicationActivityType => ACTIVITY_TYPE_VALUES.has(type))
    setComposerActivityTypes(types.length ? types : DEFAULT_COMPOSER_TYPES)
    // A draft from before web patch 630 holds the people of its one task.
    setComposerTasks(draft?.tasks?.length ? draft.tasks.map((task) => newTaskRow(task as Partial<NewTaskRow>)) : draft && types.includes('Tasks') ? [newTaskRow({ assigneeUserIds: [...draft.assigneeUserIds] })] : [])
    if (context?.leadId) return
    if (!context?.clientId) {
      const state = draft && CLIENT_STATES.has(draft.clientState) ? draft.clientState as CommunicationClientState : 'Internal'
      setComposerClientState(state)
      setComposerOwner(state === 'Client' ? draft?.owner ?? null : null)
      setComposerMatter(state === 'Client' ? draft?.matter ?? null : null)
      setComposerLead(state === 'Lead' ? draft?.lead ?? null : null)
      return
    }
    setComposerMatter(draft?.matter ?? null)
  }, [context?.clientId, context?.leadId])
  const workstreamDraft = useWorkstreamDraft({
    scope: viewer?.userId ?? null,
    placeId: draftPlaceId(context),
    choices: { activityTypes: composerActivityTypes, clientState: composerClientState, owner: composerOwner, matter: composerMatter, lead: composerLead, tasks: composerTasks },
    restore: restoreComposer,
  })

  // Task chosen: one blank row for the person writing.
  const writesTasks = composerActivityTypes.includes('Tasks')
  useEffect(() => {
    if (writesTasks && !composerTasks.length) setComposerTasks([newTaskRow({ assigneeUserIds: currentUser.id ? [currentUser.id] : [] })])
  }, [composerTasks.length, currentUser.id, writesTasks])

  // The list's owner: the fixed context, else the client or lead (web patch 680) chosen in the composer, else the firm feed.
  const listClientId = context?.clientId ?? (!context?.leadId && composerClientState === 'Client' ? composerOwner?.clientId ?? null : null)
  const listLeadId = context?.leadId ?? (!context?.clientId && composerClientState === 'Lead' ? composerLead?.leadId ?? null : null)
  const feed = useCommunicationsFeed({
    clientId: listClientId,
    leadId: listLeadId,
    matterId: context?.matterId ?? null,
    subgroups: threadFilterTypes,
    more: { ...moreFilterQuery(moreFilters, viewer?.userId ?? null, new Date()), ...(leadsOnly && !listClientId && !listLeadId ? { owner: 'lead' as const } : {}) },
    currentUser,
  })

  // Labels: the context's own, else the client's number from the contact list.
  const fixedClientContact = contactForClient(contacts, context?.clientId)
  const ownerClientId = context?.clientId ?? (composerClientState === 'Client' ? composerOwner?.clientId ?? null : null)
  const ownerClientNumber = context?.clientId ? fixedClientContact?.clientNumber ?? null : composerOwner?.clientNumber ?? null
  const contextLabel = context?.contextLabel
    || (context?.clientId ? `Client ${fixedClientContact?.clientNumber ?? context.clientId}` : null)
    || (context?.leadId ? `Lead ${context.leadId}` : null)
    || (listClientId && composerOwner ? `Client ${composerOwner.clientNumber ?? composerOwner.displayName} · ${composerOwner.displayName}` : null)
    || (listLeadId && composerLead ? `Lead ${composerLeadLabel(composerLead)}` : null)
    || 'Firm WorkStream feed'
  const selectedMatterNumber = composerMatter?.number ?? (context?.matterId ? matterOptions.find((option) => option.id === context.matterId)?.number ?? null : null)
  const blockReason = saveTargetBlockReason({ context, clientState: composerClientState, composerOwner, composerLead, composerMatterId: composerMatter?.id ?? null, contacts })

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

  // The matter picker lists the owning client's matters (D12: "No matter" means the client's .0 matter).
  useEffect(() => {
    setMatterOptions([])
    if (!ownerClientId) return
    let cancelled = false
    fetchClientMatters(ownerClientId)
      .then((data) => { if (!cancelled) setMatterOptions(data.matters.map((matter) => ({ id: matter.id, number: matter.matterNumber, label: matter.title }))) })
      .catch((error: unknown) => {
        if (!cancelled) L(`[COMMUNICATIONS_PANEL:145] matters failed error=${error instanceof Error ? error.message.slice(0, 80) : 'unknown'}`)
      })
    return () => { cancelled = true }
  }, [ownerClientId])

  // A new list: nothing is selected until an entry is clicked (Entry Context is the composer's until then), and the status
  // line returns to the load summary.
  useEffect(() => {
    setSelectedWsid((current) => (current && feed.entries.some((entry) => entry.wsid === current) ? current : null))
    setStatusOverride(null)
    // Only a finished first-page load should move the selection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed.loadCount])

  // The newest of it, for callbacks made once.
  const guardInPlaceRef = useRef<(go: () => void) => void>((go) => go())
  guardInPlaceRef.current = guardInPlace

  const statusMessage = statusOverride
    ?? (feed.loading ? 'Loading communications...'
      : feed.error ? `Unable to load communications: ${feed.error}`
        : `${feed.entries.length} communication${feed.entries.length === 1 ? '' : 's'} loaded for ${contextLabel}.${blockReason ? ` ${blockReason}` : ''}`)

  // The help tours (web patch 650): the Workstream section only, once its first page is read.
  const tours = useWorkstreamTours({ host: tourHost, loaded: !context && feed.loadCount > 0, hasEntries: feed.entries.length > 0 })

  // The selected entry, for Entry Context.
  const selectedActivity = selectedWsid ? (feed.entries.find((entry) => entry.wsid === selectedWsid)?.activity ?? null) : null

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

  /** Entry Context and the person card have their column. */
  function asideShows(): boolean {
    return Boolean(panelRef.current?.ownerDocument.defaultView?.matchMedia('(min-width: 1024px)').matches)
  }

  /** A chip was pressed: a contact or client opens its line in Entry Context when it is listed there, else its record opens. */
  function followNoteTag(target: KRCodeTarget, chip: Element): void {
    const wsid = chip.closest('[data-kr-wsid]')?.getAttribute('data-kr-wsid') ?? null
    const activity = wsid ? (feed.entries.find((entry) => entry.wsid === wsid)?.activity ?? null) : null
    const groups = !asideShows() || (wsid && !activity)
      ? []
      : activity
        ? workstreamEntryContext({ contacts, clientId: activity.clientId, matterId: activity.matterId, html: activity.noteHtml })
        : workstreamEntryContext({ contacts, clientId: ownerClientId, matterId: composerMatter?.id ?? context?.matterId ?? null, html: composerHtml })
    if (!entryContextPlace(groups, target)) {
      openKRCode(target)
      return
    }
    if (wsid) selectEntry(wsid)
    setShownContact((current) => ({ target, count: (current?.count ?? 0) + 1 }))
  }

  /** The person card: beside the entries where that column shows, else in the record panel. */
  function openPerson(userId: string, name: string): void {
    if (asideShows()) setPerson({ userId, name })
    else openKRCode({ kind: 'user', code: userId })
  }

  /** Turns an accepted composer lookup into the owner context used for loading and saving. */
  const handleComposerContextSelected = useCallback((contact: KRContactRecord): void => {
    const clientId = contact.clientId
    if (fixedContext || !contact.isClient || !clientId) return
    // The list changes to this client's, so an entry being edited in it is asked about first.
    guardInPlaceRef.current(() => {
      setComposerClientState('Client')
      setComposerOwner({ clientId, clientNumber: contact.clientNumber, displayName: contact.clientDisplayName || contact.displayName })
      setComposerMatter(null)
      setComposerLead(null)
    })
  }, [fixedContext])

  /** A lead chosen in the composer (web patch 680): the entry is the lead's, and the list shows the lead's entries. */
  const handleComposerLeadSelected = useCallback((lead: CommunicationComposerLead): void => {
    if (fixedContext) return
    guardInPlaceRef.current(() => {
      setComposerClientState('Lead')
      setComposerLead(lead)
      setComposerOwner(null)
      setComposerMatter(null)
      L(`[COMMUNICATIONS_PANEL:330] lead chosen lead=${lead.lcid ?? lead.leadId}`)
    })
  }, [fixedContext])

  /** Selecting another client state also removes a composer-only client owner and its matter. */
  function handleComposerClientStateChange(nextState: CommunicationClientState): void {
    guardInPlace(() => {
      if (nextState !== 'Client' && !fixedContext) {
        setComposerOwner(null)
        setComposerMatter(null)
      }
      if (nextState !== 'Lead' && !fixedContext) setComposerLead(null)
      setComposerClientState(nextState)
    })
  }

  /**
   * The note was emptied by hand (web patch 602, the requester, Dec 1, 2026): the client and matter its tags (or the
   * lookup) chose are let go, so Cnt and Matter clear and Entry Context is blank until something is tagged again. A
   * fixed context (a client's own tab, a lead) keeps its client; only the matter clears there.
   */
  function releaseComposerChoices(): void {
    setComposerMatter(null)
    if (fixedContext) return
    setComposerOwner(null)
    setComposerLead(null)
    setComposerClientState((current) => (current === 'Client' || current === 'Lead' ? 'Internal' : current))
    L('[COMMUNICATIONS_PANEL:270] note emptied, client, lead and matter released')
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

  /** Saves one draft as one WorkStream entry with every selected activity type and puts it at the top. */
  async function handleDraftSubmit(body: string, activityTypes: readonly WorkstreamCommunicationActivityType[], noteHtml?: string, assigneeUserIds?: readonly string[], activityAt?: string | null): Promise<void> {
    const parsed = parseWorkstreamSlashCommands(body, activityTypes[0] ?? 'PhoneCalls')
    const selectedActivityTypes = [...new Set(activityTypes)]
    const savedActivityTypes = parsed.activityCommand ? [...new Set([...selectedActivityTypes, parsed.activityType])] : selectedActivityTypes
    const mainType = savedActivityTypes[0]
    if (!mainType) throw new Error('At least one WorkStream activity type is required.')
    // A send empties the editor; that is not the person letting go of the client (web patch 602).
    composerHadTextRef.current = false
    setSaving(true)
    setStatusOverride('Saving communication...')
    try {
      const target = await resolveCommunicationSaveTarget({ context, clientState: composerClientState, composerOwner, composerLead, composerMatterId: composerMatter?.id ?? null, contacts }, fetchClientMatters)
      L(`[COMMUNICATIONS_PANEL:205] save start types=${savedActivityTypes.join(',')} owner=${target.leadId ? 'lead' : 'client'}`)
      const { activity, taskError } = await createWorkstreamEntry({
        subgroup: mainType,
        subgroups: savedActivityTypes,
        ...(target.leadId ? { leadId: target.leadId } : { clientId: target.clientId, ...(target.matterId ? { matterId: target.matterId } : {}) }),
        title: subjectFromBody(parsed.body, mainType, parsed.subject),
        note: parsed.body,
        // Slash commands are normalized from the plain body. Preserve rich
        // HTML when no command prefix needs to be removed from it.
        noteHtml: noteHtml && parsed.body === body.trim() ? noteHtml : undefined,
        // The new tasks (web patch 630); `/task` typed in the note with no rows makes one task, for the person writing.
        ...(!savedActivityTypes.includes('Tasks') ? {} : writesTasks && composerTasks.length ? { tasks: newTaskInputs(composerTasks) } : assigneeUserIds ? { assigneeUserIds: [...assigneeUserIds] } : {}),
        // Web patch 594: the date of the work, when the person chose one (left out, the API uses the time of the save).
        ...(activityAt ? { activityAt } : {}),
      })
      workstreamDraft.onSent()
      setComposerTasks([])
      const entry: CommunicationEntry = communicationEntryFromActivity(activity, currentUser)
      const belongsToList = (threadFilterTypes.length === 0 || entry.activityTypes.some((type) => threadFilterTypes.includes(type))) && (!context?.matterId || activity.matterId === context.matterId) && matchesMoreFilters(activity, moreFilters, viewer?.userId ?? null, new Date()) && (!leadsOnly || Boolean(activity.leadId) || Boolean(listClientId || listLeadId))
      if (belongsToList) feed.prepend([entry])
      setStatusOverride(
        taskError
          ? `Saved ${activity.wsid} to ${target.label}, but its task on the Tasks screen was not made (${taskError}); edit the entry to try again.`
          : `Saved ${activity.wsid} to ${target.label}${(activity.tasks?.length ?? 0) > 1 ? ` with ${activity.tasks!.length} tasks` : activity.taskId ? ` with Task #${activity.taskId}` : ''}.`,
      )
      L(`[COMMUNICATIONS_PANEL:228] save done wsid=${activity.wsid} task=${activity.taskId ?? '-'}${taskError ? ` taskError=${taskError}` : ''}`)
    } catch (error) {
      setStatusOverride(`Communication was not saved: ${errorSentence(error)}`)
      L(`[COMMUNICATIONS_PANEL:231] save failed code=${error instanceof WorkstreamApiError ? `${error.code} requestId=${error.requestId ?? '-'}` : 'local'}`)
      throw error
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className={`${LAYOUT_STYLES.panel} ${STYLES.panel} ${communicationColors.panelColors}`} data-kr-id="communications-module-panel" ref={(element) => { panelRef.current = element; setTourHost(element) }} style={asidePlace ? ({ '--WorkstreamAsideTop': `${asidePlace.top}px`, '--WorkstreamAsideHeight': `${asidePlace.height}px` } as CSSProperties) : undefined}>
      {/* Activity filters: this control owns thread filtering and is independent from the composer selector. */}
      <CommunicationActivityFilters collapsedView={collapsedView} onChangeActivityTypes={(types) => guardInPlace(() => setThreadFilterTypes(types))} onToggleCollapsedView={() => setCollapsedView((current) => !current)} selectedActivityTypes={threadFilterTypes} unfiltered={moreFilterCount(moreFilters) === 0} leadsOnly={leadsOnly} onToggleLeadsOnly={context ? undefined : () => guardInPlace(() => setLeadsOnly((current) => !current))} onAll={() => guardInPlace(() => { setThreadFilterTypes([]); setLeadsOnly(false); changeMoreFilters(NO_MORE_FILTERS) })} moreFilters={<WorkstreamMoreFilters filters={moreFilters} staff={assigneeOptions} onChange={(next) => guardInPlace(() => changeMoreFilters(next))} />} />
      <div className={LAYOUT_STYLES.columns}>
        {/* A chip pressed in the composer or an entry: see `followNoteTag` */}
        <NoteTagFollowContext.Provider value={followNoteTag}>
        <div className={LAYOUT_STYLES.main}>
          {/* Composer: above the newest entries (newest first, D10). Working in it makes Entry Context its own again. */}
          <div onFocusCapture={() => setSelectedWsid(null)} onPointerDownCapture={() => setSelectedWsid(null)}>
          <CommunicationComposer
            activityTypes={composerActivityTypes}
            assigneeOptions={assigneeOptions}
            canSubmit={!blockReason && !saving}
            clientButtonLabel={ownerClientNumber ? `Cnt:${ownerClientNumber}` : null}
            clientState={composerClientState}
            contacts={contacts}
            contextLocked={fixedContext}
            currentUser={currentUser}
            disabled={saving}
            draftNotice={workstreamDraft.notice}
            editorKey={workstreamDraft.editor.key}
            initialAssigneeUserIds={workstreamDraft.editor.assigneeUserIds}
            initialBody={workstreamDraft.editor.body}
            initialHtml={workstreamDraft.editor.html}
            leadButtonLabel={context?.leadId ? `Lead:${context.contextLabel || context.leadId}` : composerLead ? `Lead:${composerLeadLabel(composerLead)}` : null}
            matterOptions={matterOptions}
            newContactSlot={newContactSlot}
            onActivityTypesChange={setComposerActivityTypes}
            onClientStateChange={handleComposerClientStateChange}
            onContextContactSelected={handleComposerContextSelected}
            onContextLeadSelected={handleComposerLeadSelected}
            tagClientId={ownerClientId}
            onDraftChange={(draft) => {
              workstreamDraft.onDraftChange(draft)
              composerNoteRef.current = { text: draft.body, activityAt: draft.activityAt }
              const chipKey = workstreamNoteChipKey(draft.html)
              if (draft.body.trim() || chipKey) composerHadTextRef.current = true
              else if (composerHadTextRef.current) {
                composerHadTextRef.current = false
                releaseComposerChoices()
              }
              if (chipKey !== composerChipKeyRef.current) {
                composerChipKeyRef.current = chipKey
                setComposerHtml(draft.html)
              }
            }}
            onMatterChange={setComposerMatter}
            onSubmit={handleDraftSubmit}
            tourButton={tours.editorButton}
            onTaskRowsChange={setComposerTasks}
            taskRows={composerTasks}
            selectedMatterNumber={selectedMatterNumber}
            statusBusy={feed.loading || saving}
            statusMessage={statusMessage}
            writer={writerPhotos.get(currentUser.id) ?? null}
            onOpenPerson={currentUser.id ? () => openPerson(currentUser.id, currentUser.name) : undefined}
          />
          </div>
          {/* Communication log: newest activity at the top; older pages load at the bottom. */}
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
                  onReassigned={(activity) => {
                    const stillBelongs = (!listClientId || activity.clientId === listClientId) && (!context?.matterId || activity.matterId === context.matterId) && !listLeadId
                    feed.replace(communicationEntryFromActivity(activity, currentUser), stillBelongs)
                    setStatusOverride(`Reassigned ${activity.wsid} to ${activity.matterNumber ?? 'the client'}.`)
                  }}
                  onUpdate={updateInPlace}
                />
              ) : null
            }
          />
        </div>
        </NoteTagFollowContext.Provider>
        {/* Entry Context (web patch 601): the chosen client and what the note tags, to copy or insert */}
        <div className={LAYOUT_STYLES.aside}>
          <div className={LAYOUT_STYLES.asideStack}>
          {/* The person card (web patch 633): over Entry Context, never over the entries; its X closes it */}
          {person ? (
            <div className={`${LAYOUT_STYLES.personCard} ${STYLES.personCard}`}>
              <PersonCard name={person.name} staffCode={writerPhotos.get(person.userId)?.staffCode ?? null} userId={person.userId} viewer={viewer ?? null} onClose={() => setPerson(null)} />
            </div>
          ) : null}
          <CommunicationAttributionPanel
            tourButton={tours.contextButton}
            shown={shownContact}
            newContactRef={setNewContactSlot}
            entryLabel={selectedActivity?.wsid ?? null}
            onNewEntry={() => setSelectedWsid(null)}
            billingNote={selectedActivity ? (selectedActivity.clientId ? <BillingNoteSuggestBlock key={selectedActivity.wsid} clientId={selectedActivity.clientId} matterId={selectedActivity.matterId} readNote={() => ({ text: selectedActivity.note, activityAt: selectedActivity.activityAt })} types={selectedActivity.subgroups} /> : null) : ownerClientId ? <BillingNoteSuggestBlock clientId={ownerClientId} matterId={composerMatter?.id ?? context?.matterId ?? null} readNote={() => (composerNoteRef.current.text ? composerNoteRef.current : { text: workstreamDraft.editor.body ?? '', activityAt: null })} types={composerActivityTypes} /> : null}
            clientId={selectedActivity ? selectedActivity.clientId : ownerClientId}
            contacts={contacts}
            matterId={selectedActivity ? selectedActivity.matterId : composerMatter?.id ?? context?.matterId ?? null}
            noteHtml={selectedActivity ? selectedActivity.noteHtml : composerHtml}
          />
          </div>
        </div>
      </div>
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
          const stillBelongs = (!listClientId || activity.clientId === listClientId) && (!context?.matterId || activity.matterId === context.matterId) && !listLeadId
          feed.replace(communicationEntryFromActivity(activity, currentUser), stillBelongs)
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
      <U6ConfirmationDialog
        cancelLabel="Keep"
        confirmLabel="Discard"
        description="The unsent entry kept on this computer is removed and the composer is emptied. This cannot be undone."
        onCancel={workstreamDraft.discardDialog.onCancel}
        onConfirm={workstreamDraft.discardDialog.onConfirm}
        open={workstreamDraft.discardDialog.open}
        title="Discard this draft?"
      />
    </section>
  )
}
