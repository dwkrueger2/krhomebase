'use client'
// file: apps/web/features/communications/components/WorkstreamTypeButtons.client.tsx
/**
 * The seven WorkStream type buttons (Phone Call, Email Note, Note, Task, Received files, Sent files, Work in progress),
 * drawn the same way everywhere (web patch 596, the requester, Nov 30, 2026: "bring the filters ... into a component so
 * that DRY principle applies"). Before, three copies drifted apart:
 *  - the Workstream section's filter row (`CommunicationActivityFilters`);
 *  - the client WorkStream tab's SHOW row (`WorkstreamActivityLedger`), which had no icons, chose one type at a time,
 *    and whose pressed "All activity" was unreadable (two text colors on one button: Tailwind's stylesheet order, not
 *    the class order, kept the muted one);
 *  - the composer's "Log as" buttons (`WorkStreamEntrySelector`), the look the requester preferred (web patch 590).
 *
 * Every button now has the type's icon, its colors (`ACTIVITY_TYPE_STYLES`, the panel's custom properties, so the
 * parent carries `panelColors`), and the patch 590 look: a chosen button doubles its border inside and brightens; an
 * unchosen one is dimmed a little. Shadows, a filter and opacity only, so nothing moves. Each button gets exactly one
 * color set, never two.
 *
 * Filters pass `all` for the "All activity" button (pressed while no type is chosen). The buttons are drawn as a
 * fragment, so the parent's row lays them out beside its own label and controls.
 */

import { WORKSTREAM_COMMUNICATION_ACTIVITY_OPTIONS, type WorkstreamCommunicationActivityType } from '../communicationTypes'
import CommunicationActivityIcon, { ACTIVITY_TYPE_STYLES } from './CommunicationActivityIcon.client'

export interface WorkstreamTypeButtonsProps {
  /** The chosen types (a filter: the shown ones, empty for All; the composer: the entry's types). */
  chosen: readonly WorkstreamCommunicationActivityType[]
  /** A type button was pressed. */
  onToggle: (type: WorkstreamCommunicationActivityType) => void
  /** Filters only: the "All activity" button, pressed while `pressed` is true. */
  all?: { pressed: boolean; onPress: () => void }
  /** `data-kr-element` of each type button (and of All). */
  markerElement: string
  disabled?: boolean
  /** A tip for a type button (the composer's slash command). */
  titleFor?: (type: WorkstreamCommunicationActivityType) => string | undefined
}

/** Color, type, border, and general-esthetic utilities. */
export const WORKSTREAM_TYPE_BUTTON_STYLES = {
  /** Size and shape only; the colors come from the type's own set, so they never compete. */
  button: 'cursor-pointer rounded-[3px] border text-[11px] font-bold leading-tight disabled:cursor-not-allowed disabled:opacity-50',
  /** Chosen (web patch 590): an inner 1px line in the type's text color doubles the border, and the fill brightens. */
  chosenRing: 'shadow-[inset_0_0_0_1px_currentColor,0_0_0_1px_var(--kr-theme-communication-accent-strong)] brightness-[1.25]',
  /** Unchosen: dimmed a little so the chosen ones stand apart. */
  idle: 'opacity-[0.72] hover:opacity-100',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  button: 'px-[6px] h-[24px] gap-[3px] inline-flex items-center',
} as const

/** The class of one button: its shape, then exactly one color set (chosen or idle). */
function buttonClass(look: { idle: string; active: string }, chosen: boolean): string {
  const S = WORKSTREAM_TYPE_BUTTON_STYLES
  return `${LAYOUT_STYLES.button} ${S.button} ${chosen ? `${look.active} ${S.chosenRing}` : `${look.idle} ${S.idle}`}`
}

/** Draws All (when given) and the seven type buttons. */
export default function WorkstreamTypeButtons({ all, chosen, disabled = false, markerElement, onToggle, titleFor }: WorkstreamTypeButtonsProps) {
  return (
    <>
      {all ? (
        <button aria-pressed={all.pressed} className={buttonClass(ACTIVITY_TYPE_STYLES.all, all.pressed)} data-kr-element={markerElement} data-kr-workstream-activity-type="all" disabled={disabled} type="button" onClick={all.onPress}>
          All activity
        </button>
      ) : null}
      {WORKSTREAM_COMMUNICATION_ACTIVITY_OPTIONS.map((option) => {
        const isChosen = chosen.includes(option.value)
        const title = titleFor?.(option.value)
        return (
          <button
            aria-label={title ? `${option.label}. ${title}` : undefined}
            aria-pressed={isChosen}
            className={buttonClass(ACTIVITY_TYPE_STYLES[option.value], isChosen)}
            data-kr-element={markerElement}
            data-kr-workstream-activity-type={option.value}
            disabled={disabled}
            key={option.value}
            title={title}
            type="button"
            onClick={() => onToggle(option.value)}
          >
            <CommunicationActivityIcon name={option.icon} />
            {option.label}
          </button>
        )
      })}
    </>
  )
}

/**
 * A filter's next choice after a type button (multi-select, as the Workstream section has done since Nov 13, 2026):
 * a type is added or removed, kept in the buttons' order; removing the last one goes back to All (empty).
 */
export function toggledTypes(chosen: readonly WorkstreamCommunicationActivityType[], type: WorkstreamCommunicationActivityType): WorkstreamCommunicationActivityType[] {
  const next = chosen.includes(type) ? chosen.filter((item) => item !== type) : [...chosen, type]
  return WORKSTREAM_COMMUNICATION_ACTIVITY_OPTIONS.map((option) => option.value).filter((item) => next.includes(item))
}
