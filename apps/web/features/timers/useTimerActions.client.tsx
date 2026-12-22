'use client'
// file: apps/web/features/timers/useTimerActions.client.tsx
/**
 * What a person can do with a timer, shared by the top bar (`TopBarTimers`) and User Settings → Timers
 * (`TimerNotesCard`) (web patch 692; plan `docs/22_Top_Bar_Timer_Plan.md`; the requester, Dec 9, 2026).
 *
 *  - **Start** (with a client and matter, or none yet), **Change** its client and matter, **Discard** (asked first).
 *  - **Make time entry:** pauses the timer, asks for a client when it has none, then opens the billing area's own
 *    dialog (`EditTimeAndFeeDialog`) with the matter, the day the timer was started, the hours (tenths, at least 0.1)
 *    and the note's words as the description.
 *  - **Start WorkStream entry:** hands the note, client and matter to the Workstream section's composer
 *    (`seedComposer`) and opens that section; nothing is saved until the person sends the entry there.
 *  - **After either is saved** the person is asked "Discard timer and note?" (the requester: "Prompt user ... Discard
 *    timer and note? Y/N/C"): Yes removes the timer with its note; No keeps both and records the entry on the timer;
 *    Cancel changes nothing. Only the top bar listens for WorkStream entries (`listenForEntries`), so the question is
 *    asked once.
 *
 * Writes only through the timer store (`updateTimers`) and the billing area's own `createTimeEntry`.
 */

import type { BillingRecord } from '@krhomebase/contracts'
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { useShellNavigation } from '@/components/shell/shellNavigation'
import { createTimeEntry, loadBilling } from '@/features/billing/api.client'
import EditTimeAndFeeDialog from '@/features/billing/components/EditTimeAndFeeDialog.client'
import { newTimeEntryBody } from '@/features/billing/newTimeEntryBody'
import { seedComposer, subscribeSeedSaved } from '@/features/communications/composerSeed.client'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import type { KRContactRecord } from '@/features/contacts/types'
import { choosePreferenceItem } from '@/features/preferences/preferencesNav'
import { L } from '@/lib/KRUtilities'
import ClientMatterDialog from './components/ClientMatterDialog.client'
import { assignTimer, clockText, elapsedMs, entryHours, hasNote, linkTimer, noteWords, pauseTimer, removeTimer, startTimer, type Timer, type TimerChoice } from './timers'
import { canStartTimer } from './timerStore.client'
import { useTimers } from './useTimers.client'

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  dialogLayer: 'relative z-[1000]',
} as const

/** Which dialog is open. */
type TimerDialog =
  | { kind: 'start' }
  | { kind: 'change'; timerId: string }
  | { kind: 'entry-client'; timerId: string }
  | { kind: 'discard'; timerId: string }
  | { kind: 'after'; timerId: string; what: string; link: { timeEntryId?: string; workstreamWsid?: string } }
  | null

/** A date as the time entry dialog shows dates (MM/DD/YYYY). */
export function entryDate(now = new Date()): string {
  return `${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}/${now.getFullYear()}`
}

/** "107 Ann Example · 107.1", from the contact list; no name is stored. */
export function timerLabel(timer: Pick<Timer, 'clientId' | 'matterNumber'>, contacts: readonly KRContactRecord[]): string {
  if (!timer.clientId) return 'No client yet'
  const contact = contacts.find((row) => row.clientId === timer.clientId)
  return [[contact?.clientNumber, contact?.clientDisplayName || contact?.displayName].filter(Boolean).join(' ') || 'Client', timer.matterNumber].filter(Boolean).join(' · ')
}

/** The time entry description from a note: its words, at most 4,000 characters (the API's limit). */
export function entryDescription(timer: Pick<Timer, 'noteHtml'>): string {
  return noteWords(timer.noteHtml).slice(0, 4000)
}

export interface TimerActionsOptions {
  userId: string
  /** Asks "Discard timer and note?" when a WorkStream entry started from a timer is saved (the top bar only). */
  listenForEntries?: boolean
  /** Called before a dialog or another screen opens (the top bar closes its panel). */
  onLeavePanel?: () => void
}

/** See the file comment. */
export function useTimerActions({ userId, listenForEntries = false, onLeavePanel }: TimerActionsOptions) {
  const state = useTimers(userId)
  const { timers, update } = state
  const contacts = useOptionalDataStore()?.contacts ?? []
  const { openSection } = useShellNavigation()
  const [dialog, setDialog] = useState<TimerDialog>(null)
  const [error, setError] = useState('')
  const [entry, setEntry] = useState<{ timerId: string; record: BillingRecord; matterNumber: string; hours: number; date: string; description: string } | null>(null)

  // A WorkStream entry started from a timer was saved: ask what to do with the timer.
  useEffect(() => {
    if (!listenForEntries) return undefined
    return subscribeSeedSaved((origin, wsid) => {
      if (origin.kind !== 'timer') return
      L(`[TIMER_ACTIONS:96] workstream entry saved from a timer wsid=${wsid}`)
      setDialog({ kind: 'after', timerId: origin.id, what: `WorkStream entry ${wsid} was saved.`, link: { workstreamWsid: wsid } })
    })
  }, [listenForEntries])

  const find = (id: string) => timers.find((timer) => timer.id === id)
  const labelOf = (timer: Timer) => timerLabel(timer, contacts)

  function start(choice: TimerChoice): void {
    if (!canStartTimer(timers)) {
      setError('You may keep at most 20 timers. Make an entry from one, or discard one, first.')
      return
    }
    setError('')
    L(`[TIMER_ACTIONS:110] start mode=${choice.mode} client=${Boolean(choice.clientId)}`)
    update((list, at) => startTimer(list, crypto.randomUUID(), choice, at))
  }

  /** Reads the client's billing record, then opens the time entry dialog filled in. Throws a plain sentence. */
  async function openEntry(timer: Timer, choice: Pick<TimerChoice, 'clientId' | 'matterId'>): Promise<void> {
    const record = await loadBilling(choice.clientId!)
    if (!record.viewer.canWrite) throw new Error('You may not add billing entries. Copy the note instead.')
    const matter = record.matters.find((row) => row.id === choice.matterId) ?? record.matters.find((row) => row.matterNumber.endsWith('.0')) ?? record.matters[0]
    onLeavePanel?.()
    setEntry({
      timerId: timer.id,
      record,
      matterNumber: matter?.matterNumber ?? '',
      hours: entryHours(elapsedMs(timer, Date.now())),
      date: entryDate(new Date(timer.createdAt || Date.now())),
      description: entryDescription(timer),
    })
  }

  async function makeEntry(timer: Timer): Promise<void> {
    setError('')
    update((list, at) => pauseTimer(list, timer.id, at))
    if (!timer.clientId) {
      onLeavePanel?.()
      setDialog({ kind: 'entry-client', timerId: timer.id })
      return
    }
    try {
      await openEntry(timer, timer)
    } catch (caught) {
      L(`[TIMER_ACTIONS:140] entry not opened error=${caught instanceof Error ? caught.message.slice(0, 80) : 'unknown'}`)
      setError(caught instanceof Error ? caught.message : 'The billing record could not be read.')
    }
  }

  /** Hands the note, client and matter to the Workstream section's composer and opens it. */
  function startWorkstreamEntry(timer: Timer): void {
    const contact = timer.clientId ? contacts.find((row) => row.clientId === timer.clientId) : null
    seedComposer({
      body: noteWords(timer.noteHtml),
      html: timer.noteHtml,
      client: timer.clientId ? { clientId: timer.clientId, clientNumber: contact?.clientNumber ?? null, displayName: contact?.clientDisplayName || contact?.displayName || 'Client' } : null,
      matter: timer.matterId && timer.matterNumber ? { id: timer.matterId, number: timer.matterNumber } : null,
      origin: { kind: 'timer', id: timer.id },
    })
    L(`[TIMER_ACTIONS:156] workstream entry started from a timer client=${Boolean(timer.clientId)}`)
    onLeavePanel?.()
    openSection('communications')
  }

  /** Opens User Settings → Timers. */
  function openSettings(): void {
    choosePreferenceItem('timers')
    onLeavePanel?.()
    openSection('user-settings', 'user-settings')
  }

  const discarding = dialog?.kind === 'discard' ? find(dialog.timerId) : undefined
  const after = dialog?.kind === 'after' ? dialog : null
  const afterTimer = after ? find(after.timerId) : undefined
  const changing = dialog?.kind === 'change' ? find(dialog.timerId) : undefined

  const dialogs: ReactNode = (
    <>
      {dialog?.kind === 'start' ? (
        <ClientMatterDialog
          chooseMode
          confirmLabel="Start timer"
          onCancel={() => setDialog(null)}
          onConfirm={(choice) => {
            start(choice)
            setDialog(null)
          }}
          title="Start a new timer"
        />
      ) : null}
      {changing ? (
        <ClientMatterDialog
          confirmLabel="Use this client"
          onCancel={() => setDialog(null)}
          onConfirm={(choice) => {
            update((list) => assignTimer(list, changing.id, { ...choice, mode: changing.mode }))
            setDialog(null)
          }}
          title="Which client and matter is this time for?"
        />
      ) : null}
      {dialog?.kind === 'entry-client' ? (
        <ClientMatterDialog
          clientRequired
          confirmLabel="Continue"
          onCancel={() => setDialog(null)}
          onConfirm={async (choice) => {
            const timer = find(dialog.timerId)
            if (!timer) return setDialog(null)
            await openEntry(timer, choice)
            update((list) => assignTimer(list, timer.id, { ...choice, mode: timer.mode }))
            setDialog(null)
          }}
          title="Which client is this time for?"
          useGeneralMatter
        />
      ) : null}
      <U6ConfirmationDialog
        cancelLabel="Keep"
        confirmLabel="Discard"
        description={discarding ? `${labelOf(discarding)}, ${clockText(elapsedMs(discarding, Date.now()))}. Its time${hasNote(discarding) ? ' and its note are' : ' is'} thrown away. This cannot be undone.` : ''}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          if (discarding) update((list) => removeTimer(list, discarding.id))
          setDialog(null)
        }}
        open={Boolean(discarding)}
        title="Discard this timer?"
      />
      <U6ConfirmationDialog
        cancelLabel="Cancel"
        confirmLabel="Yes"
        description={after && afterTimer ? `${after.what} Discard the timer (${labelOf(afterTimer)}, ${clockText(elapsedMs(afterTimer, Date.now()))})${hasNote(afterTimer) ? ' and its note' : ''}? No keeps both.` : ''}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          if (afterTimer) update((list) => removeTimer(list, afterTimer.id))
          setDialog(null)
        }}
        onSecondary={() => {
          if (afterTimer && after) update((list) => linkTimer(list, afterTimer.id, after.link))
          setDialog(null)
        }}
        open={Boolean(after && afterTimer)}
        secondaryLabel="No"
        title="Discard timer and note?"
      />
      {/* The billing area's time entry dialog, in the page body (the top bar would hold it) */}
      {entry
        ? createPortal(
            <div className={LAYOUT_STYLES.dialogLayer} data-kr-theme-scope="krhomebase">
              <EditTimeAndFeeDialog
                billingRates={{ classes: entry.record.rateClasses ?? [], viewerUserId: entry.record.viewer.userId }}
                flatFees={entry.record.timeEntries}
                matterNumbers={entry.record.matters.map((matter) => matter.matterNumber)}
                matterTitles={Object.fromEntries(entry.record.matters.map((matter) => [matter.matterNumber, matter.title]))}
                onCancel={() => setEntry(null)}
                onSave={async (saved) => {
                  const written = await createTimeEntry(entry.record.client.id, newTimeEntryBody(entry.record, saved))
                  L(`[TIMER_ACTIONS:246] time entry saved from a timer id=${written.id}`)
                  setEntry(null)
                  setDialog({ kind: 'after', timerId: entry.timerId, what: 'The time entry was saved.', link: { timeEntryId: written.id } })
                }}
                prefill={{ matterNumber: entry.matterNumber, date: entry.date, hours: entry.hours, ...(entry.description ? { description: entry.description } : {}) }}
                staffOptions={entry.record.staffOptions}
              />
            </div>,
            document.body,
          )
        : null}
    </>
  )

  return {
    ...state,
    contacts,
    error,
    setError,
    labelOf,
    start,
    askStart: () => {
      onLeavePanel?.()
      setDialog({ kind: 'start' })
    },
    askChange: (timer: Timer) => setDialog({ kind: 'change', timerId: timer.id }),
    askDiscard: (timer: Timer) => setDialog({ kind: 'discard', timerId: timer.id }),
    makeEntry,
    startWorkstreamEntry,
    openSettings,
    dialogs,
  }
}
