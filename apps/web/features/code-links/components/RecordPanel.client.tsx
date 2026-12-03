'use client'
// file: apps/web/features/code-links/components/RecordPanel.client.tsx
/**
 * The record panel (web patches 625 and 626, the requester, Dec 2, 2026): what a followed ID opens. The code-link host owns
 * it and says where it is:
 *
 *  - `docked`: beside the list of the screen it was opened from (Tasks);
 *  - `overlay`: at the right of any other screen, under the top bar, over the page and not instead of it;
 *  - `window`: in a browser window of its own (Pop out).
 *
 * Header: **Back** (the ID opened before, as it was left: every open ID stays drawn and only the top one shows), what is
 * open, **Pop out** or **Put back**, and **Close** (or Escape). Unsaved work asks first, "Leave without saving?". The body
 * carries the record's own marker: a task is `TaskDetail-KRModuleCard`, which replaces the card that used to sit beside
 * the Tasks list. Always dark (`WorkDark.module.css`).
 *
 * Named for what it shows (web patch 629, the requester; `CodePanel` before): eight kinds of record, from any screen.
 *
 * Not modal: the page stays usable. Over the page its layer is 880, under every dialog (1000 and up).
 */

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { codeLinkTitle, NEW_TASK_CODE, type KRCodeKind } from '@/components/ui/codeLinks'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import KRCopyButton from '@/components/ui/KRCopyButton.client'
import workDark from '@/components/ui/WorkDark.module.css'
import communicationColors from '@/features/communications/components/Communications.module.css'
import type { RecordPanelEntry } from '../codeRecords'
import CodeRecordView from './CodeRecordView.client'

const STYLES = {
  panel: 'bg-(--kr-theme-shell-surface) font-(family-name:--kr-theme-font-body) text-(color:--kr-theme-text) outline-none',
  overlay: 'border-l border-(--kr-theme-line) shadow-[-8px_0_24px_rgba(0,0,0,0.35)]',
  docked: 'rounded-[3px] border border-(--kr-theme-line)',
  window: '',
  header: 'border-b border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  title: 'm-0 min-w-0 truncate text-[13px] font-[800] leading-tight',
  notice: 'text-[11.5px] text-(color:--kr-theme-text-muted)',
  // The X, as bright as Edit note (web patch 631).
  close: 'cursor-pointer rounded-[3px] border border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) text-(color:--kr-theme-text-inverse) hover:bg-(--kr-theme-button-primary-hover-background) focus-visible:outline-2 focus-visible:outline-(--kr-theme-accent)',
  button: 'min-h-[24px] px-[8px] py-[2px] cursor-pointer rounded-[3px] border border-(--kr-theme-line) bg-transparent text-[11px] font-[800] text-(color:--kr-theme-text) hover:border-(--kr-theme-accent) focus-visible:outline-2 focus-visible:outline-(--kr-theme-accent)',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

const LAYOUT_STYLES = {
  panel: 'grid grid-rows-[auto_minmax(0,1fr)]',
  overlay: 'fixed right-0 bottom-0 z-[880] w-full md:w-[min(480px,60vw)]',
  // Beside the list (the screen's place keeps it in view): scrolls inside itself when it is taller than the screen.
  docked: 'max-h-[calc(100dvh-166px)]',
  window: 'h-dvh',
  header: 'px-[8px] py-[4px] gap-[6px] flex items-center',
  close: 'size-[24px] p-0 shrink-0 inline-flex items-center justify-center',
  closeIcon: 'size-[12px]',
  title: 'flex-1',
  body: 'min-h-0 overflow-y-auto',
  notice: 'm-0 px-[8px] py-[4px]',
} as const

/** Where the panel is drawn. */
export type RecordPanelPlace = 'docked' | 'overlay' | 'window'

export interface RecordPanelProps {
  /** The open IDs, the one shown last. */
  entries: readonly RecordPanelEntry[]
  place: RecordPanelPlace
  viewer: { userId: string; role: string } | null
  /** A sentence under the header ("The browser blocked the new window."), or "". */
  notice: string
  /** Where the panel's dialogs are drawn: at the end of the page it is on. */
  dialogHost: HTMLElement
  /** Unsaved work waits for an answer. */
  asking: boolean
  onAnswer: (leave: boolean) => void
  onBack: () => void
  onClose: () => void
  /** Pop out, or Put back from its own window. */
  onMove: () => void
  onDirtyChange: (key: number, dirty: boolean) => void
  /** A record was closed or deleted from inside. */
  onGone: () => void
  /** The kind of an ID was worked out (`any`). */
  onResolved: (key: number, target: RecordPanelEntry['target']) => void
}

/** "Task T4K9QWS": the panel's title, the words of the link without "Open". */
export function panelTitle(target: RecordPanelEntry['target']): string {
  if (target.kind === 'task' && target.code === NEW_TASK_CODE) return 'New task'
  const words = codeLinkTitle(target).replace(/^Open /, '')
  // A client, matter, contact or user is named by its own view; its row id says nothing to a person.
  if (target.kind === 'client' || target.kind === 'matter' || target.kind === 'contact' || target.kind === 'user') return { client: 'Client', matter: 'Matter', contact: 'Contact', user: 'Person' }[target.kind]
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** The body's marker for each kind of record. */
export const PANEL_BODY_MARKERS: Readonly<Record<KRCodeKind, string>> = {
  task: 'TaskDetail-KRModuleCard',
  workstream: 'WorkstreamDetail-KRModuleCard',
  client: 'ClientDetail-KRModuleCard',
  matter: 'MatterDetail-KRModuleCard',
  contact: 'ContactDetail-KRModuleCard',
  lead: 'LeadDetail-KRModuleCard',
  user: 'PersonDetail-KRModuleCard',
  any: 'RecordDetail-KRModuleCard',
}

/** Draws the panel in its place. */
export default function RecordPanel({ asking, dialogHost, entries, notice, onAnswer, onBack, onClose, onDirtyChange, onGone, onMove, onResolved, place, viewer }: RecordPanelProps) {
  const panelRef = useRef<HTMLElement>(null)
  const [top, setTop] = useState(0)
  const current = entries.at(-1)

  // Over the page: under the top bar, whose height changes with the window and the maintenance notice.
  useEffect(() => {
    const measure = (): void => setTop(Math.max(0, Math.round(document.querySelector('[data-kr-id="TopTitleBar"]')?.getBoundingClientRect().bottom ?? 0)))
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [current?.key, place])

  // The keyboard goes to the panel when an ID opens over the page or in its own window. Beside a list it stays in the list.
  useEffect(() => {
    if (place !== 'docked') panelRef.current?.focus({ preventScroll: true })
  }, [current?.key, place])

  if (!current) return null
  return (
    // Beside the list the screen has worked out the dark reds and greens already; twice would make them pale.
    <div className={place === 'docked' ? undefined : workDark.scope} data-kr-theme-scope="krhomebase">
      <aside
        aria-label={panelTitle(current.target)}
        className={`${LAYOUT_STYLES.panel} ${LAYOUT_STYLES[place]} ${STYLES.panel} ${STYLES[place]} ${workDark.dark} ${communicationColors.panelColors}`}
        data-kr-id="RecordPanel"
        data-kr-place={place}
        ref={panelRef}
        style={place === 'overlay' ? { top } : undefined}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || event.defaultPrevented) return
          event.preventDefault()
          onClose()
        }}
      >
        {/* Header: Back, what is open, Pop out or Put back, Close */}
        <header className={`${LAYOUT_STYLES.header} ${STYLES.header}`} data-kr-element="record-panel-header">
          {entries.length > 1 ? (
            <button className={STYLES.button} data-kr-action="record-panel-back" title="Back to the ID opened before" type="button" onClick={onBack}>
              Back
            </button>
          ) : null}
          <h2 className={`${LAYOUT_STYLES.title} ${STYLES.title}`}>{panelTitle(current.target)}</h2>
          {(current.target.kind === 'task' && current.target.code !== NEW_TASK_CODE) || current.target.kind === 'workstream' || current.target.kind === 'lead' ? <KRCopyButton label={`ID ${current.target.code}`} value={current.target.code} /> : null}
          <button className={STYLES.button} data-kr-action="record-panel-move" title={place === 'window' ? 'Put it back in the main window' : 'Open it in its own browser window'} type="button" onClick={onMove}>
            {place === 'window' ? 'Put back' : 'Pop out'}
          </button>
          <button aria-label="Close" className={`${LAYOUT_STYLES.close} ${STYLES.close}`} data-kr-action="record-panel-close" title="Close (Escape)" type="button" onClick={onClose}>
            <KRHomebaseIcon className={LAYOUT_STYLES.closeIcon} name="close" />
          </button>
        </header>

        {/* Every open ID stays drawn; only the top one shows, so Back finds it as it was left */}
        <div className={LAYOUT_STYLES.body} data-kr-id={PANEL_BODY_MARKERS[current.target.kind]}>
          {notice ? (
            <p className={`${LAYOUT_STYLES.notice} ${STYLES.notice}`} role="status">
              {notice}
            </p>
          ) : null}
          {entries.map((entry) => (
            <div data-kr-element="record-panel-record" hidden={entry.key !== current.key} key={entry.key}>
              <CodeRecordView target={entry.target} viewer={viewer} onDirtyChange={(dirty) => onDirtyChange(entry.key, dirty)} onGone={onGone} onResolved={(target) => onResolved(entry.key, target)} />
            </div>
          ))}
        </div>
      </aside>

      {createPortal(
        <div data-kr-theme-scope="krhomebase">
          <U6ConfirmationDialog
            cancelLabel="Stay"
            confirmLabel="Leave"
            description="Your changes have not been saved. Leaving throws them away."
            open={asking}
            title="Leave without saving?"
            onCancel={() => onAnswer(false)}
            onConfirm={() => onAnswer(true)}
          />
        </div>,
        dialogHost,
      )}
    </div>
  )
}
