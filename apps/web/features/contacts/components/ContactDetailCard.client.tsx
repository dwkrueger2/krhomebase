'use client'
// file: apps/web/features/contacts/components/ContactDetailCard.client.tsx
/**
 * The Detail tab of an open contact: the identity header, then two cards side by side, "Contact notes" and the navy
 * "Client Billing Account" button. Ported from the old `modules/contacts/components/ContactDetailCard.client.tsx`;
 * layout and wording unchanged, colors from the theme tokens.
 *
 * Changes: the close button (×) closes the open contact through the frame. The billing button opens Billing; until
 * Billing is ported (plan stages 2 to 4) that is its holding panel, and the old hover prefetch of the client's
 * billing data comes back with it.
 *
 * Web patch 667 (the requester, Dec 6, 2026: "the data-kr-element="contact-detail-body" contact Notes was not
 * displaying what was put in the notes section of the Contact Editor"): the browser cache never holds notes (privacy:
 * `contactsStore.client.ts`), so a contact read from the cache has none, and the card said "No notes recorded" for a
 * contact that has them. Such a contact's notes are now read from the API (`useContactNotes`), once per saved version.
 *
 * Web patch 679 (the requester, Dec 7, 2026: a lead can be made from a person already saved, a client too): a person's
 * card has **Create Lead** under the notes when `onCreateLead` is given (the workspace gives it to people who may create
 * contacts); the workspace opens Create Lead for this person, which opens their open lead instead when they have one.
 *
 * Web patch 669: the notes draw a lead they name ("See Lead L012", which the API writes on a new lead's person, API
 * patch 113) as a link to the lead (`KRCodeText`).
 */

import { useEffect, useState } from 'react'
import KRCloseCardButton from '@/components/ui/KRCloseCardButton.client'
import KRCodeText from '@/components/ui/KRCodeText.client'
import { L } from '@/lib/KRUtilities'
import { fetchContactDetail } from '../contactEdits.client'
import type { KRContactRecord } from '../types'
import IndividualSummaryDetails from './IndividualSummaryDetails.client'

const LAYOUT_STYLES = {
  cardShell: 'w-full min-w-0 overflow-hidden',
  detailBody: 'grid min-w-0 gap-[10px] px-[12px] pb-[12px] pt-[10px] md:px-[16px] md:pb-[16px] md:pt-[12px]',
  detailGrid: 'grid min-w-0 grid-cols-1 gap-[10px] md:grid-cols-2',
  infoCard: 'min-w-0 px-[10px] py-[9px]',
  infoCardText: 'm-0',
  sectionTitle: 'm-0 mb-[4px]',
  actionRow: 'flex items-center',
  actionButton: 'px-[10px] py-[3px] min-h-[26px] inline-flex items-center',
} as const

const STYLES = {
  cardShell: 'relative rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) shadow-[0_1px_3px_rgba(27,35,48,0.12)]',
  infoCard: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-shell-surface)',
  infoCardText: 'whitespace-pre-wrap text-[12px] leading-[1.4] text-(color:--kr-theme-text-muted)',
  sectionTitle: 'text-[12px] font-extrabold uppercase tracking-[0.08em] text-(color:--kr-theme-text)',
  /** Navy button; hover shifts to the brand's primary so the change shows without darkening the text. */
  billingButton:
    'w-full rounded-[2px] border border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) text-left cursor-pointer transition-colors hover:border-(--kr-theme-brand-primary) hover:bg-(--kr-theme-brand-primary) disabled:cursor-not-allowed disabled:opacity-60',
  billingButtonTitle: 'text-[12px] font-extrabold uppercase tracking-[0.08em] text-(color:--kr-theme-text-inverse)',
  billingButtonText: 'whitespace-pre-wrap text-[12px] leading-[1.4] text-(color:--kr-theme-text-inverse) opacity-85',
  actionButton: 'rounded-[2px] border border-(--kr-theme-line) bg-transparent text-[11px] font-extrabold text-(color:--kr-theme-text) cursor-pointer hover:border-(--kr-theme-brand-primary-active) hover:text-(color:--kr-theme-brand-primary-active)',
} as const

export interface ContactDetailCardProps {
  contact: KRContactRecord
  /** Opens the editor. Absent: no pencil. */
  onEdit?: () => void
  /** Closes this open contact. */
  onClose?: () => void
  /** Opens Projects & Matters with this matter chosen. */
  onOpenMatter?: (matterId: string) => void
  /** Opens a related contact. */
  onOpenContact?: (contactId: string) => void
  /** Opens Billing for this client account. */
  onOpenBilling?: (clientId: string) => void
  /** Opens Create Lead for this person (web patch 679). Absent: no button. */
  onCreateLead?: () => void
}

/** What the notes card shows while the notes are read, when they could not be read, and when there are none. */
const NOTES_LOADING = 'Loading notes...'
const NOTES_FAILED = 'The notes could not be loaded. Reopen the contact to try again.'
const NOTES_NONE = 'No notes recorded for this contact.'

/**
 * The contact's notes. A contact read from the API (or just saved) carries them; one read from the browser cache does
 * not (`notes` null, `detailsLoaded` not true), so its notes are read from `GET /v1/contacts/{id}` once for each saved
 * version (`updatedAt`). The SSN and date of birth in that reply are not kept.
 */
function useContactNotes(contact: KRContactRecord): string {
  const needsRead = contact.notes == null && contact.detailsLoaded !== true
  const key = `${contact.id}|${contact.updatedAt ?? ''}`
  const [read, setRead] = useState<{ key: string; notes: string | null; failed: boolean } | null>(null)
  useEffect(() => {
    if (!needsRead) return
    let cancelled = false
    fetchContactDetail(contact.id)
      .then((loaded) => {
        if (!cancelled) setRead({ key, notes: loaded.notes ?? null, failed: false })
      })
      .catch((error: unknown) => {
        L(`[CONTACT_DETAIL:84] notes not loaded contactId=${contact.id} error=${error instanceof Error ? error.message : String(error)}`)
        if (!cancelled) setRead({ key, notes: null, failed: true })
      })
    return () => {
      cancelled = true
    }
  }, [contact.id, key, needsRead])
  if (!needsRead) return contact.notes || NOTES_NONE
  if (read?.key !== key) return NOTES_LOADING
  if (read.failed) return NOTES_FAILED
  return read.notes || NOTES_NONE
}

export default function ContactDetailCard({ contact, onEdit, onClose, onOpenMatter, onOpenContact, onOpenBilling, onCreateLead }: ContactDetailCardProps) {
  const notes = useContactNotes(contact)
  return (
    <div className={`${LAYOUT_STYLES.cardShell} ${STYLES.cardShell}`} data-kr-id="ContactDetailCard" data-kr-component="ContactDetailCard">
      {onClose ? <KRCloseCardButton ariaLabel={`Close ${contact.displayName} contact card`} dataKrElement="contact-detail-close-button" onClick={onClose} title="Close contact card" /> : null}
      <IndividualSummaryDetails contact={contact} onEdit={onEdit} onOpenMatter={onOpenMatter} onOpenContact={onOpenContact} />

      {/* Notes and the billing account */}
      <section className={LAYOUT_STYLES.detailBody} data-kr-element="contact-detail-body">
        <div className={LAYOUT_STYLES.detailGrid}>
          <article className={`${LAYOUT_STYLES.infoCard} ${STYLES.infoCard}`}>
            <h3 className={`${LAYOUT_STYLES.sectionTitle} ${STYLES.sectionTitle}`}>Contact notes</h3>
            {/* A lead named in the notes ("See Lead L012", web patch 669) is a link */}
            <p className={`${LAYOUT_STYLES.infoCardText} ${STYLES.infoCardText}`} data-kr-element="contact-detail-notes">
              <KRCodeText text={notes} />
            </p>
          </article>
          <button
            className={`${LAYOUT_STYLES.infoCard} ${STYLES.billingButton}`}
            data-kr-id="ContactDetailCard-Client-Billing-Account-Button"
            data-kr-element="contact-detail-billing-account"
            disabled={!contact.isClient || !contact.clientId || !onOpenBilling}
            onClick={() => {
              if (contact.clientId) onOpenBilling?.(contact.clientId)
            }}
            type="button"
          >
            <h3 className={`${LAYOUT_STYLES.sectionTitle} ${STYLES.billingButtonTitle}`}>Client Billing Account</h3>
            <p className={`${LAYOUT_STYLES.infoCardText} ${STYLES.billingButtonText}`}>
              {contact.isClient ? `${contact.clientNumber || 'Client account'} · ${contact.clientStatus || 'active'}` : 'This contact does not have a client account.'}
            </p>
          </button>
        </div>
        {/* Create Lead (web patch 679): a lead for this person, a client too */}
        {onCreateLead ? (
          <div className={LAYOUT_STYLES.actionRow}>
            <button className={`${LAYOUT_STYLES.actionButton} ${STYLES.actionButton}`} data-kr-action="contact-detail-create-lead" onClick={onCreateLead} title={`Make a lead for ${contact.displayName}, or open the lead they have`} type="button">
              Create Lead
            </button>
          </div>
        ) : null}
      </section>
    </div>
  )
}
