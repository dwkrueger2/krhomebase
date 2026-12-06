'use client'
// file: apps/test/components/date-time-pickers/DateTimePickerGallery.client.tsx
/**
 * Development only (web patch 661; the requester, Dec 6, 2026). The new date and time picker family, drawn live: each
 * picker in a card that says what it is, which picker in use today it would replace, its keys, and the value it gives
 * the screen (shown under it as it changes). Nothing is saved. The pickers in use today are drawn under it
 * (`DatePickerGallery`) for comparison, by `DateTimePickersPage`.
 *
 * Drawn in the browser only: the pickers read the clock, which the server's draw would not match.
 */

import { useEffect, useState, type ReactNode } from 'react'
import { DATE_KEYS_TIP, firmToday, formatDisplayDate, isoToWall, TIME_KEYS_TIP } from './dateTimeRules'
import KRDatePicker from './KRDatePicker.client'
import KRDateTimePicker from './KRDateTimePicker.client'
import KRTaskDuePicker from './KRTaskDuePicker.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  card: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  workCard: 'rounded-[2px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface)',
  title: 'm-0 text-[13px] font-[850] text-(color:--kr-theme-text)',
  workTitle: 'm-0 text-[13px] font-[850] text-(color:--kr-theme-communication-text)',
  where: 'm-0 text-[11px] leading-[1.3] text-(color:--kr-theme-text-muted)',
  workWhere: 'm-0 text-[11px] leading-[1.3] text-(color:--kr-theme-communication-text-muted)',
  keys: 'm-0 text-[11px] leading-[1.3] text-(color:--kr-theme-text)',
  workKeys: 'm-0 text-[11px] leading-[1.3] text-(color:--kr-theme-communication-text)',
  value: 'm-0 font-mono text-[11px] text-(color:--kr-theme-brand-primary-active)',
  workValue: 'm-0 font-mono text-[11px] text-(color:--kr-theme-communication-accent)',
  heading: 'm-0 text-[11px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted)',
  label: 'text-[11px] font-[700] text-(color:--kr-theme-text-muted)',
  workLabel: 'text-[11px] font-[700] text-(color:--kr-theme-communication-text-muted)',
  table: 'w-full border-collapse text-[11px] leading-tight text-(color:--kr-theme-text)',
  th: 'px-[4px] py-[2px] border-b border-(--kr-theme-line) text-left font-[800] text-(color:--kr-theme-text-muted)',
  td: 'px-[4px] py-[1px] border-b border-(--kr-theme-line) align-top',
  kbd: 'font-mono font-[700]',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  section: 'gap-[6px] grid',
  grid: 'gap-[8px] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
  card: 'p-[8px] gap-[4px] grid content-start',
  control: 'py-[3px] gap-[6px] flex min-h-[30px] flex-wrap items-center',
  pair: 'gap-[3px] inline-flex items-center',
} as const

/** One picker's card: its name, what it replaces, the picker, its keys and the value it gives. */
function PickerCard({ children, keys, title, value, where, work = false }: { title: string; where: string; keys: string; value: string; children: ReactNode; work?: boolean }) {
  return (
    <article className={`${LAYOUT_STYLES.card} ${work ? STYLES.workCard : STYLES.card}`} data-kr-element="test-dtp-card">
      <h3 className={work ? STYLES.workTitle : STYLES.title}>{title}</h3>
      <p className={work ? STYLES.workWhere : STYLES.where}>{where}</p>
      <div className={LAYOUT_STYLES.control}>{children}</div>
      <p className={work ? STYLES.workKeys : STYLES.keys}>{keys}</p>
      <p className={work ? STYLES.workValue : STYLES.value}>value: {value || '(empty)'}</p>
    </article>
  )
}

/** The keys as built, for the requester to check (`readPickerKey`, `applyDateKey`, `applyTimeKey`). */
const KEY_ROWS: Array<[string, string, string]> = [
  ['T', 'today', 'now'],
  ['M / H', 'first / end of the month (again: the month before / after)', 'typed (am, pm)'],
  ['Y / R', 'first / end of the year (again: the year before / after)', 'typed'],
  ['+ or =, ↑', 'a day on', 'an hour on'],
  ['−, ↓', 'a day back (typed inside a date being typed)', 'an hour back'],
  ['Alt + / Alt −', '(the browser\'s)', 'a minute on / back'],
  ['Ctrl + / Ctrl −', 'the browser\'s zoom', 'the browser\'s zoom'],
  ['Enter', 'take the typed text', 'take the typed time'],
  ['Escape', 'close the calendar, else put the date back', 'put the time back, then close the pop-up and put its value back'],
]

/** See the file comment. */
export default function DateTimePickerGallery() {
  const [today, setToday] = useState('')
  const [accounting, setAccounting] = useState('')
  const [birth, setBirth] = useState('')
  const [opened, setOpened] = useState('')
  const [adding, setAdding] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [pageTone, setPageTone] = useState<string | null>(null)
  const [from, setFrom] = useState<string | null>(null)
  const [to, setTo] = useState<string | null>(null)
  const [due, setDue] = useState<string | null>(null)
  // In the browser only (see the file comment): today, and a saved entry's time for the editing card.
  useEffect(() => {
    setToday(firmToday())
    setEditing(new Date(Date.now() - 26 * 3600 * 1000).toISOString())
  }, [])
  if (!today) return null

  const isoValue = (iso: string | null, empty: string) => (iso ? `${iso}  (Central: ${isoToWall(iso)})` : empty)

  return (
    <section aria-label="The new date and time pickers" className={LAYOUT_STYLES.section} data-kr-element="test-dtp-gallery">
      <h2 className={STYLES.heading}>The new family (web patch 661): today is {formatDisplayDate(today)}, Central Time</h2>
      <div className={LAYOUT_STYLES.grid}>
        <PickerCard
          keys={`${DATE_KEYS_TIP}. The calendar button (or Alt + ↓) opens the condensed calendar.`}
          title="KRDatePicker: the Accounting DTP"
          value={accounting ? `${accounting}  (Billing would send ${formatDisplayDate(accounting)})` : ''}
          where="Would replace AccountingDatePicker: Time and fee (billing-time-fee-date), the invoice date, Bill from plan, the register entry, Post Payment's posting date."
        >
          <KRDatePicker aria-label="Accounting date" dataKrElement="test-dtp-accounting" value={accounting} onChange={setAccounting} />
        </PickerCard>

        <PickerCard
          keys="The same keys. Two-digit years fall in the past here (4/12/61 is 1961); the calendar's month and year lists reach back 120 years. Nothing after today."
          title="KRDatePicker: date of birth"
          value={birth}
          where="Would replace input type=date for the date of birth and the formation date (contacts)."
        >
          <KRDatePicker aria-label="Date of birth" dataKrElement="test-dtp-birth" limits={{ min: '1900-01-01', max: today }} value={birth} onChange={setBirth} />
        </PickerCard>

        <PickerCard
          keys="The same keys and calendar, for any other date box."
          title="KRDatePicker: in place of a browser date box"
          value={opened}
          where="Would replace input type=date: matter opened, task create, bar admissions, pay period, employee documents, the billing note test."
        >
          <KRDatePicker aria-label="Matter opened" dataKrElement="test-dtp-native" value={opened} onChange={setOpened} />
        </PickerCard>

        <PickerCard
          work
          keys={`Typing line: 11/24 3pm, yesterday 9am, Enter. Date keys while the line is all selected. Time box: ${TIME_KEYS_TIP}. Escape puts back the value the pop-up opened with.`}
          title="KRDateTimePicker: adding a work date"
          value={isoValue(adding, 'null (Now: the time of the save)')}
          where="Would replace WorkstreamWorkDate on a new entry (allowNow, noFuture). ISO time in UTC, or null."
        >
          <KRDateTimePicker allowNow aria-label="When the work was done" noFuture value={adding} onChange={setAdding} />
        </PickerCard>

        <PickerCard
          work
          keys="The same pop-up for a saved entry: Now gives the current time. Locked (an entry KR Homebase wrote) shows a padlock and no pop-up."
          title="KRDateTimePicker: editing a work date"
          value={isoValue(editing, 'null')}
          where="Would replace WorkstreamWorkDate with allowNow off, and locked."
        >
          <KRDateTimePicker allowNow={false} aria-label="When the work was done" noFuture value={editing} onChange={setEditing} />
          <KRDateTimePicker allowNow={false} aria-label="When the work was done" locked value={editing} onChange={setEditing} />
        </PickerCard>

        <PickerCard
          work
          keys="A date alone (withTime={false}): the typing line, the grid (a day closes it), Today and Clear. To cannot be before From."
          title="KRDateTimePicker: a date range"
          value={from || to ? `${from ?? '…'} to ${to ?? '…'}` : ''}
          where="Would replace the WorkStream filters' From and To (two browser date boxes). YYYY-MM-DD or null each."
        >
          <span className={LAYOUT_STYLES.pair}>
            <span className={STYLES.workLabel}>From</span>
            <KRDateTimePicker aria-label="From" emptyLabel="Any" limits={to ? { max: to } : undefined} value={from} withTime={false} onChange={setFrom} />
          </span>
          <span className={LAYOUT_STYLES.pair}>
            <span className={STYLES.workLabel}>To</span>
            <KRDateTimePicker aria-label="To" emptyLabel="Any" limits={from ? { min: from } : undefined} value={to} withTime={false} onChange={setTo} />
          </span>
        </PickerCard>

        <PickerCard
          keys="On the button: T today, + and − a day, Delete no date, ↓ or Enter opens the choices (↑ ↓ move, Escape closes). Pick a date... opens the date pop-up."
          title="KRTaskDuePicker"
          value={due ?? 'null (no date)'}
          where="Would replace TaskDueCell's choices and browser date box: the task lists, the task card, the WorkStream task strip. YYYY-MM-DD or null."
        >
          <KRTaskDuePicker aria-label="Due date" value={due} onChange={setDue} />
          <KRTaskDuePicker aria-label="Due date" tone="work" value={due} onChange={setDue} />
        </PickerCard>

        <PickerCard
          keys="The WorkStream layout in the page's own colors (tone=page): it follows the light or dark switch above, where the work tone is always dark."
          title="KRDateTimePicker: page tone"
          value={isoValue(pageTone, 'null (Now)')}
          where="For a date and time on an ordinary form (none today; Attendance's typed times are left alone)."
        >
          <KRDateTimePicker allowNow aria-label="Date and time" tone="page" value={pageTone} onChange={setPageTone} />
        </PickerCard>

        {/* The keys as built: one table for the whole family */}
        <article className={`${LAYOUT_STYLES.card} ${STYLES.card}`} data-kr-element="test-dtp-keys">
          <h3 className={STYLES.title}>The keys, as built</h3>
          <table className={STYLES.table}>
            <thead>
              <tr>
                <th className={STYLES.th}>Key</th>
                <th className={STYLES.th}>Date box</th>
                <th className={STYLES.th}>Time box</th>
              </tr>
            </thead>
            <tbody>
              {KEY_ROWS.map(([key, date, time]) => (
                <tr key={key}>
                  <td className={`${STYLES.td} ${STYLES.kbd}`}>{key}</td>
                  <td className={STYLES.td}>{date}</td>
                  <td className={STYLES.td}>{time}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </article>
      </div>
    </section>
  )
}
