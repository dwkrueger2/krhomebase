'use client'
// file: apps/test/components/date-time-pickers/DateTimePickersPage.client.tsx
/**
 * Development only (web patch 661; the requester, Dec 6, 2026). The page at `/test/components/date-time-pickers` under
 * `pnpm dev`: the date and time picker family (`DateTimePickerGallery`, from `apps/web/components/ui/date-time` since
 * plan stage D4; the old pickers drawn under it for comparison are gone, replaced on the screens). A Light and Dark
 * switch shows the pickers in either theme (the `page` tone follows it; the WorkStream `work` tone is always dark); it
 * is set on the page's `<html>` as well, as the frame does, so the pop-ups drawn into the body follow it. The tab shows
 * the orange T (`useTestFavicon`). A production build answers the address with the 404 page and holds none of this
 * (`apps/web/app/test/components/date-time-pickers/page.tsx`).
 */

import { useEffect, useState } from 'react'
import { useTestFavicon } from '@test/route/useTestFavicon.client'
import DateTimePickerGallery from './DateTimePickerGallery.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  page: 'min-h-screen bg-(--kr-theme-shell-surface) font-(family-name:--kr-theme-font-body) text-(color:--kr-theme-text)',
  band: 'bg-(--kr-theme-brand-secondary) text-(color:--kr-theme-text-inverse)',
  title: 'm-0 text-[16px] font-[850]',
  note: 'm-0 text-[11px] text-(color:--kr-theme-text-inverse) opacity-80',
  link: 'text-(color:--kr-theme-text-inverse) underline',
  switchButton: 'cursor-pointer rounded-[2px] border border-(--kr-theme-text-inverse) bg-transparent text-[11px] font-[700] text-(color:--kr-theme-text-inverse) transition-colors duration-100 enabled:hover:bg-(--kr-theme-text-inverse) enabled:hover:text-(color:--kr-theme-brand-secondary)',
  switchOn: 'cursor-default rounded-[2px] border border-(--kr-theme-text-inverse) bg-(--kr-theme-text-inverse) text-[11px] font-[800] text-(color:--kr-theme-brand-secondary)',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  band: 'px-[12px] py-[8px] gap-[8px] flex flex-wrap items-center justify-between',
  bandText: 'gap-[2px] grid',
  switch: 'gap-[3px] flex items-center',
  switchButton: 'px-[7px] h-[24px]',
  main: 'p-[10px] gap-[10px] grid max-w-[1280px]',
} as const

/** See the file comment. */
export default function DateTimePickersPage() {
  useTestFavicon()
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  // The theme on `<html>` too (as the frame sets it), so the pickers' pop-ups drawn into the body follow the switch;
  // put back as it was when the page closes.
  useEffect(() => {
    const root = document.documentElement
    const before = root.getAttribute('data-kr-theme')
    root.setAttribute('data-kr-theme', theme)
    return () => {
      if (before === null) root.removeAttribute('data-kr-theme')
      else root.setAttribute('data-kr-theme', before)
    }
  }, [theme])
  return (
    <div className={STYLES.page} data-kr-id="TestDateTimePickers" data-kr-theme={theme} data-kr-theme-scope="krhomebase">
      {/* Title band: what this page is, the way back to /test and the light or dark switch */}
      <header className={`${LAYOUT_STYLES.band} ${STYLES.band}`}>
        <div className={LAYOUT_STYLES.bandText}>
          <h1 className={STYLES.title}>Date and time pickers (test)</h1>
          <p className={STYLES.note}>
            Development only (pnpm dev). Nothing here saves. Plan: docs/16_Date_Time_Picker_Plan.md ·{' '}
            <a className={STYLES.link} href="/test">
              Back to /test
            </a>
          </p>
        </div>
        <div aria-label="Theme" className={LAYOUT_STYLES.switch} role="group">
          {(['light', 'dark'] as const).map((choice) => (
            <button aria-pressed={theme === choice} className={`${LAYOUT_STYLES.switchButton} ${theme === choice ? STYLES.switchOn : STYLES.switchButton}`} key={choice} type="button" onClick={() => setTheme(choice)}>
              {choice === 'light' ? 'Light' : 'Dark'}
            </button>
          ))}
        </div>
      </header>
      <main className={LAYOUT_STYLES.main}>
        <DateTimePickerGallery />
      </main>
    </div>
  )
}
