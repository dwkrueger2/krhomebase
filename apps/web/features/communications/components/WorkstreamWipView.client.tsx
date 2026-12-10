'use client'
// file: apps/web/features/communications/components/WorkstreamWipView.client.tsx
/**
 * The WIP view (docs/21_WorkStream_WIP_Plan.md, stage B; B003, the requester, Dec 9, 2026): "Now the WIP button will
 * display something different. It will display the billing entries made ... if it repeats the same client account lets
 * just summarize a row ... 'DWK1 Created 10 billings for client 090 totaling X hrs and $Y' Then when clicking this
 * entry or row it will go straight to the clients Time and Fees entry for review."
 *
 *  - Shown in place of the entries while WIP is the one type chosen (`showsWipView`), in the Workstream section (the
 *    firm, or the client chosen in the composer) and on a client's WorkStream tab (that client only).
 *  - One row for each person, client and day (Central Time; the requester's answer "Same person, client, day"), newest
 *    first, read from `GET /v1/billing/wip` (`fetchBillingWip`): the last 7, 30 (the default), 90 or 365 days.
 *  - A row opens the client's Billing at Time & Fees (`requestBillingTab`, `openBillingClient`).
 *
 * Read only; nothing is written. Communication Colors (the dark surface); Density Contract (rows about 20px).
 */

import { useCallback, useEffect, useState } from 'react'
import type { BillingWipGroup } from '@krhomebase/contracts'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { useShellNavigation } from '@/components/shell/shellNavigation'
import { fetchBillingWip } from '@/features/billing/api.client'
import { requestBillingTab } from '@/features/billing/billingAddress'
import { openBillingClient } from '@/features/billing/openBillingClient'
import { L } from '@/lib/KRUtilities'

export interface WorkstreamWipViewProps {
  /** One client's billing entries only; left out, the whole firm's. */
  clientId?: string | null
}

const DAY_CHOICES = [7, 30, 90, 365] as const

const STYLES = {
  bar: 'border-b border-(--kr-theme-communication-line) text-[11px] text-(color:--kr-theme-communication-text-muted)',
  title: 'text-[10px] font-black uppercase tracking-[.08em] text-(color:--kr-theme-workstream-wip-text)',
  select: 'h-[20px] px-[2px] rounded-[2px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface) text-[11px] text-(color:--kr-theme-communication-text)',
  button: 'h-[20px] px-[6px] cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-[11px] font-bold text-(color:--kr-theme-communication-text) hover:enabled:border-(--kr-theme-communication-accent-strong) disabled:cursor-not-allowed disabled:opacity-50',
  day: 'border-b border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface) text-[10px] font-bold uppercase tracking-[.06em] text-(color:--kr-theme-communication-text-muted)',
  row: 'cursor-pointer border-0 border-b border-l-[3px] border-b-(--kr-theme-communication-line) border-l-(--kr-theme-workstream-wip-line) bg-transparent text-left text-[12px] leading-[1.25] text-(color:--kr-theme-communication-text) hover:bg-(--kr-theme-communication-line)',
  staff: 'font-mono text-[11px] font-bold text-(color:--kr-theme-workstream-wip-text)',
  figure: 'font-semibold tabular-nums',
  quiet: 'text-[10.5px] text-(color:--kr-theme-communication-text-muted)',
  arrow: 'size-[12px] text-(color:--kr-theme-workstream-wip-text)',
  empty: 'text-[12px] text-(color:--kr-theme-communication-text-muted)',
  error: 'text-[12px] font-bold text-(color:--kr-theme-danger)',
} as const

const LAYOUT_STYLES = {
  root: 'grid min-w-0',
  bar: 'px-[6px] py-[3px] gap-[6px] flex flex-wrap items-center',
  grow: 'min-w-0 flex-1',
  day: 'px-[6px] py-[1px]',
  row: 'pl-[5px] pr-[6px] py-[2px] gap-[6px] grid w-full grid-cols-[minmax(0,1fr)_auto] items-center',
  status: 'p-[8px]',
} as const

const money = (amount: number) => amount.toLocaleString('en-US', { style: 'currency', currency: 'USD' })

/** "Today", "Yesterday" or "Mon, Dec 8" for a Central Time day (YYYY-MM-DD), against today's. */
export function wipDayLabel(day: string, today: string, yesterday: string): string {
  if (day === today) return 'Today'
  if (day === yesterday) return 'Yesterday'
  const [year, month, date] = day.split('-').map(Number)
  return new Date(Date.UTC(year!, month! - 1, date!, 12)).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
}

/** The row's sentence: "DWK1 created 10 billing entries for client 090 Best In Class totaling 12.5 h and $3,125.00". */
export function wipRowSentence(group: BillingWipGroup): string {
  const who = group.staffCode || group.staffName || 'Someone'
  const entries = group.count === 1 ? '1 billing entry' : `${group.count} billing entries`
  const client = [group.clientNumber ? `client ${group.clientNumber}` : 'a client', group.clientName].filter(Boolean).join(' ')
  return `${who} created ${entries} for ${client} totaling ${group.hours.toFixed(1)} h and ${money(group.amount)}`
}

/** A Central Time day as YYYY-MM-DD. */
const centralDay = (date: Date) => date.toLocaleDateString('en-CA', { timeZone: 'America/Chicago' })

/** See the file comment. */
export default function WorkstreamWipView({ clientId = null }: WorkstreamWipViewProps) {
  const navigation = useShellNavigation()
  const [days, setDays] = useState<number>(30)
  const [groups, setGroups] = useState<BillingWipGroup[] | null>(null)
  const [truncated, setTruncated] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    let current = true
    setLoading(true)
    setError(null)
    fetchBillingWip({ ...(clientId ? { clientId } : {}), days })
      .then((data) => {
        if (!current) return
        setGroups(data.groups)
        setTruncated(data.truncated)
      })
      .catch((caught: unknown) => {
        if (!current) return
        L(`[WORKSTREAM_WIP_VIEW:95] read failed error=${caught instanceof Error ? caught.message : 'unknown'}`)
        setError(caught instanceof Error ? caught.message : 'The billing entries could not be read.')
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [clientId, days])
  useEffect(() => load(), [load])

  function open(group: BillingWipGroup): void {
    L(`[WORKSTREAM_WIP_VIEW:108] open billing clientId=${group.clientId}`)
    requestBillingTab(group.clientId, 'time-fees')
    openBillingClient(navigation, { id: group.clientId, clientNumber: group.clientNumber ?? '', displayName: group.clientName ?? '' })
  }

  const now = new Date()
  const today = centralDay(now)
  const yesterday = centralDay(new Date(now.getTime() - 86_400_000))
  let lastDay = ''
  return (
    <section aria-label="Billing entries made (WIP)" className={LAYOUT_STYLES.root} data-kr-element="workstream-wip-view">
      {/* The view's bar: what it shows, how far back, Refresh */}
      <div className={`${LAYOUT_STYLES.bar} ${STYLES.bar}`}>
        <span className={STYLES.title}>WIP · Billing entries made</span>
        <span className={LAYOUT_STYLES.grow}>{clientId ? 'This client, by person and day' : 'By person, client and day'}</span>
        <label>
          {'Last '}
          <select aria-label="How many days back" className={STYLES.select} data-kr-element="workstream-wip-days" onChange={(event) => setDays(Number(event.target.value))} value={days}>
            {DAY_CHOICES.map((choice) => (
              <option key={choice} value={choice}>
                {`${choice} days`}
              </option>
            ))}
          </select>
        </label>
        <button className={STYLES.button} data-kr-action="workstream-wip-refresh" disabled={loading} onClick={() => load()} type="button">
          Refresh
        </button>
      </div>
      {loading && !groups ? (
        <div className={LAYOUT_STYLES.status} role="status">
          <RainbowBusySpinner busy hideWhenIdle={false} label="Reading billing entries..." size={14} />
        </div>
      ) : error ? (
        <p className={`${LAYOUT_STYLES.status} ${STYLES.error}`} role="alert">{error}</p>
      ) : groups && groups.length === 0 ? (
        <p className={`${LAYOUT_STYLES.status} ${STYLES.empty}`}>{`No billing entries were made in the last ${days} days.`}</p>
      ) : (
        (groups ?? []).map((group) => {
          const heading = group.day !== lastDay ? wipDayLabel(group.day, today, yesterday) : null
          lastDay = group.day
          return (
            <div key={`${group.day}|${group.staffId ?? '-'}|${group.clientId}`}>
              {heading ? <div className={`${LAYOUT_STYLES.day} ${STYLES.day}`}>{heading}</div> : null}
              <button className={`${LAYOUT_STYLES.row} ${STYLES.row}`} data-kr-action="workstream-wip-row" onClick={() => open(group)} title={`Open client ${group.clientNumber ?? ''} in Billing, at Time & Fees`} type="button">
                <span>
                  <span className={STYLES.staff}>{group.staffCode || group.staffName || 'Someone'}</span>
                  {` ${wipRowSentence(group).slice((group.staffCode || group.staffName || 'Someone').length + 1)}`}
                  {group.linked ? <span className={STYLES.quiet}>{` · ${group.linked} from WorkStream notes`}</span> : null}
                </span>
                <KRHomebaseIcon className={STYLES.arrow} name="external-link" />
              </button>
            </div>
          )
        })
      )}
      {truncated ? <p className={`${LAYOUT_STYLES.status} ${STYLES.quiet}`}>Only the newest entries are counted; choose fewer days to see them all.</p> : null}
    </section>
  )
}
