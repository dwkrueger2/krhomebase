'use client'

/**
 * NoteFold.client.tsx
 *
 * A long WorkStream note folded to its first five lines (web patch 694; the requester, Dec 9, 2026: "Make long Workstream
 * Notes to be truncated by design at 5 lines but expand as necessary. Give indicators like a drop down arrow and a "...."
 * to indicate there is more to show.").
 *
 * - **Folded by design.** The note shows at most `NOTE_FOLD_LINES` lines of its own text (`max-h-[5lh]`, the line height
 *   of the note itself, so it works in the dark feed and on the light card alike).
 * - **Only when there is more.** The fold measures itself (`scrollHeight` against what shows) when drawn and whenever its
 *   width or content changes (`ResizeObserver`); a short note shows no indicator at all.
 * - **The indicators.** Folded, a fade over the last line and a row with "...." and the `chevron` pointing down, labeled
 *   "Show more"; open, the chevron turns up and the row says "Show less". The row is a button, so pressing it never
 *   selects or opens the entry underneath (`isOwnPress` in `CommunicationThread` treats buttons as their own).
 * - Used for every drawn note that is not the entry's own full view: the feed's note bubble and the client tab's selected
 *   entry card (`NoteBody` with `fold`). The full view (an entry opened, or edited) shows the whole note.
 */

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'

/** How many lines a folded note shows. */
export const NOTE_FOLD_LINES = 5

const LAYOUT_STYLES = {
  root: 'min-w-0',
  body: 'relative min-w-0',
  folded: 'max-h-[5lh] overflow-hidden',
  fade: 'pointer-events-none absolute inset-x-0 bottom-0 h-[1lh]',
  toggle: 'mt-[1px] gap-[4px] px-[2px] inline-flex items-center',
  icon: 'size-[12px]',
} as const

const STYLES = {
  fade: 'bg-linear-to-b from-transparent to-(--kr-note-fold-fade,transparent)',
  toggle: 'rounded-[2px] border-0 bg-transparent text-[11px] font-semibold leading-[1.2] text-(color:--kr-note-fold-text,currentColor) opacity-80 hover:opacity-100 hover:underline focus-visible:outline focus-visible:outline-1',
  dots: 'font-bold tracking-[1px]',
  open: 'rotate-180',
} as const

/**
 * Folds its children to five lines with a "...." and a chevron to open them.
 *
 * @param fadeColor - The surface color under the note, for the fade over the last line (a CSS color or variable).
 * @param textColor - The indicator's text color; inherits the note's when left out.
 * @param className - The note's text size and line height, so five lines (`5lh`) are the note's own lines.
 */
export function NoteFold({ children, className = '', fadeColor, textColor }: { children: ReactNode; className?: string; fadeColor?: string; textColor?: string }) {
  const bodyRef = useRef<HTMLDivElement | null>(null)
  const [open, setOpen] = useState(false)
  const [overflows, setOverflows] = useState(false)

  // Measure while folded: more text than five lines shows the indicators.
  useLayoutEffect(() => {
    const body = bodyRef.current
    if (!body || open) return
    const measure = () => setOverflows(body.scrollHeight > body.clientHeight + 1)
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(body)
    const mutations = typeof MutationObserver === 'undefined' ? null : new MutationObserver(measure)
    mutations?.observe(body, { childList: true, subtree: true, characterData: true })
    return () => {
      observer?.disconnect()
      mutations?.disconnect()
    }
  }, [open])

  const colors = { ...(fadeColor ? { '--kr-note-fold-fade': fadeColor } : {}), ...(textColor ? { '--kr-note-fold-text': textColor } : {}) } as CSSProperties
  return (
    <div className={`${LAYOUT_STYLES.root} ${className}`} data-kr-element="note-fold" style={colors}>
      <div className={`${LAYOUT_STYLES.body} ${open ? '' : LAYOUT_STYLES.folded}`} ref={bodyRef}>
        {children}
        {!open && overflows ? <span aria-hidden className={`${LAYOUT_STYLES.fade} ${STYLES.fade}`} /> : null}
      </div>
      {overflows || open ? (
        <button
          aria-expanded={open}
          className={`${LAYOUT_STYLES.toggle} ${STYLES.toggle}`}
          data-kr-action="note-fold-toggle"
          title={open ? 'Fold the note back to five lines' : 'Show the whole note'}
          type="button"
          onClick={(event) => { event.stopPropagation(); setOpen(!open) }}
          onDoubleClick={(event) => event.stopPropagation()}
        >
          {open ? null : <span className={STYLES.dots}>....</span>}
          <KRHomebaseIcon className={`${LAYOUT_STYLES.icon} ${open ? STYLES.open : ''}`} name="chevron" />
          {open ? 'Show less' : 'Show more'}
        </button>
      ) : null}
    </div>
  )
}
