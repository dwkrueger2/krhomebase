'use client'
// file: apps/web/features/contacts/components/ContactEditRelatedEntities.client.tsx
/**
 * **Related entities** in a person's contact editor (web patch 693; needs API patch 127; the requester, Dec 9, 2026:
 * "Goal is to provide a link to related entity. Not reinvent the relationship.").
 *
 * A person's businesses are the `entity_contact` rows the business's own editor writes under Related contacts. Here
 * the same link is made from the person's side: Search business adds a business as Related contact, the x takes it
 * off (only that row ends; the business keeps everything else). A business where the person holds another role
 * (Point of contact, Registered agent, Executor, Trustee) is shown with its role and no x: those are set on the
 * business, and a role on a client account (Employee, Billing contact and the rest) is set under People. The list is
 * sent as `relatedEntityIds` only when it changed (`ContactEditDialog`).
 *
 * The chips share the look of Related contacts (`ContactEditParts`).
 */

import { useState } from 'react'
import { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import type { KRContactDraft, KRContactRecord, KRRelatedEntity } from '../types'
import { useOptionalDataStore } from '../DataStoreProvider.client'
import IndividualSearch from './IndividualSearch.client'

/** The role the person's side may add and remove (the API's `lk_entity_contact_role_related_contact` label). */
export const RELATED_ENTITY_ROLE = 'Related contact'

/** The businesses on a person's list as Related contact: the draft's starting `relatedEntityIds`. */
export function editableRelatedEntityIds(contact: KRContactRecord): string[] {
  return [...new Set((contact.relatedEntities ?? []).filter((entity) => entity.role === RELATED_ENTITY_ROLE).map((entity) => entity.id))]
}

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  heading: 'mb-[2px] gap-[6px] flex min-h-[22px] items-center justify-between',
  cards: 'pr-[2px] gap-[3px] flex max-h-[68px] flex-wrap content-start items-center overflow-y-auto',
  card: 'inline-flex items-stretch',
  icon: 'size-[10px]',
} as const

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  title: 'm-0 text-[11px] font-[850] uppercase tracking-[0.05em] text-[var(--kr-theme-text-muted,#5a6775)]',
  statusLine: 'm-0 text-[11px] leading-[1.35] text-[var(--kr-theme-text-muted,#5a6775)]',
  name: 'inline-flex min-h-[20px] max-w-[240px] items-center truncate px-[6px] py-[1px] text-[11.5px] font-semibold',
  role: 'inline-flex min-h-[20px] items-center pr-[6px] text-[10.5px] font-normal text-[var(--kr-theme-text-muted,#5a6775)]',
  popOut: 'grid min-h-[20px] w-[20px] cursor-pointer place-items-center border-0 bg-transparent p-0 text-[var(--kr-theme-accent-dark,#004c7f)] hover:bg-[var(--kr-theme-card-surface,#fff)] focus-visible:bg-[var(--kr-theme-card-surface,#fff)]',
  remove: 'grid min-h-[20px] w-[20px] cursor-pointer place-items-center border-0 border-l border-[var(--kr-theme-line,#d7dee5)] bg-transparent p-0 text-inherit hover:bg-[var(--kr-theme-danger,#9d2c20)] hover:text-[var(--kr-theme-text-inverse,#fff)] focus-visible:bg-[var(--kr-theme-danger,#9d2c20)] focus-visible:text-[var(--kr-theme-text-inverse,#fff)] disabled:cursor-not-allowed disabled:opacity-[0.56]',
} as const

/** One chip: the business and, for a role set elsewhere, that role. */
type EntityChip = { id: string; displayName: string; clientNumber: string | null; role: string; editable: boolean }

export interface ContactEditRelatedEntitiesProps {
  contact: KRContactRecord
  draft: KRContactDraft
  onDraftChange: (draft: KRContactDraft) => void
  /** Pops the business out to edit in its own window (the same as a related contact). */
  onEditRelatedContact?: (contactId: string) => void
  savingContact?: boolean
}

/** The business's label, the client number first as Related Entities shows it ("199 · Hampton & Hampton ..."). */
function chipLabel(chip: Pick<EntityChip, 'displayName' | 'clientNumber'>): string {
  return chip.clientNumber ? `${chip.clientNumber} · ${chip.displayName}` : chip.displayName
}

/** Draws the person's Related entities with the business search. Only for a person. */
export function ContactEditRelatedEntities({ contact, draft, onDraftChange, onEditRelatedContact, savingContact = false }: ContactEditRelatedEntitiesProps) {
  const dataStore = useOptionalDataStore()
  // Businesses picked in this edit, by id (the list in the data store may not have them yet).
  const [picked, setPicked] = useState<Record<string, KRRelatedEntity>>({})
  const saved = contact.relatedEntities ?? []
  const selectedIds = draft.relatedEntityIds ?? editableRelatedEntityIds(contact)

  /** A business's name and client number: the saved row, one picked now, else the browser's contact list. */
  function entityOf(id: string): Pick<EntityChip, 'displayName' | 'clientNumber'> {
    const known = saved.find((entity) => entity.id === id) ?? picked[id]
    if (known) return known
    const listed = dataStore?.contacts.find((candidate) => candidate.id === id)
    return { displayName: listed?.displayName ?? id, clientNumber: listed?.clientNumber ?? null }
  }

  const fixed: EntityChip[] = saved
    .filter((entity) => entity.role !== RELATED_ENTITY_ROLE)
    .map((entity) => ({ id: entity.id, displayName: entity.displayName, clientNumber: entity.clientNumber, role: entity.role, editable: false }))
  const editable: EntityChip[] = selectedIds.map((id) => ({ id, ...entityOf(id), role: RELATED_ENTITY_ROLE, editable: true }))
  const chips = [...editable, ...fixed]

  function setIds(ids: string[]): void {
    onDraftChange({ ...draft, relatedEntityIds: ids })
  }

  return (
    <div className="min-w-0" data-kr-element="contact-edit-related-entities">
      <div className={LAYOUT_STYLES.heading}>
        <h4 className={STYLES.title}>Related entities{chips.length ? ` (${chips.length})` : ''}</h4>
        <IndividualSearch
          disabled={savingContact}
          excludeIds={selectedIds}
          kind="entity"
          label="Search business"
          onSelect={(selected) => {
            const listed = dataStore?.contacts.find((candidate) => candidate.id === selected.id)
            setPicked((current) => ({ ...current, [selected.id]: { id: selected.id, displayName: selected.displayName, ecid: selected.icid ?? null, clientNumber: listed?.clientNumber ?? null, role: RELATED_ENTITY_ROLE } }))
            setIds([...new Set([...selectedIds, selected.id])])
          }}
        />
      </div>
      <div className={LAYOUT_STYLES.cards} data-kr-element="related-entities-list">
        {chips.length ? (
          chips.map((chip) => (
            <div
              className={LAYOUT_STYLES.card}
              data-kr-element="related-entity-card"
              key={`${chip.id}:${chip.role}`}
              title={chip.editable ? `${chipLabel(chip)} · Related contact` : `${chipLabel(chip)} · ${chip.role}: set on the business's own editor`}
            >
              <span className={STYLES.name}>{chipLabel(chip)}</span>
              {chip.editable ? null : <span className={STYLES.role}>{chip.role}</span>}
              {onEditRelatedContact ? (
                <button aria-label={`Pop out ${chip.displayName} to edit in its own window`} className={STYLES.popOut} data-kr-element="related-entity-pop-out" title="Pop out: edit this business in its own window" type="button" onClick={() => onEditRelatedContact(chip.id)}>
                  <KRHomebaseIcons.ExternalLink className={LAYOUT_STYLES.icon} />
                </button>
              ) : null}
              {chip.editable ? (
                <button aria-label={`Remove ${chip.displayName} from related entities`} className={STYLES.remove} disabled={savingContact} type="button" onClick={() => setIds(selectedIds.filter((id) => id !== chip.id))}>
                  <KRHomebaseIcons.Close className={LAYOUT_STYLES.icon} />
                </button>
              ) : null}
            </div>
          ))
        ) : (
          <p className={STYLES.statusLine}>No related entities selected.</p>
        )}
      </div>
    </div>
  )
}
