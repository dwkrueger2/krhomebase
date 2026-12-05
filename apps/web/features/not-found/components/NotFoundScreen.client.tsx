'use client'

// file: apps/web/features/not-found/components/NotFoundScreen.client.tsx
/**
 * NotFoundScreen — the page KR Homebase shows for an address it does not have (HTTP 404).
 *
 * The requester's choices (Dec 5, 2026, shaped with Impeccable): the page stands on its own, outside the
 * application frame, so it works for a person who is signed in and for one who is not. It is a light page with
 * the navy title band of the frame and one card on Shell Mist. The card names the problem ("Page not found",
 * 404), shows the address that was asked for, and offers two actions only: Open KR Homebase (the main page,
 * which sends a signed-out person to the sign-in page) and Go back.
 *
 * The address is read in the browser (`window.location`), because the not-found route is not told the path on
 * the server. Until the page is hydrated the row shows "..." so the card keeps its size.
 */

import { useSyncExternalStore } from 'react'
import KRHomebaseLogo from '@/components/ui/KRHomebaseLogo'

/** Margins, container padding, gaps, grid and flex. */
const LAYOUT_STYLES = {
  page: 'flex min-h-dvh flex-col',
  band: 'px-[10px] py-[6px] gap-x-[6px] flex items-center',
  main: 'px-[10px] py-[24px] flex flex-1 items-start justify-center md:pt-[12vh]',
  card: 'w-full max-w-[460px]',
  cardHeader: 'px-[10px] py-[6px] gap-x-[6px] flex items-baseline justify-between',
  cardBody: 'px-[10px] py-[8px] gap-y-[6px] flex flex-col',
  row: 'gap-x-[6px] grid grid-cols-[64px_minmax(0,1fr)] items-baseline',
  actions: 'px-[10px] py-[8px] gap-x-[6px] flex flex-wrap items-center',
} as const

/** Color, border, type, shadow and state. */
const STYLES = {
  // The theme scope gives the page the --kr-theme-* tokens; the page paints its own Shell Mist and Raleway.
  page: 'bg-(--kr-theme-shell-surface) font-(family-name:--kr-theme-font-body) text-[length:var(--kr-theme-font-size-base)] text-(color:--kr-theme-text)',
  band: 'bg-(--kr-theme-brand-secondary) text-(color:--kr-theme-text-inverse)',
  bandTitle: 'text-[length:var(--kr-theme-font-size-bigger)] font-extrabold tracking-[0.01em]',
  card: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) shadow-[0_1px_2px_rgba(0,30,58,0.06)]',
  cardHeader: 'border-b border-(--kr-theme-line) bg-(--kr-theme-muted-surface)',
  title: 'text-[length:var(--kr-theme-font-size-bigger)] font-bold leading-tight',
  code: 'text-[length:var(--kr-theme-font-size-small)] font-bold text-(color:--kr-theme-text-muted) tabular-nums',
  label: 'text-[length:var(--kr-theme-font-size-small)] font-bold uppercase tracking-[0.045em] text-(color:--kr-theme-text-muted)',
  address: 'font-semibold leading-snug break-all',
  note: 'leading-snug text-(color:--kr-theme-text-muted)',
  actions: 'border-t border-(--kr-theme-line)',
  // Buttons follow DESIGN.md Buttons: 24px to 28px tall, a 100ms hover with the pointer hand, nothing moves.
  button: 'px-[10px] py-[4px] min-h-[26px] inline-flex items-center rounded-[3px] border text-[length:var(--kr-theme-font-size-base)] font-bold no-underline cursor-pointer transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--kr-theme-brand-primary-active)',
  primary: 'border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) text-(color:--kr-theme-text-inverse) hover:border-(--kr-theme-button-primary-hover-background) hover:bg-(--kr-theme-button-primary-hover-background)',
  quiet: 'border-(--kr-theme-line) bg-transparent text-(color:--kr-theme-text) hover:border-(--kr-theme-button-primary-background) hover:bg-(--kr-theme-muted-surface)',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

/** The address never changes while this page is shown, so there is nothing to subscribe to. */
function subscribeToNothing(): () => void {
  return () => {}
}

/** The path and query the browser asked for, as the person would type it. */
function browserAddress(): string {
  return `${window.location.pathname}${window.location.search}`
}

/** On the server the address is not known yet. */
function serverAddress(): string | null {
  return null
}

/**
 * Goes back one page when this tab has somewhere to go back to; a tab opened on the bad address goes to the
 * main page instead, so the button never does nothing.
 */
function goBack(): void {
  if (window.history.length > 1) {
    window.history.back()
    return
  }
  window.location.assign('/')
}

/**
 * Renders the standalone not-found page: the navy title band and one card with the address and two actions.
 *
 * @returns The page, inside its own theme scope.
 */
export default function NotFoundScreen() {
  const address = useSyncExternalStore(subscribeToNothing, browserAddress, serverAddress)

  return (
    <div className={`${LAYOUT_STYLES.page} ${STYLES.page}`} data-kr-id="NotFoundScreen" data-kr-theme-scope="krhomebase">
      {/* Title band: the frame's navy band with the mark and the product name */}
      <header className={`${LAYOUT_STYLES.band} ${STYLES.band}`} data-kr-element="not-found-title-band">
        <KRHomebaseLogo size={26} variant="dark" />
        <span className={STYLES.bandTitle}>KR Homebase</span>
      </header>

      {/* The card: what happened, the address, and the two ways out */}
      <main className={LAYOUT_STYLES.main}>
        <section aria-labelledby="not-found-title" className={`${LAYOUT_STYLES.card} ${STYLES.card}`} data-kr-element="not-found-card">
          <div className={`${LAYOUT_STYLES.cardHeader} ${STYLES.cardHeader}`}>
            <h1 className={STYLES.title} id="not-found-title">
              Page not found
            </h1>
            <span className={STYLES.code}>404</span>
          </div>

          <div className={LAYOUT_STYLES.cardBody}>
            <div className={LAYOUT_STYLES.row} data-kr-element="not-found-address-row">
              <span className={STYLES.label}>Address</span>
              <span className={STYLES.address}>{address ?? '...'}</span>
            </div>
            <p className={STYLES.note}>KR Homebase has no page at this address. It may be mistyped, or the page has moved.</p>
          </div>

          {/* Actions: the main page first; Go back returns to the page before */}
          <div className={`${LAYOUT_STYLES.actions} ${STYLES.actions}`} data-kr-element="not-found-actions">
            <a className={`${STYLES.button} ${STYLES.primary}`} data-kr-element="not-found-open-home" href="/">
              Open KR Homebase
            </a>
            <button className={`${STYLES.button} ${STYLES.quiet}`} data-kr-element="not-found-go-back" onClick={goBack} type="button">
              Go back
            </button>
          </div>
        </section>
      </main>
    </div>
  )
}
