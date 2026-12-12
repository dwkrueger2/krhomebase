'use client'
// file: apps/test/route/TestIndex.client.tsx
/**
 * Development only (web patch 660; the requester, Dec 5, 2026: "Put the collection of DTP's on the /test route"). The
 * page at `/test` under `pnpm dev`: what `apps/test` holds now, and the screens that can be drawn on their own. A
 * production build answers `/test` with the 404 page and holds none of this (`apps/web/app/test/page.tsx`).
 *
 * Changed Dec 6, 2026 (web patch 661, the requester): the date and time pickers have their own page,
 * `/test/components/date-time-pickers` (the new family and the pickers in use today); this page links to it in a card
 * instead of drawing the old gallery. The tab shows the orange T (`useTestFavicon`), as on every `/test` page.
 *
 * Changed Dec 8, 2026 (the requester): a card for the User Settings mockup, `/test/user-settings` (the Preferences
 * section nav, Task defaults and Time Card on the Employee File contact card), and one for `/test/note-chips` (the
 * probable chip as a flag, and the wand's hover with the model).
 *
 * Changed Dec 11, 2026 (the requester, web patch 703): a card for `/test/ai-entry-links`, the mockup of where an AI
 * WorkStream entry's links show (plan `docs/25_AI_Entry_Chips_And_Links_Plan.md`).
 */

import { useTestFavicon } from '@test/route/useTestFavicon.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  page: 'min-h-screen bg-(--kr-theme-shell-surface) font-(family-name:--kr-theme-font-body) text-(color:--kr-theme-text)',
  band: 'bg-(--kr-theme-brand-secondary) text-(color:--kr-theme-text-inverse)',
  title: 'm-0 text-[16px] font-[850]',
  note: 'm-0 text-[11px] text-(color:--kr-theme-text-inverse) opacity-80',
  card: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  heading: 'm-0 text-[11px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted)',
  item: 'text-[12px] leading-[1.4]',
  code: 'font-mono text-[11px]',
  linkCard: 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) no-underline text-(color:--kr-theme-text) transition-colors duration-100 hover:border-(--kr-theme-brand-primary-active) hover:bg-(--kr-theme-muted-surface)',
  linkTitle: 'm-0 text-[13px] font-[850] text-(color:--kr-theme-brand-primary-active)',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  band: 'px-[12px] py-[8px] gap-[2px] grid',
  main: 'p-[10px] gap-[10px] grid max-w-[1280px]',
  card: 'p-[8px] gap-[4px] grid',
  list: 'm-0 pl-[16px] gap-[2px] grid',
  links: 'gap-[8px] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
} as const

/** See the file comment. */
export default function TestIndex() {
  useTestFavicon()
  return (
    <div className={STYLES.page} data-kr-id="TestIndex" data-kr-theme-scope="krhomebase">
      <header className={`${LAYOUT_STYLES.band} ${STYLES.band}`}>
        <h1 className={STYLES.title}>apps/test: screens being designed</h1>
        <p className={STYLES.note}>Development only (pnpm dev). Not built, not deployed. Nothing on this page saves.</p>
      </header>
      <main className={LAYOUT_STYLES.main}>
        <section aria-label="What apps/test holds" className={`${LAYOUT_STYLES.card} ${STYLES.card}`}>
          <h2 className={STYLES.heading}>In apps/test now</h2>
          <ul className={LAYOUT_STYLES.list}>
            <li className={STYLES.item}>
              <strong>Date and time pickers</strong> (<span className={STYLES.code}>components/date-time-pickers</span>): the card below. The plan is <span className={STYLES.code}>docs/16_Date_Time_Picker_Plan.md</span>.
            </li>
            <li className={STYLES.item}>
              <strong>User Settings mockup</strong> (<span className={STYLES.code}>user-settings</span>): the Preferences section nav and Time Card on the Employee File card, sample data only.
            </li>
            <li className={STYLES.item}>
              <strong>Note chips mockup</strong> (<span className={STYLES.code}>note-chips</span>): the probable chip drawn as the tour flag with its tails on the left, beside today&apos;s, and the wand&apos;s hover with the model.
            </li>
            <li className={STYLES.item}>
              <strong>AI entry links mockup</strong> (<span className={STYLES.code}>ai-entry-links</span>): where the links of an AI WorkStream entry show: the link count in the header and the links wired under the note (plan <span className={STYLES.code}>docs/25_AI_Entry_Chips_And_Links_Plan.md</span>).
            </li>
            <li className={STYLES.item}>
              <strong>Field width check</strong> (<span className={STYLES.code}>checks/fieldWidthCheck.client.ts</span>): flags a box far wider than what it holds. Not used by any screen now: the contact editor it checked moved into apps/web (web patch 665).
            </li>
          </ul>
        </section>
        {/* Pages that draw components on their own */}
        <nav aria-label="Component pages" className={LAYOUT_STYLES.links}>
          <a className={`${LAYOUT_STYLES.card} ${STYLES.linkCard}`} data-kr-element="test-link-date-time-pickers" href="/test/components/date-time-pickers">
            <h2 className={STYLES.linkTitle}>Date and time pickers →</h2>
            <span className={STYLES.item}>The new family (KRDatePicker, KRDateTimePicker, KRTaskDuePicker; web patch 661) with its keys, and the pickers in use today for comparison.</span>
            <span className={STYLES.code}>/test/components/date-time-pickers</span>
          </a>
          <a className={`${LAYOUT_STYLES.card} ${STYLES.linkCard}`} data-kr-element="test-link-user-settings" href="/test/user-settings">
            <h2 className={STYLES.linkTitle}>User Settings with a section nav →</h2>
            <span className={STYLES.item}>Mockup: a left nav for Preferences (with the new Task defaults), and Time Card moved onto the Employee File contact card. Nothing saves.</span>
            <span className={STYLES.code}>/test/user-settings</span>
          </a>
          <a className={`${LAYOUT_STYLES.card} ${STYLES.linkCard}`} data-kr-element="test-link-note-chips" href="/test/note-chips">
            <h2 className={STYLES.linkTitle}>Probable chip as a flag, and the wand&apos;s hover →</h2>
            <span className={STYLES.item}>Today&apos;s yellow chip beside the proposed flag chip (tails on the left, yellow outline), dark and light; the wand&apos;s tip naming the model. Nothing saves.</span>
            <span className={STYLES.code}>/test/note-chips</span>
          </a>
          <a className={`${LAYOUT_STYLES.card} ${STYLES.linkCard}`} data-kr-element="test-link-ai-entry-links" href="/test/ai-entry-links">
            <h2 className={STYLES.linkTitle}>Links in an AI WorkStream entry →</h2>
            <span className={STYLES.item}>An AI entry's link count and its links wired under the note, folded and open (the real components, sample data); which addresses the check takes and refuses; and what the AI says in the chat. Nothing saves.</span>
            <span className={STYLES.code}>/test/ai-entry-links</span>
          </a>
        </nav>
      </main>
    </div>
  )
}
