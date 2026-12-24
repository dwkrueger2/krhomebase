'use client'
// file: apps/web/features/contacts/components/ContactEditRelationships.client.tsx
/**
 * **Relationships** in the contact editor (docs/28, section 6.4; web patch 723). It takes the place of the two lists
 * Related contacts and Related entities: one line per link, saying what the other person or business is to this one, so
 * one choice labels both cards ("Parent" here is "Child" there). Two businesses can be linked too.
 *
 *  - Search person and Search business add a line as Related contact; its type is then picked. The same contact may
 *    have two lines with different types (a sister who is also the CPA).
 *  - The arrow opens that contact's editor in its own window; hovering the name shows the contact card.
 *  - The x takes a line off. A person's saved link to another person asks first (FB-0023): both lists, or this one only.
 *  - A role set elsewhere (point of contact, registered agent, executor, administrator, trustee) is shown with no picker
 *    and no x.
 *
 * The whole list is the draft's `relatedLinks`.
 */

import { useState } from 'react'
import type { RelatedLinkInput } from '@krhomebase/contracts'
import { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import { useOptionalDataStore } from '../DataStoreProvider.client'
import { editableLinks, relationshipEnds, withRelatedContact } from '../relatedLinks'
import type { KRContactDraft, KRContactKind, KRContactRecord, KRRelatedContact } from '../types'
import IndividualSearch from './IndividualSearch.client'
import { relatedContactLabel, useRelatedContactHover } from './RelatedContactHover.client'
import RelatedContactRemoveDialog from './RelatedContactRemoveDialog.client'
import RelationshipTypePicker from './RelationshipTypePicker.client'

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  heading: 'mb-[2px] gap-[6px] flex min-h-[22px] flex-wrap items-center justify-between',
  searches: 'gap-[4px] flex flex-wrap items-center',
  list: 'pr-[2px] gap-[2px] grid max-h-[124px] overflow-y-auto',
  // The type starts at the same place on every line, with or without an occupation after it.
  row: 'gap-[4px] grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_auto] items-center',
  name: 'min-w-0 truncate',
  tools: 'flex items-center',
  tool: 'h-[22px] w-[22px] p-0 grid place-items-center',
  icon: 'size-[10px]',
} as const

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  title: 'm-0 text-[11px] font-[850] uppercase tracking-[0.05em] text-[var(--kr-theme-text-muted,#5a6775)]',
  statusLine: 'm-0 text-[11px] leading-[1.35] text-[var(--kr-theme-text-muted,#5a6775)]',
  name: 'text-[11.5px] font-semibold text-[var(--kr-theme-text,#243142)]',
  role: 'text-[11px] text-[var(--kr-theme-text-muted,#5a6775)]',
  popOut: 'cursor-pointer rounded-[2px] border-0 bg-transparent text-[var(--kr-theme-accent-dark,#004c7f)] hover:bg-[var(--kr-theme-muted-surface,#f1f4f7)]',
  remove: 'cursor-pointer rounded-[2px] border-0 bg-transparent text-[var(--kr-theme-text-muted,#5a6775)] hover:bg-[var(--kr-theme-danger,#9d2c20)] hover:text-[var(--kr-theme-text-inverse,#fff)] disabled:cursor-not-allowed disabled:opacity-60',
} as const

export interface ContactEditRelationshipsProps {
  contact: KRContactRecord
  draft: KRContactDraft
  onDraftChange: (draft: KRContactDraft) => void
  /** Pops the other contact out to edit in its own window. */
  onEditRelatedContact?: (contactId: string) => void
  savingContact?: boolean
}

/** Draws the contact's relationships with the two searches. */
export default function ContactEditRelationships({ contact, draft, onDraftChange, onEditRelatedContact, savingContact = false }: ContactEditRelationshipsProps) {
  const dataStore = useOptionalDataStore()
  const hover = useRelatedContactHover()
  // Contacts picked in this edit, by id: the browser's list may not have a new one yet.
  const [picked, setPicked] = useState<Record<string, KRRelatedContact>>({})
  const [pendingRemoval, setPendingRemoval] = useState<{ index: number; related: KRRelatedContact } | null>(null)
  const links = draft.relatedLinks ?? editableLinks(contact)
  const removedHereOnly = draft.relatedContactsRemovedHereOnly ?? []
  const fixed = (contact.relatedEntities ?? []).filter((entity) => !entity.type)

  function nameOf(link: RelatedLinkInput): KRRelatedContact {
    const saved = link.kind === 'individual' ? contact.relatedContacts.find((person) => person.id === link.contactId) : contact.relatedEntities?.find((entity) => entity.id === link.contactId)
    if (saved) return { id: saved.id, displayName: saved.displayName }
    if (picked[link.contactId]) return picked[link.contactId]!
    // A person added from the pasted text is found in the browser's contact list (web patch 657).
    const listed = dataStore?.contacts.find((candidate) => candidate.id === link.contactId)
    return { id: link.contactId, displayName: listed?.displayName ?? link.contactId }
  }

  function setLinks(next: RelatedLinkInput[], hereOnly: string[] = removedHereOnly): void {
    onDraftChange({ ...draft, relatedLinks: next, relatedContactsRemovedHereOnly: hereOnly })
  }

  function add(kind: KRContactKind, selected: KRRelatedContact): void {
    setPicked((current) => ({ ...current, [selected.id]: selected }))
    setLinks(withRelatedContact(links, kind, selected.id), removedHereOnly.filter((id) => id !== selected.id))
  }

  function take(index: number, hereOnly: boolean): void {
    const { contactId } = links[index]!
    setLinks(links.filter((_link, at) => at !== index), hereOnly ? [...new Set([...removedHereOnly, contactId])] : removedHereOnly.filter((id) => id !== contactId))
  }

  /** A saved link between two people asks how it goes, when it is their last one; anything else goes at once. */
  function remove(index: number): void {
    hover.close()
    const link = links[index]!
    const saved = contact.kind === 'individual' && link.kind === 'individual' ? contact.relatedContacts.find((person) => person.id === link.contactId) : undefined
    if (saved && links.filter((other) => other.contactId === link.contactId).length === 1) setPendingRemoval({ index, related: saved })
    else take(index, false)
  }

  /** The same contact's plain line is there already, so choosing it again would add nothing. */
  const listed = (kind: KRContactKind) => links.filter((link) => link.kind === kind && link.type === 'related_contact').map((link) => link.contactId)

  return (
    <div className="min-w-0" data-kr-element="contact-edit-relationships">
      <div className={LAYOUT_STYLES.heading}>
        <h4 className={STYLES.title}>Relationships{links.length + fixed.length ? ` (${links.length + fixed.length})` : ''}</h4>
        <div className={LAYOUT_STYLES.searches}>
          <IndividualSearch disabled={savingContact} excludeIds={[contact.id, ...listed('individual')]} label="Search person" onSelect={(selected) => add('individual', selected)} />
          <IndividualSearch disabled={savingContact} excludeIds={[contact.id, ...listed('entity')]} kind="entity" label="Search business" onSelect={(selected) => add('entity', selected)} />
        </div>
      </div>
      <div className={LAYOUT_STYLES.list} data-kr-element="relationships-list">
        {links.length ? <p className={STYLES.statusLine}>What each one is to {contact.displayName || 'this contact'}:</p> : null}
        {links.map((link, index) => {
          const related = nameOf(link)
          const label = relatedContactLabel(related, hover.directoryContact(related.id))
          return (
            <div className={LAYOUT_STYLES.row} data-kr-element="relationship-row" key={`${link.contactId}:${index}`}>
              <span className={`${LAYOUT_STYLES.name} ${STYLES.name}`} onMouseEnter={(event) => hover.show(related, event)} onMouseLeave={hover.scheduleClear}>{label}</span>
              <RelationshipTypePicker
                disabled={savingContact}
                ends={relationshipEnds(contact.kind, link.kind)}
                name={related.displayName}
                taken={links.filter((other, at) => at !== index && other.contactId === link.contactId).map((other) => other.type)}
                value={link}
                onChange={(value) => setLinks(links.map((other, at) => (at === index ? { kind: link.kind, contactId: link.contactId, ...value } : other)))}
              />
              <span className={LAYOUT_STYLES.tools}>
                {onEditRelatedContact ? (
                  <button aria-label={`Pop out ${related.displayName} to edit in its own window`} className={`${LAYOUT_STYLES.tool} ${STYLES.popOut}`} data-kr-element="relationship-pop-out" title="Pop out: edit this contact in its own window" type="button" onClick={() => { hover.close(); onEditRelatedContact(link.contactId) }}>
                    <KRHomebaseIcons.ExternalLink className={LAYOUT_STYLES.icon} />
                  </button>
                ) : null}
                <button aria-label={`Remove ${related.displayName} from relationships`} className={`${LAYOUT_STYLES.tool} ${STYLES.remove}`} disabled={savingContact} title="Remove" type="button" onClick={() => remove(index)}>
                  <KRHomebaseIcons.Close className={LAYOUT_STYLES.icon} />
                </button>
              </span>
            </div>
          )
        })}
        {/* Roles set on the business or under People: shown, not changed here */}
        {fixed.map((entity) => (
          <div className={LAYOUT_STYLES.row} data-kr-element="relationship-row-fixed" key={`${entity.id}:${entity.role}`} title="Set on the business's own editor, or under People">
            <span className={`${LAYOUT_STYLES.name} ${STYLES.name}`}>{relatedContactLabel(entity, entity)}</span>
            <span className={STYLES.role}>{entity.role}</span>
          </div>
        ))}
        {!links.length && !fixed.length ? <p className={STYLES.statusLine}>No relationships yet.</p> : null}
      </div>
      <RelatedContactRemoveDialog
        currentName={contact.displayName}
        related={pendingRemoval?.related ?? null}
        onCancel={() => setPendingRemoval(null)}
        onChoose={(hereOnly) => {
          if (pendingRemoval) take(pendingRemoval.index, hereOnly)
          setPendingRemoval(null)
        }}
      />
      {hover.card}
    </div>
  )
}
