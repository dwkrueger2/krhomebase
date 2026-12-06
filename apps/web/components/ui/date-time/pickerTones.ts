// file: apps/web/components/ui/date-time/pickerTones.ts
/**
 * The requester, Dec 6, 2026 (built in `apps/test` in web patch 661, moved here with plan stage D4). The looks the date
 * and time picker family shares, in its two tones, so the grid, the time box, the pop-ups and the key help of every
 * picker draw alike (AGENTS_05 rule 9: one treatment, used by several components of one family).
 *
 * - `page`: the ordinary `--kr-theme-*` tokens, so a picker follows the person's light or dark theme (forms, Billing,
 *   contacts, the filters).
 * - `work`: WorkStream's Communication Colors (`--kr-theme-communication-*`), always dark, as the WorkStream date pop-up
 *   (`WorkstreamWorkDate`, which the family replaced) the requester likes.
 *
 * Each look is one complete class string. Two color utilities on one element are settled by Tailwind's stylesheet
 * order, not the class order, so a state (chosen, today, bad) is its own string, never added beside the plain one.
 * Buttons change under the pointer (DESIGN.md, Buttons, "Hover"): `enabled:hover:`, the pointer hand, 100ms.
 */

/** Which colors a picker uses. */
export type PickerTone = 'page' | 'work'

/** The looks of one tone. */
export interface ToneStyles {
  popup: string
  field: string
  fieldBad: string
  heading: string
  select: string
  step: string
  weekday: string
  day: string
  dayOther: string
  dayToday: string
  dayChosen: string
  dayDisabled: string
  button: string
  toggle: string
  list: string
  option: string
  optionChosen: string
  chip: string
  chipChosen: string
  chipLocked: string
  note: string
  /** The help panel (`KRPickerHelp`) and its key table. */
  help: string
  helpTitle: string
  helpTh: string
  helpTd: string
}

const HOVER = 'cursor-pointer transition-colors duration-100'

/** The two tones' looks. */
export const PICKER_TONES: Record<PickerTone, ToneStyles> = {
  page: {
    popup: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) shadow-[0_8px_22px_rgba(0,30,58,.22)]',
    field: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] font-[600] tabular-nums text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active) disabled:opacity-60',
    fieldBad: 'rounded-[2px] border border-(--kr-theme-danger) bg-(--kr-theme-card-surface) text-[12px] font-[600] tabular-nums text-(color:--kr-theme-danger) outline-none ring-1 ring-(--kr-theme-danger)',
    heading: 'text-[11px] font-[800] text-(color:--kr-theme-text)',
    select: `${HOVER} rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[11px] font-[700] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active) enabled:hover:border-(--kr-theme-accent)`,
    step: `${HOVER} rounded-[2px] border border-transparent bg-transparent text-[12px] font-[800] leading-none text-(color:--kr-theme-text-muted) enabled:hover:border-(--kr-theme-line) enabled:hover:bg-(--kr-theme-muted-surface) enabled:hover:text-(color:--kr-theme-text) disabled:cursor-not-allowed disabled:opacity-40`,
    weekday: 'text-center text-[9px] font-[800] uppercase text-(color:--kr-theme-text-muted)',
    day: `${HOVER} rounded-[2px] border border-transparent bg-transparent text-[11px] leading-none tabular-nums text-(color:--kr-theme-text) enabled:hover:border-(--kr-theme-brand-primary-active) enabled:hover:bg-(--kr-theme-muted-surface)`,
    dayOther: `${HOVER} rounded-[2px] border border-transparent bg-transparent text-[11px] leading-none tabular-nums text-(color:--kr-theme-text-muted) opacity-70 enabled:hover:border-(--kr-theme-brand-primary-active) enabled:hover:bg-(--kr-theme-muted-surface)`,
    dayToday: `${HOVER} rounded-[2px] border border-(--kr-theme-brand-primary-active) bg-transparent text-[11px] font-[800] leading-none tabular-nums text-(color:--kr-theme-brand-primary-active) enabled:hover:bg-(--kr-theme-muted-surface)`,
    dayChosen: `${HOVER} rounded-[2px] border border-(--kr-theme-brand-primary-active) bg-(--kr-theme-brand-primary-active) text-[11px] font-[800] leading-none tabular-nums text-(color:--kr-theme-text-inverse) enabled:hover:brightness-110`,
    dayDisabled: 'cursor-not-allowed rounded-[2px] border border-transparent bg-transparent text-[11px] leading-none tabular-nums text-(color:--kr-theme-text-muted) opacity-35',
    button: `${HOVER} rounded-[2px] border border-(--kr-theme-line) bg-transparent text-[11px] font-[700] leading-none text-(color:--kr-theme-text) enabled:hover:border-(--kr-theme-button-primary-background) enabled:hover:bg-(--kr-theme-muted-surface) disabled:cursor-not-allowed disabled:opacity-50`,
    toggle: `${HOVER} rounded-[2px] border border-transparent bg-transparent text-(color:--kr-theme-text-muted) enabled:hover:border-(--kr-theme-accent) enabled:hover:bg-(--kr-theme-muted-surface) enabled:hover:text-(color:--kr-theme-text) disabled:cursor-not-allowed disabled:opacity-50`,
    list: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) shadow-[0_8px_22px_rgba(0,30,58,.22)]',
    option: `${HOVER} border-0 bg-transparent text-left text-[11px] leading-none tabular-nums text-(color:--kr-theme-text) hover:bg-(--kr-theme-table-row-hover)`,
    optionChosen: `${HOVER} border-0 bg-(--kr-theme-brand-primary-active) text-left text-[11px] font-[800] leading-none tabular-nums text-(color:--kr-theme-text-inverse)`,
    chip: `${HOVER} rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[11px] font-[700] leading-tight whitespace-nowrap text-(color:--kr-theme-text-muted) enabled:hover:border-(--kr-theme-button-primary-background) enabled:hover:bg-(--kr-theme-muted-surface) enabled:hover:text-(color:--kr-theme-text) disabled:cursor-not-allowed disabled:opacity-50`,
    chipChosen: `${HOVER} rounded-[2px] border border-(--kr-theme-brand-primary-active) bg-(--kr-theme-card-surface) text-[11px] font-[800] leading-tight whitespace-nowrap text-(color:--kr-theme-brand-primary-active) enabled:hover:bg-(--kr-theme-muted-surface) disabled:cursor-not-allowed disabled:opacity-50`,
    chipLocked: 'rounded-[2px] border border-dashed border-(--kr-theme-line) text-[11px] font-[700] leading-tight whitespace-nowrap text-(color:--kr-theme-text-muted)',
    note: 'text-[10px] leading-tight text-(color:--kr-theme-text-muted)',
    help: 'rounded-[3px] border border-(--kr-theme-brand-primary-active) bg-(--kr-theme-card-surface) shadow-[0_8px_22px_rgba(0,30,58,.28)]',
    helpTitle: 'text-[11px] font-[800] text-(color:--kr-theme-text)',
    helpTh: 'border-b border-(--kr-theme-line) text-left text-[10px] font-[800] text-(color:--kr-theme-text-muted)',
    helpTd: 'border-b border-(--kr-theme-line) align-top text-[10px] leading-[1.25] text-(color:--kr-theme-text)',
  },
  work: {
    popup: 'rounded-[3px] border border-(--kr-theme-communication-accent-strong) bg-(--kr-theme-communication-surface-raised) shadow-[0_6px_18px_rgba(0,0,0,.35)]',
    field: 'rounded-[3px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-composer-surface) text-[11px] tabular-nums text-(color:--kr-theme-communication-text) outline-none focus:border-(--kr-theme-communication-accent-strong)',
    fieldBad: 'rounded-[3px] border border-(--kr-theme-orange) bg-(--kr-theme-communication-composer-surface) text-[11px] tabular-nums text-(color:--kr-theme-communication-text) outline-none',
    heading: 'text-[11px] font-bold text-(color:--kr-theme-communication-text)',
    select: `${HOVER} rounded-[3px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-composer-surface) text-[11px] font-bold text-(color:--kr-theme-communication-text) outline-none focus:border-(--kr-theme-communication-accent-strong) enabled:hover:border-(--kr-theme-communication-accent-strong)`,
    step: `${HOVER} rounded-[3px] border-0 bg-transparent text-[12px] font-bold leading-none text-(color:--kr-theme-communication-text-muted) enabled:hover:bg-(--kr-theme-communication-reaction-surface) enabled:hover:text-(color:--kr-theme-communication-accent) disabled:cursor-not-allowed disabled:opacity-40`,
    weekday: 'text-center text-[10px] font-bold text-(color:--kr-theme-communication-text-subtle)',
    day: `${HOVER} rounded-[3px] border border-transparent bg-transparent text-[11px] leading-none tabular-nums text-(color:--kr-theme-communication-text) enabled:hover:border-(--kr-theme-communication-accent-strong)`,
    dayOther: `${HOVER} rounded-[3px] border border-transparent bg-transparent text-[11px] leading-none tabular-nums text-(color:--kr-theme-communication-text-subtle) enabled:hover:border-(--kr-theme-communication-accent-strong)`,
    dayToday: `${HOVER} rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-[11px] font-bold leading-none tabular-nums text-(color:--kr-theme-communication-text) enabled:hover:border-(--kr-theme-communication-accent-strong)`,
    dayChosen: `${HOVER} rounded-[3px] border border-(--kr-theme-communication-accent-strong) bg-(--kr-theme-communication-accent-strong) text-[11px] font-bold leading-none tabular-nums text-(color:--kr-theme-communication-surface-raised) enabled:hover:brightness-110`,
    dayDisabled: 'cursor-not-allowed rounded-[3px] border border-transparent bg-transparent text-[11px] leading-none tabular-nums text-(color:--kr-theme-communication-text-subtle) opacity-40',
    button: `${HOVER} rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-[11px] font-bold leading-none text-(color:--kr-theme-communication-text-muted) enabled:hover:border-(--kr-theme-communication-accent-strong) enabled:hover:text-(color:--kr-theme-communication-text) disabled:cursor-not-allowed disabled:opacity-50`,
    toggle: `${HOVER} rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-(color:--kr-theme-communication-text-muted) enabled:hover:border-(--kr-theme-communication-accent-strong) enabled:hover:text-(color:--kr-theme-communication-text)`,
    list: 'rounded-[3px] border border-(--kr-theme-communication-accent-strong) bg-(--kr-theme-communication-surface-raised) shadow-[0_4px_12px_rgba(0,0,0,.35)]',
    option: `${HOVER} border-0 bg-transparent text-left text-[11px] leading-none tabular-nums text-(color:--kr-theme-communication-text) hover:bg-(--kr-theme-communication-reaction-surface)`,
    optionChosen: `${HOVER} border-0 bg-(--kr-theme-communication-accent-strong) text-left text-[11px] font-bold leading-none tabular-nums text-(color:--kr-theme-communication-surface-raised)`,
    chip: `${HOVER} rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-[11px] font-bold leading-tight whitespace-nowrap text-(color:--kr-theme-communication-text-muted) enabled:hover:border-(--kr-theme-communication-accent-strong) enabled:hover:text-(color:--kr-theme-communication-text) disabled:cursor-not-allowed disabled:opacity-40`,
    chipChosen: `${HOVER} rounded-[3px] border border-(--kr-theme-communication-accent-strong) bg-transparent text-[11px] font-bold leading-tight whitespace-nowrap text-(color:--kr-theme-communication-accent) enabled:hover:text-(color:--kr-theme-communication-text) disabled:cursor-not-allowed disabled:opacity-40`,
    chipLocked: 'rounded-[3px] border border-dashed border-(--kr-theme-communication-line) text-[11px] font-bold leading-tight whitespace-nowrap text-(color:--kr-theme-communication-text-muted)',
    note: 'text-[10px] leading-tight text-(color:--kr-theme-communication-text-subtle)',
    help: 'rounded-[3px] border border-(--kr-theme-communication-accent-strong) bg-(--kr-theme-communication-surface-raised) shadow-[0_6px_18px_rgba(0,0,0,.45)]',
    helpTitle: 'text-[11px] font-bold text-(color:--kr-theme-communication-text)',
    helpTh: 'border-b border-(--kr-theme-communication-line) text-left text-[10px] font-bold text-(color:--kr-theme-communication-text-muted)',
    helpTd: 'border-b border-(--kr-theme-communication-line) align-top text-[10px] leading-[1.25] text-(color:--kr-theme-communication-text)',
  },
}
