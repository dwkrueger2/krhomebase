'use client'
// file: apps/web/features/communications/components/NoteLinkBox.client.tsx
/**
 * The link box under the shared note editor (web patch 638): the words, the address, and Open, Copy and Remove for a link
 * that exists. Enter saves, Escape closes. `useNoteLinks` keeps what it holds.
 */

import { useEffect, useRef, useState } from 'react'
import { safeAddress, typedAddress } from '../noteLinks'
import type { NoteLinks } from '../useNoteLinks.client'

/** Color, type, border, and general-esthetic utilities, on the dark Communication Colors and on a page. */
const STYLES = {
  dark: {
    input: 'px-[6px] h-[24px] min-w-0 flex-1 rounded-[3px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-composer-surface) text-[12px] text-(color:--kr-theme-communication-text) outline-none focus:border-(--kr-theme-communication-accent-strong)',
    button: 'px-[6px] h-[22px] cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-[11px] font-bold leading-tight text-(color:--kr-theme-communication-text-muted) hover:border-(--kr-theme-communication-accent-strong) hover:text-(color:--kr-theme-communication-text) disabled:cursor-not-allowed disabled:opacity-40',
  },
  page: {
    input: 'px-[6px] h-[24px] min-w-0 flex-1 rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-accent)',
    button: 'px-[6px] h-[22px] cursor-pointer rounded-[3px] border border-(--kr-theme-line) bg-transparent text-[11px] font-bold leading-tight text-(color:--kr-theme-text) hover:border-(--kr-theme-accent) disabled:cursor-not-allowed disabled:opacity-40',
  },
  problem: 'text-[11px] font-bold text-(color:--kr-theme-warning)',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

const LAYOUT_STYLES = {
  box: 'mt-[3px] gap-[3px] grid',
  fieldsRow: 'gap-[3px] flex items-center',
  buttonsRow: 'gap-[3px] flex flex-wrap items-center',
} as const

/** See the file comment. */
export default function NoteLinkBox({ links, tone }: { links: NoteLinks; tone: 'dark' | 'page' }) {
  const { draft } = links
  const addressRef = useRef<HTMLInputElement>(null)
  const [problem, setProblem] = useState('')
  const [copied, setCopied] = useState(false)
  const opened = draft ? (draft.anchor ?? draft.range ?? 'end') : null
  // Each link opened: the keyboard starts in its address.
  useEffect(() => {
    setProblem('')
    setCopied(false)
    addressRef.current?.focus()
    addressRef.current?.select()
  }, [opened])
  if (!draft) return null

  const look = STYLES[tone]
  const address = typedAddress(draft.address)
  // The page the box is on: the main window's, or a pop-out's.
  const view = () => addressRef.current?.ownerDocument.defaultView ?? null
  function save(): void {
    if (!links.save()) setProblem('That is not an address this can link to.')
  }
  return (
    <div
      className={LAYOUT_STYLES.box}
      data-kr-element="workstream-rte-link-editor"
      onKeyDown={(event) => {
        // Enter on a button presses that button.
        if (event.key === 'Enter' && (event.target as Element).tagName === 'INPUT') {
          event.preventDefault()
          save()
        } else if (event.key === 'Escape') {
          event.preventDefault()
          links.close()
        }
      }}
    >
      {/* The words and the address */}
      <div className={LAYOUT_STYLES.fieldsRow} data-kr-element="note-link-fields-row">
        <input aria-label="Link text" className={look.input} placeholder="Link text" value={draft.text} onChange={(event) => links.change({ text: event.target.value })} />
        <input
          aria-label="Link address"
          className={look.input}
          placeholder="https:// or folder path"
          ref={addressRef}
          value={draft.address}
          onChange={(event) => {
            setProblem('')
            links.change({ address: event.target.value })
          }}
        />
      </div>
      {/* What can be done with the link */}
      <div className={LAYOUT_STYLES.buttonsRow}>
        <button className={look.button} data-kr-action="save-note-link" disabled={!draft.address.trim()} type="button" onClick={save}>
          {draft.anchor ? 'Change link' : 'Add link'}
        </button>
        {draft.anchor ? (
          <>
            <button className={look.button} disabled={!safeAddress(address)} type="button" onClick={() => view()?.open(address!, '_blank', 'noopener,noreferrer')}>
              Open
            </button>
            <button className={look.button} type="button" onClick={() => void view()?.navigator.clipboard?.writeText(draft.address).then(() => setCopied(true), () => undefined)}>
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button className={look.button} data-kr-action="remove-note-link" type="button" onClick={links.remove}>
              Remove link
            </button>
          </>
        ) : null}
        <button className={look.button} type="button" onClick={links.close}>
          Cancel
        </button>
        {problem ? (
          <span className={STYLES.problem} role="alert">
            {problem}
          </span>
        ) : null}
      </div>
    </div>
  )
}
