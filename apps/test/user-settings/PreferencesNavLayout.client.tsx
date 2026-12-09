'use client'
// file: apps/test/user-settings/PreferencesNavLayout.client.tsx
/**
 * Development only (the requester, Dec 8, 2026). The proposed Preferences page of User Settings: the section nav on the
 * left (`PreferencesSectionNav`, 184px) and the chosen item's cards on the right, under a short trail ("Preferences ›
 * Tasks", "Preferences › Appearance › My colors") that names where the person is. An item may show more than one card
 * (WorkStream: view and tags; Tasks: Task Settings and Task defaults), one under the other, each kept as it is (the
 * requester, Dec 8, 2026: "keep the current groupings ... just put the two groups under one menu nav item"). Two ways
 * of showing them, for the requester to choose between:
 *
 * - **One item at a time** (`mode="one"`): only the chosen item's cards are drawn. Choosing another while a shown card
 *   holds unsaved changes asks "Leave without saving?" first (`guardLeave`, owned by the page), because the cards it
 *   leaves are unmounted.
 * - **Whole list with jump links** (`mode="list"`): every item's cards are drawn in nav order, as today, and a nav click
 *   scrolls to the item; the nav follows the item at the top of the window as the person scrolls. Nothing is
 *   unmounted, so nothing asks.
 *
 * `phone` draws the phone form (the select above the section) at any width. Below 768px the phone form shows anyway.
 *
 * State owned here: the chosen item. The page owns the mode, Dashboard's place, the theme and the leave guard.
 *
 * @param props - The nav groups, the mode, the phone switch, the leave guard and the page's theme.
 * @returns The Preferences page of the mockup (`data-kr-id="PreferencesNavLayoutMock"`).
 */

import { useEffect, useRef, useState } from 'react'
import PreferenceSectionMock from '@test/user-settings/PreferenceSectionMocks.client'
import PreferencesSectionNav from '@test/user-settings/PreferencesSectionNav.client'
import { findPreferenceItem, preferenceItemsInOrder, preferenceTrail, type PreferenceNavGroup, type PreferenceNavItem, type PreferenceNavItemId } from '@test/user-settings/preferencesNav'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  trail: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  trailLast: 'font-[800] text-(color:--kr-theme-text)',
  // Appearance's heading in the whole list: the nav's heading look.
  listGroup: 'm-0 border-b border-(--kr-theme-line) text-[10px] font-[850] uppercase tracking-[0.08em] text-(color:--kr-theme-text-muted)',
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
  // Nav column and section column from 768px; one column (select above) on a phone.
  page: 'gap-[8px] grid grid-cols-1 md:grid-cols-[184px_minmax(0,1fr)] items-start',
  pagePhone: 'gap-[6px] grid grid-cols-1',
  navColumn: 'gap-[6px] grid min-w-0',
  content: 'gap-[6px] grid min-w-0',
  list: 'gap-[8px] grid',
  listGroup: 'gap-[6px] grid',
  // One item's cards, one under the other; room under the window's top edge when a jump link scrolls it into view.
  listItem: 'gap-[6px] grid scroll-mt-[8px]',
  itemCards: 'gap-[6px] grid',
} as const

export interface PreferencesNavLayoutProps {
  /** The nav's groups, in order. */
  groups: readonly PreferenceNavGroup[]
  /** One section at a time, or the whole list with jump links. */
  mode: 'one' | 'list'
  /** Draw the phone form at any width. */
  phone: boolean
  /** Runs `leave` at once, or after "Leave without saving?" when a section holds unsaved changes (the page's guard). */
  guardLeave: (leave: () => void) => void
  /** The test page's Light or Dark (the Theme section drives it). */
  theme: 'light' | 'dark'
  onThemeChange: (theme: 'light' | 'dark') => void
}

/** See the file comment. */
export default function PreferencesNavLayout({ groups, mode, phone, guardLeave, theme, onThemeChange }: PreferencesNavLayoutProps) {
  const items = preferenceItemsInOrder(groups)
  const [chosenId, setChosenId] = useState<PreferenceNavItemId>('tasks')
  const itemElements = useRef(new Map<PreferenceNavItemId, HTMLDivElement>())
  // True for a moment after a jump link, so the scroll it starts does not move the nav's choice on the way.
  const jumping = useRef(false)

  // A chosen item that leaves the nav (Dashboard when it goes back to its tab) falls back to the first.
  const found = findPreferenceItem(groups, chosenId)
  useEffect(() => {
    if (!found && items[0]) setChosenId(items[0].id)
  }, [found, items])

  // Whole-list mode: the nav follows the item nearest the top of the window as the person scrolls.
  useEffect(() => {
    if (mode !== 'list') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (jumping.current) return
        const top = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        const id = top?.target.getAttribute('data-kr-nav-item-id') as PreferenceNavItemId | null | undefined
        if (id) setChosenId(id)
      },
      { rootMargin: '0px 0px -70% 0px' },
    )
    for (const element of itemElements.current.values()) observer.observe(element)
    return () => observer.disconnect()
  }, [mode, groups])

  /** The nav's choice: show the item (one mode, asking first when needed) or scroll to it (list mode). */
  function choose(id: PreferenceNavItemId): void {
    if (id === chosenId && mode === 'one') return
    if (mode === 'one') {
      guardLeave(() => setChosenId(id))
      return
    }
    setChosenId(id)
    jumping.current = true
    itemElements.current.get(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    window.setTimeout(() => {
      jumping.current = false
    }, 700)
  }

  /** One item's cards, one under the other, each unchanged. */
  function itemCards(item: PreferenceNavItem) {
    return item.sections.map((section) => <PreferenceSectionMock id={section} key={section} onThemeChange={onThemeChange} theme={theme} />)
  }

  const trail = preferenceTrail(groups, chosenId)

  return (
    <div className={phone ? LAYOUT_STYLES.pagePhone : LAYOUT_STYLES.page} data-kr-id="PreferencesNavLayoutMock">
      {/* Section nav: the column (tablet and desktop) or the select (phone) */}
      <div className={LAYOUT_STYLES.navColumn}>
        <PreferencesSectionNav chosenId={chosenId} groups={groups} onChoose={choose} phone={phone} />
      </div>

      {/* Chosen item's cards, or every item's cards in nav order */}
      <div className={LAYOUT_STYLES.content}>
        <p className={STYLES.trail} data-kr-element="preferences-trail">
          Preferences
          {trail.map((step, index) => (
            <span className={index === trail.length - 1 ? STYLES.trailLast : undefined} key={step}>
              {' › '}
              {step}
            </span>
          ))}
        </p>
        {mode === 'one' ? (
          found ? (
            <div className={LAYOUT_STYLES.itemCards} data-kr-element={`preferences-item-${found.item.id}`}>
              {itemCards(found.item)}
            </div>
          ) : null
        ) : (
          <div className={LAYOUT_STYLES.list}>
            {groups.map((group) => (
              <section aria-label={group.label ?? 'Preferences'} className={LAYOUT_STYLES.listGroup} key={group.id}>
                {group.label ? <h3 className={STYLES.listGroup}>{group.label}</h3> : null}
                {group.items.map((item) => (
                  <div
                    className={LAYOUT_STYLES.listItem}
                    data-kr-nav-item-id={item.id}
                    key={item.id}
                    ref={(element) => {
                      if (element) itemElements.current.set(item.id, element)
                      else itemElements.current.delete(item.id)
                    }}
                  >
                    {itemCards(item)}
                  </div>
                ))}
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
