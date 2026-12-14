'use client'
// file: apps/web/features/communications/components/EntryContextPerson.client.tsx
/**
 * One contact in Entry Context (web patch 638, the requester, Dec 2, 2026): a single line (the name and what they are)
 * that opens under itself to their phones, email, website and address, each with Copy and Insert.
 *
 *  - Resting on the line opens it, and so does reaching it with the keyboard. Pressing the name keeps it open, or lets go.
 *  - What opened stays open until the pointer leaves the list, so no line moves under the pointer
 *    (`CommunicationAttributionPanel` keeps which are open).
 *  - Copy, Insert and Open contact show on the open line only; their place is always kept.
 *
 * Dec 4, 2026 (FB-0030, web patch 649): Open contact opens the contact's own page in a new browser tab, not the record panel.
 *
 * `RowActions` (Copy and Insert) is shared with the panel's client and matter lines.
 */

import { useEffect, useRef } from 'react'
import { recordHref } from '@/features/code-links/codeAddress'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import type { EntryContextField, EntryContextPerson as Person } from '../workstreamEntryContext'

/** Reusable color, typography, border, and control treatments owned by this component. */
const STYLES = {
  person: 'border-t border-(--kr-theme-communication-line)',
  personOpen: 'bg-(--kr-theme-communication-reaction-surface)',
  name: 'min-w-0 cursor-pointer truncate border-0 bg-transparent text-left text-[11px] font-bold text-(color:--kr-theme-communication-text) focus-visible:outline-2 focus-visible:outline-(--kr-theme-communication-accent-strong)',
  nameKept: 'text-(color:--kr-theme-communication-accent)',
  meta: 'shrink-0 text-[10px] text-(color:--kr-theme-communication-text-subtle)',
  fieldLabel: 'text-[10px] font-bold text-(color:--kr-theme-communication-text-subtle)',
  fieldValue: 'min-w-0 text-[11px] [overflow-wrap:anywhere] text-(color:--kr-theme-communication-text)',
  action:
    'size-[18px] cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-(color:--kr-theme-communication-text-muted) hover:border-(--kr-theme-communication-accent-strong) hover:text-(color:--kr-theme-communication-text)',
  actionIcon: 'size-[11px]',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Structural spacing and alignment utilities kept separate from visual treatments. */
const LAYOUT_STYLES = {
  person: 'grid',
  line: 'gap-[4px] flex min-w-0 items-center',
  name: 'p-0 flex-1',
  actions: 'gap-[4px] flex shrink-0 items-center',
  hidden: 'invisible',
  fields: 'pb-[2px] gap-[1px] grid',
  field: 'gap-[4px] grid grid-cols-[42px_minmax(0,1fr)_auto_auto] items-center',
  action: 'flex shrink-0 items-center justify-center',
} as const

/** Copy and Insert for one row. */
export function RowActions({ label, onCopy, onInsert }: { label: string; onCopy: () => void; onInsert: () => void }) {
  return (
    <>
      {/* The mouse-down is kept from the panel, so the note keeps its caret */}
      <button aria-label={`Copy ${label}`} className={`${LAYOUT_STYLES.action} ${STYLES.action}`} data-kr-action="entry-context-copy" onClick={onCopy} onMouseDown={(event) => event.preventDefault()} title={`Copy ${label}`} type="button">
        <KRHomebaseIcon className={STYLES.actionIcon} name="copy" />
      </button>
      <button aria-label={`Insert ${label} into the note`} className={`${LAYOUT_STYLES.action} ${STYLES.action}`} data-kr-action="entry-context-insert" onClick={onInsert} onMouseDown={(event) => event.preventDefault()} title={`Insert ${label} into the note at the cursor (also copies it)`} type="button">
        <KRHomebaseIcon className={STYLES.actionIcon} name="insert" />
      </button>
    </>
  )
}

export interface EntryContextPersonProps {
  person: Person
  open: boolean
  /** Pressed, or its chip in an entry was: it stays open. */
  kept: boolean
  /** Grows each time its chip is pressed: the line comes into view. */
  shownCount: number
  onRest: () => void
  onLeave: () => void
  onReach: () => void
  onKeep: () => void
  onCopy: (field: EntryContextField, words: string) => void
  onInsert: (field: EntryContextField, words: string) => void
}

/** See the file comment. */
export default function EntryContextPerson({ kept, onCopy, onInsert, onKeep, onLeave, onReach, onRest, open, person, shownCount }: EntryContextPersonProps) {
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const view = row.current?.ownerDocument.defaultView
    if (!shownCount || !view) return undefined
    // On the next frame: its details are open by then, so they come into view with the line (web patch 706).
    const frame = view.requestAnimationFrame(() => row.current?.scrollIntoView?.({ block: 'nearest' }))
    return () => view.cancelAnimationFrame(frame)
  }, [shownCount])
  const target = person.name.insert.kind === 'chip' ? person.name.insert.candidate.target : null
  const href = target ? recordHref(target) : null
  return (
    <div
      className={`${LAYOUT_STYLES.person} ${STYLES.person} ${open ? STYLES.personOpen : ''}`}
      data-kr-element="entry-context-person"
      data-kr-open={open}
      ref={row}
      onPointerEnter={(event) => {
        // A finger has nothing to rest; it presses the name.
        if (event.pointerType !== 'touch') onRest()
      }}
      onPointerLeave={onLeave}
    >
      {/* The contact's line */}
      <div className={LAYOUT_STYLES.line}>
        <button
          aria-expanded={open}
          className={`${LAYOUT_STYLES.name} ${STYLES.name} ${kept ? STYLES.nameKept : ''}`}
          data-kr-action="entry-context-keep"
          title={kept ? 'Press to let it close' : `${person.name.text}: press to keep open`}
          type="button"
          onClick={onKeep}
          onFocus={(event) => {
            if (event.currentTarget.matches(':focus-visible')) onReach()
          }}
          onMouseDown={(event) => event.preventDefault()}
        >
          {person.name.text}
        </button>
        <span className={STYLES.meta}>{person.meta}</span>
        <span className={`${LAYOUT_STYLES.actions} ${open ? '' : LAYOUT_STYLES.hidden}`}>
          {/* Opens the contact's own page in a new browser tab (FB-0030; it opened the record panel) */}
          {href ? (
            <a aria-label={`Open ${person.name.text} in a new tab`} className={`${LAYOUT_STYLES.action} ${STYLES.action}`} data-kr-action="entry-context-open" href={href} rel="noopener" target="_blank" title={`Open ${person.name.text} in a new tab`} onMouseDown={(event) => event.preventDefault()}>
              <KRHomebaseIcon className={STYLES.actionIcon} name="external-link" />
            </a>
          ) : null}
          <RowActions label={person.name.text} onCopy={() => onCopy(person.name, 'the name')} onInsert={() => onInsert(person.name, 'the name')} />
        </span>
      </div>
      {/* Everything kept about the contact, while the line is open */}
      {open && person.fields.length ? (
        <div className={LAYOUT_STYLES.fields}>
          {person.fields.map((field) => (
            <div className={LAYOUT_STYLES.field} data-kr-element="entry-context-field" key={field.kind + field.label}>
              <span className={STYLES.fieldLabel}>{field.label}</span>
              <span className={STYLES.fieldValue}>{field.text}</span>
              <RowActions label={`${person.name.text} ${field.label.toLowerCase()}`} onCopy={() => onCopy(field, field.label.toLowerCase())} onInsert={() => onInsert(field, field.label.toLowerCase())} />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
