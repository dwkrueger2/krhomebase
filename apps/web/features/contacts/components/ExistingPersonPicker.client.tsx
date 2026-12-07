'use client'
// file: apps/web/features/contacts/components/ExistingPersonPicker.client.tsx
/**
 * "Or an existing person": the create editor's search for a person already saved, shown with the Lead type (web patch
 * 679; the requester, Dec 7, 2026: a lead may be made from a contact already in KR Homebase, a client too). It sits on
 * the editor's Type row; typing lists up to six people (`findExistingPeople`, from the browser's contact list), each a
 * one-line button. Choosing one calls `onChoose`; the editor asks "Leave without saving?" first when its form holds
 * work, then hands the person to its caller, which opens Create Lead for them (or their open lead).
 *
 * Keys: Down and Up move through the list, Enter chooses, Escape clears the search (and is not passed to the editor).
 */

import { useMemo, useState, type KeyboardEvent } from 'react'
import { findExistingPeople } from '../existingPersonSearch'
import type { KRContactRecord } from '../types'

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  root: 'gap-[3px] grid min-w-0 flex-1',
  input: 'px-[6px] py-[2px] min-h-[24px] w-full max-w-[280px]',
  list: 'm-0 p-0 grid list-none',
  row: 'px-[6px] py-[2px] gap-[6px] flex w-full min-w-0 items-baseline text-left',
  rest: 'min-w-0 truncate',
  empty: 'm-0',
} as const

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  input: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] leading-tight text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active)',
  list: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  row: 'border-b border-(--kr-theme-line) bg-transparent text-[12px] leading-tight text-(color:--kr-theme-text) cursor-pointer last:border-b-0 hover:bg-(--kr-theme-table-row-hover) focus-visible:outline-none',
  active: 'bg-(--kr-theme-table-row-hover)',
  name: 'font-extrabold whitespace-nowrap',
  rest: 'text-[11px] text-(color:--kr-theme-text-muted)',
  empty: 'text-[11px] text-(color:--kr-theme-text-muted)',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2

export interface ExistingPersonPickerProps {
  /** The data store's contacts. */
  contacts: readonly KRContactRecord[]
  disabled?: boolean
  /** A person chosen. */
  onChoose: (contact: KRContactRecord) => void
}

/** The second line of a result: ICID, client number and email, as far as known. */
function personFacts(contact: KRContactRecord): string {
  return [contact.icid, contact.isClient && contact.clientNumber ? `Client ${contact.clientNumber}` : null, contact.email].filter(Boolean).join(' · ')
}

/** See the file comment. */
export default function ExistingPersonPicker({ contacts, disabled = false, onChoose }: ExistingPersonPickerProps) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const results = useMemo(() => findExistingPeople(contacts, query), [contacts, query])

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Escape' && query) {
      // The search is cleared; the editor does not close.
      event.preventDefault()
      event.stopPropagation()
      event.nativeEvent.stopImmediatePropagation()
      setQuery('')
      return
    }
    if (!results.length) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((current) => (current + 1) % results.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((current) => (current - 1 + results.length) % results.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const chosen = results[active]
      if (chosen) onChoose(chosen)
    }
  }

  return (
    <span className={LAYOUT_STYLES.root} data-kr-element="contact-create-existing-person">
      <input
        aria-label="Or find a person already saved"
        className={`${LAYOUT_STYLES.input} ${STYLES.input}`}
        data-kr-element="contact-create-existing-person-search"
        disabled={disabled}
        onChange={(event) => {
          setQuery(event.target.value)
          setActive(0)
        }}
        onKeyDown={onKeyDown}
        placeholder="Or find a person already saved..."
        title="A lead for someone already in KR Homebase (a client too): type a name, email, phone, ICID or client number"
        type="search"
        value={query}
      />
      {query.trim().length >= 2 ? (
        results.length ? (
          <ul aria-label="People already saved" className={`${LAYOUT_STYLES.list} ${STYLES.list}`} data-kr-element="contact-create-existing-person-results">
            {results.map((contact, index) => (
              <li key={contact.id}>
                <button
                  className={`${LAYOUT_STYLES.row} ${STYLES.row}${index === active ? ` ${STYLES.active}` : ''}`}
                  data-kr-action="contact-create-use-existing-person"
                  disabled={disabled}
                  onClick={() => onChoose(contact)}
                  onMouseEnter={() => setActive(index)}
                  title={`Make a lead for ${contact.displayName}`}
                  type="button"
                >
                  <span className={STYLES.name}>{contact.displayName}</span>
                  <span className={`${LAYOUT_STYLES.rest} ${STYLES.rest}`}>{personFacts(contact)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={`${LAYOUT_STYLES.empty} ${STYLES.empty}`}>Nobody saved matches. Fill in the form below for a new person.</p>
        )
      ) : null}
    </span>
  )
}
