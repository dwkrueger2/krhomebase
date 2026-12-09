// file: apps/test/user-settings/preferencesNav.ts
/**
 * Development only (the requester, Dec 8, 2026: "User Settings Preferences is getting to be a pretty long list. I think
 * we need a Nav Panel for the section."). The proposed left nav of User Settings → Preferences, as data: the nav's items,
 * the sections (cards) each item shows, where each is today, and the moves the nav needs (first item, next and previous
 * for the arrow keys, finding an item). No React, so the mockup and its tests read the same list.
 *
 * The requester's second pass (Dec 8, 2026):
 * - "The only section heading that is useful is the Appearance." Appearance is the one heading; its two items are
 *   indented under it. Every other item stands alone, with no heading.
 * - "Starting page and logout does not need a category."
 * - "Workstream does not need separate entries for view and tags and same thing for Tasks. ... keep the current
 *   groupings (i.e. don't combine task settings and task default, just put the two groups under one menu nav item)."
 *   So **WorkStream** shows its two cards (view, tags) one under the other, and **Tasks** its two (Task Settings, Task
 *   defaults), each card unchanged.
 *
 * Nothing here is used by `apps/web`. When the requester approves the design, this list moves beside
 * `features/settings/settingsAreas.ts` (or into `features/preferences`) and the sections become the real cards.
 */

/** One section (card) of Preferences. An item of the nav shows one or more of them. */
export type PreferenceSectionId =
  | 'theme'
  | 'my-colors'
  | 'start-and-sign-out'
  | 'workstream-view'
  | 'workstream-tags'
  | 'task-settings'
  | 'task-defaults'
  | 'ai-model'
  | 'help-tours'
  | 'dashboard-widgets'

/** One item of the nav (and, if approved, its address value). */
export type PreferenceNavItemId = 'theme' | 'my-colors' | 'start-and-sign-out' | 'workstream' | 'tasks' | 'ai-model' | 'help-tours' | 'dashboard'

/** One item of the nav: the words, the cards it shows and where they are today. */
export interface PreferenceNavItem {
  id: PreferenceNavItemId
  /** Words in the nav and in the last step of the trail. */
  label: string
  /** The cards shown for this item, in order; each keeps its own save. */
  sections: readonly PreferenceSectionId[]
  /** Where this item's cards are drawn today, for the mockup's tip. */
  today: string
  /** True when a card of the item does not exist yet (Tasks holds the new Task defaults). */
  isNew?: boolean
}

/** A run of nav items: under a heading (Appearance), or standing alone (`label` null). */
export interface PreferenceNavGroup {
  id: string
  /** The heading over the items, or null for items with no heading. */
  label: string | null
  items: readonly PreferenceNavItem[]
}

/** Appearance: the one heading of the nav. */
const APPEARANCE_GROUP: PreferenceNavGroup = {
  id: 'appearance',
  label: 'Appearance',
  items: [
    { id: 'theme', label: 'Theme and text size', sections: ['theme'], today: 'Light or Dark is on the Preferences card; firm theme and text size are on the Theme card.' },
    { id: 'my-colors', label: 'My colors', sections: ['my-colors'], today: 'The Theme card: Theme in action, readability and My colors.' },
  ],
}

/** The items with no heading, in nav order. */
const GENERAL_ITEMS: readonly PreferenceNavItem[] = [
  { id: 'start-and-sign-out', label: 'Starting page and logout', sections: ['start-and-sign-out'], today: 'The Preferences card: Starting page and Auto logout time.' },
  { id: 'workstream', label: 'WorkStream', sections: ['workstream-view', 'workstream-tags'], today: 'The WorkStream view card and the WorkStream tags card.' },
  {
    id: 'tasks',
    label: 'Tasks',
    sections: ['task-settings', 'task-defaults'],
    today: 'The Task Settings card (assign new tasks to me); Task defaults is new (defaults for tasks the AI suggests from a note).',
    isNew: true,
  },
  { id: 'ai-model', label: 'AI model', sections: ['ai-model'], today: 'The AI model card.' },
  { id: 'help-tours', label: 'Help tours', sections: ['help-tours'], today: 'The Help tours card.' },
]

/** The Dashboard item, when the Dashboard page moves into the nav instead of keeping its top tab (a decision). */
export const DASHBOARD_NAV_ITEM: PreferenceNavItem = { id: 'dashboard', label: 'Dashboard', sections: ['dashboard-widgets'], today: 'The Dashboard tab of User Settings.' }

/** The proposed nav, in order (Dashboard stays a top tab here). */
export const PREFERENCE_NAV_GROUPS: readonly PreferenceNavGroup[] = [APPEARANCE_GROUP, { id: 'general', label: null, items: GENERAL_ITEMS }]

/**
 * The nav for one choice of where Dashboard goes.
 *
 * @param dashboardInNav - True when Dashboard is a nav item instead of a top tab.
 * @returns The groups in nav order; Dashboard, when included, is the first item after Appearance.
 */
export function preferenceNavGroups(dashboardInNav: boolean): PreferenceNavGroup[] {
  if (!dashboardInNav) return [...PREFERENCE_NAV_GROUPS]
  return [APPEARANCE_GROUP, { id: 'general', label: null, items: [DASHBOARD_NAV_ITEM, ...GENERAL_ITEMS] }]
}

/**
 * Every item of the nav, in order.
 *
 * @param groups - The nav's groups.
 * @returns The items, flattened.
 */
export function preferenceItemsInOrder(groups: readonly PreferenceNavGroup[]): PreferenceNavItem[] {
  return groups.flatMap((group) => group.items)
}

/**
 * Finds an item and its group.
 *
 * @param groups - The nav's groups.
 * @param id - The item wanted.
 * @returns The group and item, or null when the item is not in the nav (for example Dashboard while it is a top tab).
 */
export function findPreferenceItem(groups: readonly PreferenceNavGroup[], id: PreferenceNavItemId): { group: PreferenceNavGroup; item: PreferenceNavItem } | null {
  for (const group of groups) {
    const item = group.items.find((candidate) => candidate.id === id)
    if (item) return { group, item }
  }
  return null
}

/**
 * The trail over the shown item: "Preferences › Appearance › My colors", or "Preferences › Tasks" for an item with no
 * heading.
 *
 * @param groups - The nav's groups.
 * @param id - The item shown.
 * @returns The trail's steps after "Preferences"; empty when the item is not in the nav.
 */
export function preferenceTrail(groups: readonly PreferenceNavGroup[], id: PreferenceNavItemId): string[] {
  const found = findPreferenceItem(groups, id)
  if (!found) return []
  return found.group.label ? [found.group.label, found.item.label] : [found.item.label]
}

/**
 * The item the arrow keys move to.
 *
 * @param groups - The nav's groups.
 * @param id - The item that has the focus now.
 * @param step - 1 for ArrowDown, -1 for ArrowUp; 'first' for Home, 'last' for End.
 * @returns The next item's id. The list does not wrap: ArrowDown on the last item stays there.
 */
export function movePreferenceItem(groups: readonly PreferenceNavGroup[], id: PreferenceNavItemId, step: 1 | -1 | 'first' | 'last'): PreferenceNavItemId {
  const ids = preferenceItemsInOrder(groups).map((item) => item.id)
  const at = ids.indexOf(id)
  const index = step === 'first' || at < 0 ? 0 : step === 'last' ? ids.length - 1 : Math.min(ids.length - 1, Math.max(0, at + step))
  return ids[index] ?? id
}
