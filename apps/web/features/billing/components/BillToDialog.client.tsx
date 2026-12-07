'use client'
// file: apps/web/features/billing/components/BillToDialog.client.tsx
/**
 * The Bill to dialog (the requester, Dec 2, 2026): who a bill is titled to and who pays it, when that is not the
 * client. Opened by `BillToField` from the matter dialog (the matter's usual payer) and the invoice editor (one bill).
 *
 * Choosing a contact fills in the name, address and email from the contacts the browser already holds
 * (`useOptionalDataStore()`; nothing is sent while typing). Every field can then be changed, or typed with no contact.
 * The contact does not become a client.
 *
 * The dialog saves nothing: Set Bill To hands the values to the form that opened it, which saves them with its own
 * button. Leaving with changes asks "Leave without saving?" (root AGENTS.md, Unsaved Changes Standard).
 *
 * Heading (web patch 673, the requester, Dec 7, 2026: "it would be nice for the user to have the choice"): the bill
 * names the payer "Bill to" or "Guarantor" (`BillTo.label`); a guarantor is billed, while the work stays the client's.
 *
 * There is no `<form>` here: React passes a submit event up through a portal, which would submit the matter's form.
 */

import { billToHeading, sameBillTo, type BillTo, type BillToLabel } from '@krhomebase/contracts'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { rankContacts } from '@/features/contacts/applicationSearchRank'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import type { KRContactRecord } from '@/features/contacts/types'
import { billToDraftFromContact, billToDraftOf, billToFromDraft, type BillToDraft } from '../billToDraft'

const NO_CONTACTS: readonly KRContactRecord[] = []

/** Letters typed before the contact list is searched. */
const MIN_SEARCH = 2

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  backdrop: 'bg-[rgba(15,23,42,0.42)]',
  dialog: 'rounded-[4px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) shadow-[0_18px_50px_rgba(27,35,48,0.28)]',
  header: 'border-b border-(--kr-theme-line) bg-(--kr-theme-muted-surface)',
  footer: 'border-t border-(--kr-theme-line)',
  title: 'm-0 text-[14px] font-[850] leading-[1.2] text-(color:--kr-theme-text)',
  subtitle: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  label: 'text-[12px] font-[700] text-(color:--kr-theme-text)',
  field:
    'min-h-[24px] px-[6px] py-[2px] w-full min-w-0 rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12.5px] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-accent)',
  textArea:
    'px-[6px] py-[3px] w-full min-w-0 rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12.5px] leading-[1.3] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-accent)',
  list: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) shadow-[0_6px_18px_rgba(16,42,58,0.18)]',
  option: 'px-[6px] py-[2px] w-full cursor-pointer border-0 bg-transparent text-left text-[12px] leading-tight text-(color:--kr-theme-text) hover:bg-(--kr-theme-table-row-hover)',
  optionDetail: 'text-[10.5px] text-(color:--kr-theme-text-muted)',
  none: 'px-[6px] py-[2px] text-[11px] text-(color:--kr-theme-text-muted)',
  hint: 'm-0 text-[11px] leading-[1.3] text-(color:--kr-theme-text-muted)',
  error: 'm-0 text-[12px] font-[600] text-(color:--kr-theme-danger)',
  // The brightest button, shown only while something changed.
  setButton: 'min-h-[24px] px-[10px] py-[2px] cursor-pointer rounded-[3px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[11px] font-[800] text-white',
  secondaryButton: 'min-h-[24px] px-[8px] py-[2px] cursor-pointer rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[11px] font-[700] text-(color:--kr-theme-text)',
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
  // Above the matter dialog (1000) and the invoice editor (50), which stay open beneath it.
  backdrop: 'p-[10px] pt-[12vh] fixed inset-0 z-[1100] grid items-start justify-center overflow-y-auto',
  dialog: 'relative w-[460px] max-w-[calc(100vw-20px)]',
  header: 'px-[10px] py-[6px] gap-[8px] flex items-start justify-between',
  body: 'p-[10px] gap-[6px] grid',
  fieldRow: 'gap-x-[3px] grid grid-cols-[72px_minmax(0,1fr)] items-center',
  addressRow: 'gap-x-[3px] grid grid-cols-[72px_minmax(0,1fr)] items-start',
  control: 'relative min-w-0',
  list: 'mt-[2px] py-[2px] absolute top-full right-0 left-0 z-10 grid max-h-[180px] overflow-y-auto',
  option: 'gap-[4px] flex items-baseline',
  footer: 'px-[10px] py-[6px] gap-[6px] flex items-center justify-end',
  leftActions: 'mr-auto',
} as const

/** Props for {@link BillToDialog}. The form that opened it owns the value and saves it. */
export interface BillToDialogProps {
  /** The Bill to now; null when the client is billed. */
  value: BillTo | null
  /** The client's name. */
  clientName: string
  /** What it is for, for example "Matter 501.1" or "Invoice #121". */
  subject: string
  onCancel: () => void
  /** The new Bill to, or null for the client. */
  onSet: (billTo: BillTo | null) => void
  /** For the render tests, which have no document. */
  inline?: boolean
}

/** Renders the Bill to dialog. */
export default function BillToDialog({ value, clientName, subject, onCancel, onSet, inline = false }: BillToDialogProps) {
  const contacts = useOptionalDataStore()?.contacts ?? NO_CONTACTS
  const [draft, setDraft] = useState<BillToDraft>(() => billToDraftOf(value))
  const [query, setQuery] = useState('')
  const [listOpen, setListOpen] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)

  const initial = billToDraftOf(value)
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial)
  const matches = useMemo(() => (listOpen && query.trim().length >= MIN_SEARCH ? rankContacts(query, contacts) : []), [contacts, listOpen, query])
  useReportUnsavedChanges('bill-to', dirty)

  // Escape leaves (and asks first when something changed); a press another handler used is skipped.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (leaving) setLeaving(false)
      else if (dirty) setLeaving(true)
      else onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dirty, leaving, onCancel])

  if (!inline && typeof document === 'undefined') return null

  function update(patch: Partial<BillToDraft>): void {
    setDraft((current) => ({ ...current, ...patch }))
    setProblem(null)
  }
  function choose(contact: KRContactRecord): void {
    // The heading chosen stays: choosing a contact fills in only who it is.
    setDraft((current) => ({ ...billToDraftFromContact(contact), label: current.label }))
    setQuery('')
    setListOpen(false)
    setProblem(null)
  }
  function leave(): void {
    if (dirty) setLeaving(true)
    else onCancel()
  }
  function set(): void {
    const result = billToFromDraft(draft, clientName)
    if (result.problem !== null) {
      setProblem(result.problem)
      return
    }
    if (sameBillTo(result.billTo, value)) onCancel()
    else onSet(result.billTo)
  }

  const dialog = (
    <div aria-labelledby="bill-to-dialog-title" aria-modal="true" className={`${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`} data-kr-id="bill-to-dialog" data-kr-theme-scope="krhomebase" role="dialog">
      <section className={`${LAYOUT_STYLES.dialog} ${STYLES.dialog}`}>
        {/* Header: what the Bill to is for, and whose account the work stays on. */}
        <header className={`${LAYOUT_STYLES.header} ${STYLES.header}`}>
          <div>
            <h2 className={STYLES.title} id="bill-to-dialog-title">Bill to</h2>
            <p className={STYLES.subtitle}>{subject} · the work and the account stay with {clientName}</p>
          </div>
          <button aria-label="Close the Bill to dialog" className={STYLES.secondaryButton} data-kr-action="bill-to-close" type="button" onClick={leave}>Close</button>
        </header>
        {/* Fields: the contact search fills in the rest; everything can be changed. */}
        <div className={LAYOUT_STYLES.body}>
          <div className={LAYOUT_STYLES.fieldRow} data-kr-element="bill-to-contact-row">
            <label className={STYLES.label} htmlFor="bill-to-contact">Contact</label>
            <div className={LAYOUT_STYLES.control}>
              <input
                aria-autocomplete="list"
                aria-expanded={listOpen && query.trim().length >= MIN_SEARCH}
                autoComplete="off"
                className={STYLES.field}
                id="bill-to-contact"
                placeholder="Search contacts to fill in the fields below"
                role="combobox"
                value={query}
                onBlur={() => setListOpen(false)}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setListOpen(true)
                }}
                onFocus={() => setListOpen(true)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && listOpen && query) {
                    // Close the list only; the dialog's own Escape waits for the next press.
                    event.preventDefault()
                    setListOpen(false)
                    setQuery('')
                  }
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    if (matches[0]) choose(matches[0])
                  }
                }}
              />
              {/* Contact suggestions: a press picks before the box loses focus. */}
              {listOpen && query.trim().length >= MIN_SEARCH ? (
                <div className={`${LAYOUT_STYLES.list} ${STYLES.list}`} data-kr-element="bill-to-contact-results" role="listbox">
                  {matches.length ? (
                    matches.map((contact) => (
                      <button
                        aria-selected={false}
                        className={`${LAYOUT_STYLES.option} ${STYLES.option}`}
                        key={contact.id}
                        role="option"
                        type="button"
                        onMouseDown={(event) => {
                          event.preventDefault()
                          choose(contact)
                        }}
                      >
                        <span>{contact.displayName}</span>
                        <span className={STYLES.optionDetail}>{[contact.clientNumber ? `Client ${contact.clientNumber}` : 'Not a client', contact.email ?? ''].filter(Boolean).join(' · ')}</span>
                      </button>
                    ))
                  ) : (
                    <span className={STYLES.none}>{contacts.length ? 'No contact matches.' : 'The contact list is not loaded yet.'}</span>
                  )}
                </div>
              ) : null}
            </div>
          </div>
          {/* Heading row: what the bill calls the payer (Bill to or Guarantor). */}
          <div className={LAYOUT_STYLES.fieldRow} data-kr-element="bill-to-heading-row">
            <label className={STYLES.label} htmlFor="bill-to-heading">Heading</label>
            <select className={STYLES.field} id="bill-to-heading" value={draft.label} onChange={(event) => update({ label: event.target.value as BillToLabel })}>
              <option value="bill_to">Bill to</option>
              <option value="guarantor">Guarantor</option>
            </select>
          </div>
          {/* Name row: printed after the heading. */}
          <div className={LAYOUT_STYLES.fieldRow} data-kr-element="bill-to-name-row">
            <label className={STYLES.label} htmlFor="bill-to-name">Name</label>
            <input className={STYLES.field} id="bill-to-name" maxLength={200} value={draft.name} onChange={(event) => update({ name: event.target.value })} />
          </div>
          {/* Address row: one printed line each. */}
          <div className={LAYOUT_STYLES.addressRow} data-kr-element="bill-to-address-row">
            <label className={STYLES.label} htmlFor="bill-to-address">Address</label>
            <textarea className={STYLES.textArea} id="bill-to-address" rows={3} value={draft.address} onChange={(event) => update({ address: event.target.value })} />
          </div>
          {/* Email row: the bill, its receipt and its pay link go here first. */}
          <div className={LAYOUT_STYLES.fieldRow} data-kr-element="bill-to-email-row">
            <label className={STYLES.label} htmlFor="bill-to-email">Email</label>
            <input className={STYLES.field} id="bill-to-email" maxLength={254} type="email" value={draft.email} onChange={(event) => update({ email: event.target.value })} />
          </div>
          <p className={STYLES.hint}>The bill reads “{billToHeading(draft)}” this person and “For” {clientName}. Its pay link pays only that bill and shows none of the client’s other balances.</p>
          {problem ? <p className={STYLES.error} role="alert">{problem}</p> : null}
        </div>
        {/* Actions: back to billing the client on the left; Cancel and Set Bill To (while changed) on the right. */}
        <footer className={`${LAYOUT_STYLES.footer} ${STYLES.footer}`}>
          {value ? (
            <div className={LAYOUT_STYLES.leftActions}>
              <button className={STYLES.secondaryButton} data-kr-action="bill-to-client" title={`Title the bill to ${clientName}`} type="button" onClick={() => onSet(null)}>Bill the Client</button>
            </div>
          ) : null}
          <button className={STYLES.secondaryButton} data-kr-action="bill-to-cancel" type="button" onClick={leave}>Cancel</button>
          <button className={`${STYLES.setButton} ${dirty ? '' : 'invisible'}`} data-kr-action="bill-to-set" type="button" onClick={set}>Set Bill To</button>
        </footer>
      </section>
      <U6ConfirmationDialog
        cancelLabel="Stay"
        confirmLabel="Leave"
        description="The Bill to has changes that are not set. Leave throws them away."
        onCancel={() => setLeaving(false)}
        onConfirm={onCancel}
        open={leaving}
        title="Leave without saving?"
      />
    </div>
  )
  return inline ? dialog : createPortal(dialog, document.body)
}
