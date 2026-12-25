'use client'
// file: apps/web/features/communications/useWorkstreamComposer.client.tsx
/**
 * The WorkStream composer's own state and saving, shared by every screen that draws `CommunicationComposer` (web patch
 * 681, Leads stage D, the requester, Dec 7, 2026: "Go ahead with stage D"). Before this patch it lived inside
 * `CommunicationsPanel`; moved here unchanged so a client's WorkStream tab writes entries with the same composer
 * (drafts, the parser and help line, the matter list, tasks and the tour) instead of the + AddActivity pop-up.
 *
 * What it keeps: the chosen types (Phone Call at first), the new tasks, the client state (Client, Lead or Internal),
 * the client, lead and matter chosen in the composer, the matter choices, the saving flag, the browser draft
 * (`useWorkstreamDraft`, FB-0026) and the note's HTML for Entry Context (only when its chips change, web patch 601).
 * What the screen keeps: the list, the status line (`onStatus` hands it each sentence) and what a saved entry does to
 * the list (`onSaved`).
 *
 * Rules kept from the panel:
 * - A fixed context (a client's tab, a lead) keeps its owner; the composer then chooses only the matter.
 * - Emptying the note by hand lets go of the client, lead and matter it chose (web patch 602); a send does not.
 * - One draft is saved once, as one entry with every chosen type (FB-0016); slash commands are read first; the HTML is
 *   kept only when no slash command had to be taken out of it; Task rows become tasks (web patch 630); a chosen date
 *   of the work is sent as `activityAt` (web patch 594).
 * - Choosing another client or lead runs through `guard`, so a screen can ask "Leave without saving?" first.
 * - A composer with no fixed context (the Workstream section) takes a seed from elsewhere (`composerSeed.client.ts`,
 *   web patch 692: a timer's note): the note, the client and matter and the types; once that entry is saved, the
 *   seed's origin is told its WSID (`seedSaved`).
 *
 * The LeadStream screen (web patch 724, docs/30; the requester, Dec 24, 2026): with `home: 'leadstream'` and no fixed
 * context, the composer starts on Lead with none picked (Send waits for one), offers no Internal, goes back to Lead when
 * its note is emptied, keeps its own draft and takes no seed from elsewhere (those are the Workstream section's).
 */

import type { WorkstreamActivity } from '@krhomebase/contracts'
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import type { KRContactRecord } from '@/features/contacts/types'
import { fetchClientMatters } from '@/features/matters/api.client'
import { newTaskInputs, newTaskRow, type NewTaskRow } from '@/features/tasks/entryTasks'
import { L } from '@/lib/KRUtilities'
import { createWorkstreamEntry, WorkstreamApiError } from './api.client'
import { composerLeadLabel, resolveCommunicationSaveTarget, saveTargetBlockReason, type CommunicationComposerLead, type CommunicationComposerOwner, type CommunicationSaveTarget, type CommunicationsContext } from './communicationSaveTarget'
import { WORKSTREAM_COMMUNICATION_ACTIVITY_OPTIONS, parseWorkstreamSlashCommands, subjectFromBody, type CommunicationClientState, type CommunicationUser, type CommunicationsViewer, type WorkstreamCommunicationActivityType } from './communicationTypes'
import type CommunicationComposer from './components/CommunicationComposer.client'
import type { WorkStreamRTEMatterOption } from './components/WorkStreamRTE.client'
import { type ComposerSeed, seedSaved, subscribeComposerSeed, takeComposerSeed } from './composerSeed.client'
import { useWorkstreamDraft } from './useWorkstreamDraft.client'
import { draftPlaceId, type WorkstreamDraft } from './workstreamDrafts.client'
import { workstreamNoteChipKey } from './workstreamEntryContext'

/** The composer's starting types. */
const DEFAULT_COMPOSER_TYPES: WorkstreamCommunicationActivityType[] = ['PhoneCalls']
const ACTIVITY_TYPE_VALUES = new Set<string>(WORKSTREAM_COMMUNICATION_ACTIVITY_OPTIONS.map((option) => option.value))
const CLIENT_STATES = new Set<string>(['Client', 'Lead', 'Internal'])

/** The composer props this hook fills; the screen adds its own (status line, tour flag, staff, writer). */
type OwnedComposerProps = Pick<
  ComponentProps<typeof CommunicationComposer>,
  | 'activityTypes' | 'canSubmit' | 'clientButtonLabel' | 'clientState' | 'contacts' | 'contextLocked' | 'currentUser' | 'disabled'
  | 'draftNotice' | 'editorKey' | 'initialAssigneeUserIds' | 'initialBody' | 'initialHtml' | 'leadButtonLabel' | 'matterOptions'
  | 'onActivityTypesChange' | 'onClientStateChange' | 'onContextContactSelected' | 'onContextLeadSelected' | 'onDraftChange'
  | 'onMatterChange' | 'onSubmit' | 'onTaskRowsChange' | 'selectedMatterNumber' | 'submitRef' | 'tagClientId' | 'taskRows'
  | 'withoutInternal'
>

/** What a save answered, for the screen's list. */
export interface WorkstreamComposerSaved {
  activity: WorkstreamActivity
  taskError: string | null
  target: CommunicationSaveTarget
  /** Sent by Create Billing Entry (web patch 697): the screen keeps its selection, so Entry Context stays in view. */
  forBilling: boolean
}

export interface UseWorkstreamComposerOptions {
  /** A fixed owner (a client's tab, a lead), or none for the firm feed. */
  context: CommunicationsContext | null | undefined
  /** The LeadStream screen: Lead at first and no Internal (web patch 724). Ignored with a fixed context. */
  home?: 'leadstream'
  viewer?: CommunicationsViewer | null
  currentUser: CommunicationUser
  contacts: readonly KRContactRecord[]
  /** The matter choices when the screen has them (a client's tab, `.0` first); left out, read for the owning client. */
  matters?: readonly WorkStreamRTEMatterOption[]
  /** Runs a change of client or lead, at once or after the screen's "Leave without saving?". */
  guard?: (go: () => void) => void
  /** Each status sentence of a save ("Saving communication...", "Saved ABC1234 to ..."). */
  onStatus: (sentence: string) => void
  /** A saved entry, for the screen's list. */
  onSaved: (saved: WorkstreamComposerSaved) => void
}

function errorSentence(error: unknown): string {
  return error instanceof WorkstreamApiError || error instanceof Error ? error.message : 'Unknown save error.'
}

/**
 * The composer's state, its draft and its save.
 *
 * @returns `composerProps` to spread on `CommunicationComposer`, the choices the screen reads (`ownerClientId`,
 *   `matter`, `activityTypes`, `composerHtml`, `noteRef`, `blockReason`, `saving`), and `discardDialog`, the
 *   "Discard this draft?" question to draw once.
 */
export function useWorkstreamComposer({ contacts, context, currentUser, guard, home, matters, onSaved, onStatus, viewer }: UseWorkstreamComposerOptions) {
  const fixedContext = Boolean(context?.clientId || context?.leadId)
  // Web patch 724: what the composer is on with nobody picked; Internal is not offered on the LeadStream screen.
  const inLeadStream = home === 'leadstream' && !fixedContext
  const restingState: CommunicationClientState = inLeadStream ? 'Lead' : 'Internal'
  const [activityTypes, setActivityTypes] = useState<WorkstreamCommunicationActivityType[]>(DEFAULT_COMPOSER_TYPES)
  // The new tasks written with the entry (web patch 630).
  const [tasks, setTasks] = useState<NewTaskRow[]>([])
  const [saving, setSaving] = useState(false)
  const [clientState, setClientState] = useState<CommunicationClientState>(context?.leadId ? 'Lead' : context?.clientId ? 'Client' : restingState)
  const [owner, setOwner] = useState<CommunicationComposerOwner | null>(null)
  // The lead chosen in the composer (web patch 680): a lead chip, the `Lead:` cue or the Lead button.
  const [lead, setLead] = useState<CommunicationComposerLead | null>(null)
  const [matter, setMatter] = useState<WorkStreamRTEMatterOption | null>(null)
  const [fetchedMatters, setFetchedMatters] = useState<WorkStreamRTEMatterOption[]>([])
  // The note's HTML for Entry Context (web patch 601), kept only when its chips change, so typing does not redraw the screen.
  const [composerHtml, setComposerHtml] = useState('')
  // The note's text and date of work as they are now, read by the billing note block when Suggest is pressed (web
  // patch 609); a ref, so typing does not redraw Entry Context.
  const noteRef = useRef<{ text: string; activityAt: string | null }>({ text: '', activityAt: null })
  // Web patch 697: the editor's Send (given by `WorkStreamRTE`), and the WSID a Create Billing Entry send saved.
  const submitRef = useRef<(() => Promise<void>) | null>(null)
  const billingSendRef = useRef<{ active: boolean; wsid: string | null }>({ active: false, wsid: null })
  const chipKeyRef = useRef('')
  // Web patch 602 (the requester, Dec 1, 2026): whether the person has written in the note since it was last empty or
  // sent, so emptying it by hand lets go of the client and matter it chose, and a send does not.
  const hadTextRef = useRef(false)
  // The newest guard and callbacks, for callbacks made once.
  const guardRef = useRef(guard)
  guardRef.current = guard

  // FB-0026: the unsent entry, kept in this browser for this place and restored when the screen opens again.
  const restore = useCallback((draft: WorkstreamDraft | null): void => {
    const types = (draft?.activityTypes ?? []).filter((type): type is WorkstreamCommunicationActivityType => ACTIVITY_TYPE_VALUES.has(type))
    setActivityTypes(types.length ? types : DEFAULT_COMPOSER_TYPES)
    // A draft from before web patch 630 holds the people of its one task.
    setTasks(draft?.tasks?.length ? draft.tasks.map((task) => newTaskRow(task as Partial<NewTaskRow>)) : draft && types.includes('Tasks') ? [newTaskRow({ assigneeUserIds: [...draft.assigneeUserIds] })] : [])
    if (context?.leadId) return
    if (!context?.clientId) {
      const saved = draft && CLIENT_STATES.has(draft.clientState) ? draft.clientState as CommunicationClientState : restingState
      const state = inLeadStream && saved === 'Internal' ? restingState : saved
      setClientState(state)
      setOwner(state === 'Client' ? draft?.owner ?? null : null)
      setMatter(state === 'Client' ? draft?.matter ?? null : null)
      setLead(state === 'Lead' ? draft?.lead ?? null : null)
      return
    }
    setMatter(draft?.matter ?? null)
  }, [context?.clientId, context?.leadId, inLeadStream, restingState])
  const draft = useWorkstreamDraft({
    scope: viewer?.userId ?? null,
    placeId: draftPlaceId(context, home),
    choices: { activityTypes, clientState, owner, matter, lead, tasks },
    restore,
  })

  // Web patch 692: a seed from elsewhere (a timer's note) starts the firm feed's composer, now or when it is drawn.
  const seedOriginRef = useRef<ComposerSeed['origin']>(null)
  const startWithRef = useRef(draft.startWith)
  startWithRef.current = draft.startWith
  useEffect(() => {
    if (fixedContext || inLeadStream) return undefined
    function apply(): void {
      const seed = takeComposerSeed()
      if (!seed) return
      seedOriginRef.current = seed.origin
      hadTextRef.current = Boolean(seed.body.trim())
      setActivityTypes(seed.activityTypes?.length ? seed.activityTypes : ['Notes'])
      setLead(null)
      if (seed.client) {
        setClientState('Client')
        setOwner({ clientId: seed.client.clientId, clientNumber: seed.client.clientNumber, displayName: seed.client.displayName })
        setMatter(seed.matter)
      } else {
        setClientState('Internal')
        setOwner(null)
        setMatter(null)
      }
      startWithRef.current({ body: seed.body, html: seed.html })
      L(`[WORKSTREAM_COMPOSER:150] seeded origin=${seed.origin?.kind ?? '-'} client=${Boolean(seed.client)}`)
    }
    apply()
    return subscribeComposerSeed(() => apply())
  }, [fixedContext, inLeadStream])

  // Task chosen: one blank row for the person writing.
  const writesTasks = activityTypes.includes('Tasks')
  useEffect(() => {
    if (writesTasks && !tasks.length) setTasks([newTaskRow({ assigneeUserIds: currentUser.id ? [currentUser.id] : [] })])
  }, [tasks.length, currentUser.id, writesTasks])

  const fixedClientNumber = context?.clientId ? contacts.find((contact) => contact.clientId === context.clientId)?.clientNumber ?? null : null
  const ownerClientId = context?.clientId ?? (clientState === 'Client' ? owner?.clientId ?? null : null)
  const ownerClientNumber = context?.clientId ? fixedClientNumber : owner?.clientNumber ?? null

  // The matter picker lists the owning client's matters (D12: "No matter" means the client's .0 matter); a screen that
  // has them passes them.
  const readsMatters = !matters
  useEffect(() => {
    setFetchedMatters([])
    if (!readsMatters || !ownerClientId) return
    let cancelled = false
    fetchClientMatters(ownerClientId)
      .then((data) => { if (!cancelled) setFetchedMatters(data.matters.map((choice) => ({ id: choice.id, number: choice.matterNumber, label: choice.title }))) })
      .catch((error: unknown) => {
        if (!cancelled) L(`[WORKSTREAM_COMPOSER:145] matters failed error=${error instanceof Error ? error.message.slice(0, 80) : 'unknown'}`)
      })
    return () => { cancelled = true }
  }, [ownerClientId, readsMatters])
  const matterOptions = matters ? [...matters] : fetchedMatters

  const selectedMatterNumber = matter?.number ?? (context?.matterId ? matterOptions.find((option) => option.id === context.matterId)?.number ?? null : null)
  const blockReason = saveTargetBlockReason({ context, clientState, composerOwner: owner, composerLead: lead, composerMatterId: matter?.id ?? null, contacts })

  /** Turns an accepted composer lookup into the owner used for loading and saving. */
  const onContextContactSelected = useCallback((contact: KRContactRecord): void => {
    const clientId = contact.clientId
    if (fixedContext || !contact.isClient || !clientId) return
    // The screen's list changes to this client's, so it may ask about an unsaved edit first.
    ;(guardRef.current ?? ((go: () => void) => go()))(() => {
      setClientState('Client')
      setOwner({ clientId, clientNumber: contact.clientNumber, displayName: contact.clientDisplayName || contact.displayName })
      setMatter(null)
      setLead(null)
    })
  }, [fixedContext])

  /** A lead chosen in the composer (web patch 680): the entry is the lead's. */
  const onContextLeadSelected = useCallback((chosen: CommunicationComposerLead): void => {
    if (fixedContext) return
    ;(guardRef.current ?? ((go: () => void) => go()))(() => {
      setClientState('Lead')
      setLead(chosen)
      setOwner(null)
      setMatter(null)
      L(`[WORKSTREAM_COMPOSER:180] lead chosen lead=${chosen.lcid ?? chosen.leadId}`)
    })
  }, [fixedContext])

  /** Selecting another client state also removes a composer-only client owner and its matter. */
  function onClientStateChange(nextState: CommunicationClientState): void {
    // A composer fixed to one client or lead logs only to it (web patch 706, the requester).
    if (fixedContext || (inLeadStream && nextState === 'Internal')) return
    ;(guardRef.current ?? ((go: () => void) => go()))(() => {
      if (nextState !== 'Client') {
        setOwner(null)
        setMatter(null)
      }
      if (nextState !== 'Lead') setLead(null)
      setClientState(nextState)
    })
  }

  /**
   * The note was emptied by hand (web patch 602, the requester, Dec 1, 2026): the client and matter its tags (or the
   * lookup) chose are let go, so Cnt and Matter clear and Entry Context is blank until something is tagged again. A
   * fixed context (a client's own tab, a lead) keeps its client; only the matter clears there.
   */
  function releaseChoices(): void {
    seedOriginRef.current = null
    setMatter(null)
    if (fixedContext) return
    setOwner(null)
    setLead(null)
    setClientState((current) => (current === 'Client' || current === 'Lead' ? restingState : current))
    L('[WORKSTREAM_COMPOSER:210] note emptied, client, lead and matter released')
  }

  /** Saves one draft as one WorkStream entry with every selected activity type. */
  async function onSubmit(body: string, chosenTypes: readonly WorkstreamCommunicationActivityType[], noteHtml?: string, assigneeUserIds?: readonly string[], activityAt?: string | null): Promise<void> {
    const parsed = parseWorkstreamSlashCommands(body, chosenTypes[0] ?? 'PhoneCalls')
    const selectedActivityTypes = [...new Set(chosenTypes)]
    const savedActivityTypes = parsed.activityCommand ? [...new Set([...selectedActivityTypes, parsed.activityType])] : selectedActivityTypes
    const mainType = savedActivityTypes[0]
    if (!mainType) throw new Error('At least one WorkStream activity type is required.')
    // A send empties the editor; that is not the person letting go of the client (web patch 602).
    hadTextRef.current = false
    setSaving(true)
    onStatus('Saving communication...')
    try {
      const target = await resolveCommunicationSaveTarget({ context, clientState, composerOwner: owner, composerLead: lead, composerMatterId: matter?.id ?? null, contacts }, fetchClientMatters)
      L(`[WORKSTREAM_COMPOSER:225] save start types=${savedActivityTypes.join(',')} owner=${target.leadId ? 'lead' : 'client'}`)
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
        ...(!savedActivityTypes.includes('Tasks') ? {} : writesTasks && tasks.length ? { tasks: newTaskInputs(tasks) } : assigneeUserIds ? { assigneeUserIds: [...assigneeUserIds] } : {}),
        // Web patch 594: the date of the work, when the person chose one (left out, the API uses the time of the save).
        ...(activityAt ? { activityAt } : {}),
      })
      draft.onSent()
      setTasks([])
      if (seedOriginRef.current) {
        seedSaved(seedOriginRef.current, activity.wsid)
        seedOriginRef.current = null
      }
      if (billingSendRef.current.active) billingSendRef.current.wsid = activity.wsid
      onSaved({ activity, taskError: taskError ?? null, target, forBilling: billingSendRef.current.active })
      onStatus(
        taskError
          ? `Saved ${activity.wsid} to ${target.label}, but its task on the Tasks screen was not made (${taskError}); edit the entry to try again.`
          : `Saved ${activity.wsid} to ${target.label}${(activity.tasks?.length ?? 0) > 1 ? ` with ${activity.tasks!.length} tasks` : activity.taskId ? ` with Task #${activity.taskId}` : ''}.`,
      )
      L(`[WORKSTREAM_COMPOSER:250] save done wsid=${activity.wsid} task=${activity.taskId ?? '-'}${taskError ? ` taskError=${taskError}` : ''}`)
    } catch (error) {
      onStatus(`Communication was not saved: ${errorSentence(error)}`)
      L(`[WORKSTREAM_COMPOSER:253] save failed code=${error instanceof WorkstreamApiError ? `${error.code} requestId=${error.requestId ?? '-'}` : 'local'}`)
      throw error
    } finally {
      setSaving(false)
    }
  }

  const composerProps: OwnedComposerProps = {
    activityTypes,
    canSubmit: !blockReason && !saving,
    clientButtonLabel: ownerClientNumber ? `Cnt:${ownerClientNumber}` : null,
    clientState,
    contacts,
    contextLocked: fixedContext,
    currentUser,
    disabled: saving,
    draftNotice: draft.notice,
    editorKey: draft.editor.key,
    initialAssigneeUserIds: draft.editor.assigneeUserIds,
    initialBody: draft.editor.body,
    initialHtml: draft.editor.html,
    leadButtonLabel: context?.leadId ? `Lead:${context.contextLabel || context.leadId}` : lead ? `Lead:${composerLeadLabel(lead)}` : null,
    matterOptions,
    onActivityTypesChange: setActivityTypes,
    onClientStateChange,
    onContextContactSelected,
    onContextLeadSelected,
    onDraftChange: (state) => {
      draft.onDraftChange(state)
      noteRef.current = { text: state.body, activityAt: state.activityAt }
      const chipKey = workstreamNoteChipKey(state.html)
      if (state.body.trim() || chipKey) hadTextRef.current = true
      else if (hadTextRef.current) {
        hadTextRef.current = false
        releaseChoices()
      }
      if (chipKey !== chipKeyRef.current) {
        chipKeyRef.current = chipKey
        setComposerHtml(state.html)
      }
    },
    onMatterChange: setMatter,
    onSubmit,
    onTaskRowsChange: setTasks,
    selectedMatterNumber,
    submitRef,
    tagClientId: ownerClientId,
    taskRows: tasks,
    withoutInternal: inLeadStream,
  }

  /**
   * Sends the note as the Send button does, for Create Billing Entry (web patch 697; the requester, Dec 9, 2026: "Save
   * the note first"). Answers the saved entry's WSID, or null when nothing was sent or the save failed (the composer's
   * status line says why).
   */
  async function sendForBilling(): Promise<string | null> {
    if (!submitRef.current) return null
    billingSendRef.current = { active: true, wsid: null }
    try {
      await submitRef.current()
      return billingSendRef.current.wsid
    } finally {
      billingSendRef.current = { active: false, wsid: null }
    }
  }

  // Discard draft (FB-0026): the unsent entry is thrown away, so ask first.
  const discardDialog = (
    <U6ConfirmationDialog
      cancelLabel="Keep"
      confirmLabel="Discard"
      description="The unsent entry kept on this computer is removed and the composer is emptied. This cannot be undone."
      onCancel={draft.discardDialog.onCancel}
      onConfirm={draft.discardDialog.onConfirm}
      open={draft.discardDialog.open}
      title="Discard this draft?"
    />
  )

  return { activityTypes, blockReason, clientState, composerHtml, composerProps, discardDialog, draft, lead, matter, noteRef, owner, ownerClientId, saving, sendForBilling }
}
