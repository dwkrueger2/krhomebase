'use client'
// file: apps/web/features/timers/components/ClientMatterDialog.client.tsx
/**
 * A small dialog that chooses a client and, unless `clientOnly`, a matter, with the same fuzzy search the task dialog
 * uses (`TaskClientPicker`). Three uses (FB-0018, web patch 613): starting a timer (with the two run choices), giving a
 * timer its client before a time entry, and choosing the client of a new matter.
 *
 * Nothing is saved here: the answer goes to the parent. Escape, Cancel and a press on the backdrop close it; a choice
 * not yet confirmed is asked about first ("Leave without saving?").
 */

import type { Matter } from '@krhomebase/contracts'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { fetchClientMatters } from '@/features/matters/api.client'
import TaskClientPicker, { type TaskClientValue } from '@/features/tasks/components/TaskClientPicker.client'
import type { TimerChoice, TimerMode } from '../timers'

export interface ClientMatterDialogProps {
  title: string
  confirmLabel: string
  /** Shows the two run choices (starting a timer). */
  chooseMode?: boolean
  clientOnly?: boolean
  /** The client must be chosen (a time entry and a matter need one; a timer does not). */
  clientRequired?: boolean
  /** True: the matter must be chosen too (a time entry). The client's General Matter is used when none is picked. */
  useGeneralMatter?: boolean
  onCancel: () => void
  onConfirm: (choice: TimerChoice) => void | Promise<void>
}

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  backdrop: 'bg-(--kr-theme-brand-secondary)/40',
  dialog: 'rounded-[4px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] leading-[1.3] text-(color:--kr-theme-text) shadow-[0_18px_50px_rgba(16,42,58,0.22)]',
  header: 'border-b border-(--kr-theme-line) bg-(--kr-theme-muted-surface)',
  title: 'text-[13px] font-bold',
  radio: 'cursor-pointer text-[12px] text-(color:--kr-theme-text)',
  error: 'text-[12px] font-[600] text-(color:--kr-theme-danger)',
  button: 'px-[8px] py-[2px] min-h-[24px] cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] font-semibold text-(color:--kr-theme-text) hover:border-(--kr-theme-brand-primary)',
  primary:
    'px-[10px] py-[2px] min-h-[24px] cursor-pointer rounded-[2px] border border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) text-[12px] font-extrabold text-(color:--kr-theme-text-inverse) disabled:cursor-not-allowed disabled:opacity-[0.56]',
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
  backdrop: 'p-[10px] pt-[12vh] fixed inset-0 z-[1000] flex items-start justify-center',
  dialog: 'w-full max-w-[460px]',
  header: 'px-[8px] py-[4px]',
  title: 'm-0',
  body: 'p-[8px] gap-[6px] grid',
  radios: 'm-0 p-0 gap-[2px] grid border-0',
  radio: 'gap-[4px] flex items-center',
  error: 'm-0',
  footer: 'gap-[6px] flex justify-end',
} as const

const MODE_LABELS: Record<TimerMode, string> = {
  'stop-others': 'Stop other timers when running',
  together: 'Run contemporaneously with other timers',
}

const EMPTY: TaskClientValue = { clientId: null, clientLabel: '', matterId: null }

/** The matter to use: the one chosen, else (when asked) the client's General Matter (`.0`), else none. */
export function chosenMatter(matters: readonly Pick<Matter, 'id' | 'matterNumber'>[], matterId: string | null, useGeneral: boolean): { id: string; matterNumber: string } | null {
  return matters.find((matter) => matter.id === matterId) ?? (useGeneral ? (matters.find((matter) => matter.matterNumber.endsWith('.0')) ?? matters[0] ?? null) : null)
}

/** The dialog. */
export default function ClientMatterDialog({ chooseMode = false, clientOnly = false, clientRequired = false, confirmLabel, onCancel, onConfirm, title, useGeneralMatter = false }: ClientMatterDialogProps) {
  const [value, setValue] = useState<TaskClientValue>(EMPTY)
  const [mode, setMode] = useState<TimerMode>('stop-others')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [asking, setAsking] = useState(false)
  const formRef = useRef<HTMLElement>(null)
  const dirty = value.clientId !== null || mode !== 'stop-others'
  useReportUnsavedChanges('client-matter-dialog', dirty)

  function close(): void {
    if (busy) return
    if (dirty) setAsking(true)
    else onCancel()
  }

  // Focus the first field when it opens.
  useEffect(() => {
    formRef.current?.querySelector('input')?.focus()
  }, [])

  // Escape closes (the client list uses its own Escape first).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !asking) close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  async function confirm(): Promise<void> {
    setBusy(true)
    setError('')
    try {
      let matter: { id: string; matterNumber: string } | null = null
      if (value.clientId && !clientOnly && (value.matterId || useGeneralMatter)) {
        matter = chosenMatter((await fetchClientMatters(value.clientId)).matters, value.matterId, useGeneralMatter)
      }
      await onConfirm({ clientId: value.clientId, matterId: matter?.id ?? null, matterNumber: matter?.matterNumber ?? null, mode })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'That did not work. Try again.')
      setBusy(false)
    }
  }

  if (typeof document === 'undefined') return null
  return createPortal(
    <div className={`${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`} data-kr-theme-scope="krhomebase" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <section aria-label={title} aria-modal="true" className={`${LAYOUT_STYLES.dialog} ${STYLES.dialog}`} data-kr-id="client-matter-dialog" ref={formRef} role="dialog">
        <header className={`${LAYOUT_STYLES.header} ${STYLES.header}`}>
          <h2 className={`${LAYOUT_STYLES.title} ${STYLES.title}`}>{title}</h2>
        </header>
        <div className={LAYOUT_STYLES.body}>
          {/* Client, and matter unless the client alone is asked for */}
          <TaskClientPicker clientOnly={clientOnly} disabled={busy} onChange={setValue} placeholder={clientRequired ? 'Search clients' : 'Search clients (optional)'} value={value} />
          {chooseMode ? (
            // The two run choices
            <fieldset aria-label="Other timers" className={LAYOUT_STYLES.radios} data-kr-element="timer-mode-row">
              {(Object.keys(MODE_LABELS) as TimerMode[]).map((choice) => (
                <label className={`${LAYOUT_STYLES.radio} ${STYLES.radio}`} key={choice}>
                  <input checked={mode === choice} disabled={busy} name="timer-mode" onChange={() => setMode(choice)} type="radio" />
                  {MODE_LABELS[choice]}
                </label>
              ))}
            </fieldset>
          ) : null}
          {error ? <p className={`${LAYOUT_STYLES.error} ${STYLES.error}`} role="alert">{error}</p> : null}
          <div className={LAYOUT_STYLES.footer}>
            <button className={STYLES.button} disabled={busy} onClick={close} type="button">
              Cancel
            </button>
            <button className={STYLES.primary} data-kr-action="client-matter-confirm" disabled={busy || (clientRequired && !value.clientId)} onClick={() => void confirm()} type="button">
              {busy ? 'Working...' : confirmLabel}
            </button>
          </div>
        </div>
      </section>
      <U6ConfirmationDialog
        cancelLabel="Stay"
        confirmLabel="Leave"
        description="Your choice has not been used yet. Leave throws it away."
        onCancel={() => setAsking(false)}
        onConfirm={onCancel}
        open={asking}
        title="Leave without saving?"
      />
    </div>,
    document.body,
  )
}
