'use client'
// file: apps/web/features/communications/components/WorkstreamMoreFilters.client.tsx
/**
 * More filters (web patch 633, the requester, Dec 2, 2026): one button beside Collapsed view. Pointing at it opens a small
 * menu; a press on a line turns that filter on or off and the menu stays, so several can be set. Nothing spills onto the
 * screen: while filters are on, the button is orange with their number, its tip names them, and "All activity" is not lit.
 *
 * The menu closes a moment after the pointer leaves it, with Escape, or with a press elsewhere; a press on the button keeps
 * it open until it is pressed again (touch and keyboard use that). It is drawn into the page body, so the filter bar does
 * not cut it.
 *
 * Dec 4, 2026 (FB-0030, web patch 649): given `matters` (a client's WorkStream tab), the menu starts with **Matter**: the
 * client's matters, `.0` first, one at a time.
 *
 * Dec 6, 2026 (date and time picker plan, stage D6, the requester): From and To are the family's date picker without a
 * time (`KRDateTimePicker withTime={false}`, WorkStream's look, in place of two browser date boxes), To no earlier than
 * From and From no later than To. Their pop-ups are drawn into the page body beside the menu (`layer="portal"`), so the
 * menu treats a press or the keyboard inside one as inside itself (`isInPickerLayer`), and an Escape a pop-up used for
 * itself (`defaultPrevented`) leaves the menu open.
 *
 * Dec 9, 2026 (practice accounts, docs/19, web patch 698): **Practice accounts**, the last switch before the dates,
 * shows the entries of practice accounts (left out otherwise), with a short striped mark so it reads as theirs.
 *
 * Dec 13, 2026 (web patch 706, the requester: the Practice accounts line could not be reached on a client's tab): the menu
 * always fits the window (`menuPlace`). It opens under the button, or above it when there is more room there, is no taller
 * than that room, and scrolls inside. `clearTo`: what "Clear these filters" goes back to (a practice client's own tab
 * starts with Practice accounts on).
 */

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import KRDateTimePicker from '@/components/ui/date-time/KRDateTimePicker.client'
import { isInPickerLayer } from '@/components/ui/date-time/KRPickerLayer.client'
import { moreFilterCount, moreFilterWords, NO_MORE_FILTERS, sameMoreFilters, type WorkstreamMoreFilters as Filters, type WorkstreamWhen } from '../workstreamFilters'
import communicationColors from './Communications.module.css'

const STYLES = {
  button: 'h-[24px] cursor-pointer rounded-[3px] border text-[11px] font-bold leading-tight',
  idle: 'border-(--kr-theme-communication-text-muted) bg-transparent text-(color:--kr-theme-communication-text-muted) hover:bg-(--kr-theme-communication-reaction-surface)',
  on: 'border-(--kr-theme-orange) bg-(--kr-theme-orange) text-white',
  menu: 'rounded-[4px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface-raised) font-(family-name:--kr-theme-font-body) text-[12px] text-(color:--kr-theme-communication-text) shadow-[0_8px_24px_rgba(0,0,0,0.5)] [color-scheme:dark]',
  heading: 'text-[10px] font-[800] uppercase tracking-[0.06em] text-(color:--kr-theme-communication-text-subtle)',
  rule: 'border-t border-(--kr-theme-communication-line)',
  item: 'cursor-pointer rounded-[2px] border-0 bg-transparent text-left text-[12px] text-(color:--kr-theme-communication-text) hover:bg-(--kr-theme-communication-reaction-surface) focus-visible:outline-2 focus-visible:outline-(--kr-theme-communication-accent-strong)',
  itemOn: 'cursor-pointer rounded-[2px] border-0 bg-transparent text-left text-[12px] font-[800] text-(color:--kr-theme-communication-accent) hover:bg-(--kr-theme-communication-reaction-surface) focus-visible:outline-2 focus-visible:outline-(--kr-theme-communication-accent-strong)',
  icon: 'size-[10px]',
  marked: `border-l-[4px] border-(--kr-theme-practice-red,#c8102e) [border-image:repeating-linear-gradient(180deg,var(--kr-theme-practice-green,#15803d)_0_4px,var(--kr-theme-practice-red,#c8102e)_4px_8px)_1]`,
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

const LAYOUT_STYLES = {
  button: 'px-[6px] gap-[3px] inline-flex items-center',
  menu: 'p-[4px] gap-[1px] fixed z-[950] grid w-[210px] overflow-y-auto',
  heading: 'm-0 px-[4px] pt-[3px]',
  item: 'px-[4px] py-0 gap-[4px] grid min-h-[20px] grid-cols-[12px_minmax(0,1fr)] items-center',
  words: 'truncate',
  // The practice switch's words carry the candy-cane edge (web patch 698).
  marked: 'pl-[6px]',
  // Each date beside its word, so the year is never cut off.
  dates: 'px-[4px] py-[2px] gap-x-[4px] gap-y-[2px] grid grid-cols-[32px_minmax(0,1fr)] items-center',
  rule: 'mt-[2px] pt-[2px]',
} as const

const OPEN_AFTER_MS = 120
const CLOSE_AFTER_MS = 350
const DAYS: ReadonlyArray<{ days: 14 | 30 | 60; label: string }> = [
  { days: 14, label: 'Last 2 weeks' },
  { days: 30, label: 'Last 30 days' },
  { days: 60, label: 'Last 60 days' },
]

/** The least height worth opening the menu in under the button, when there is more room above it. */
const MENU_COMFORTABLE_HEIGHT = 420

/** Where the menu goes: its left edge, and either its top or its bottom, with the height it may take. */
export interface MenuPlace {
  left: number
  maxHeight: number
  top?: number
  bottom?: number
}

/**
 * The menu's place in the window (web patch 706): under the button when there is room for it, or as much as above;
 * otherwise above. Never taller than the room on that side, so its last line can always be scrolled to.
 */
export function menuPlace(button: { left: number; top: number; bottom: number }, view: { width: number; height: number }): MenuPlace {
  const left = Math.max(4, Math.min(button.left, view.width - 216))
  const below = view.height - button.bottom - 3 - 8
  const above = button.top - 3 - 8
  return below >= MENU_COMFORTABLE_HEIGHT || below >= above ? { left, top: button.bottom + 3, maxHeight: Math.max(80, below) } : { left, bottom: view.height - button.top + 3, maxHeight: Math.max(80, above) }
}

export interface WorkstreamMoreFiltersProps {
  filters: Filters
  /** What "Clear these filters" goes back to; no filter when left out. */
  clearTo?: Filters
  onChange: (filters: Filters) => void
  /** The staff ("SAM1 - Sam Staff"). */
  staff: ReadonlyArray<{ id: string; label: string }>
  /** The client's matters, `.0` first (a client's WorkStream tab, FB-0030); left out, no Matter filter. */
  matters?: ReadonlyArray<{ id: string; number: string; title: string }>
}

/** One line of the menu. */
function Item({ label, marked = false, on, onPress }: { label: string; marked?: boolean; on: boolean; onPress: () => void }) {
  return (
    <button aria-checked={on} className={`${LAYOUT_STYLES.item} ${on ? STYLES.itemOn : STYLES.item}`} data-kr-element={marked ? 'workstream-filter-practice' : undefined} role="menuitemcheckbox" type="button" onClick={onPress}>
      {on ? <KRHomebaseIcon className={STYLES.icon} name="check" /> : <span />}
      <span className={`${LAYOUT_STYLES.words} ${marked ? `${LAYOUT_STYLES.marked} ${STYLES.marked}` : ''}`}>{label}</span>
    </button>
  )
}

/** Draws the button, and the menu while it is open. */
export default function WorkstreamMoreFilters({ clearTo = NO_MORE_FILTERS, filters, matters, onChange, staff }: WorkstreamMoreFiltersProps) {
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const timer = useRef(0)
  const [open, setOpen] = useState<'no' | 'hover' | 'kept'>('no')
  const [at, setAt] = useState<MenuPlace>({ left: 0, top: 0, maxHeight: 0 })
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const count = moreFilterCount(filters)
  const nameOf = (userId: string): string => staff.find((user) => user.id === userId)?.label.split(' - ').pop() ?? 'one person'
  const words = moreFilterWords(filters, nameOf, (matterId) => matters?.find((matter) => matter.id === matterId)?.number ?? 'one matter')
  const own = filters.when && 'from' in filters.when ? filters.when : { from: '', to: '' }

  function show(how: 'hover' | 'kept'): void {
    window.clearTimeout(timer.current)
    const box = button.current?.getBoundingClientRect()
    const view = button.current?.ownerDocument.defaultView
    if (!box || !view) return
    setAt(menuPlace(box, { width: view.innerWidth, height: view.innerHeight }))
    setOpen((current) => (current === 'kept' ? 'kept' : how))
  }
  function later(run: () => void, wait: number): void {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(run, wait)
  }
  function leave(): void {
    // Typing a date keeps it; so does a press on the button.
    later(() => setOpen((current) => (current === 'hover' && !menu.current?.contains(menu.current.ownerDocument.activeElement) && !isInPickerLayer(menu.current?.ownerDocument.activeElement ?? null) ? 'no' : current)), CLOSE_AFTER_MS)
  }

  useEffect(() => {
    const page = button.current?.ownerDocument
    if (open === 'no' || !page) return undefined
    const onPress = (event: Event): void => {
      const target = event.target as Node
      if (!menu.current?.contains(target) && !button.current?.contains(target) && !isInPickerLayer(target)) setOpen('no')
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      setOpen('no')
      button.current?.focus()
    }
    page.addEventListener('pointerdown', onPress, { capture: true })
    page.addEventListener('keydown', onKey)
    return () => {
      page.removeEventListener('pointerdown', onPress, { capture: true })
      page.removeEventListener('keydown', onKey)
    }
  }, [open])

  const set = (fields: Partial<Filters>): void => onChange({ ...filters, ...fields })
  const setWhen = (when: WorkstreamWhen | null): void => set({ when })
  function setOwn(dates: { from: string; to: string }): void {
    setWhen(dates.from || dates.to ? dates : null)
  }

  return (
    <>
      <button
        aria-expanded={open !== 'no'}
        aria-haspopup="menu"
        className={`${LAYOUT_STYLES.button} ${STYLES.button} ${count ? STYLES.on : STYLES.idle}`}
        data-kr-action="workstream-more-filters"
        data-kr-element="workstream-more-filters"
        data-kr-count={count}
        ref={button}
        title={count ? `Filters on: ${words.join(', ')}` : undefined}
        type="button"
        onClick={() => (open === 'kept' ? setOpen('no') : show('kept'))}
        onMouseEnter={() => later(() => show('hover'), OPEN_AFTER_MS)}
        onMouseLeave={leave}
      >
        {count ? `More filters · ${count}` : 'More filters'}
      </button>
      {open !== 'no' && button.current
        ? createPortal(
            <div data-kr-theme-scope="krhomebase">
              <div
                aria-label="More filters"
                className={`${LAYOUT_STYLES.menu} ${STYLES.menu} ${communicationColors.panelColors}`}
                data-kr-element="workstream-more-filters-menu"
                ref={menu}
                role="menu"
                style={at}
                onMouseEnter={() => window.clearTimeout(timer.current)}
                onMouseLeave={leave}
              >
                {/* Matter (a client's WorkStream tab only, FB-0030): one at a time */}
                {matters?.length ? (
                  <>
                    <p className={`${LAYOUT_STYLES.heading} ${STYLES.heading}`}>Matter</p>
                    {matters.map((matter) => (
                      <Item key={matter.id} label={`${matter.number} ${matter.title}`} on={filters.matterId === matter.id} onPress={() => set({ matterId: filters.matterId === matter.id ? null : matter.id })} />
                    ))}
                  </>
                ) : null}
                {/* Who */}
                <p className={`${LAYOUT_STYLES.heading} ${STYLES.heading} ${matters?.length ? `${LAYOUT_STYLES.rule} ${STYLES.rule}` : ''}`}>Entered by</p>
                {staff.map((user) => (
                  <Item key={user.id} label={user.label.split(' - ').pop()!} on={filters.enteredBy === user.id} onPress={() => set({ enteredBy: filters.enteredBy === user.id ? null : user.id })} />
                ))}
                <div className={`${LAYOUT_STYLES.rule} ${STYLES.rule}`}>
                  <Item label="Mentions me" on={filters.mentionsMe} onPress={() => set({ mentionsMe: !filters.mentionsMe })} />
                  <Item label="Assigned to me" on={filters.assignedToMe} onPress={() => set({ assignedToMe: !filters.assignedToMe })} />
                  <Item label="Has open tasks" on={filters.openTasks} onPress={() => set({ openTasks: !filters.openTasks })} />
                  {/* Practice accounts (docs/19): their entries show only while this is on. */}
                  <Item label="Practice accounts" marked on={filters.practice} onPress={() => set({ practice: !filters.practice })} />
                </div>
                {/* Proposals (web patch 724, docs/30): the firm feed only, where many people's proposals meet */}
                {matters ? null : (
                  <div className={`${LAYOUT_STYLES.rule} ${STYLES.rule}`} data-kr-element="workstream-filter-proposals">
                    <Item label="Proposal notices only" on={filters.proposals} onPress={() => set({ proposals: !filters.proposals, hideOpenProposals: false })} />
                    <Item label="Without open proposals" on={filters.hideOpenProposals} onPress={() => set({ hideOpenProposals: !filters.hideOpenProposals, proposals: false })} />
                  </div>
                )}
                {/* When: one at a time, or the person's own dates */}
                <div className={`${LAYOUT_STYLES.rule} ${STYLES.rule}`}>
                  {DAYS.map(({ days, label }) => {
                    const on = Boolean(filters.when && 'days' in filters.when && filters.when.days === days)
                    return <Item key={days} label={label} on={on} onPress={() => setWhen(on ? null : { days })} />
                  })}
                  <div className={LAYOUT_STYLES.dates}>
                    <span>From</span>
                    <KRDateTimePicker aria-label="From" emptyLabel="Any" layer="portal" limits={own.to ? { max: own.to } : undefined} markerElement="workstream-filter-from" value={own.from || null} withTime={false} onChange={(from) => setOwn({ ...own, from: from ?? '' })} />
                    <span>To</span>
                    <KRDateTimePicker aria-label="To" emptyLabel="Any" layer="portal" limits={own.from ? { min: own.from } : undefined} markerElement="workstream-filter-to" value={own.to || null} withTime={false} onChange={(to) => setOwn({ ...own, to: to ?? '' })} />
                  </div>
                </div>
                {count && !sameMoreFilters(filters, clearTo) ? (
                  <div className={`${LAYOUT_STYLES.rule} ${STYLES.rule}`}>
                    <button className={`${LAYOUT_STYLES.item} ${STYLES.item}`} data-kr-action="clear-more-filters" role="menuitem" type="button" onClick={() => onChange(clearTo)}>
                      <KRHomebaseIcon className={STYLES.icon} name="close" />
                      <span>Clear these filters</span>
                    </button>
                  </div>
                ) : null}
              </div>
            </div>,
            button.current.ownerDocument.body,
          )
        : null}
    </>
  )
}
