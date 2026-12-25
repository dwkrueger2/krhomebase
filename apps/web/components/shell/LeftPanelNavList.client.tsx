'use client'
// file: apps/web/components/shell/LeftPanelNavList.client.tsx
/**
 * The menu in the left column of the ApplicationPanels.
 *
 * It draws one button for each row in `SHELL_NAV_ITEMS`. Choosing a row asks ApplicationShell to
 * open that section in the KRH-Workspace. The Settings row also opens or closes its three child
 * rows. The list owns no state; every value arrives as a prop.
 *
 * When the Settings group opens, the list scrolls just far enough to show its last child row, so the whole group is
 * in view (the requester, Nov 13, 2026). Child rows and open items are compact: about 24px a row, 2px vertical
 * padding. Main rows are 30px with 4px vertical padding and 2px between rows (also Nov 13, 2026).
 *
 * Tools (the requester, Dec 3, 2026, web patch 643): the outside tools are listed under a Tools heading that folds. The
 * heading opens no screen. Folded while one of its tools is open, it shows as the open row. In the narrow icon strip its
 * wrench shows or hides the tools' icons, because there is no other way to reach them there.
 *
 * Open items (plan decision 6): under Clients & Contacts ("Open contacts") and Billing ("Open Billing") it lists
 * the items open there, newest first, at most five, each with a close button (×), as the old LeftPanel did.
 * Choosing one shows it and moves it to the top. The lists are hidden while the panel is collapsed.
 *
 * The open row (the requester, Dec 2, 2026, web patch 619): Active Blue, extra-bold white text and a pale bar on its
 * left, the same for every row. A parent whose open child is listed under it (Settings, Clients & Contacts, Billing) is
 * only bold, so one row says where the person is; where the child is not listed (collapsed, or an open item on a phone)
 * the parent shows as the open row.
 *
 * Workstream and Tasks stand out by their icon and text, in `--kr-theme-nav-highlight` (Signal Orange unless a person
 * changes it). Open, their text is white as any open row's: orange on Active Blue is too faint to read. LeadStream does the same in
 * `--kr-theme-nav-leadstream` (teal; web patch 724, docs/30).
 *
 * Collapsed (tablet and desktop): icons only, child rows hidden, labels in tooltips.
 * Phone (under 768px): the list becomes a strip that scrolls sideways, and `collapsed` is ignored.
 */

import { Fragment, useEffect, useRef } from 'react'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import ToolSvgIcon from '@/components/ui/ToolSvgIcon.client'
import {
  openItemSectionId,
  parseOpenItemSectionId,
  SHELL_SETTINGS_CHILD_IDS,
  TOOLS_GROUP_LABEL,
  type OpenItemParentId,
  type ShellNavItem,
  type ShellOpenItem,
  type ShellSectionId,
} from '@/components/shell/navigation'

/** Heading over each parent's open items (old wording). */
const OPEN_GROUP_LABELS: Record<OpenItemParentId, string> = { contacts: 'Open contacts', billing: 'Open Billing' }

export interface LeftPanelNavListProps {
  /** Rows to draw, in order. */
  items: readonly ShellNavItem[]
  /** Section open in the workspace. Its row is highlighted. */
  activeSectionId: ShellSectionId
  /** True when the panel is the narrow icon strip. */
  collapsed: boolean
  /** True when the Settings children are listed. */
  settingsExpanded: boolean
  /** True when the outside tools are listed under the Tools heading. */
  toolsExpanded?: boolean
  /** Called when the person presses the Tools heading. */
  onToggleTools?: () => void
  /** Called with the id of the row the person chose. */
  onSelectSection: (sectionId: ShellSectionId) => void
  /** Open items, newest first. Listed under their parent row. */
  openItems?: readonly ShellOpenItem[]
  /** Called when the person chooses an open item. */
  onSelectItem?: (item: ShellOpenItem) => void
  /** Called when the person presses an open item's close button. */
  onCloseItem?: (item: ShellOpenItem) => void
}

const LAYOUT_STYLES = {
  list: 'min-h-0 flex-1 gap-[2px] px-[8px] py-[6px] md:px-[10px] md:py-[12px] flex overflow-x-auto md:flex-col md:overflow-x-hidden md:overflow-y-auto',
  item: 'shrink-0 md:shrink',
  subItem: 'shrink-0 md:ml-[18px] md:shrink',
  subItemCollapsed: 'shrink-0 md:shrink',
  button: 'w-auto md:w-full flex shrink-0 items-center whitespace-nowrap',
  mainButton: 'min-h-[30px] gap-[10px] px-[10px] py-[4px]',
  buttonCollapsed: 'md:justify-center md:px-0',
  subButton: 'min-h-[24px] gap-[6px] px-[8px] py-[2px]',
  icon: 'size-[20px] shrink-0',
  subIcon: 'size-[14px] shrink-0',
  openGroup: 'hidden md:flex md:ml-[12px] gap-[2px] flex-col',
  openGroupLabel: 'px-[8px] pt-[4px]',
  openList: 'm-0 p-0 gap-[2px] flex flex-col list-none',
  openRow: 'gap-[2px] flex min-w-0 items-center',
  openButton: 'min-h-[24px] min-w-0 flex-1 px-[8px] py-[2px] flex items-center',
  openClose: 'size-[22px] shrink-0 p-0 inline-flex items-center justify-center',
} as const

/**
 * The per-row suffix of `data-kr-element="left-nav-label-<suffix>"`, so Dev View can tell the rows apart (the
 * requester, Nov 13, 2026): the menu id, with the long ones shortened.
 */
const NAV_LABEL_SHORT: Readonly<Record<string, string>> = {
  communications: 'comm',
  'front-end-publishing': 'fep',
  'user-settings': 'user-set',
  'application-settings': 'app-set',
  'firm-settings': 'firm-set',
}

export function navLabelMarker(sectionId: string): string {
  return NAV_LABEL_SHORT[sectionId] ?? sectionId.replace(/[^a-z0-9-]+/gi, '-').toLowerCase()
}

/** Menu ids of the rows with their own icon and text color: Workstream and Tasks. */
const HIGHLIGHT_SECTION_IDS: readonly string[] = ['communications', 'tasks']

/** The LeadStream row (the section id stays `leads`), in a color of its own (web patch 724, the requester, Dec 24, 2026). */
const LEADSTREAM_SECTION_ID = 'leads'

const STYLES = {
  // A thin pale scrollbar on a clear track when the menu is taller than the panel (web patch 575): the collapse square
  // sits over the list's top right corner, and its white chevron cannot be seen on the browser's default light scrollbar.
  list: 'm-0 list-none md:[scrollbar-width:thin] md:[scrollbar-color:rgba(255,255,255,.35)_transparent]',
  button:
    'rounded-[2px] border-0 text-left text-[length:var(--kr-theme-font-size-base)] cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/70',
  // Each row takes exactly one of the next five. They used to be added together, and `bg-transparent` comes after the
  // Active Blue class in the built styles, so the open row was never blue (found and fixed in web patch 619).
  buttonPlain: 'bg-transparent text-white/[.86] hover:bg-white/[.12] hover:text-white',
  /** Workstream and Tasks while another section is open. */
  buttonHighlight: 'bg-transparent font-bold text-(color:--kr-theme-nav-highlight) hover:bg-white/[.12]',
  /** LeadStream while another section is open: teal, as its stream is. */
  buttonLeadStream: 'bg-transparent font-bold text-(color:--kr-theme-nav-leadstream) hover:bg-white/[.12]',
  /** The open row. The left bar is an inset shadow, so the icon does not move. */
  buttonActive: 'bg-(--kr-theme-brand-primary-active) font-extrabold text-white shadow-[inset_3px_0_0_var(--kr-theme-text-inverse)] hover:brightness-110',
  /** The parent of an open row listed under it: bold only. On a phone open items are not listed, so it keeps the open look. */
  buttonActiveParent:
    'bg-(--kr-theme-brand-primary-active) font-extrabold text-white shadow-[inset_3px_0_0_var(--kr-theme-text-inverse)] md:bg-transparent md:shadow-none md:hover:bg-white/[.12]',
  subLabel: 'text-[12px]',
  openGroupLabel: 'text-[10px] font-extrabold tracking-[.12em] uppercase text-white/[.55]',
  // Wraps instead of cutting to "...": an active open item turns extra-bold and wider, and the end of its name was
  // clipped (the requester, Nov 13, 2026).
  openItemLabel: 'min-w-0 whitespace-normal break-words text-[12px] leading-[1.25]',
  openItemClose:
    'rounded-[2px] border-0 bg-transparent text-[14px] leading-none text-white/[.6] cursor-pointer hover:bg-white/[.12] hover:text-white focus-visible:outline-2 focus-visible:outline-white/70',
  chevron: 'ml-auto text-[14px] leading-none transition-transform',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/**
 * Renders the left menu.
 *
 * @param props - Rows, the open section, collapsed and Settings-group state, and the choose callback.
 * @returns A `<ul data-kr-id="LeftPanelNavList">` of menu buttons.
 */
export default function LeftPanelNavList({
  items,
  activeSectionId,
  collapsed,
  settingsExpanded,
  toolsExpanded = false,
  onToggleTools,
  onSelectSection,
  openItems = [],
  onSelectItem,
  onCloseItem,
}: LeftPanelNavListProps) {
  const settingsChildActive = SHELL_SETTINGS_CHILD_IDS.includes(activeSectionId)
  // The parent row of an open item that is showing stays highlighted, as Settings does for its children.
  const activeItemParentId = parseOpenItemSectionId(activeSectionId)?.parentId
  const firstToolId = items.find((item) => item.groupLabel === TOOLS_GROUP_LABEL)?.id
  const toolActive = items.some((item) => item.groupLabel === TOOLS_GROUP_LABEL && item.id === activeSectionId)
  const listRef = useRef<HTMLUListElement>(null)
  const wasExpanded = useRef(settingsExpanded)

  // When the Settings group opens, scroll the list (only the list, never the page) so its last child row shows.
  useEffect(() => {
    const opened = settingsExpanded && !wasExpanded.current
    wasExpanded.current = settingsExpanded
    const list = listRef.current
    if (!opened || collapsed || !list) return
    const children = list.querySelectorAll<HTMLElement>('[data-kr-element="left-nav-subitem-wrapper"]')
    const last = children[children.length - 1]
    if (!last) return
    const overflow = last.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom
    if (overflow > 0) list.scrollBy({ top: overflow + 6, behavior: 'smooth' })
  }, [settingsExpanded, collapsed])

  return (
    <ul className={`${LAYOUT_STYLES.list} ${STYLES.list}`} ref={listRef} role="list" aria-label="KR Homebase sections" data-kr-id="LeftPanelNavList">
      {items.map((item) => {
        // Children of Settings are drawn only while the group is open.
        if (item.parentId === 'settings' && !settingsExpanded) return null

        // The Tools heading stands before the first outside tool; the tools are drawn only while it is open.
        const isTool = item.groupLabel === TOOLS_GROUP_LABEL
        const toolsHeading =
          item.id === firstToolId ? (
            <li className={LAYOUT_STYLES.item} data-kr-element="left-nav-group-wrapper">
              <button
                type="button"
                aria-expanded={toolsExpanded}
                className={[
                  LAYOUT_STYLES.button,
                  LAYOUT_STYLES.mainButton,
                  collapsed ? LAYOUT_STYLES.buttonCollapsed : '',
                  STYLES.button,
                  !toolActive ? STYLES.buttonPlain : toolsExpanded ? STYLES.buttonActiveParent : STYLES.buttonActive,
                ]
                  .filter(Boolean)
                  .join(' ')}
                data-kr-action="toggle-left-nav-tools"
                data-kr-element="left-nav-tools"
                onClick={() => onToggleTools?.()}
                title={collapsed ? TOOLS_GROUP_LABEL : toolsExpanded ? 'Hide the tools' : 'Show the tools'}
              >
                <KRHomebaseIcon name="tools" className={LAYOUT_STYLES.icon} />
                <span className={collapsed ? 'md:hidden' : ''} data-kr-element="left-nav-label-tools">
                  {TOOLS_GROUP_LABEL}
                </span>
                <span className={`${STYLES.chevron} ${toolsExpanded ? '' : '-rotate-90'} ${collapsed ? 'md:hidden' : ''}`} aria-hidden="true">
                  ⌄
                </span>
              </button>
            </li>
          ) : null
        if (isTool && !toolsExpanded) return toolsHeading ? <Fragment key={item.id}>{toolsHeading}</Fragment> : null

        const active = item.id === activeSectionId
        const activeParent = (item.id === 'settings' && settingsChildActive) || item.id === activeItemParentId
        const childItems = openItems.filter((open) => open.parentId === item.id)
        const isSettingsRow = item.id === 'settings'
        const hideWhenCollapsed = item.isSubItem && collapsed && !isTool
        const iconSize = item.isSubItem && !(isTool && collapsed) ? LAYOUT_STYLES.subIcon : LAYOUT_STYLES.icon
        // The open child is listed under its parent: the Settings group only while it is open, open items always.
        const openChildListed = activeParent && !collapsed && (item.id !== 'settings' || settingsExpanded)
        const rowLook = openChildListed
          ? STYLES.buttonActiveParent
          : active || activeParent
            ? STYLES.buttonActive
            : HIGHLIGHT_SECTION_IDS.includes(item.id)
              ? STYLES.buttonHighlight
              : item.id === LEADSTREAM_SECTION_ID
                ? STYLES.buttonLeadStream
                : STYLES.buttonPlain

        return (
          <Fragment key={item.id}>
            {/* The folding Tools heading, before the first outside tool */}
            {toolsHeading}
            {/* Menu row: icon, label, and for Settings a chevron that shows whether the group is open */}
            <li
              className={`${!item.isSubItem ? LAYOUT_STYLES.item : collapsed ? LAYOUT_STYLES.subItemCollapsed : LAYOUT_STYLES.subItem} ${hideWhenCollapsed ? 'md:hidden' : ''}`}
              data-kr-element={item.isSubItem ? 'left-nav-subitem-wrapper' : 'left-nav-item-wrapper'}
              data-kr-section-id={item.id}
            >
              <button
                type="button"
                aria-current={active ? 'page' : undefined}
                aria-expanded={isSettingsRow ? settingsExpanded : undefined}
                className={[
                  LAYOUT_STYLES.button,
                  item.isSubItem ? LAYOUT_STYLES.subButton : LAYOUT_STYLES.mainButton,
                  collapsed ? LAYOUT_STYLES.buttonCollapsed : '',
                  STYLES.button,
                  rowLook,
                ]
                  .filter(Boolean)
                  .join(' ')}
                data-kr-action="select-left-nav"
                data-kr-element={item.isSubItem ? 'left-nav-subitem' : 'left-nav-item'}
                data-kr-section-id={item.id}
                onClick={() => onSelectSection(item.id)}
                title={collapsed ? item.label : item.description}
              >
                {/* An outside tool may bring its own SVG icon; its built-in icon is the fallback */}
                {item.iconSvg ? (
                  <ToolSvgIcon
                    svg={item.iconSvg}
                    className={iconSize}
                    fallback={<KRHomebaseIcon name={item.icon} className={iconSize} />}
                  />
                ) : (
                  <KRHomebaseIcon name={item.icon} className={iconSize} />
                )}
                <span className={`${item.isSubItem ? STYLES.subLabel : ''} ${collapsed ? 'md:hidden' : ''}`} data-kr-element={`left-nav-label-${navLabelMarker(item.id)}`}>
                  {item.label}
                </span>
                {isSettingsRow && (
                  <span
                    className={`${STYLES.chevron} ${settingsExpanded ? '' : '-rotate-90'} ${collapsed ? 'md:hidden' : ''}`}
                    aria-hidden="true"
                  >
                    ⌄
                  </span>
                )}
              </button>
            </li>

            {/* Open items under this row (contacts, Billing clients): newest first, each with a close button */}
            {childItems.length > 0 && !collapsed ? (
              <li className={LAYOUT_STYLES.openGroup} data-kr-element="left-nav-open-group" data-kr-parent-id={item.id}>
                <span className={`${LAYOUT_STYLES.openGroupLabel} ${STYLES.openGroupLabel}`} data-kr-element="left-nav-open-label">
                  {OPEN_GROUP_LABELS[childItems[0]!.parentId]}
                </span>
                <ul className={LAYOUT_STYLES.openList} role="list" data-kr-element="left-nav-open-list">
                  {childItems.map((open) => {
                    const openActive = activeSectionId === openItemSectionId(open.parentId, open.itemId)
                    return (
                      <li key={open.itemId} className={LAYOUT_STYLES.openRow}>
                        <button
                          type="button"
                          aria-current={openActive ? 'page' : undefined}
                          className={`${LAYOUT_STYLES.openButton} ${STYLES.button} ${openActive ? STYLES.buttonActive : STYLES.buttonPlain}`}
                          data-kr-action="select-open-item"
                          data-kr-element="left-nav-open-item"
                          data-kr-item-id={open.itemId}
                          onClick={() => onSelectItem?.(open)}
                          title={`Open ${open.label}`}
                        >
                          <span className={STYLES.openItemLabel}>{open.label}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Close ${open.label}`}
                          className={`${LAYOUT_STYLES.openClose} ${STYLES.openItemClose}`}
                          data-kr-action="close-open-item"
                          data-kr-element="left-nav-open-item-close"
                          data-kr-item-id={open.itemId}
                          onClick={(event) => {
                            event.preventDefault()
                            event.stopPropagation()
                            onCloseItem?.(open)
                          }}
                          title="Close"
                        >
                          ×
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </li>
            ) : null}
          </Fragment>
        )
      })}
    </ul>
  )
}
