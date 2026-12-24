'use client'
// file: apps/web/features/contacts/components/ContactEditParts.client.tsx
/**
 * Parts of the contact editor used beyond the editor card (web patch 665). They were in the Legacy editor's file
 * (`ContactEditCard.client.tsx`), removed when the Paste & fill design became the only contact editor (the requester,
 * Dec 6, 2026: "I think this concludes the contact editor design. Remove Legacy editor"):
 *  - `getIndividualDisplayName`: a person's shown name from the name fields (preferred name first);
 *  - `ClientNumberAvailability`: what the client-number check said;
 *  - `ClientEditCardCurrentMatters`: the contact's matters, with the client's General Matter (.0).
 * The related contacts list that was here is `ContactEditRelationships` since web patch 723 (docs/28).
 * The code is moved as it was; only the style maps hold just the keys these parts use.
 */

import type { KRContactRecord } from '../types'

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  relatedSectionHeading: 'mb-[2px] gap-[6px] flex min-h-[22px] items-center justify-between',
  feedList: 'pr-[2px] gap-[1px] grid max-h-[64px] overflow-y-auto',
  feedItem: 'gap-x-[4px] flex min-w-0 items-baseline whitespace-nowrap',
} as const

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  statusLine: 'm-0 text-[11px] leading-[1.35] text-[var(--kr-theme-text-muted,#5a6775)]',
  relatedTitle: 'm-0 text-[11px] font-[850] uppercase tracking-[0.05em] text-[var(--kr-theme-text-muted,#5a6775)]',
  feedItem: 'text-[11px] leading-[1.3] text-[var(--kr-theme-text,#243142)]',
  feedItemNumber: 'font-[800] tabular-nums text-[var(--kr-theme-accent2,#0066cc)]',
  feedItemMeta: 'min-w-0 truncate text-[var(--kr-theme-text-muted,#5a6775)]',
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
