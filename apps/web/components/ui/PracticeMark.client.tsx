'use client'
// file: apps/web/components/ui/PracticeMark.client.tsx
/**
 * The marks of a practice account (plan `docs/19_Practice_Accounts_Plan.md`, 4.3 and 7.1; web patch 698). The
 * requester, Dec 9, 2026: "it has to be pretty prominent", "Make sure there's a bright color on the UI for the Billing
 * tabs, User UI's and workstream entries", "Do Candy Cane Stripes of Holiday Green and Candy-cane red".
 *
 *   PracticePill   the small "PRACTICE" pill beside a client number or name (contact card, Billing header,
 *                  WorkStream entries, the Employee card).
 *   PracticeBand   the striped band across a screen of a practice account: what it is and what it does not do
 *                  (the Billing band, the send dialogs' notice, the WorkStream tab's filter notice).
 *   PRACTICE_STRIPES  the stripes alone, for a tab or a row edge that must look like one.
 *
 * The colors are firm theme tokens (`--kr-theme-practice-green`, `-red`, `-text`), never a person's own, so a practice
 * account looks the same for everyone. The words sit on a solid label so they stay readable over the stripes.
 */

import type { ReactNode } from 'react'

/** The candy-cane stripes (45 degrees, 8px bands). Exported for tabs and row edges. */
export const PRACTICE_STRIPES =
  'bg-[repeating-linear-gradient(135deg,var(--kr-theme-practice-green,#15803d)_0px,var(--kr-theme-practice-green,#15803d)_8px,var(--kr-theme-practice-red,#c8102e)_8px,var(--kr-theme-practice-red,#c8102e)_16px)]'

const STYLES = {
  pill: `px-1.5 py-px rounded-[3px] border border-[var(--kr-theme-practice-red,#c8102e)] ${PRACTICE_STRIPES} text-[10px] font-bold tracking-wide text-[var(--kr-theme-practice-text,#ffffff)] uppercase [text-shadow:0_0_2px_#000,0_0_2px_#000]`,
  band: `p-1 rounded-[3px] ${PRACTICE_STRIPES}`,
  bandLabel: 'px-2 py-1 rounded-[2px] bg-[var(--kr-theme-practice-red,#c8102e)] text-[length:var(--kr-theme-font-size-small,12px)] font-semibold text-[var(--kr-theme-practice-text,#ffffff)]',
  bandTitle: 'font-bold uppercase tracking-wide',
}

const LAYOUT_STYLES = {
  pill: 'inline-flex items-center shrink-0',
  band: 'flex',
  bandLabel: 'gap-x-2 gap-y-0.5 flex flex-wrap items-baseline w-full',
}

// Utility comment (AGENTS_05):
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className

/** The small striped "PRACTICE" pill. */
export function PracticePill({ title = 'Practice account: email goes only to staff and money only to the Stripe sandbox.' }: { title?: string }) {
  return (
    <span className={`${LAYOUT_STYLES.pill} ${STYLES.pill}`} title={title} data-kr-element="practice-pill">
      Practice
    </span>
  )
}

/** The striped band with its words: a title ("Practice account") and what it means here. */
export function PracticeBand({ children, element = 'practice-band' }: { children: ReactNode; element?: string }) {
  return (
    <div className={`${LAYOUT_STYLES.band} ${STYLES.band}`} role="note" data-kr-element={element}>
      <div className={`${LAYOUT_STYLES.bandLabel} ${STYLES.bandLabel}`}>
        <span className={STYLES.bandTitle}>Practice account</span>
        <span>{children}</span>
      </div>
    </div>
  )
}
