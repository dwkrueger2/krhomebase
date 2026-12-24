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
 *
 * Web patch 696 (B005, the requester, Dec 9, 2026): the navy "Client Billing Account" button moved into the identity
 * details' left column, under the SSN (`ContactIdentityDetails`, `onOpenBilling`), and "Contact notes" takes the
 * section's whole width and is edited in place (`ContactNotesInline`: saved when the box is left, with Revert).
 *
 * Dec 24, 2026 (docs/28, web patch 723): the proposal buttons beside Create Lead, and what the last one saved.
 */

import { useEffect, useState, type ReactNode } from 'react'
import KRCloseCardButton from '@/components/ui/KRCloseCardButton.client'
import { L } from '@/lib/KRUtilities'
import { fetchContactDetail } from '../contactEdits.client'
import type { KRContactRecord } from '../types'
import ContactNotesInline, { type ContactNotesRevert } from './ContactNotesInline.client'
import IndividualSummaryDetails from './IndividualSummaryDetails.client'

const LAYOUT_STYLES = {
  cardShell: 'w-full min-w-0 overflow-hidden',
  detailBody: 'grid min-w-0 gap-[10px] px-[12px] pb-[12px] pt-[10px] md:px-[16px] md:pb-[16px] md:pt-[12px]',
  actionRow: 'gap-[4px] flex flex-wrap items-center',
  actionButton: 'px-[10px] py-[3px] min-h-[26px] inline-flex items-center',
} as const

const STYLES = {
  cardShell: 'relative rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) shadow-[0_1px_3px_rgba(27,35,48,0.12)]',
  actionMessage: 'text-[11px] text-(color:--kr-theme-text-muted)',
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
  /** Proposal buttons (docs/28, web patch 723), drawn beside Create Lead. */
  proposalActions?: (buttonClassName: string) => ReactNode
  /** What the last proposal button saved. */
  actionMessage?: string
  /** True when the notes may be edited in place (web patch 696; the person may change this contact). */
  canEditNotes?: boolean
  /** The notes' Revert, kept by the workspace while the contact stays open (web patch 696). */
  notesRevert?: ContactNotesRevert | null
  onNotesRevertChange?: (revert: ContactNotesRevert | null) => void
}

/**
 * The contact's notes. A contact read from the API (or just saved) carries them; one read from the browser cache does
 * not (`notes` null, `detailsLoaded` not true), so its notes are read from `GET /v1/contacts/{id}` once for each saved
 * version (`updatedAt`). The SSN and date of birth in that reply are not kept.
 */
function useContactNotes(contact: KRContactRecord): { notes: string | null; state: 'loading' | 'failed' | 'ready' } {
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
  if (!needsRead) return { notes: contact.notes || null, state: 'ready' }
  if (read?.key !== key) return { notes: null, state: 'loading' }
  if (read.failed) return { notes: null, state: 'failed' }
  return { notes: read.notes || null, state: 'ready' }
}

export default function ContactDetailCard({ actionMessage = '', contact, onEdit, onClose, onOpenMatter, onOpenContact, onOpenBilling, onCreateLead, canEditNotes = false, notesRevert = null, onNotesRevertChange, proposalActions }: ContactDetailCardProps) {
  const notes = useContactNotes(contact)
  // Without an owner (a test, an older caller) the Revert lives here, for as long as the card is drawn.
  const [ownRevert, setOwnRevert] = useState<ContactNotesRevert | null>(null)
  const revert = onNotesRevertChange ? notesRevert : ownRevert
  return (
    <div className={`${LAYOUT_STYLES.cardShell} ${STYLES.cardShell}`} data-kr-id="ContactDetailCard" data-kr-component="ContactDetailCard">
      {onClose ? <KRCloseCardButton ariaLabel={`Close ${contact.displayName} contact card`} dataKrElement="contact-detail-close-button" onClick={onClose} title="Close contact card" /> : null}
      <IndividualSummaryDetails contact={contact} onEdit={onEdit} onOpenBilling={onOpenBilling} onOpenMatter={onOpenMatter} onOpenContact={onOpenContact} />

      {/* Contact notes, the section's whole width, edited in place (web patch 696) */}
      <section className={LAYOUT_STYLES.detailBody} data-kr-element="contact-detail-body">
        <ContactNotesInline
          canEdit={canEditNotes}
          contact={contact}
          notes={notes.notes}
          onRevertChange={onNotesRevertChange ?? setOwnRevert}
          revert={revert?.contactId === contact.id ? revert : null}
          state={notes.state}
        />
        {/* Create Lead (web patch 679): a lead for this person, a client too */}
        {onCreateLead || proposalActions || actionMessage ? (
          <div className={LAYOUT_STYLES.actionRow}>
            {onCreateLead ? <button className={`${LAYOUT_STYLES.actionButton} ${STYLES.actionButton}`} data-kr-action="contact-detail-create-lead" onClick={onCreateLead} title={`Make a lead for ${contact.displayName}, or open the lead they have`} type="button">
              Create Lead
            </button> : null}
            {proposalActions?.(`${LAYOUT_STYLES.actionButton} ${STYLES.actionButton}`)}
            {actionMessage ? <span className={STYLES.actionMessage} role="status">{actionMessage}</span> : null}
          </div>
        ) : null}
      </section>
    </div>
  )
}
