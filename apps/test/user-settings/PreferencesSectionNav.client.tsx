'use client'
// file: apps/test/user-settings/PreferencesSectionNav.client.tsx
/**
 * Development only (the requester, Dec 8, 2026). The proposed nav panel of User Settings → Preferences, drawn two ways:
 *
 * - **Tablet and desktop (768px and wider):** a narrow column (184px). **Appearance** is the one heading (the
 *   requester's second pass, Dec 8, 2026: "The only section heading that is useful is the Appearance. But it looks too
 *   much like the sub menu items. Indent the Theme and text size and My Colors."): small uppercase words with a hairline
 *   under them, never a button, and its two items indented under it. The other items stand alone, flush left (Starting
 *   page and logout, WorkStream, Tasks, AI model, Help tours). The chosen item has the 3px Identifier Blue bar on its
 *   left (`PREFERENCE_SECTION_BAR`, the same bar that marks each Preferences card today) on the selected-row color, so
 *   the nav and the cards it opens match. ArrowUp and ArrowDown move between items (across the heading), Home and End
 *   go to the first and last; Enter or a click chooses.
 * - **Phone (under 768px):** one select: Appearance as a group, the other items as plain choices.
 *
 * `phone` draws the phone form at any window width, so the mockup can show it on a desktop. An item holding a new card
 * (Tasks, for Task defaults) carries a small "New" tag. Each item's tip says where its cards are today.
 *
 * State: none of its own; the parent owns the chosen item (`chosenId`, `onChoose`), so it can ask "Leave without
 * saving?" before it changes.
 *
 * @param props - The groups, the chosen item, the choose handler and whether to draw the phone form.
 * @returns The nav (`data-kr-element="preferences-section-nav"`) and the phone select.
 */

import { useRef, type KeyboardEvent } from 'react'
import { PREFERENCE_SECTION_BAR } from '@/features/preferences/components/preferenceSectionStyles'
import { movePreferenceItem, type PreferenceNavGroup, type PreferenceNavItem, type PreferenceNavItemId } from '@test/user-settings/preferencesNav'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  nav: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  // The one heading: muted small capitals over a hairline, so it reads as a label and not as another item.
  groupHeading: 'm-0 border-b border-(--kr-theme-line) text-[10px] font-[850] uppercase tracking-[0.08em] text-(color:--kr-theme-text-muted)',
  item: 'w-full cursor-pointer border-0 text-left text-[12.5px] leading-tight text-(color:--kr-theme-text) focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--kr-theme-brand-primary-active)',
  // A row not chosen keeps a clear 3px bar, so the words do not move when it is chosen.
  itemIdle: 'border-l-[3px] border-l-transparent bg-transparent font-[600] hover:bg-(--kr-theme-muted-surface)',
  // The chosen row: the Preferences section bar (3px Identifier Blue) on the selected-row color, bold.
  itemChosen: `${PREFERENCE_SECTION_BAR} bg-(--kr-theme-table-row-selected) font-[800]`,
  newTag: 'rounded-[2px] border border-(--kr-theme-orange) text-[9.5px] font-[850] uppercase tracking-[0.04em] text-(color:--kr-theme-orange)',
  selectLabel: 'text-[11px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted)',
  select:
    'px-[3px] py-[2px] h-[26px] min-w-0 w-full rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[13px] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active)',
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
  // The column: hidden on a phone (the select shows instead), sticky under the tab strip on wider screens.
  nav: 'py-[4px] gap-[4px] hidden md:grid content-start md:sticky md:top-[4px]',
  navPhone: 'hidden',
  group: 'gap-[1px] grid',
  groupHeading: 'mx-[6px] mb-[1px] px-[3px] pb-[1px]',
  item: 'px-[6px] py-[3px] min-h-[24px] gap-[4px] flex items-center justify-between',
  // An item under the heading: indented 12px more than an item that stands alone.
  itemIndented: 'pl-[18px]',
  newTag: 'px-[3px] flex-none',
  // The phone select: shown under 768px only, unless the phone form is forced.
  phone: 'gap-[3px] grid md:hidden',
  phoneForced: 'gap-[3px] grid',
} as const

export interface PreferencesSectionNavProps {
  /** The nav's groups, in order. */
  groups: readonly PreferenceNavGroup[]
  /** The item shown now. */
  chosenId: PreferenceNavItemId
  /** Asks the parent to show an item (it may ask "Leave without saving?" first). */
  onChoose: (id: PreferenceNavItemId) => void
  /** Draw the phone form (the select) whatever the window width. */
  phone?: boolean
}

/** See the file comment. */
export default function PreferencesSectionNav({ groups, chosenId, onChoose, phone = false }: PreferencesSectionNavProps) {
  const buttons = useRef(new Map<PreferenceNavItemId, HTMLButtonElement>())

  /** The arrow keys, Home and End move the focus (not the choice) between items. */
  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, from: PreferenceNavItemId): void {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : event.key === 'Home' ? 'first' : event.key === 'End' ? 'last' : null
    if (step === null) return
    event.preventDefault()
    buttons.current.get(movePreferenceItem(groups, from, step))?.focus()
  }

  /** One item's button; `indented` for an item under the heading. */
  function itemButton(item: PreferenceNavItem, indented: boolean) {
    const chosen = item.id === chosenId
    return (
      <button
        aria-current={chosen ? 'page' : undefined}
        className={`${LAYOUT_STYLES.item} ${indented ? LAYOUT_STYLES.itemIndented : ''} ${STYLES.item} ${chosen ? STYLES.itemChosen : STYLES.itemIdle}`}
        data-kr-element={`preferences-nav-item-${item.id}`}
        key={item.id}
        onClick={() => onChoose(item.id)}
        onKeyDown={(event) => moveFocus(event, item.id)}
        ref={(element) => {
          if (element) buttons.current.set(item.id, element)
          else buttons.current.delete(item.id)
        }}
        title={`Today: ${item.today}`}
        type="button"
      >
        <span>{item.label}</span>
        {item.isNew ? <span className={`${LAYOUT_STYLES.newTag} ${STYLES.newTag}`}>New</span> : null}
      </button>
    )
  }

  /** One choice of the phone select. */
  function itemOption(item: PreferenceNavItem) {
    return (
      <option key={item.id} value={item.id}>
        {item.label}
        {item.isNew ? ' (new)' : ''}
      </option>
    )
  }

  return (
    <>
      {/* Phone form: one select, Appearance as a group, the other items plain, above the chosen item */}
      <label className={phone ? LAYOUT_STYLES.phoneForced : LAYOUT_STYLES.phone} data-kr-element="preferences-section-select-row">
        <span className={STYLES.selectLabel}>Preferences section</span>
        <select className={STYLES.select} data-kr-element="preferences-section-select" onChange={(event) => onChoose(event.target.value as PreferenceNavItemId)} value={chosenId}>
          {groups.map((group) =>
            group.label ? (
              <optgroup key={group.id} label={group.label}>
                {group.items.map(itemOption)}
              </optgroup>
            ) : (
              group.items.map(itemOption)
            ),
          )}
        </select>
      </label>

      {/* Tablet and desktop form: the narrow column; Appearance's heading over its indented items, then the others */}
      <nav aria-label="Preferences sections" className={`${phone ? LAYOUT_STYLES.navPhone : LAYOUT_STYLES.nav} ${STYLES.nav}`} data-kr-element="preferences-section-nav">
        {groups.map((group) =>
          group.label ? (
            <div aria-labelledby={`preferences-nav-heading-${group.id}`} className={LAYOUT_STYLES.group} data-kr-element={`preferences-nav-group-${group.id}`} key={group.id} role="group">
              <h3 className={`${LAYOUT_STYLES.groupHeading} ${STYLES.groupHeading}`} id={`preferences-nav-heading-${group.id}`}>
                {group.label}
              </h3>
              {group.items.map((item) => itemButton(item, true))}
            </div>
          ) : (
            <div className={LAYOUT_STYLES.group} data-kr-element={`preferences-nav-group-${group.id}`} key={group.id}>
              {group.items.map((item) => itemButton(item, false))}
            </div>
          ),
        )}
      </nav>
    </>
  )
}
