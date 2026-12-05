'use client'
// file: apps/web/features/contacts/components/ContactOfficeField.client.tsx
/**
 * A client's **Default office** in the contact editor (web patch 657; the requester, Dec 4 and Dec 5, 2026), in both the
 * Paste & fill and the Legacy designs: "By address" (the office in the client's address state) or one firm office from
 * the firm profile locations, the same list and words as the Billing Overview's `ClientOfficeSelect`.
 *
 *  - Shown only for a client account, and only to someone who may read billing; someone who may not write billing sees
 *    the office as text. The client's billing record (`loadBilling`) gives the offices and `viewer.canWrite`.
 *  - It is part of the editor's unsaved work: a change turns Save Changes on and "Leave without saving?" asks for it. The
 *    editor saves it after the contact and the client account (`PATCH /v1/billing/clients/{clientId}/office`).
 *  - A contact made a client in this save gets its office in Billing, or here the next time the editor opens.
 */

import { useEffect, useState } from 'react'
import { loadBilling, setClientOffice } from '@/features/billing/api.client'
import type { BillingRecord } from '@/features/billing/types'
import { L } from '@/lib/KRUtilities'

/** The office choice of one client, as the editor holds it. */
export interface ClientOfficeChoice {
  /** The billing record; null while loading, for a contact that is not a client, or for someone who may not read billing. */
  record: BillingRecord | null
  /** The chosen office id; '' for "By address". */
  value: string
  setValue: (value: string) => void
  /** True while the choice differs from the saved one (and the person may write billing). */
  changed: boolean
  /** Saves a changed choice; throws the API's refusal. */
  save: () => Promise<void>
}

/**
 * Loads a client's office choice while the editor is open.
 *
 * @param clientId - The contact's client account, or null when it is not a client.
 * @param open - The editor is open (and the contact loaded).
 */
export function useClientOfficeChoice(clientId: string | null | undefined, open: boolean): ClientOfficeChoice {
  const [record, setRecord] = useState<BillingRecord | null>(null)
  const [value, setValue] = useState('')

  useEffect(() => {
    if (!open || !clientId) {
      setRecord(null)
      return undefined
    }
    let cancelled = false
    loadBilling(clientId, { force: true })
      .then((loaded) => {
        if (cancelled) return
        setRecord(loaded)
        setValue(loaded.client.officeId ?? '')
      })
      .catch(() => {
        // Someone who may not read billing, or Billing could not be reached: the row is not shown.
        if (!cancelled) setRecord(null)
      })
    return () => {
      cancelled = true
    }
  }, [clientId, open])

  const saved = record?.client.officeId ?? ''
  const changed = Boolean(record?.viewer.canWrite && (record.offices?.length ?? 0) > 0) && value !== saved

  const save = async (): Promise<void> => {
    if (!changed || !clientId) return
    await setClientOffice(clientId, { officeId: value || null })
    L(`[CONTACT_EDIT_OFFICE:68] saved client=${clientId} office=${value || 'by-address'}`)
    setRecord((current) => (current ? { ...current, client: { ...current.client, officeId: value || null } } : current))
  }

  return { record, value, setValue, changed, save }
}

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  label: 'text-[11px] font-[780] text-(color:--kr-theme-text-muted)',
  select: 'min-h-[24px] w-full min-w-0 rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) px-[4px] text-[12px] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active) disabled:cursor-not-allowed disabled:opacity-60',
  changed: 'border-(--kr-theme-orange)',
  value: 'text-[12px] text-(color:--kr-theme-text)',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  row: 'gap-[6px] grid min-w-0 grid-cols-[92px_minmax(0,1fr)] items-center',
} as const

export interface ContactOfficeFieldProps {
  choice: ClientOfficeChoice
  disabled?: boolean
  /** The label column's width class, to line up with the design around it. */
  rowClassName?: string
}

/** The Default office row; nothing when the record or the offices are missing. */
export default function ContactOfficeField({ choice, disabled = false, rowClassName = LAYOUT_STYLES.row }: ContactOfficeFieldProps) {
  const { record } = choice
  const offices = record?.offices ?? []
  if (!record || !offices.length) return null
  const primary = offices.find((office) => office.isPrimary)?.label ?? 'primary office'
  const byAddressOffice = offices.find((office) => office.state && office.state === record.client.addressState)
  const byAddressWords = byAddressOffice ? `By address (${byAddressOffice.label})` : `By address (none matches ${record.client.addressState || 'no state'}: ${primary})`
  const inUse = offices.find((office) => office.id === record.client.defaultOfficeId)?.label ?? primary
  return (
    <label className={rowClassName} data-kr-element="contact-edit-default-office">
      <span className={STYLES.label}>Default office</span>
      {record.viewer.canWrite ? (
        <select
          className={`${STYLES.select} ${choice.changed ? STYLES.changed : ''}`}
          disabled={disabled}
          title="The letterhead this client's invoices, statements and receipts carry. An invoice may choose its own."
          value={choice.value}
          onChange={(event) => choice.setValue(event.target.value)}
        >
          <option value="">{byAddressWords}</option>
          {offices.map((office) => (
            <option key={office.id} value={office.id}>
              {office.label}
            </option>
          ))}
        </select>
      ) : (
        <span className={STYLES.value}>{inUse}</span>
      )}
    </label>
  )
}
