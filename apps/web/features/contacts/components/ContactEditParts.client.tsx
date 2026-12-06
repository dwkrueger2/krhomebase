'use client'
// file: apps/web/features/contacts/components/ContactEditParts.client.tsx
/**
 * Parts of the contact editor used beyond the editor card (web patch 665). They were in the Legacy editor's file
 * (`ContactEditCard.client.tsx`), removed when the Paste & fill design became the only contact editor (the requester,
 * Dec 6, 2026: "I think this concludes the contact editor design. Remove Legacy editor"):
 *  - `getIndividualDisplayName`: a person's shown name from the name fields (preferred name first);
 *  - `ClientNumberAvailability`: what the client-number check said;
 *  - `ClientEditCardCurrentMatters`: the contact's matters, with the client's General Matter (.0);
 *  - `ClientEditCardRelatedContacts`: the related contacts, with search, pop-out, removal (FB-0023) and the hover card.
 * The code is moved as it was; only the style maps hold just the keys these parts use.
 */

import { createPortal } from 'react-dom'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import type { KRContactDraft, KRContactRecord, KRRelatedContact } from '../types'
import IndividualSearch from './IndividualSearch.client'
import { useOptionalDataStore } from '../DataStoreProvider.client'
import { ContactLedgerRowHoverCard } from './ContactLedger.client'
import { relatedContactHoverRow } from './RelatedContactHover.client'
import RelatedContactRemoveDialog from './RelatedContactRemoveDialog.client'

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  relatedSectionHeading: 'mb-[2px] gap-[6px] flex min-h-[22px] items-center justify-between',
  feedList: 'pr-[2px] gap-[1px] grid max-h-[64px] overflow-y-auto',
  feedItem: 'gap-x-[4px] flex min-w-0 items-baseline whitespace-nowrap',
  relatedContactCards: 'pr-[2px] gap-[3px] flex max-h-[68px] flex-wrap content-start items-center overflow-y-auto',
  relatedContactCard: 'inline-flex items-stretch',
  relatedRemoveIcon: 'size-[10px]',
  relatedContactHoverCard: 'fixed z-[10000] min-w-[300px] max-w-[calc(100vw-16px)]',
  relatedLoading: 'gap-1.5 inline-flex items-center',
} as const

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  statusLine: 'm-0 text-[11px] leading-[1.35] text-[var(--kr-theme-text-muted,#5a6775)]',
  statusError: 'm-0 text-[11px] leading-[1.35] text-[var(--kr-theme-danger,#9d2c20)]',
  relatedTitle: 'm-0 text-[11px] font-[850] uppercase tracking-[0.05em] text-[var(--kr-theme-text-muted,#5a6775)]',
  feedItem: 'text-[11px] leading-[1.3] text-[var(--kr-theme-text,#243142)]',
  feedItemNumber: 'font-[800] tabular-nums text-[var(--kr-theme-accent2,#0066cc)]',
  feedItemMeta: 'min-w-0 truncate text-[var(--kr-theme-text-muted,#5a6775)]',
  relatedContactName: 'inline-flex min-h-[20px] max-w-[220px] items-center truncate px-[6px] py-[1px] text-[11.5px] font-semibold',
  relatedContactPopOutButton: 'grid min-h-[20px] w-[20px] cursor-pointer place-items-center border-0 bg-transparent p-0 text-[var(--kr-theme-accent-dark,#004c7f)] hover:bg-[var(--kr-theme-card-surface,#fff)] focus-visible:bg-[var(--kr-theme-card-surface,#fff)]',
  relatedContactRemoveButton: 'grid min-h-[20px] w-[20px] cursor-pointer place-items-center border-0 border-l border-[var(--kr-theme-line,#d7dee5)] bg-transparent p-0 text-inherit hover:bg-[var(--kr-theme-danger,#9d2c20)] hover:text-[var(--kr-theme-text-inverse,#fff)] focus-visible:bg-[var(--kr-theme-danger,#9d2c20)] focus-visible:text-[var(--kr-theme-text-inverse,#fff)] disabled:cursor-not-allowed disabled:opacity-[0.56]',
  relatedContactHoverCard: 'rounded-[3px] border border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-card-surface,#fff)] p-2 text-[12px] text-[var(--kr-theme-text,#243142)] shadow-[0_8px_22px_rgba(0,30,58,0.22)]',
  relatedLoadingSpinner: 'h-3 w-3 animate-spin rounded-full border-2 border-[var(--kr-theme-line,#d7dee5)] border-t-[var(--kr-theme-brand-primary-active,#0a4f9c)]',
} as const

/** Availability state returned by the debounced client-number lookup. */
export type ClientNumberAvailability = 'idle' | 'checking' | 'available' | 'assigned' | 'invalid'

/** Nullable name fields accepted from either a contact record or edit draft. */
interface IndividualDisplayNameSource {
  firstName?: string | null
  lastName?: string | null
  preferredName?: string | null
}

/**
 * Calculates an individual's display name from the editable identity fields.
 * Preferred name takes precedence; first and last name provide the fallback.
 */
export function getIndividualDisplayName(
  draft: IndividualDisplayNameSource,
): string {
  const preferredName = draft.preferredName?.trim() ?? ''
  if (preferredName) return preferredName
  return [draft.firstName?.trim(), draft.lastName?.trim()].filter(Boolean).join(' ')
}

interface ClientEditCardCurrentMattersProps {
  contact: KRContactRecord
}

type CurrentMatterSummary = {
  id: string
  matterNumber: string
  title: string
  role: string
  status: string
}

export function ClientEditCardCurrentMatters({ contact }: ClientEditCardCurrentMattersProps) {
  const generalMatterNumber =
    contact.isClient && contact.clientNumber ? `${contact.clientNumber}.0` : null
  const hasGeneralMatter = Boolean(
    generalMatterNumber &&
    contact.relatedMatters.some((matter) => matter.matterNumber === generalMatterNumber),
  )
  const currentMatters: CurrentMatterSummary[] =
    generalMatterNumber && !hasGeneralMatter
      ? [
          {
            id: `client-general-matter-${contact.id}`,
            matterNumber: generalMatterNumber,
            title: 'Client General Matter',
            role: 'client',
            status: 'open',
          },
          ...contact.relatedMatters,
        ]
      : contact.relatedMatters

  return (
    <div className="min-w-0" data-kr-element="contact-edit-current-matters">
      <div className={LAYOUT_STYLES.relatedSectionHeading}>
        <h4 className={STYLES.relatedTitle}>Current matters</h4>
      </div>
      <div className={LAYOUT_STYLES.feedList}>
        {currentMatters.length ? (
          currentMatters.map((matter) => (
            <p className={`m-0 ${LAYOUT_STYLES.feedItem} ${STYLES.feedItem}`} key={matter.id} title={`${matter.matterNumber} · ${matter.title} · ${matter.role} · ${matter.status}`}>
              <span className={STYLES.feedItemNumber}>{matter.matterNumber}</span>
              <span className={STYLES.feedItemMeta}>
                {matter.title} · {matter.status}
              </span>
            </p>
          ))
        ) : (
          <p className={STYLES.statusLine}>No matters.</p>
        )}
      </div>
    </div>
  )
}
interface ClientEditCardRelatedContactsProps {
  contact: KRContactRecord
  draft: KRContactDraft
  onDraftChange: (draft: KRContactDraft) => void
  onEditRelatedContact?: (contactId: string) => void
  savingContact?: boolean
  relatedContactsLoading?: boolean
  relatedContactsError?: string
}

interface RelatedContactHoverState {
  row: KRContactRecord
  left: number
  top: number
}

// relatedContactHoverRow moved to RelatedContactHover.client.tsx (Nov 16, 2026), shared with the identity header.

export function ClientEditCardRelatedContacts({ contact, draft, onDraftChange, onEditRelatedContact, savingContact = false, relatedContactsLoading = false, relatedContactsError = '' }: ClientEditCardRelatedContactsProps) {
  const dataStore = useOptionalDataStore()
  const [selectedDirectory, setSelectedDirectory] = useState<Record<string, KRRelatedContact>>({})
  const [hoverState, setHoverState] = useState<RelatedContactHoverState | null>(null)
  // FB-0023: the saved related person whose removal is being asked about.
  const [pendingRemoval, setPendingRemoval] = useState<KRRelatedContact | null>(null)
  const hoverClearTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const selectedIds = draft.relatedContactIds ?? contact.relatedContacts.map((related) => related.id)
  const removedHereOnly = draft.relatedContactsRemovedHereOnly ?? []
  // Web patch 657: a person added to the draft from elsewhere (the test design's people in the text) is found in the browser's contact list.
  const fromList: KRRelatedContact[] = selectedIds.flatMap((id) => {
    const listed = dataStore?.contacts.find((candidate) => candidate.id === id)
    return listed ? [{ id: listed.id, displayName: listed.displayName, icid: listed.icid ?? null }] : []
  })
  const relatedContacts = [...contact.relatedContacts, ...Object.values(selectedDirectory), ...fromList]
    .filter((related, index, all) => selectedIds.includes(related.id) && all.findIndex((candidate) => candidate.id === related.id) === index)

  function clearHoverTimer(): void {
    if (!hoverClearTimer.current) return
    clearTimeout(hoverClearTimer.current)
    hoverClearTimer.current = null
  }

  function scheduleHoverClear(): void {
    clearHoverTimer()
    hoverClearTimer.current = setTimeout(() => setHoverState(null), 160)
  }

  function showHover(related: KRRelatedContact, event: MouseEvent<HTMLDivElement>): void {
    clearHoverTimer()
    const directoryContact = dataStore?.contacts.find((candidate) => candidate.id === related.id)
    const rect = event.currentTarget.getBoundingClientRect()
    const cardWidth = 320
    const cardHeight = 220
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - cardWidth - 8))
    const top = rect.bottom + cardHeight <= window.innerHeight - 8 ? rect.bottom + 6 : Math.max(8, rect.top - cardHeight - 6)
    setHoverState({ row: relatedContactHoverRow(related, directoryContact), left, top })
  }

  /** The pop-out button: the parent opens the contact's editor in a pop-out window. */
  function popOutRelatedContact(id: string): void {
    setHoverState(null)
    onEditRelatedContact?.(id)
  }

  useEffect(() => () => clearHoverTimer(), [])

  /** Takes a person off the draft list; `hereOnly` keeps this person on theirs (FB-0023). */
  function applyRemoval(id: string, hereOnly: boolean): void {
    onDraftChange({
      ...draft,
      relatedContactIds: selectedIds.filter((selectedId) => selectedId !== id),
      relatedContactsRemovedHereOnly: hereOnly ? [...new Set([...removedHereOnly, id])] : removedHereOnly.filter((removedId) => removedId !== id),
    })
  }

  /** The chip's x: a saved person-to-person relationship asks first (FB-0023); anything else is removed at once. */
  function removeRelatedContact(id: string): void {
    setHoverState(null)
    const saved = contact.kind === 'individual' ? contact.relatedContacts.find((related) => related.id === id) : undefined
    if (saved) setPendingRemoval(saved)
    else applyRemoval(id, false)
  }
  return (
    <div className="min-w-0" data-kr-element="contact-edit-related-contacts">
      <div className={LAYOUT_STYLES.relatedSectionHeading}>
        <h4 className={STYLES.relatedTitle}>Related contacts{relatedContacts.length ? ` (${relatedContacts.length})` : ''}</h4>
        <IndividualSearch
          disabled={savingContact || relatedContactsLoading}
          excludeIds={[contact.id, ...selectedIds]}
          label="Search individual"
          onAddLater={() => undefined}
          onSelect={(selected) => {
            setSelectedDirectory((current) => ({ ...current, [selected.id]: selected }))
            onDraftChange({
              ...draft,
              relatedContactIds: [...new Set([...selectedIds, selected.id])],
              relatedContactsRemovedHereOnly: removedHereOnly.filter((removedId) => removedId !== selected.id),
            })
          }}
        />
      </div>
      <div className={LAYOUT_STYLES.relatedContactCards} data-kr-element={"related-contacts-list"}>
        {relatedContactsLoading ? (
          <p className={`${STYLES.statusLine} ${LAYOUT_STYLES.relatedLoading}`} role="status">
            <span aria-hidden="true" className={STYLES.relatedLoadingSpinner} />
            Loading related contacts...
          </p>
        ) : relatedContactsError ? (
          <p className={STYLES.statusError} role="alert">{relatedContactsError}</p>
        ) : relatedContacts.length ? (
          relatedContacts.map((related) => (
            <div
              className={LAYOUT_STYLES.relatedContactCard}
              data-kr-element="related-contact-card"
              key={related.id}
              onMouseEnter={(event) => showHover(related, event)}
              onMouseLeave={scheduleHoverClear}
            >
              <span className={STYLES.relatedContactName} title={related.displayName}>
                {related.displayName}
              </span>
              {onEditRelatedContact ? (
                <button
                  aria-label={`Pop out ${related.displayName} to edit in its own window`}
                  className={STYLES.relatedContactPopOutButton}
                  data-kr-element="related-contact-pop-out"
                  title="Pop out: edit this contact in its own window"
                  type="button"
                  onClick={() => popOutRelatedContact(related.id)}
                >
                  <KRHomebaseIcons.ExternalLink className={LAYOUT_STYLES.relatedRemoveIcon} />
                </button>
              ) : null}
              <button
                aria-label={`Remove ${related.displayName} from related contacts`}
                className={STYLES.relatedContactRemoveButton}
                disabled={savingContact || relatedContactsLoading}
                type="button"
                onClick={() => removeRelatedContact(related.id)}
              >
                <KRHomebaseIcons.Close className={LAYOUT_STYLES.relatedRemoveIcon} />
              </button>
            </div>
          ))
        ) : (
          <p className={STYLES.statusLine}>No related contacts selected.</p>
        )}
      </div>
      {/* FB-0023: how a saved relationship is removed (both lists, or this person's only). */}
      <RelatedContactRemoveDialog
        currentName={contact.displayName}
        related={pendingRemoval}
        onCancel={() => setPendingRemoval(null)}
        onChoose={(hereOnly) => {
          if (pendingRemoval) applyRemoval(pendingRemoval.id, hereOnly)
          setPendingRemoval(null)
        }}
      />
      {hoverState && typeof document !== 'undefined' ? createPortal(
        <div
          data-kr-theme-scope="krhomebase"
          className={LAYOUT_STYLES.relatedContactHoverCard}
          style={{ left: hoverState.left, top: hoverState.top }}
          onMouseEnter={clearHoverTimer}
          onMouseLeave={scheduleHoverClear}
          // Drawn into the body, but React still passes its events up to the dialog: keep presses here.
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
        >
          <div className={STYLES.relatedContactHoverCard}>
            <ContactLedgerRowHoverCard row={hoverState.row} />
          </div>
        </div>,
        document.body,
      ) : null}
    </div>
  )
}
