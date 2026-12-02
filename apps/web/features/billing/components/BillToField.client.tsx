'use client'
// file: apps/web/features/billing/components/BillToField.client.tsx
/**
 * One "Bill to" row (the requester, Dec 2, 2026): who the bill is titled to, in one line, and Change, which opens
 * `BillToDialog`. Used in the matter dialog (the matter's usual payer) and the invoice editor (one bill).
 *
 * The parent owns the value and saves it; this row only shows it and reports a new one.
 */

import type { BillTo } from '@krhomebase/contracts'
import { useCallback, useState } from 'react'
import { billToSummary } from '../billToDraft'
import BillToDialog from './BillToDialog.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  label: 'text-[12px] font-[700] text-(color:--kr-theme-text)',
  value: 'text-[12.5px] leading-[1.3] text-(color:--kr-theme-text)',
  valueClient: 'text-[12.5px] leading-[1.3] text-(color:--kr-theme-text-muted)',
  button:
    'min-h-[24px] px-[8px] py-[2px] cursor-pointer rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[11px] font-[700] text-(color:--kr-theme-text) disabled:cursor-not-allowed disabled:opacity-[0.55]',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  // The label column is the matter dialog's, so the row lines up with the rows around it.
  row: 'gap-x-[3px] grid min-h-[24px] grid-cols-[96px_minmax(0,1fr)_auto] items-center',
  value: 'min-w-0 truncate',
} as const

/** Props for {@link BillToField}. */
export interface BillToFieldProps {
  value: BillTo | null
  clientName: string
  /** What it is for, for example "Matter 501.1" or "Invoice #121". */
  subject: string
  /** `data-kr-element` of the row. */
  dataKrElement: string
  /** Shows the value with no Change button (a locked invoice or a reader). */
  readOnly?: boolean
  disabled?: boolean
  onChange: (billTo: BillTo | null) => void
}

/** Renders the Bill to row. */
export default function BillToField({ value, clientName, subject, dataKrElement, readOnly = false, disabled = false, onChange }: BillToFieldProps) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const text = value ? billToSummary(value) : `${clientName} (the client)`
  return (
    <div className={LAYOUT_STYLES.row} data-kr-element={dataKrElement}>
      <span className={STYLES.label}>Bill to</span>
      <span className={`${LAYOUT_STYLES.value} ${value ? STYLES.value : STYLES.valueClient}`} title={text}>{text}</span>
      {readOnly ? null : (
        <button aria-label="Change who is billed" className={STYLES.button} data-kr-action="bill-to-change" disabled={disabled} type="button" onClick={() => setOpen(true)}>Change</button>
      )}
      {open ? (
        <BillToDialog
          clientName={clientName}
          subject={subject}
          value={value}
          onCancel={close}
          onSet={(billTo) => {
            onChange(billTo)
            setOpen(false)
          }}
        />
      ) : null}
    </div>
  )
}
