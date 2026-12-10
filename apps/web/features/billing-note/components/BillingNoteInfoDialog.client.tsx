'use client'
// file: apps/web/features/billing-note/components/BillingNoteInfoDialog.client.tsx
/**
 * "How the billing note works" (web patch 612; the requester, Dec 2, 2026: an info button that describes it and where its
 * settings are). Opened by the "i" in Entry Context's Billing note header. Read only. **Open Preferences** goes to User
 * Settings → Preferences (the shell asks first when a screen holds unsaved work).
 *
 * Web patch 697 (docs/21 stage B): the words follow the new flow. Create Billing Entry opens the billing dialog with the
 * note (no AI), and Tidy there asks the AI.
 *
 * Drawn into the page body, so Entry Context's sticky panel cannot hold it under the Workstream filters. Escape, Close
 * and a press on the backdrop close it.
 */

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useShellNavigation } from '@/components/shell/shellNavigation'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  backdrop: 'bg-(--kr-theme-brand-secondary)/40',
  dialog: 'rounded-[4px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] leading-[1.3] text-(color:--kr-theme-text) shadow-[0_18px_50px_rgba(16,42,58,0.22)]',
  header: 'border-b border-(--kr-theme-line) bg-(--kr-theme-muted-surface)',
  title: 'text-[13px] font-bold',
  heading: 'text-[11px] font-bold uppercase tracking-[0.08em] text-(color:--kr-theme-text-muted)',
  button: 'px-[8px] py-[2px] min-h-[24px] cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] font-semibold text-(color:--kr-theme-text) hover:border-(--kr-theme-brand-primary)',
  path: 'font-semibold',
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
  backdrop: 'p-[10px] fixed inset-0 z-[1250] flex items-center justify-center',
  dialog: 'w-full max-w-[520px] max-h-[calc(100vh-20px)] flex flex-col overflow-hidden',
  header: 'px-[8px] py-[4px] gap-[6px] flex shrink-0 items-center justify-between',
  title: 'm-0',
  body: 'p-[8px] gap-[4px] grid overflow-y-auto',
  heading: 'm-0',
  list: 'm-0 pl-[18px] gap-[2px] grid list-disc',
  steps: 'm-0 pl-[18px] gap-[2px] grid list-decimal',
} as const

/** The dialog. */
export default function BillingNoteInfoDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { openSection } = useShellNavigation()
  const closeRef = useRef<HTMLButtonElement>(null)

  // Focus Close when it opens.
  useEffect(() => {
    if (open) closeRef.current?.focus()
  }, [open])

  // Escape closes.
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, open])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div className={`${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`} data-kr-theme-scope="krhomebase" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section aria-label="How a billing entry is made from a note" aria-modal="true" className={`${LAYOUT_STYLES.dialog} ${STYLES.dialog}`} data-kr-id="billing-note-info-dialog" role="dialog">
        <header className={`${LAYOUT_STYLES.header} ${STYLES.header}`}>
          <h2 className={`${LAYOUT_STYLES.title} ${STYLES.title}`}>How a billing entry is made from a note</h2>
          <button className={STYLES.button} onClick={onClose} ref={closeRef} type="button">
            Close
          </button>
        </header>
        <div className={LAYOUT_STYLES.body}>
          {/* The steps */}
          <h3 className={`${LAYOUT_STYLES.heading} ${STYLES.heading}`}>What it does</h3>
          <ol className={LAYOUT_STYLES.steps}>
            <li>Write your note and choose the client, or select a saved entry.</li>
            <li>Press Create Billing Entry. A note not yet sent is saved first (&quot;WS Note Saved&quot;).</li>
            <li>The billing entry dialog opens with the note&apos;s words as the Billing description, linked to the note&apos;s WSID.</li>
            <li>Change the wording, dictate, or press Tidy (the wand) to have the AI model write it. Fields Tidy changed are marked orange with blue text.</li>
            <li>Nothing is billed until you press Save Changes. The note then shows a WIP button that opens the entry.</li>
          </ol>
          {/* What leaves KR Homebase */}
          <h3 className={`${LAYOUT_STYLES.heading} ${STYLES.heading}`}>What Tidy sends to the AI model</h3>
          <ul className={LAYOUT_STYLES.list}>
            <li>Always: the billing description, its date and types, the client and matter, and the firm&apos;s instructions.</li>
            <li>Past billing (if checked): the client&apos;s latest time entries, so a similar entry can be pointed out.</li>
            <li>Notes (if chosen): the client&apos;s earlier WorkStream notes for that many months.</li>
            <li>Nothing is sent until you press Tidy. Create Billing Entry sends nothing to the AI model.</li>
          </ul>
          {/* Where the settings are */}
          <h3 className={`${LAYOUT_STYLES.heading} ${STYLES.heading}`}>Where to change it</h3>
          <ul className={LAYOUT_STYLES.list}>
            <li>
              Your AI model: <span className={STYLES.path}>User Settings → Preferences → AI model</span>.{' '}
              <button
                className={STYLES.button}
                data-kr-action="billing-note-open-preferences"
                onClick={() => {
                  onClose()
                  openSection('user-settings', 'user-settings')
                }}
                type="button"
              >
                Open Preferences
              </button>
            </li>
            <li>
              The firm&apos;s instructions: <span className={STYLES.path}>Firm Settings → Billing Rates → AI billing note</span> (super admins change them).
            </li>
            <li>
              The firm&apos;s models and default: <span className={STYLES.path}>Firm Settings → GPT Model Gateway</span> (super admins).
            </li>
          </ul>
        </div>
      </section>
    </div>,
    document.body,
  )
}
