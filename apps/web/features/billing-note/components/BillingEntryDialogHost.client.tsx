'use client'
// file: apps/web/features/billing-note/components/BillingEntryDialogHost.client.tsx
/**
 * The billing entry dialog opened from the WorkStream (docs/21_WorkStream_WIP_Plan.md, stage B; B002 and B003, the
 * requester, Dec 9, 2026: "Now we have one dialog to add billing entry and it would work with the Entry Context", and
 * the WIP button beside a WSID "will bring up the Billing entry dialog").
 *
 *  - **new:** Entry Context's Create Billing Entry. The billing area's own `EditTimeAndFeeDialog`, filled with the
 *    note's words, the matter, the date of the work and the WSID; the save links the time entry to the note.
 *  - **edit:** a WIP button. The time entry made from the note, as Time & Fees opens it (read only for a billing
 *    reader, or once its invoice is locked; Delete while it may still change).
 *
 * The client's billing record is read first (`loadBilling`, fresh). Saves go through the billing area's calls; the
 * caller is told the WSID so the entry's WIP button can change (`onChanged`). Drawn into the page body over every
 * panel (Entry Context's sticky panel would hold it under the filter bar, web patch 612).
 */

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { BillingRecord, WorkstreamSubgroup } from '@krhomebase/contracts'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { createTimeEntry, deleteTimeEntry, loadBilling, updateTimeEntry } from '@/features/billing/api.client'
import EditTimeAndFeeDialog from '@/features/billing/components/EditTimeAndFeeDialog.client'
import { newTimeEntryBody } from '@/features/billing/newTimeEntryBody'
import type { BillingTimeEntry as DialogTimeEntry } from '@/features/billing/types'
import { L } from '@/lib/KRUtilities'

/** What the host opens. */
export type BillingEntryRequest =
  | {
      kind: 'new'
      clientId: string
      /** The note's WSID: the new time entry is linked to it. */
      wsid: string
      matterId: string | null
      /** MM/DD/YYYY, as the dialog shows dates. */
      date: string
      description: string
      types: readonly WorkstreamSubgroup[]
    }
  | { kind: 'edit'; clientId: string; wsid: string; timeEntryId: string; types?: readonly WorkstreamSubgroup[] }

export interface BillingEntryDialogHostProps {
  request: BillingEntryRequest
  onClose: () => void
  /** A save or delete went through: the sentence to show, and the note's WSID (its WIP button changes). */
  onChanged: (sentence: string, wsid: string) => void
  /** The record could not be read, or the person may not add entries. */
  onProblem: (sentence: string) => void
}

const STYLES = {
  waiting: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) shadow-lg',
  problem: 'rounded-[3px] border border-(--kr-theme-danger) bg-(--kr-theme-card-surface) text-[12px] font-bold text-(color:--kr-theme-danger) shadow-lg',
} as const

const LAYOUT_STYLES = {
  // Over every panel and the record panel (880); under the leave question the dialog draws itself.
  layer: 'relative z-[1000]',
  waiting: 'p-[8px] fixed left-1/2 top-[var(--kr-shell-work-top,64px)] z-[1001] mt-[8px] -translate-x-1/2',
  problem: 'px-[8px] py-[4px] fixed left-1/2 top-[var(--kr-shell-work-top,64px)] z-[1060] mt-[8px] max-w-[560px] -translate-x-1/2',
} as const

/** The matter a new entry goes on: the one chosen, else the client's General Matter (`.0`), else the first. */
export function requestMatterNumber(record: Pick<BillingRecord, 'matters'>, matterId: string | null): string {
  return record.matters.find((matter) => matter.id === matterId)?.matterNumber ?? record.matters.find((matter) => matter.matterNumber.endsWith('.0'))?.matterNumber ?? record.matters[0]?.matterNumber ?? ''
}

/** See the file comment. */
export default function BillingEntryDialogHost({ onChanged, onClose, onProblem, request }: BillingEntryDialogHostProps) {
  const [record, setRecord] = useState<BillingRecord | null>(null)
  const [saveProblem, setSaveProblem] = useState<string | null>(null)
  const { clientId } = request
  // The request as text: a caller may draw a new object each time, and the record is read once per request.
  const requestKey = JSON.stringify(request)

  useEffect(() => {
    let current = true
    loadBilling(clientId, { force: true })
      .then((loaded) => {
        if (!current) return
        if (request.kind === 'new' && !loaded.viewer.canWrite) {
          onProblem('You may not add billing entries.')
          onClose()
          return
        }
        if (request.kind === 'edit' && !loaded.timeEntries.some((entry) => entry.id === request.timeEntryId)) {
          onProblem('That billing entry is no longer there (deleted or moved).')
          onClose()
          return
        }
        setRecord(loaded)
      })
      .catch((caught: unknown) => {
        if (!current) return
        onProblem(caught instanceof Error ? caught.message : 'The billing record could not be read.')
        onClose()
      })
    return () => {
      current = false
    }
    // Read once per request; the callbacks are the caller's and may change on every draw.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey])

  const existing = record && request.kind === 'edit' ? (record.timeEntries.find((entry) => entry.id === request.timeEntryId) as DialogTimeEntry | undefined) : undefined

  async function save(entry: DialogTimeEntry): Promise<void> {
    if (!record) return
    setSaveProblem(null)
    try {
      if (existing && entry.id === existing.id) {
        // Left out of the change, the link stays (the API keeps it).
        const { wsid: _kept, ...rest } = entry
        await updateTimeEntry(clientId, entry.id, newTimeEntryBody(record, rest))
        onChanged(`Billing entry saved on ${entry.matterNumber}.`, request.wsid)
      } else {
        // A new entry from the note is linked to it; a copy of a linked entry is not.
        const body = newTimeEntryBody(record, existing ? { ...entry, wsid: null } : { ...entry, wsid: request.wsid })
        await createTimeEntry(clientId, body)
        onChanged(existing ? `Copy saved on ${entry.matterNumber}.` : `Billing entry saved on ${entry.matterNumber}, linked to WS ${request.wsid}.`, request.wsid)
      }
      L(`[BILLING_ENTRY_HOST:110] saved clientId=${clientId} wsid=${request.wsid} kind=${request.kind}`)
      onClose()
    } catch (caught) {
      L(`[BILLING_ENTRY_HOST:113] save failed clientId=${clientId} wsid=${request.wsid} error=${caught instanceof Error ? caught.message : 'unknown'}`)
      setSaveProblem(caught instanceof Error ? caught.message : 'The billing entry was not saved.')
    }
  }

  async function remove(id: string): Promise<void> {
    setSaveProblem(null)
    try {
      await deleteTimeEntry(clientId, id)
      onChanged('Billing entry deleted.', request.wsid)
      onClose()
    } catch (caught) {
      setSaveProblem(caught instanceof Error ? caught.message : 'The billing entry was not deleted.')
    }
  }

  const layer = record ? (
    <div className={LAYOUT_STYLES.layer} data-kr-theme-scope="krhomebase">
      <EditTimeAndFeeDialog
        attachedInvoice={existing?.invoiceId ? (record.invoices.find((invoice) => invoice.id === existing.invoiceId) ?? null) : null}
        invoices={record.invoices}
        billingRates={{ classes: record.rateClasses ?? [], viewerUserId: record.viewer.userId }}
        flatFees={record.timeEntries}
        entry={existing}
        matterNumbers={record.matters.map((matter) => matter.matterNumber)}
        matterTitles={Object.fromEntries(record.matters.map((matter) => [matter.matterNumber, matter.title]))}
        onCancel={onClose}
        onDelete={existing && record.viewer.canWrite ? remove : undefined}
        onSave={save}
        prefill={
          request.kind === 'new'
            ? { matterNumber: requestMatterNumber(record, request.matterId), date: request.date, description: request.description, wsid: request.wsid }
            : undefined
        }
        readOnly={!record.viewer.canWrite || Boolean(existing?.plan?.locked)}
        staffOptions={record.staffOptions}
        tidy={{ clientId, matterIdOf: (matterNumber) => record.matters.find((matter) => matter.matterNumber === matterNumber)?.id ?? null, types: request.types }}
      />
      {saveProblem ? (
        <p className={`${LAYOUT_STYLES.problem} ${STYLES.problem}`} data-kr-element="billing-entry-host-problem" role="alert">
          {saveProblem}
        </p>
      ) : null}
    </div>
  ) : (
    <div className={`${LAYOUT_STYLES.waiting} ${STYLES.waiting}`} data-kr-theme-scope="krhomebase">
      <RainbowBusySpinner busy hideWhenIdle={false} label="Reading the billing record..." size={14} />
    </div>
  )
  // React passes a portal's clicks up to the caller's parents (a feed bubble selects its entry on a click): stop them here.
  return typeof document === 'undefined'
    ? null
    : createPortal(
        <div onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
          {layer}
        </div>,
        document.body,
      )
}
