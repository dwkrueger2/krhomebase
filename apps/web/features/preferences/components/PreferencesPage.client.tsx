'use client'
// file: apps/web/features/preferences/components/PreferencesPage.client.tsx
/**
 * Settings → User Settings → Preferences (Settings plan, stage 2; the nav since web patch 688). The requester (Dec 8,
 * 2026): "User Settings Preferences is getting to be a pretty long list. I think we need a Nav Panel for the section",
 * and, after the design in `apps/test/user-settings`, "Mockup looks good. Lets implement this in user settings."
 *
 * The page: the section nav on the left (`PreferencesSectionNav`, 184px; a select above the cards under 768px) and the
 * chosen item's cards on the right, under a short trail ("Preferences › Appearance › My colors"). The items and their
 * cards are `preferencesNav.ts`:
 *
 * | Item | Cards |
 * |---|---|
 * | Appearance → Theme and text size | Light or Dark (`PreferenceFieldsCard`), the theme selector (`ThemePreferencesCard view="theme"`) |
 * | Appearance → My colors | Theme in action and the colors ledger (`ThemePreferencesCard view="colors"`) |
 * | Starting page and logout | `PreferenceFieldsCard part="start-and-sign-out"` |
 * | WorkStream | `WorkstreamPreferencesCard`, `WorkstreamTagPreferencesCard` |
 * | Tasks | `TaskPreferencesCard`, `TaskDefaultsCard` (new) |
 * | AI model | `AiModelPreferencesCard` |
 * | AI keys | `AiKeysCard` (`features/ai-connector`, web patch 701) |
 * | Help tours | `TrainerPreferencesCard` |
 *
 * One item at a time. The cards report their drafts (`useReportUnsavedChanges`) to this page's own reporter, which
 * passes each report on to the User Settings frame (so its tabs and Log out still ask); choosing another item while a
 * card on screen holds changes asks "Leave without saving?" (Leave, Stay) in `U6ConfirmationDialog` first.
 *
 * The item chosen last is shown again when Preferences opens again before the page reloads; else Theme and text size.
 *
 * @returns The Preferences page (`data-kr-id="PreferencesPage"`).
 */

import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { UnsavedChangesContext, type UnsavedChangesReporter } from '@/components/ui/unsavedChanges.client'
import { findPreferenceItem, preferenceItemsInOrder, preferenceTrail, subscribePreferenceRequests, takeRequestedPreferenceItem, type PreferenceCardId, type PreferenceNavItemId } from '@/features/preferences/preferencesNav'
import TimerNotesCard from '@/features/timers/components/TimerNotesCard.client'
import AiModelPreferencesCard from './AiModelPreferencesCard.client'
import PreferenceFieldsCard from './PreferenceFieldsCard.client'
import PreferencesSectionNav from './PreferencesSectionNav.client'
import TaskDefaultsCard from './TaskDefaultsCard.client'
import AiKeysCard from '@/features/ai-connector/components/AiKeysCard.client'
import TaskPreferencesCard from './TaskPreferencesCard.client'
import TimerAutoPauseCard from './TimerAutoPauseCard.client'
import ThemePreferencesCard from './ThemePreferencesCard.client'
import TrainerPreferencesCard from './TrainerPreferencesCard.client'
import WorkstreamPreferencesCard from './WorkstreamPreferencesCard.client'
import WorkstreamTagPreferencesCard from './WorkstreamTagPreferencesCard.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  trail: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  trailLast: 'font-[800] text-(color:--kr-theme-text)',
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
  // Nav column and card column from 768px; one column (select above) on a phone.
  page: 'gap-[8px] grid grid-cols-1 md:grid-cols-[184px_minmax(0,1fr)] items-start',
  navColumn: 'gap-[6px] grid min-w-0',
  content: 'gap-[6px] grid min-w-0',
  cards: 'gap-[8px] grid',
} as const

/** The item shown last, kept until the page reloads, so Preferences opens where the person left it. */
let lastChosen: PreferenceNavItemId | null = null

/** One card, by its id. */
function preferenceCard(id: PreferenceCardId): ReactNode {
  switch (id) {
    case 'light-or-dark':
      return <PreferenceFieldsCard part="light-or-dark" />
    case 'theme-selector':
      return <ThemePreferencesCard view="theme" />
    case 'my-colors':
      return <ThemePreferencesCard view="colors" />
    case 'start-and-sign-out':
      return <PreferenceFieldsCard part="start-and-sign-out" />
    case 'workstream-view':
      return <WorkstreamPreferencesCard />
    case 'workstream-tags':
      return <WorkstreamTagPreferencesCard />
    case 'task-settings':
      return <TaskPreferencesCard />
    case 'task-defaults':
      return <TaskDefaultsCard />
    case 'ai-model':
      return <AiModelPreferencesCard />
    case 'ai-keys':
      return <AiKeysCard />
    case 'help-tours':
      return <TrainerPreferencesCard />
    case 'timer-notes':
      return <TimerNotesCard />
    case 'timer-auto-pause':
      return <TimerAutoPauseCard />
  }
}

/** See the file comment. */
export default function PreferencesPage() {
  const first = preferenceItemsInOrder()[0]?.id ?? 'theme'
  const [chosenId, setChosenId] = useState<PreferenceNavItemId>(() => {
    // An item asked for from elsewhere (web patch 692: the top bar timer's "see User Settings") comes first.
    const asked = takeRequestedPreferenceItem()
    if (asked && findPreferenceItem(asked)) lastChosen = asked
    return lastChosen && findPreferenceItem(lastChosen) ? lastChosen : first
  })
  // The move waiting for "Leave without saving?".
  const [pending, setPending] = useState<PreferenceNavItemId | null>(null)

  // The cards on screen that hold changes; each report also goes to the frame above (its tabs and Log out ask too).
  const outer = useContext(UnsavedChangesContext)
  const unsaved = useRef(new Set<string>())
  const reporter = useMemo<UnsavedChangesReporter>(
    () => ({
      report: (key, dirty) => {
        if (dirty) unsaved.current.add(key)
        else unsaved.current.delete(key)
        outer?.report(key, dirty)
      },
    }),
    [outer],
  )

  /** Shows an item, asking first while a card on screen holds changes. */
  function choose(id: PreferenceNavItemId): void {
    if (id === chosenId) return
    if (unsaved.current.size) {
      setPending(id)
      return
    }
    lastChosen = id
    setChosenId(id)
  }

  // Asked for while the page is open: shown as a click on the nav would (asking first about unsaved changes).
  const chooseRef = useRef(choose)
  chooseRef.current = choose
  useEffect(
    () =>
      subscribePreferenceRequests((id) => {
        takeRequestedPreferenceItem()
        chooseRef.current(id)
      }),
    [],
  )

  const found = findPreferenceItem(chosenId)
  const trail = preferenceTrail(chosenId)

  return (
    <div className={LAYOUT_STYLES.page} data-kr-id="PreferencesPage">
      {/* Section nav: the column (tablet and desktop) or the select (phone) */}
      <div className={LAYOUT_STYLES.navColumn}>
        <PreferencesSectionNav chosenId={chosenId} onChoose={choose} />
      </div>

      {/* The chosen item's cards, each with its own save */}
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
        <UnsavedChangesContext.Provider value={reporter}>
          {found ? (
            <div className={LAYOUT_STYLES.cards} data-kr-element={`preferences-item-${found.item.id}`} key={found.item.id}>
              {found.item.cards.map((card) => (
                <div key={card}>{preferenceCard(card)}</div>
              ))}
            </div>
          ) : null}
        </UnsavedChangesContext.Provider>
      </div>

      <U6ConfirmationDialog
        cancelLabel="Stay"
        confirmLabel="Leave"
        description="A card here has changes that are not saved. Leave it and discard them?"
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (pending) {
            unsaved.current.clear()
            lastChosen = pending
            setChosenId(pending)
          }
          setPending(null)
        }}
        open={pending !== null}
        title="Leave without saving?"
      />
    </div>
  )
}
