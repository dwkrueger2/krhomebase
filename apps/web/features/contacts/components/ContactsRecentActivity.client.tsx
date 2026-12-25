'use client'
// file: apps/web/features/contacts/components/ContactsRecentActivity.client.tsx
/**
 * Clients & Contacts → **Recent activity**, where the section opens (web patch 724, docs/30; the requester, Dec 24, 2026:
 * "it's not really useful to have this full list of people"): one line per contact, newest first, with what happened, who
 * recorded it and when (`../recentActivity.ts`). Everyone or Mine, and the last 7, 30 or 90 days. A line opens the contact;
 * its WSID opens the entry.
 */

import { useMemo, useState } from 'react'
import KRLedgerTable from '@/components/tables/KRLedgerTable.client'
import type { KRLedgerColumn, KRLedgerSortState } from '@/components/tables/ledgerTypes'
import { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import KRCodeLink from '@/components/ui/KRCodeLink.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { RECENT_DAY_CHOICES, recentContactRows, recentSince, type RecentContactRow, type RecentDays, type RecentWhose } from '../recentActivity'
import type { KRContactRecord } from '../types'
import { useRecentActivity } from '../useRecentActivity.client'

const LAYOUT_STYLES = {
  root: 'gap-[4px] grid min-w-0',
  filters: 'gap-[8px] flex min-w-0 flex-wrap items-center',
  group: 'flex items-center',
  choice: 'px-[8px] h-[24px]',
  list: 'min-w-0',
} as const

const STYLES = {
  // One set of colors per state, so neither overrides the other.
  choice: 'cursor-pointer border border-(--kr-theme-line) bg-transparent text-[11px] font-bold text-(color:--kr-theme-text) hover:border-(--kr-theme-brand-primary-active)',
  choiceOn: 'cursor-pointer border border-(--kr-theme-brand-primary) bg-(--kr-theme-brand-primary) text-[11px] font-bold text-(color:--kr-theme-text-inverse)',
  note: 'm-0 text-[11px] leading-[1.3] text-(color:--kr-theme-text-muted)',
  error: 'm-0 text-[11px] leading-[1.3] text-(color:--kr-theme-danger)',
  icon: 'h-[14px] w-[14px]',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** "Dec 24, 3:05 PM"; the year only when it is not this one. */
function whenLabel(at: string): string {
  const date = new Date(at)
  const otherYear = date.getFullYear() !== new Date().getFullYear()
  return date.toLocaleString('en-US', { month: 'short', day: 'numeric', ...(otherYear ? { year: 'numeric' } : {}), hour: 'numeric', minute: '2-digit' })
}

const columns: Array<KRLedgerColumn<RecentContactRow>> = [
  { id: 'at', label: 'When', accessor: 'at', sortable: true, width: '118px', render: (row) => whenLabel(row.at) },
  { id: 'clientNumber', label: 'Client Num', accessor: (row) => row.clientNumber ?? '', sortable: true, width: '80px', render: (row) => (row.clientId && row.clientNumber ? <KRCodeLink code={row.clientId} kind="client" title={`Open Client ${row.clientNumber} ${row.displayName}`}>{row.clientNumber}</KRCodeLink> : 'NC') },
  { id: 'displayName', label: 'Name', accessor: 'displayName', sortable: true, width: '190px' },
  { id: 'kind', label: 'Activity', accessor: 'kind', sortable: true, width: '130px' },
  { id: 'what', label: 'What', accessor: 'what', sortable: true, width: '300px' },
  { id: 'who', label: 'Who', accessor: 'who', sortable: true, width: '120px' },
  { id: 'wsid', label: 'WSID', accessor: (row) => row.wsid ?? '', sortable: true, width: '74px', render: (row) => (row.wsid ? <KRCodeLink code={row.wsid} kind="workstream" /> : '') },
]

const NEWEST_FIRST: KRLedgerSortState = { columnId: 'at', direction: 'desc' }

export interface ContactsRecentActivityProps {
  contacts: readonly KRContactRecord[]
  /** The signed-in user; without one, Mine is not offered. */
  viewerUserId: string | null
  canAddContact: boolean
  onAddContact: () => void
  onSelectContact: (contact: KRContactRecord) => void
}

/** Draws the choices and the list. */
export default function ContactsRecentActivity({ canAddContact, contacts, onAddContact, onSelectContact, viewerUserId }: ContactsRecentActivityProps) {
  const [whose, setWhose] = useState<RecentWhose>('everyone')
  const [days, setDays] = useState<RecentDays>(30)
  const since = useMemo(() => recentSince(days), [days])
  const { activities, error, loading } = useRecentActivity(since, whose === 'mine' ? viewerUserId : null)
  const rows = useMemo(() => recentContactRows(contacts, activities, { since, whose }), [activities, contacts, since, whose])
  const choiceClass = (on: boolean): string => `${LAYOUT_STYLES.choice} ${on ? STYLES.choiceOn : STYLES.choice}`

  return (
    <div className={LAYOUT_STYLES.root} data-kr-element="contacts-recent-activity">
      {/* Whose, and how far back */}
      <div className={LAYOUT_STYLES.filters} data-kr-element="contacts-recent-filters-row">
        {viewerUserId ? (
          <div aria-label="Whose activity" className={LAYOUT_STYLES.group} role="group">
            <button aria-pressed={whose === 'everyone'} className={choiceClass(whose === 'everyone')} onClick={() => setWhose('everyone')} type="button">Everyone</button>
            <button aria-pressed={whose === 'mine'} className={choiceClass(whose === 'mine')} onClick={() => setWhose('mine')} title="Only what you recorded in the WorkStream" type="button">Mine</button>
          </div>
        ) : null}
        <div aria-label="How far back" className={LAYOUT_STYLES.group} role="group">
          {RECENT_DAY_CHOICES.map((choice) => (
            <button aria-pressed={days === choice} className={choiceClass(days === choice)} key={choice} onClick={() => setDays(choice)} type="button">{choice} days</button>
          ))}
        </div>
        {loading ? <RainbowBusySpinner busy label="Loading activity..." size={14} /> : null}
        {whose === 'mine' ? <p className={STYLES.note}>Contacts added or edited are not listed here: the list does not say who did it.</p> : null}
        {error ? <p className={STYLES.error} role="alert">{error} Contacts added or edited are still listed.</p> : null}
      </div>
      {/* One line per contact */}
      <div className={LAYOUT_STYLES.list} data-kr-element="contacts-recent-list">
      <KRLedgerTable
        caption="Recent activity"
        columns={columns}
        defaultSort={NEWEST_FIRST}
        emptyMessage={loading ? 'Loading activity...' : `Nothing in the last ${days} days.`}
        getRowTitle={(row) => `${row.displayName}: ${row.kind}${row.what ? `, ${row.what}` : ''}`}
        krId="ContactsRecentActivity"
        onRowSelect={(row) => {
          if (row.contact) onSelectContact(row.contact)
        }}
        pagination
        rows={rows}
        searchPlaceholder="Search recent activity"
        settingsKey="kr_contacts_recent_v1"
        toolbarActions={[{ id: 'add-contact', label: 'Add contact', title: 'Add contact', icon: <KRHomebaseIcons.Add className={STYLES.icon} />, onClick: onAddContact, hidden: !canAddContact }]}
      />
      </div>
    </div>
  )
}
