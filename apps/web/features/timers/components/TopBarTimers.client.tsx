'use client'
// file: apps/web/features/timers/components/TopBarTimers.client.tsx
/**
 * The top bar's timer and Time Entry buttons (FB-0018, web patch 613; the requester, Dec 2, 2026). Passed to the frame
 * by `app/page.tsx`, so the frame holds no feature code. Desktop only, as the two buttons were.
 *
 *  - **Timer:** a press starts a timer, pauses the running one, or runs the paused one again. It shows the running
 *    timer started last, else the one used last. Hovering (or tabbing to it) shows **+ Start new timer**, which asks for
 *    a client and matter (optional) and how it runs beside the others.
 *  - **Time Entry:** opens the list of timers. It blinks while a paused timer holds time (not for people who asked for
 *    less motion). Each timer has Pause or Resume, Make Time Entry and Discard (asked first).
 *  - **Make Time Entry** pauses the timer, asks for a client when it has none, then opens the billing area's own dialog
 *    (`EditTimeAndFeeDialog`) with the matter, today's date and the hours (tenths, at least 0.1). The timer goes away
 *    only after the entry is saved.
 *
 * Timers live in this browser only (`useTimers.client.ts`).
 */

import type { BillingRecord } from '@krhomebase/contracts'
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { useDismissablePopup } from '@/components/ui/useDismissablePopup.client'
import { createTimeEntry, loadBilling } from '@/features/billing/api.client'
import EditTimeAndFeeDialog from '@/features/billing/components/EditTimeAndFeeDialog.client'
import { newTimeEntryBody } from '@/features/billing/newTimeEntryBody'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import { L } from '@/lib/KRUtilities'
import { assignTimer, BLANK_CHOICE, clockText, currentTimer, elapsedMs, entryHours, hasPausedTime, isRunning, pauseTimer, removeTimer, resumeTimer, startTimer, type Timer, type TimerChoice } from '../timers'
import { useTimers } from '../useTimers.client'
import ClientMatterDialog from './ClientMatterDialog.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  button: 'rounded-[2px] border border-white/[.12] bg-(--kr-theme-brand-secondary)/[.34] text-[12px] font-bold text-white cursor-pointer hover:bg-white/[.12] focus-visible:outline-2 focus-visible:outline-white/70',
  running: 'border-(--kr-theme-sync-current)',
  blink: 'border-(--kr-theme-orange) motion-safe:animate-pulse',
  clock: 'tabular-nums',
  panel: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-(color:--kr-theme-text) shadow-[0_4px_12px_rgba(0,30,58,.25)]',
  panelHeader: 'border-b border-(--kr-theme-line) text-[12px] font-extrabold',
  row: 'border-b border-(--kr-theme-line) last:border-b-0 text-[12px]',
  label: 'min-w-0 truncate font-semibold',
  muted: 'text-[12px] text-(color:--kr-theme-text-muted)',
  action: 'px-[6px] py-[1px] min-h-[22px] cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[11px] font-bold text-(color:--kr-theme-text) hover:border-(--kr-theme-brand-primary)',
  error: 'text-[12px] font-[600] text-(color:--kr-theme-danger)',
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
  wrap: 'relative hidden lg:block',
  timerButton: 'min-h-[32px] gap-[6px] px-[10px] inline-flex items-center',
  listButton: 'min-h-[32px] w-[34px] p-0 inline-flex items-center justify-center',
  // Touches the button (no gap), so the pointer can move onto it.
  hover: 'pt-[2px] absolute top-full left-0 z-[200]',
  hoverBox: 'p-[3px]',
  hoverAction: 'whitespace-nowrap',
  panel: 'absolute top-[38px] right-0 z-[200] w-[340px]',
  panelHeader: 'px-[10px] py-[4px] gap-[6px] flex items-center justify-between',
  list: 'm-0 p-0 max-h-[50vh] list-none overflow-y-auto',
  row: 'px-[10px] py-[4px] gap-[3px] grid',
  rowLine: 'gap-[6px] flex items-center justify-between',
  actions: 'gap-[4px] flex',
  message: 'm-0 px-[10px] py-[6px]',
  dialogLayer: 'relative z-[1000]',
} as const

/** Which dialog is open. */
type TimerDialog = { kind: 'start' } | { kind: 'assign'; timerId: string } | { kind: 'discard'; timerId: string } | null

/** Today as the time entry dialog shows dates (MM/DD/YYYY). */
export function entryDate(now = new Date()): string {
  return `${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}/${now.getFullYear()}`
}

/** What a press on the timer button does. */
export function timerPress(current: Timer | null): 'start' | 'pause' | 'resume' {
  return !current ? 'start' : isRunning(current) ? 'pause' : 'resume'
}

/** The two buttons, their popups and their dialogs. */
export default function TopBarTimers({ userId }: { userId: string }) {
  const { timers, now, update } = useTimers(userId)
  const contacts = useOptionalDataStore()?.contacts ?? []
  const [hover, setHover] = useState(false)
  const [listOpen, setListOpen] = useState(false)
  const [dialog, setDialog] = useState<TimerDialog>(null)
  const [error, setError] = useState('')
  const [entry, setEntry] = useState<{ timerId: string; record: BillingRecord; matterNumber: string; hours: number } | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  useDismissablePopup(listOpen, listRef, () => setListOpen(false), 30_000)

  const current = currentTimer(timers)
  const press = timerPress(current)
  const clock = clockText(current ? elapsedMs(current, now) : 0)
  const pressWords = { start: 'Start a timer', pause: 'Pause the timer', resume: 'Resume the timer' }[press]

  /** "107 Ann Example · 107.1", from the contact list; no name is stored. */
  function labelOf(timer: Timer): string {
    const contact = timer.clientId ? contacts.find((row) => row.clientId === timer.clientId) : null
    if (!timer.clientId) return 'No client yet'
    return [[contact?.clientNumber, contact?.displayName].filter(Boolean).join(' ') || 'Client', timer.matterNumber].filter(Boolean).join(' · ')
  }

  function start(choice: TimerChoice): void {
    L(`[TIMERS:120] start mode=${choice.mode} client=${Boolean(choice.clientId)}`)
    update((list, at) => startTimer(list, crypto.randomUUID(), choice, at))
  }

  function pressTimer(): void {
    if (!current) start(BLANK_CHOICE)
    else update((list, at) => (isRunning(current) ? pauseTimer(list, current.id, at) : resumeTimer(list, current.id, at)))
  }

  /** Reads the client's billing record, then opens the time entry dialog filled in. Throws a plain sentence. */
  async function openEntry(timer: Timer, choice: Pick<TimerChoice, 'clientId' | 'matterId'>): Promise<void> {
    const record = await loadBilling(choice.clientId!)
    if (!record.viewer.canWrite) throw new Error('You may not add billing entries.')
    const matter = record.matters.find((row) => row.id === choice.matterId) ?? record.matters.find((row) => row.matterNumber.endsWith('.0')) ?? record.matters[0]
    setListOpen(false)
    setEntry({ timerId: timer.id, record, matterNumber: matter?.matterNumber ?? '', hours: entryHours(elapsedMs(timer, Date.now())) })
  }

  async function makeEntry(timer: Timer): Promise<void> {
    setError('')
    update((list, at) => pauseTimer(list, timer.id, at))
    if (!timer.clientId) {
      setDialog({ kind: 'assign', timerId: timer.id })
      return
    }
    try {
      await openEntry(timer, timer)
    } catch (caught) {
      L(`[TIMERS:147] entry not opened error=${caught instanceof Error ? caught.message.slice(0, 80) : 'unknown'}`)
      setError(caught instanceof Error ? caught.message : 'The billing record could not be read.')
    }
  }

  const discarding = dialog?.kind === 'discard' ? timers.find((timer) => timer.id === dialog.timerId) : undefined

  return (
    <>
      {/* Timer: start, pause or resume; hovering shows + Start new timer */}
      <div
        className={LAYOUT_STYLES.wrap}
        data-kr-element="top-bar-timer"
        onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setHover(false)}
        onFocus={() => setHover(true)}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
      >
        <button aria-label={`${pressWords}, ${clock}`} className={`${LAYOUT_STYLES.timerButton} ${STYLES.button} ${press === 'pause' ? STYLES.running : ''}`} data-kr-action="timer-press" onClick={pressTimer} title={pressWords} type="button">
          <span aria-hidden="true">{press === 'pause' ? '❚❚' : '▶'}</span>
          <span className={STYLES.clock}>{clock}</span>
        </button>
        {hover ? (
          <div className={LAYOUT_STYLES.hover}>
            <div className={`${LAYOUT_STYLES.hoverBox} ${STYLES.panel}`}>
              <button
                className={`${LAYOUT_STYLES.hoverAction} ${STYLES.action}`}
                data-kr-action="timer-start-new"
                onClick={() => {
                  setHover(false)
                  setDialog({ kind: 'start' })
                }}
                type="button"
              >
                + Start new timer
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Time Entry: the list of timers; blinks while a paused timer holds time */}
      <div className={LAYOUT_STYLES.wrap} data-kr-element="top-bar-time-entry" ref={listRef}>
        <button
          aria-expanded={listOpen}
          aria-label={hasPausedTime(timers) ? 'Time entry: a paused timer is waiting' : 'Time entry'}
          className={`${LAYOUT_STYLES.listButton} ${STYLES.button} ${hasPausedTime(timers) ? STYLES.blink : ''}`}
          data-kr-action="timer-list"
          onClick={() => setListOpen((open) => !open)}
          title="My timers"
          type="button"
        >
          <span aria-hidden="true">◷</span>
        </button>
        {listOpen ? (
          <div aria-label="My timers" className={`${LAYOUT_STYLES.panel} ${STYLES.panel}`} data-kr-element="timer-list-panel" role="dialog">
            <div className={`${LAYOUT_STYLES.panelHeader} ${STYLES.panelHeader}`}>
              <span>My timers</span>
              <button className={STYLES.action} onClick={() => setDialog({ kind: 'start' })} type="button">
                + Start new timer
              </button>
            </div>
            {timers.length ? (
              <ul className={LAYOUT_STYLES.list}>
                {timers.map((timer) => (
                  <li className={`${LAYOUT_STYLES.row} ${STYLES.row}`} data-kr-element="timer-row" key={timer.id}>
                    <span className={LAYOUT_STYLES.rowLine}>
                      <span className={STYLES.label} title={labelOf(timer)}>{labelOf(timer)}</span>
                      <span className={STYLES.clock}>{clockText(elapsedMs(timer, now))}</span>
                    </span>
                    <span className={LAYOUT_STYLES.actions}>
                      <button className={STYLES.action} onClick={() => update((list, at) => (isRunning(timer) ? pauseTimer(list, timer.id, at) : resumeTimer(list, timer.id, at)))} type="button">
                        {isRunning(timer) ? 'Pause' : 'Resume'}
                      </button>
                      <button className={STYLES.action} data-kr-action="timer-make-entry" onClick={() => void makeEntry(timer)} type="button">
                        Make Time Entry
                      </button>
                      <button className={STYLES.action} onClick={() => setDialog({ kind: 'discard', timerId: timer.id })} type="button">
                        Discard
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={`${LAYOUT_STYLES.message} ${STYLES.muted}`}>No timers. Press the timer button to start one.</p>
            )}
            {error ? <p className={`${LAYOUT_STYLES.message} ${STYLES.error}`} role="alert">{error}</p> : null}
          </div>
        ) : null}
      </div>

      {/* Dialogs: start a timer, give one a client, discard one */}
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
      {dialog?.kind === 'assign' ? (
        <ClientMatterDialog
          clientRequired
          confirmLabel="Continue"
          onCancel={() => setDialog(null)}
          onConfirm={async (choice) => {
            const timer = timers.find((row) => row.id === dialog.timerId)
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
        description={discarding ? `${labelOf(discarding)}, ${clockText(elapsedMs(discarding, now))}. Its time is thrown away.` : ''}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          if (discarding) update((list) => removeTimer(list, discarding.id))
          setDialog(null)
        }}
        open={Boolean(discarding)}
        title="Discard this timer?"
      />

      {/* The billing area's time entry dialog, in the page body (the top bar would hold it) */}
      {entry
        ? createPortal(
            <div className={LAYOUT_STYLES.dialogLayer} data-kr-theme-scope="krhomebase">
              <EditTimeAndFeeDialog
                billingRates={{ classes: entry.record.rateClasses ?? [], viewerUserId: entry.record.viewer.userId }}
                matterNumbers={entry.record.matters.map((matter) => matter.matterNumber)}
                matterTitles={Object.fromEntries(entry.record.matters.map((matter) => [matter.matterNumber, matter.title]))}
                onCancel={() => setEntry(null)}
                onSave={async (saved) => {
                  await createTimeEntry(entry.record.client.id, newTimeEntryBody(entry.record, saved))
                  update((list) => removeTimer(list, entry.timerId))
                  setEntry(null)
                }}
                prefill={{ matterNumber: entry.matterNumber, date: entryDate(), hours: entry.hours }}
                staffOptions={entry.record.staffOptions}
              />
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
