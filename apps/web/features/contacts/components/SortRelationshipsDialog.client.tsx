'use client'
// file: apps/web/features/contacts/components/SortRelationshipsDialog.client.tsx
/**
 * **Sort relationships** (docs/28, section 6.5; web patch 723): every link still saved only as "Related contact", one
 * line each, "Jane Example is [Parent] of Ann Example", so the links made before relationships had types can be named in one
 * sitting instead of card by card. Each line is saved by itself and leaves the list; a line left alone changes nothing.
 * Opened from Clients & Contacts by a person who may change contacts.
 */

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { UntypedLink } from '@krhomebase/contracts'
import KRCodeLink from '@/components/ui/KRCodeLink.client'
import { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { fetchUntypedLinks, saveLinkType } from '../contactEdits.client'
import { relationshipEnds } from '../relatedLinks'
import RelationshipTypePicker, { type RelationshipChoice } from './RelationshipTypePicker.client'

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  backdrop: 'p-[10px] fixed inset-0 top-[var(--kr-shell-work-top,0px)] left-[var(--kr-shell-work-left,0px)] z-[900] flex items-start justify-center',
  dialog: 'p-[10px] gap-[6px] flex max-h-full w-full max-w-[860px] flex-col',
  header: 'gap-[8px] flex items-center justify-between',
  text: 'm-0',
  list: 'gap-[3px] grid min-h-0 overflow-y-auto',
  row: 'py-[3px] gap-[6px] grid grid-cols-1 items-center md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto]',
  close: 'h-[24px] w-[24px] p-0 grid place-items-center',
  icon: 'size-[12px]',
  button: 'px-[10px] min-h-[24px]',
} as const

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  backdrop: 'bg-(--kr-theme-brand-secondary)/40',
  dialog: 'rounded-[4px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) shadow-[0_18px_50px_rgba(16,42,58,0.22)]',
  title: 'text-[14px] font-extrabold text-(color:--kr-theme-text)',
  hint: 'text-[11px] text-(color:--kr-theme-text-muted)',
  error: 'text-[11px] text-(color:--kr-theme-danger)',
  row: 'border-b border-(--kr-theme-line) text-[12px] leading-tight text-(color:--kr-theme-text) last:border-b-0',
  close: 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-transparent text-(color:--kr-theme-text)',
  button: 'cursor-pointer rounded-[2px] border border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) text-[11px] font-extrabold text-(color:--kr-theme-text-inverse) disabled:cursor-not-allowed disabled:opacity-50',
} as const

export interface SortRelationshipsDialogProps {
  onClose: () => void
  /** Called once on closing when a type was saved, so the cards are read again. */
  onSaved: () => void
}

/** Draws the list of links without a type. */
export default function SortRelationshipsDialog({ onClose, onSaved }: SortRelationshipsDialogProps) {
  const [links, setLinks] = useState<UntypedLink[] | null>(null)
  const [choices, setChoices] = useState<Record<string, RelationshipChoice>>({})
  const [savingId, setSavingId] = useState<string | null>(null)
  const [savedCount, setSavedCount] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    fetchUntypedLinks()
      .then((data) => live && setLinks(data.links))
      .catch((caught: unknown) => live && setError(caught instanceof Error ? caught.message : 'The relationships could not be read.'))
    return () => {
      live = false
    }
  }, [])

  function close(): void {
    if (savedCount) onSaved()
    onClose()
  }

  async function save(link: UntypedLink): Promise<void> {
    const choice = choices[link.id]
    if (!choice) return
    setSavingId(link.id)
    setError('')
    try {
      await saveLinkType(link.table, link.id, choice)
      setLinks((current) => current?.filter((other) => other.id !== link.id) ?? null)
      setSavedCount((count) => count + 1)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The relationship was not saved.')
    } finally {
      setSavingId(null)
    }
  }

  if (typeof document === 'undefined') return null
  return createPortal(
    <div className={`${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`} data-kr-theme-scope="krhomebase" role="presentation">
      <section aria-labelledby="sort-relationships-title" aria-modal="true" className={`${LAYOUT_STYLES.dialog} ${STYLES.dialog}`} data-kr-id="SortRelationshipsDialog" role="dialog">
        <header className={LAYOUT_STYLES.header}>
          <h2 className={`${LAYOUT_STYLES.text} ${STYLES.title}`} id="sort-relationships-title">Sort relationships{links ? ` (${links.length})` : ''}</h2>
          <button aria-label="Close Sort relationships" className={`${LAYOUT_STYLES.close} ${STYLES.close}`} disabled={Boolean(savingId)} title="Close" type="button" onClick={close}><KRHomebaseIcons.Close className={LAYOUT_STYLES.icon} /></button>
        </header>
        <p className={`${LAYOUT_STYLES.text} ${STYLES.hint}`}>These are saved only as Related contact. Pick what each one is, then Save. Both cards change.</p>
        {error ? <p className={`${LAYOUT_STYLES.text} ${STYLES.error}`} role="alert">{error}</p> : null}
        {!links && !error ? <RainbowBusySpinner busy label="Reading the relationships..." size={14} /> : null}
        {/* One link a line: who, what they are, of whom */}
        <div className={LAYOUT_STYLES.list} data-kr-element="sort-relationships-list">
          {links?.map((link) => (
            <div className={`${LAYOUT_STYLES.row} ${STYLES.row}`} data-kr-element="sort-relationships-row" key={link.id}>
              <span><KRCodeLink code={link.to.id} kind="contact">{link.to.displayName}</KRCodeLink> is</span>
              <RelationshipTypePicker disabled={savingId === link.id} ends={relationshipEnds(link.from.kind, link.to.kind)} name={link.to.displayName} value={choices[link.id] ?? { type: 'related_contact' }} onChange={(value) => setChoices((current) => ({ ...current, [link.id]: value }))} />
              <span>of <KRCodeLink code={link.from.id} kind="contact">{link.from.displayName}</KRCodeLink></span>
              <button className={`${LAYOUT_STYLES.button} ${STYLES.button}`} disabled={Boolean(savingId) || !choices[link.id] || choices[link.id]!.type === 'related_contact'} type="button" onClick={() => void save(link)}>{savingId === link.id ? 'Saving...' : 'Save'}</button>
            </div>
          ))}
          {links && !links.length ? <p className={`${LAYOUT_STYLES.text} ${STYLES.hint}`}>Every relationship has a type.</p> : null}
        </div>
      </section>
    </div>,
    document.body,
  )
}
