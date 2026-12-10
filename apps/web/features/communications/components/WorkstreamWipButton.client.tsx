'use client'
// file: apps/web/features/communications/components/WorkstreamWipButton.client.tsx
/**
 * The WIP button beside an entry's WSID (docs/21_WorkStream_WIP_Plan.md, stage B; B003, the requester, Dec 9, 2026:
 * "when a WSID does have a billing note that was made from the entry then lets find a way to put a Small WIP button
 * probably next to the WSID that is in the upper right. Clicking that button will bring up the Billing entry dialog").
 *
 *  - **WIP:** one billing entry was made from the note; a press opens it in the billing entry dialog
 *    (`BillingEntryDialogHost`, edit).
 *  - **WIP+:** several were (the requester: "the WIP button will change to WIP+ and say multiple"); a press lists them
 *    (code, hours, amount, status), and a line opens that one.
 *  - Nothing is drawn when the note has none, or no client (a lead's entry), or the reply left the billing entries out
 *    (an outside tool without `billing:read` never gets them; screens always do).
 *
 * After a save or delete the entry is read again and announced (`refreshWorkstreamEntry`), so the button changes
 * everywhere on the page. Colors: the WIP type's (`--kr-theme-workstream-wip-*`, the brighter yellow since web
 * patch 697). Density Contract: 16px tall, 9px type.
 */

import { useRef, useState } from 'react'
import type { WorkstreamActivity, WorkstreamLinkedTimeEntry } from '@krhomebase/contracts'
import { useDismissablePopup } from '@/components/ui/useDismissablePopup.client'
import BillingEntryDialogHost from '@/features/billing-note/components/BillingEntryDialogHost.client'
import { refreshWorkstreamEntry } from '../workstreamEntryNews.client'

export interface WorkstreamWipButtonProps {
  activity: Pick<WorkstreamActivity, 'wsid' | 'clientId' | 'subgroups' | 'timeEntries'>
}

const STYLES = {
  button:
    'cursor-pointer rounded-[2px] border border-(--kr-theme-workstream-wip-line) bg-(--kr-theme-workstream-wip-fill) font-sans text-[9px] font-black leading-none tracking-[0.04em] text-(color:--kr-theme-workstream-wip-text) hover:bg-(--kr-theme-workstream-wip-line) hover:text-(color:--kr-theme-workstream-wip-fill)',
  menu: 'rounded-[3px] border border-(--kr-theme-workstream-wip-line) bg-(--kr-theme-communication-surface-raised) font-sans text-[11px] text-(color:--kr-theme-communication-text) shadow-lg',
  menuTitle: 'text-[10px] font-bold uppercase tracking-[0.06em] text-(color:--kr-theme-communication-text-muted)',
  line: 'cursor-pointer rounded-[2px] text-left hover:bg-(--kr-theme-communication-line)',
  code: 'font-mono text-[10px] text-(color:--kr-theme-workstream-wip-text)',
  figure: 'tabular-nums',
  problem: 'font-sans text-[10px] font-bold text-(color:--kr-theme-danger)',
} as const

const LAYOUT_STYLES = {
  root: 'relative inline-flex items-center gap-[3px] align-middle',
  button: 'h-[16px] px-[4px] inline-flex items-center',
  menu: 'p-[4px] gap-[2px] absolute right-0 top-[18px] z-[60] grid w-[260px]',
  line: 'px-[4px] py-[2px] gap-[6px] grid grid-cols-[auto_1fr_auto_auto] items-center',
} as const

/** The status words for a stored billing status. */
const STATUS_WORDS: Record<string, string> = { draft: 'Delay Bill', billable: 'Bill Next Invoice', billed: 'Billed', not_billable: 'Not Billable', written_off: 'Written off', held: 'Held' }

const money = (amount: number) => amount.toLocaleString('en-US', { style: 'currency', currency: 'USD' })

/** What the button says and its tip. */
export function wipLabel(entries: readonly WorkstreamLinkedTimeEntry[]): { label: string; title: string } | null {
  if (!entries.length) return null
  const hours = entries.reduce((sum, entry) => sum + entry.hours, 0)
  const amount = entries.reduce((sum, entry) => sum + entry.amount, 0)
  if (entries.length === 1) return { label: 'WIP', title: `Billing entry made from this note: ${hours.toFixed(1)} h, ${money(amount)}. Open it.` }
  return { label: 'WIP+', title: `${entries.length} billing entries made from this note (multiple): ${hours.toFixed(1)} h, ${money(amount)}. Choose one to open.` }
}

/** See the file comment. */
export default function WorkstreamWipButton({ activity }: WorkstreamWipButtonProps) {
  const entries = activity.timeEntries ?? []
  const [menuOpen, setMenuOpen] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const rootRef = useRef<HTMLSpanElement | null>(null)
  useDismissablePopup(menuOpen, rootRef, () => setMenuOpen(false))
  const words = wipLabel(entries)
  if (!words || !activity.clientId) return null
  const clientId = activity.clientId

  return (
    <span className={LAYOUT_STYLES.root} data-kr-element="workstream-wip" ref={rootRef}>
      <button
        aria-expanded={entries.length > 1 ? menuOpen : undefined}
        aria-label={words.title}
        className={`${LAYOUT_STYLES.button} ${STYLES.button}`}
        data-kr-action="workstream-wip-open"
        onClick={(event) => {
          event.stopPropagation()
          setProblem(null)
          if (entries.length === 1) setOpenId(entries[0]!.id)
          else setMenuOpen((open) => !open)
        }}
        onDoubleClick={(event) => event.stopPropagation()}
        title={words.title}
        type="button"
      >
        {words.label}
      </button>
      {problem ? <span className={STYLES.problem} role="alert">{problem}</span> : null}
      {/* WIP+: the billing entries made from the note */}
      {menuOpen ? (
        <span className={`${LAYOUT_STYLES.menu} ${STYLES.menu}`} data-kr-element="workstream-wip-menu" role="menu">
          <span className={STYLES.menuTitle}>Billing entries from WS {activity.wsid}</span>
          {entries.map((entry) => (
            <button
              className={`${LAYOUT_STYLES.line} ${STYLES.line}`}
              data-kr-action="workstream-wip-entry"
              key={entry.id}
              onClick={(event) => {
                event.stopPropagation()
                setMenuOpen(false)
                setOpenId(entry.id)
              }}
              role="menuitem"
              type="button"
            >
              <span className={STYLES.code}>{entry.bcid ? `#${entry.bcid}` : 'Entry'}</span>
              <span>{STATUS_WORDS[entry.billingStatus] ?? entry.billingStatus}{entry.invoiceId ? ' · invoiced' : ''}</span>
              <span className={STYLES.figure}>{`${entry.hours.toFixed(1)} h`}</span>
              <span className={STYLES.figure}>{money(entry.amount)}</span>
            </button>
          ))}
        </span>
      ) : null}
      {openId ? (
        <BillingEntryDialogHost
          onChanged={() => void refreshWorkstreamEntry(activity.wsid)}
          onClose={() => setOpenId(null)}
          onProblem={setProblem}
          request={{ kind: 'edit', clientId, wsid: activity.wsid, timeEntryId: openId, types: activity.subgroups }}
        />
      ) : null}
    </span>
  )
}
