// file: apps/web/features/preferences/preferencesNav.ts
/**
 * The left nav of User Settings → Preferences (web patch 688; the requester, Dec 8, 2026: "Mockup looks good. Lets
 * implement this in user settings."; designed in `apps/test/user-settings`). As data: the nav's items, the cards each
 * item shows, and the moves the nav needs. No React, so the page and its tests read the same list.
 *
 * The requester's choices (Dec 8, 2026):
 * - **Appearance** is the one heading, with Theme and text size and My colors indented under it; every other item
 *   stands alone ("Starting page and logout does not need a category").
 * - **WorkStream** shows its two cards (view, tags) and **Tasks** its two (Task Settings, Task defaults), one under the
 *   other, each card unchanged ("keep the current groupings ... just put the two groups under one menu nav item").
 * - One item at a time (the mockup's default); leaving an item with unsaved changes asks first.
 * - Dashboard keeps its top tab.
 */

/** One card of Preferences. An item of the nav shows one or more, in order. */
export type PreferenceCardId =
  | 'light-or-dark'
  | 'theme-selector'
  | 'my-colors'
  | 'start-and-sign-out'
  | 'workstream-view'
  | 'workstream-tags'
  | 'task-settings'
  | 'task-defaults'
  | 'ai-model'
  | 'ai-keys'
  | 'help-tours'
  | 'timer-notes'
  | 'timer-auto-pause'

/** One item of the nav. */
export type PreferenceNavItemId = 'theme' | 'my-colors' | 'start-and-sign-out' | 'workstream' | 'tasks' | 'timers' | 'ai-model' | 'ai-keys' | 'help-tours'

/** One item of the nav: its words and the cards it shows. */
export interface PreferenceNavItem {
  id: PreferenceNavItemId
  /** Words in the nav and in the last step of the trail. */
  label: string
  /** The cards shown for this item, in order; each keeps its own save. */
  cards: readonly PreferenceCardId[]
  /** The item's tip in the nav. */
  hint: string
}

/** A run of nav items: under a heading (Appearance), or standing alone (`label` null). */
export interface PreferenceNavGroup {
  id: string
  /** The heading over the items, or null for items with no heading. */
  label: string | null
  items: readonly PreferenceNavItem[]
}

/** The nav, in order. */
export const PREFERENCE_NAV_GROUPS: readonly PreferenceNavGroup[] = [
  {
    id: 'appearance',
    label: 'Appearance',
    items: [
      { id: 'theme', label: 'Theme and text size', cards: ['light-or-dark', 'theme-selector'], hint: 'Light or Dark, the firm theme you use and the text size.' },
      { id: 'my-colors', label: 'My colors', cards: ['my-colors'], hint: 'Theme in action and your own colors on top of the theme.' },
    ],
  },
  {
    id: 'general',
    label: null,
    items: [
      { id: 'start-and-sign-out', label: 'Starting page and logout', cards: ['start-and-sign-out'], hint: 'The page KR Homebase opens on, and the time without activity before you are signed out.' },
      { id: 'workstream', label: 'WorkStream', cards: ['workstream-view', 'workstream-tags'], hint: 'The activity types WorkStream opens on, and your tag symbols.' },
      { id: 'tasks', label: 'Tasks', cards: ['task-settings', 'task-defaults'], hint: 'Who a new task goes to, and the defaults for tasks the AI suggests from your notes.' },
      // Web patch 692 (the requester, Dec 9, 2026): "under the user settings, it could just be open timer notes".
      { id: 'timers', label: 'Timers', cards: ['timer-notes', 'timer-auto-pause'], hint: 'Your open timers with their notes, and when a running timer pauses by itself.' },
      { id: 'ai-model', label: 'AI model', cards: ['ai-model'], hint: 'Your own AI model, or the firm default.' },
      // Web patch 701 (docs/24; the requester, Dec 10, 2026: "Every staff member should make the keys").
      { id: 'ai-keys', label: 'AI keys', cards: ['ai-keys'], hint: 'Keys for your own Claude or ChatGPT to add WorkStream entries for you.' },
      { id: 'help-tours', label: 'Help tours', cards: ['help-tours'], hint: 'Help tours on or off, and each tour.' },
    ],
  },
]

/**
 * Every item of the nav, in order.
 *
 * @param groups - The nav's groups.
 * @returns The items, flattened.
 */
export function preferenceItemsInOrder(groups: readonly PreferenceNavGroup[] = PREFERENCE_NAV_GROUPS): PreferenceNavItem[] {
  return groups.flatMap((group) => group.items)
}

/**
 * Finds an item and its group.
 *
 * @param id - The item wanted.
 * @param groups - The nav's groups.
 * @returns The group and item, or null.
 */
export function findPreferenceItem(id: PreferenceNavItemId, groups: readonly PreferenceNavGroup[] = PREFERENCE_NAV_GROUPS): { group: PreferenceNavGroup; item: PreferenceNavItem } | null {
  for (const group of groups) {
    const item = group.items.find((candidate) => candidate.id === id)
    if (item) return { group, item }
  }
  return null
}

/**
 * The trail over the shown item: "Appearance › My colors", or "Tasks" for an item with no heading.
 *
 * @param id - The item shown.
 * @param groups - The nav's groups.
 * @returns The steps after "Preferences"; empty when the item is not in the nav.
 */
export function preferenceTrail(id: PreferenceNavItemId, groups: readonly PreferenceNavGroup[] = PREFERENCE_NAV_GROUPS): string[] {
  const found = findPreferenceItem(id, groups)
  if (!found) return []
  return found.group.label ? [found.group.label, found.item.label] : [found.item.label]
}

/**
 * The item the arrow keys move to.
 *
 * @param id - The item that has the focus now.
 * @param step - 1 for ArrowDown, -1 for ArrowUp; 'first' for Home, 'last' for End.
 * @param groups - The nav's groups.
 * @returns The next item's id. The list does not wrap.
 */
export function movePreferenceItem(id: PreferenceNavItemId, step: 1 | -1 | 'first' | 'last', groups: readonly PreferenceNavGroup[] = PREFERENCE_NAV_GROUPS): PreferenceNavItemId {
  const ids = preferenceItemsInOrder(groups).map((item) => item.id)
  const at = ids.indexOf(id)
  const index = step === 'first' || at < 0 ? 0 : step === 'last' ? ids.length - 1 : Math.min(ids.length - 1, Math.max(0, at + step))
  return ids[index] ?? id
}

/** An item asked for from elsewhere (the top bar's timer: "see User Settings"), shown when Preferences next draws. */
let requested: PreferenceNavItemId | null = null
const requestListeners = new Set<(id: PreferenceNavItemId) => void>()

/** Asks Preferences to show this item (now, if it is open; else when it opens). */
export function choosePreferenceItem(id: PreferenceNavItemId): void {
  requested = id
  for (const listener of requestListeners) listener(id)
}

/** The item asked for, taken away; null when none. */
export function takeRequestedPreferenceItem(): PreferenceNavItemId | null {
  const id = requested
  requested = null
  return id
}

/** Preferences listens while it is drawn. */
export function subscribePreferenceRequests(listener: (id: PreferenceNavItemId) => void): () => void {
  requestListeners.add(listener)
  return () => requestListeners.delete(listener)
}
