'use client'
// file: apps/web/features/settings/components/SettingsSectionNav.client.tsx
/**
 * The left nav of a Settings group (web patch 700; the requester, Dec 10, 2026: "I like how the user settings has
 * limited the number of tabs across the top, and then provided the left navigator bar"). Firm Settings has two top
 * tabs, Firm and Firm IT; each lists its pages here. Drawn as User Settings → Preferences draws its nav
 * (`PreferencesSectionNav`), copied rather than imported because a feature never imports another feature's files:
 *
 * - **Tablet and desktop (768px and wider):** a narrow column (184px) of the group's pages. The chosen page has the
 *   3px Identifier Blue bar on its left on the selected-row color. ArrowUp and ArrowDown move between pages, Home and
 *   End go to the first and last; Enter or a click chooses.
 * - **Phone (under 768px):** one select.
 *
 * Each page's tip is its description. State: none of its own; the frame owns the chosen page, so it can ask "Leave
 * without saving?" before it changes.
 *
 * @param props - The group's pages, the chosen page, the choose handler and the marker prefix.
 * @returns The nav (`data-kr-element="settings-section-nav"`) and the phone select.
 */

import { useRef, type KeyboardEvent } from 'react'
import type { SettingsPageDefinition } from '@/features/settings/settingsAreas'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  nav: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  item: 'w-full cursor-pointer border-0 text-left text-[12.5px] leading-tight text-(color:--kr-theme-text) focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--kr-theme-brand-primary-active)',
  // A row not chosen keeps a clear 3px bar, so the words do not move when it is chosen.
  itemIdle: 'border-l-[3px] border-l-transparent bg-transparent font-[600] hover:bg-(--kr-theme-muted-surface)',
  // The chosen row: the Preferences section bar (3px Identifier Blue) on the selected-row color, bold.
  itemChosen: 'border-l-[3px] border-l-(--kr-theme-accent2) bg-(--kr-theme-table-row-selected) font-[800]',
  selectLabel: 'text-[11px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted)',
  select:
    'px-[3px] py-[2px] h-[26px] min-w-0 w-full rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[13px] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active)',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  // The column: hidden on a phone (the select shows instead), sticky under the tab strip on wider screens.
  nav: 'py-[4px] gap-[1px] hidden md:grid content-start md:sticky md:top-[4px]',
  item: 'px-[6px] py-[3px] min-h-[24px] flex items-center',
  // The phone select: shown under 768px only.
  phone: 'gap-[3px] grid md:hidden',
} as const

export interface SettingsSectionNavProps<T extends string> {
  /** The group's words, for the nav's accessible name and the phone label. */
  groupLabel: string
  /** The group's pages this viewer sees, in nav order. */
  pages: readonly SettingsPageDefinition<T>[]
  /** The page shown now. */
  chosenId: T
  /** Asks the frame to show a page (it may ask "Leave without saving?" first). */
  onChoose: (id: T) => void
}

/** See the file comment. */
export default function SettingsSectionNav<T extends string>({ groupLabel, pages, chosenId, onChoose }: SettingsSectionNavProps<T>) {
  const buttons = useRef(new Map<T, HTMLButtonElement>())

  /** The arrow keys, Home and End move the focus (not the choice) between pages. */
  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, from: T): void {
    const at = pages.findIndex((page) => page.id === from)
    const last = pages.length - 1
    const to = event.key === 'ArrowDown' ? Math.min(last, at + 1) : event.key === 'ArrowUp' ? Math.max(0, at - 1) : event.key === 'Home' ? 0 : event.key === 'End' ? last : null
    if (to === null) return
    event.preventDefault()
    const target = pages[to]
    if (target) buttons.current.get(target.id)?.focus()
  }

  return (
    <>
      {/* Phone form: one select above the chosen page */}
      <label className={LAYOUT_STYLES.phone} data-kr-element="settings-section-select-row">
        <span className={STYLES.selectLabel}>{groupLabel}</span>
        <select className={STYLES.select} data-kr-element="settings-section-select" onChange={(event) => onChoose(event.target.value as T)} value={chosenId}>
          {pages.map((page) => (
            <option key={page.id} value={page.id}>
              {page.label}
            </option>
          ))}
        </select>
      </label>

      {/* Tablet and desktop form: the narrow column of the group's pages */}
      <nav aria-label={`${groupLabel} pages`} className={`${LAYOUT_STYLES.nav} ${STYLES.nav}`} data-kr-element="settings-section-nav">
        {pages.map((page) => {
          const chosen = page.id === chosenId
          return (
            <button
              aria-current={chosen ? 'page' : undefined}
              className={`${LAYOUT_STYLES.item} ${STYLES.item} ${chosen ? STYLES.itemChosen : STYLES.itemIdle}`}
              data-kr-element={`settings-nav-item-${page.id}`}
              key={page.id}
              onClick={() => onChoose(page.id)}
              onKeyDown={(event) => moveFocus(event, page.id)}
              ref={(element) => {
                if (element) buttons.current.set(page.id, element)
                else buttons.current.delete(page.id)
              }}
              title={page.description}
              type="button"
            >
              <span>{page.label}</span>
            </button>
          )
        })}
      </nav>
    </>
  )
}
