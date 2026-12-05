'use client'
// file: apps/web/features/billing/components/ClientOfficeSelect.client.tsx
/**
 * The client's office (web patch 654, API patch 103; the requester, Dec 4, 2026: "Clients and invoices are attributed
 * to an office location (Texas or Kansas) and default to the client's state").
 *
 * One row on the Billing Overview: **Client's office** with a list of the firm's offices and "By address (Kansas)",
 * which follows the state of the client's billing (or main) address. The office is the letterhead the client's
 * invoices, statements and receipts carry; an invoice may still choose its own (Preferred Invoice State in the invoice
 * editor). A choice saves at once (`setClientOffice`), shows the spinner while it saves and the reason when refused; the
 * record then reloads. A billing reader sees the office as text.
 *
 * Set here, in Billing, where the record already carries it. Since web patch 657 (the requester, Dec 4, 2026) the contact
 * editor sets it too, as the client's **Default office** (`features/contacts/components/ContactOfficeField.client.tsx`,
 * the same list and words), saved with the editor's Save Changes.
 */

import { useState } from 'react'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { L } from '@/lib/KRUtilities'
import { setClientOffice } from '../api.client'
import type { BillingRecord } from '../types'

const STYLES = {
  label: 'text-[9pt] font-semibold text-(color:--kr-theme-text-muted)',
  field: 'px-1 py-[2px] min-h-[22px] rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[9pt] text-(color:--kr-theme-text) disabled:opacity-60',
  value: 'text-[9pt] text-(color:--kr-theme-text)',
  muted: 'text-[8.5pt] text-(color:--kr-theme-text-muted)',
  error: 'text-[8.5pt] font-semibold text-(color:--kr-theme-danger)',
} as const

const LAYOUT_STYLES = {
  row: 'px-[6px] py-[3px] gap-x-[6px] gap-y-[2px] flex flex-wrap items-center',
} as const

export interface ClientOfficeSelectProps {
  clientId: string
  client: BillingRecord['client']
  offices: NonNullable<BillingRecord['offices']>
  /** The person writes billing; false shows the office as text. */
  canWrite: boolean
}

/** "Client's office" with its choices; saves at once. */
export default function ClientOfficeSelect({ clientId, client, offices, canWrite }: ClientOfficeSelectProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const labelOf = (id: string | null | undefined) => offices.find((office) => office.id === id)?.label
  const primary = offices.find((office) => office.isPrimary)?.label ?? 'primary office'
  // What "By address" means now: the office in the address state, else the primary office.
  const byAddressOffice = offices.find((office) => office.state && office.state === client.addressState)
  const byAddressWords = byAddressOffice ? `By address (${byAddressOffice.label})` : `By address (none matches ${client.addressState || 'no state'}: ${primary})`
  const inUse = labelOf(client.defaultOfficeId) ?? primary

  async function choose(value: string): Promise<void> {
    setBusy(true)
    setError('')
    try {
      await setClientOffice(clientId, { officeId: value || null })
      L(`[BILLING_CLIENT_OFFICE:58] saved client=${clientId} office=${value || 'by-address'}`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The office could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  if (!offices.length) return null
  return (
    <div className={LAYOUT_STYLES.row} data-kr-element="billing-client-office-row">
      <label className={STYLES.label} htmlFor="billing-client-office">
        Client&apos;s office
      </label>
      {canWrite ? (
        <select
          className={STYLES.field}
          data-kr-element="billing-client-office"
          disabled={busy}
          id="billing-client-office"
          title="The letterhead this client's invoices, statements and receipts carry. An invoice may choose its own."
          value={client.officeId ?? ''}
          onChange={(event) => void choose(event.target.value)}
        >
          <option value="">{byAddressWords}</option>
          {offices.map((office) => (
            <option key={office.id} value={office.id}>
              {office.label}
            </option>
          ))}
        </select>
      ) : (
        <span className={STYLES.value} data-kr-element="billing-client-office">
          {inUse}
        </span>
      )}
      {busy ? <RainbowBusySpinner busy hideWhenIdle={false} label="Saving the office" size={14} /> : null}
      {!busy && !error ? <span className={STYLES.muted}>Documents carry {inUse} unless the invoice chooses another.</span> : null}
      {error ? (
        <span className={STYLES.error} role="alert">
          {error}
        </span>
      ) : null}
    </div>
  )
}
