'use client'
// file: apps/test/components/date-time-pickers/DatePickerGallery.client.tsx
/**
 * Development only (web patch 660; the requester, Dec 5, 2026: "Identify where we are inputting dates and make a plan
 * for a unified DTP or collection of DTP. Put the collection of DTP's on the /test route"). Every way KR Homebase takes a
 * date or a time today, drawn live side by side so their keys and looks can be compared. Each card names where the
 * picker is used, what it gives back and the keys it reads; the value it gives is shown under it. Nothing is saved.
 *
 * The plan for one family of pickers is `docs/16_Date_Time_Picker_Plan.md`.
 *
 * Moved Dec 6, 2026 (web patch 661) from `apps/test/date-time-pickers/` to this folder; it is drawn under the new family
 * on `/test/components/date-time-pickers` (`DateTimePickersPage`) for comparison.
 *
 * Drawn in the browser only: the pickers read the clock and the browser's time zone, which the server's draw would not
 * match.
 */

import { useEffect, useState, type ReactNode } from 'react'
import AccountingDatePicker from '@/features/billing/components/AccountingDatePicker.client'
import WorkstreamWorkDate from '@/features/communications/components/WorkstreamWorkDate.client'
import { TaskDueCell } from '@/features/tasks/components/TaskRowEditors.client'
import { localToday } from '@/features/tasks/taskRows'
import type { Task } from '@krhomebase/contracts'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  card: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  title: 'm-0 text-[13px] font-[850] text-(color:--kr-theme-text)',
  where: 'm-0 text-[11px] leading-[1.35] text-(color:--kr-theme-text-muted)',
  keys: 'm-0 text-[11px] leading-[1.35] text-(color:--kr-theme-text)',
  value: 'm-0 font-mono text-[11px] text-(color:--kr-theme-brand-primary-active)',
  native: 'h-[24px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) px-[5px] text-[12px] font-[600] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active)',
  accounting: 'h-[24px] w-full rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) px-[5px] text-[12px] font-[600] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active)',
  heading: 'm-0 text-[11px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted)',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  grid: 'gap-[8px] grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3',
  card: 'p-[8px] gap-[5px] grid content-start',
  control: 'py-[4px] gap-[6px] flex min-h-[34px] flex-wrap items-center',
  accounting: 'w-[150px]',
  section: 'gap-[6px] grid',
} as const

/** A made-up task for the due-date cell. */
const SAMPLE_TASK = { id: 'sample-task', taskNumber: 1, title: 'A made-up task', status: 'open', priority: 'normal', dueDate: null } as unknown as Task

/** One picker: its name, where it is used, its keys, the picker itself and what it gives back. */
function PickerCard({ children, keys, title, value, where }: { title: string; where: string; keys: string; value: string; children: ReactNode }) {
  return (
    <article className={`${LAYOUT_STYLES.card} ${STYLES.card}`} data-kr-element="test-date-picker-card">
      <h3 className={STYLES.title}>{title}</h3>
      <p className={STYLES.where}>{where}</p>
      <div className={LAYOUT_STYLES.control}>{children}</div>
      <p className={STYLES.keys}>{keys}</p>
      <p className={STYLES.value}>value: {value || '(empty)'}</p>
    </article>
  )
}

/** See the file comment. */
export default function DatePickerGallery() {
  const [billingDate, setBillingDate] = useState('')
  const [workDate, setWorkDate] = useState<string | null>(null)
  const [editDate, setEditDate] = useState<string | null>(null)
  const [due, setDue] = useState<string | null>(null)
  const [nativeDate, setNativeDate] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [today, setToday] = useState('')
  // In the browser only (see the file comment): today, and a saved entry's time for the editing card.
  useEffect(() => {
    setToday(localToday())
    setEditDate(new Date().toISOString())
  }, [])
  if (!today) return null

  return (
    <section aria-label="Date and time pickers" className={LAYOUT_STYLES.section} data-kr-element="test-date-picker-gallery">
      <h2 className={STYLES.heading}>Date and time pickers in use today</h2>
      <div className={LAYOUT_STYLES.grid}>
        <PickerCard
          keys="T today · M a month back · H a month ahead · Y a year back · R a year ahead (no + or −). Types 1204, 120426, 12/4/2026 or 2026-12-04; written as MM/DD/YYYY on leaving. The calendar button opens the browser's own calendar."
          title="Accounting date (Billing)"
          value={billingDate}
          where="AccountingDatePicker: Time and fee (billing-time-fee-date), the invoice date, Bill from plan, the register entry, Post Payment's posting date. Date only; MM/DD/YYYY."
        >
          <span className={LAYOUT_STYLES.accounting}>
            <AccountingDatePicker aria-label="Accounting date" className={STYLES.accounting} dataKrElement="test-accounting-date" value={billingDate} onChange={setBillingDate} />
          </span>
        </PickerCard>

        <PickerCard
          keys="In the pop-up: type “11/24 3pm” or “yesterday 9am” and Enter; Escape closes. The time box reads 4:02 PM, 4pm, 16:02 or 9a, with a half-hour list (Down arrow). No letter keys, no + or −. Never after today."
          title="Work date and time (WorkStream), adding"
          value={workDate ?? 'null (Now: the time of the save)'}
          where="WorkstreamWorkDate: workstream-work-date-editor on a new entry. Date and time; ISO in UTC, or Now."
        >
          <WorkstreamWorkDate allowNow value={workDate} onChange={setWorkDate} />
        </PickerCard>

        <PickerCard
          keys="The same pop-up, editing a saved entry: Now picks the current time. A locked entry (written by KR Homebase) shows a padlock and no pop-up."
          title="Work date and time (WorkStream), editing"
          value={editDate ?? 'null'}
          where="WorkstreamWorkDate with allowNow off, and locked."
        >
          <WorkstreamWorkDate allowNow={false} value={editDate} onChange={setEditDate} />
          <WorkstreamWorkDate allowNow={false} locked value={editDate} onChange={setEditDate} />
        </PickerCard>

        <PickerCard
          keys="A button opens Today, Tomorrow, Next week, No date and a browser date box; Enter saves a whole date, and a whole typed date saves itself after 0.9 seconds."
          title="Task due date"
          value={due ?? 'null (no date)'}
          where="TaskDueCell: task-row-due in the task lists, the task card, the WorkStream task strip. Date only; YYYY-MM-DD."
        >
          <TaskDueCell canWrite full task={{ ...SAMPLE_TASK, dueDate: due } as Task} today={today} onChange={setDue} />
        </PickerCard>

        <PickerCard
          keys="The browser's own keys: arrows step the part in focus, digits type it; the calendar is the browser's. No T, no words, no shortcut keys."
          title="Browser date box"
          value={nativeDate}
          where="input type=date: date of birth and formation date (contacts), matter opened, task create, bar admissions, pay period, employee documents, the billing note test. YYYY-MM-DD."
        >
          <input aria-label="Browser date" className={STYLES.native} data-kr-element="test-native-date" type="date" value={nativeDate} onChange={(event) => setNativeDate(event.target.value)} />
        </PickerCard>

        <PickerCard
          keys="Two browser date boxes, From and To; turned into a time range by the filter."
          title="Date range (WorkStream filters)"
          value={from || to ? `${from || '…'} to ${to || '…'}` : ''}
          where="WorkstreamMoreFilters: From and To. YYYY-MM-DD each."
        >
          <input aria-label="From" className={STYLES.native} type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          <input aria-label="To" className={STYLES.native} type="date" value={to} onChange={(event) => setTo(event.target.value)} />
        </PickerCard>
      </div>
      <p className={STYLES.where}>
        Also typed as text, not drawn here: Attendance's time card cells and the Missed punch time (“11:59 PM”, am or pm required); the holiday calendar uses month and day lists.
      </p>
    </section>
  )
}
