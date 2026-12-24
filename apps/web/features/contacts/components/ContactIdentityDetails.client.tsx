'use client'
// file: apps/web/features/contacts/components/ContactIdentityDetails.client.tsx
/**
 * The right part of a contact's identity header: name (with the pencil when the person may edit), the client-state
 * pill and client number, the address (a Google Maps link and three copy buttons), email and four phone rows, and on
 * the right the associated matters and related contacts. Ported from the old
 * `modules/contacts/components/ContactIdentityDetails.tsx`; layout and wording unchanged.
 *
 * Changes:
 *  - Colors read the theme tokens (`--kr-theme-*`) instead of the old `--kr-*` names with fallbacks.
 *  - A related contact opens as an open contact in the frame (`onOpenContact`) instead of reloading the page with
 *    `?contactId=`.
 *  - Associated matters: the matters API is not ported yet (it comes with Billing, plan stage 3), so the list is empty
 *    and says so instead of "No matters linked".
 *  - The pencil calls `onEdit`; without it the pencil is not drawn. The client-state pill was a menu that opened the
 *    editor; since web patch 600 (FB-0028) it is a plain status.
 *
 * Nov 16, 2026 (the requester): a related contact shows the contact editor's hover card on hover
 *   (`useRelatedContactHover`, shared with `ContactEditPasteCard`), and a related contact that is a client shows its number
 *   first, "[107] Client Name" (`relatedContactLabel`). The button's own title tooltip is gone: the card replaces it.
 * Nov 16, 2026 (FB-0003, FB-0004): the SSN (individual) or EIN (entity) row, masked with an eye to show it and a copy
 *   button (`ContactTaxIdLine`). Each copy button sits right after the text it copies instead of at the far right of
 *   the line, and the three address copy buttons have their own icons: address only (pin), name and mailing address
 *   (envelope), full contact block (card).
 * Nov 16, 2026 (FB-0004, second pass): hovering an address copy button shows exactly what it copies, in the hover
 *   card's look, and the card blinks when it copies (`KRCopyPreviewButton`); the copied address has "City, ST, Zip" on
 *   its own line (`contactCopyText.ts`); the summary's rows sit closer together.
 *
 * Nov 23, 2026 (the requester's plan, web patch 586): a person's businesses are listed in their own box, **Related
 *   Entities** (`ContactRelatedEntities`), under Related Contacts, which stays people only. A business's Related
 *   Contacts also lists its point of contact and registered agent, each with that role (`relatedLinks.ts`).
 *
 * Dec 24, 2026 (docs/28, web patch 723): Related Contacts is grouped by type (Family, Employer, Employees, Advisors,
 *   Businesses, Other), and typed businesses are in the groups. The state pill says Proposal Sent, with its days.
 *
 * Read-only: nothing here writes.
 * Dec 9, 2026 (web patch 694, API patch 128; the requester: "add up to 10 separate phone number but only list the 1st 4 on
 * the contact card"): the phone rows are the contact's saved phones in order (Office, then the second phone, then the
 * others), each labeled by its kind, the first four only (`CARD_PHONE_LIMIT`), with "+n more" when there are more; the
 * Fax row stays. A contact with no phone shows one "No phone recorded" row.
 *
 * Dec 9, 2026 (web patch 695, API patch 129; B001, the requester: a primary and a secondary email): the Email row is the
 * primary email; the second email (`emailSecondary`) shows on the row under it only when there is one. The card shows
 * these two at most; the others (`otherEmails`, up to ten emails in all) are named by "+n more" under them.
 *
 * Dec 7, 2026 (web patch 673; repository patch 137): the pills show the accounts the person belongs to under another
 *   number ("Executor 091", "Spouse 291"; a joint account's people and an estate's Executor), so both numbers show,
 *   and "Deceased <date>" once a date of death is saved. **People** beside the client pill and the pencil on a
 *   membership pill open `ClientAccountPeopleDialog` (read only without `onEdit`).
 *
 * Dec 10, 2026 (web patch 699, API patch 133; the requester: "underneath of The social security number but put it at
 *   the bottom"): `ContactPracticeAccount` closes the left column, at its bottom: a staff member's own practice account,
 *   or a practice account's owner.
 */

import { CLIENT_STAGE_LABELS, websiteAddress, websiteLabel } from '@krhomebase/contracts'
import { useState, type FC, type ReactNode } from 'react'
import KRCodeLink from '@/components/ui/KRCodeLink.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import KRCopyButton from '@/components/ui/KRCopyButton.client'
import KRCopyPreviewButton from '@/components/ui/KRCopyPreviewButton.client'
import { proposalSentLabel } from '@/features/proposals/proposalWords'
import { contactCopyTexts } from '../contactCopyText'
import { plainBusinesses, relatedGroups } from '../relatedLinks'
import type { KRContactRecord } from '../types'
import ClientAccountPeopleDialog from './ClientAccountPeopleDialog.client'
import ContactRelatedEntities from './ContactRelatedEntities.client'
import ContactTaxIdLine from './ContactTaxIdLine.client'
import { relatedContactLabel, useRelatedContactHover } from './RelatedContactHover.client'
import { PracticePill } from '@/components/ui/PracticeMark.client'
import ContactPracticeAccount from './ContactPracticeAccount.client'

const LAYOUT_STYLES = {
  contactIcon: 'inline-flex size-[15px] shrink-0 items-center justify-center',
  details: 'grid min-w-0 grid-cols-[minmax(280px,1fr)_minmax(240px,0.78fr)] gap-[16px] max-[1023px]:grid-cols-1',
  detailsLeft: 'gap-[6px] flex min-w-0 flex-col',
  detailsRight: 'gap-[8px] flex min-w-0 flex-col self-start',
  nameRow: 'gap-[8px] flex min-h-[30px] items-baseline',
  name: 'm-0',
  pills: 'gap-[4px] flex flex-wrap items-center',
  // Rows close together (the requester, Nov 16, 2026): 6px above the summary, 2px between its rows.
  identitySummary: 'pt-[6px] block',
  contactStack: 'gap-[2px] flex flex-col',
  // Icon, the value (only as wide as its text), then its copy buttons right beside it (FB-0004).
  contactLine: 'gap-[7px] grid min-w-0 grid-cols-[15px_minmax(0,max-content)_minmax(0,1fr)] items-center',
  contactBody: 'min-w-0',
  addressLink: 'block min-w-0 max-w-full',
  addressCopyRow: 'gap-[4px] flex flex-wrap items-center justify-self-start',
  phoneRow: 'gap-[1px] flex min-w-0 flex-col',
  phoneLine: 'gap-[6px] grid min-h-[18px] min-w-0 grid-cols-[15px_44px_minmax(0,1fr)] items-center',
  contactValue: 'gap-[4px] inline-flex min-w-0 items-center',
  morePhones: 'pl-[65px]',
  // Web patch 695: under the emails, lined up with their text (15px icon and the 7px gap).
  moreEmails: 'pl-[22px]',
  editButton: 'size-[24px] p-0 inline-flex items-center justify-center',
  associationBlock: 'pl-[10px] min-w-0 max-[1023px]:pl-0 max-[1023px]:pt-[8px]',
  associationTitle: 'm-0 mb-[4px]',
  associationList: 'gap-[3px] flex max-h-[74px] flex-col overflow-auto pr-[4px]',
  /** A group's heading inside the Related Contacts list. */
  groupTitle: 'm-0 mt-[2px] first:mt-0',
  relatedList: 'gap-[3px] flex max-h-[148px] flex-col overflow-auto pr-[4px]',
  associationItem: 'gap-[8px] grid min-w-0 grid-cols-[7ch_minmax(0,1fr)] items-baseline px-0 py-[1px] whitespace-nowrap text-left',
  /** A related contact: the name first, then the relationship (its words are wider than a matter number's column). */
  relatedItem: 'gap-[6px] grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-baseline px-0 py-[1px] whitespace-nowrap text-left',
  relatedName: 'min-w-0 overflow-hidden text-ellipsis',
  mutedText: 'm-0',
  pillIcon: 'size-[11px]',
  // Web patch 696: the billing account button under the SSN, one line (title, then number and state), 24px tall.
  billingButton: 'mt-[4px] min-h-[24px] px-[8px] py-[2px] gap-[8px] flex w-full max-w-[340px] items-center',
} as const

const STYLES = {
  contactIcon: 'text-(color:--kr-theme-accent)',
  contactLine: 'text-[12.5px] leading-[1.35] text-(color:--kr-theme-text)',
  contactBodyLink:
    'text-(color:--kr-theme-text) no-underline hover:text-(color:--kr-theme-accent-dark) hover:underline hover:underline-offset-2 focus-visible:text-(color:--kr-theme-accent-dark) focus-visible:underline focus-visible:underline-offset-2',
  contactValue: '[overflow-wrap:anywhere]',
  morePhones: 'text-[11px] text-(color:--kr-theme-text-muted)',
  mapLink: 'text-[11px] font-bold text-(color:--kr-theme-accent)',
  name: 'overflow-hidden text-ellipsis whitespace-nowrap font-(family-name:--kr-theme-font-display) text-[25px] font-extrabold leading-[1.1] tracking-[0.005em] text-(color:--kr-theme-text) max-[767px]:text-[21px]',
  pill: 'inline-flex rounded-full border border-(--kr-theme-line) bg-(--kr-theme-shell-surface) px-[8px] py-[3px] text-[11px] font-bold uppercase tracking-[0.04em] text-(color:--kr-theme-text)',
  pillClient: 'border-(--kr-theme-success)/[.3] bg-(--kr-theme-success)/[.12] text-(color:--kr-theme-success)',
  /** Proposal Sent (web patch 723): waiting on them, so the attention color, not the client green. */
  pillProposal: 'border-(--kr-theme-orange)/[.4] bg-(--kr-theme-orange)/[.12] text-(color:--kr-theme-text)',
  pillMuted: 'text-(color:--kr-theme-text-muted)',
  pillClientNumber: 'font-black',
  /** The person has died (a date of death is saved); muted, never alarming. */
  pillDeceased: 'border-(--kr-theme-text-muted)/[.4] text-(color:--kr-theme-text-muted)',
  /** An account the person belongs to under another number (joint account member, Executor of an estate). */
  pillMember: 'font-bold normal-case tracking-normal',
  pillButton: 'cursor-pointer normal-case tracking-normal hover:border-(--kr-theme-accent) hover:text-(color:--kr-theme-accent-dark)',
  pillIconButton: 'ml-[3px] p-0 cursor-pointer border-0 bg-transparent text-(color:--kr-theme-text-muted) hover:text-(color:--kr-theme-accent-dark)',
  editButton:
    'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[13px] text-(color:--kr-theme-text-muted) cursor-pointer hover:border-(--kr-theme-accent) hover:text-(color:--kr-theme-text)',
  identitySummary: 'border-t border-dashed border-(--kr-theme-line)',
  associationBlock: 'border-l border-(--kr-theme-line) max-[1023px]:border-l-0 max-[1023px]:border-t',
  associationTitle: 'text-[12px] font-extrabold uppercase tracking-[0.08em] text-(color:--kr-theme-text)',
  associationItem:
    'border-0 bg-transparent font-[inherit] text-[12px] text-(color:--kr-theme-text) no-underline cursor-pointer hover:text-(color:--kr-theme-accent-dark) hover:underline hover:underline-offset-2 focus-visible:text-(color:--kr-theme-accent-dark) focus-visible:underline focus-visible:underline-offset-2',
  groupTitle: 'text-[11px] font-bold text-(color:--kr-theme-text-muted)',
  associationItemMeta: 'text-[11px] text-(color:--kr-theme-text-muted)',
  mutedText: 'text-[11px] leading-[1.35] text-(color:--kr-theme-text-muted)',
  phoneLabel: 'text-[11px] font-bold text-(color:--kr-theme-text-muted)',
  /** Navy button (moved from ContactDetailCard, web patch 696); hover shifts to the brand's primary, the text stays white. */
  billingButton:
    'rounded-[2px] border border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) text-left cursor-pointer transition-colors hover:border-(--kr-theme-brand-primary) hover:bg-(--kr-theme-brand-primary) disabled:cursor-not-allowed disabled:opacity-60',
  billingButtonTitle: 'text-[11px] font-extrabold uppercase tracking-[0.08em] text-(color:--kr-theme-text-inverse)',
  billingButtonText: 'text-[12px] leading-[1.3] text-(color:--kr-theme-text-inverse) opacity-85',
} as const

/** A 15-pixel line icon in the accent color. */
function LineIcon({ children }: { children: ReactNode }) {
  return (
    <span className={`${LAYOUT_STYLES.contactIcon} ${STYLES.contactIcon}`} aria-hidden="true">
      <svg fill="none" height="15" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24" width="15">
        {children}
      </svg>
    </span>
  )
}

const MapPinIcon: FC = () => (
  <LineIcon>
    <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
    <circle cx="12" cy="10" r="2.5" />
  </LineIcon>
)

const MailIcon: FC = () => (
  <LineIcon>
    <rect height="15" rx="2" width="20" x="2" y="4.5" />
    <path d="m3 6 9 7 9-7" />
  </LineIcon>
)

const GlobeIcon: FC = () => (
  <LineIcon>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c5 5.5 5 12.5 0 18M12 3c-5 5.5-5 12.5 0 18" />
  </LineIcon>
)

const PhoneIcon: FC = () => (
  <LineIcon>
    <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.8 2.1Z" />
  </LineIcon>
)

/** The address as one line: street, second line, "City, ST", postal code. */
export function formatContactAddress(contact: KRContactRecord): string {
  return [contact.addressLine1, contact.addressLine2, [contact.city, contact.state].filter(Boolean).join(', '), contact.postalCode].filter(Boolean).join(', ')
}

function googleMapsUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
}

function ContactLine({ copyLabel, element, icon, label, value }: { icon: ReactNode; label: string; value: string; copyLabel: string; element?: string }) {
  return (
    <div className={`${LAYOUT_STYLES.contactLine} ${STYLES.contactLine}`} data-kr-element={element}>
      {icon}
      <span className={`${LAYOUT_STYLES.contactValue} ${STYLES.contactValue}`} aria-label={label}>
        {value || `No ${label.toLowerCase()} recorded`}
      </span>
      {value ? <KRCopyButton value={value} label={copyLabel} /> : null}
    </div>
  )
}

/** One labeled phone row with its icon and copy button. */
/** At most this many phones on the card (web patch 694); the editor holds up to ten. */
const CARD_PHONE_LIMIT = 4

const PHONE_KIND_WORDS: Record<string, string> = { office: 'Office', cell: 'Cell', home: 'Home', other: 'Other' }

/**
 * The card's phone rows (web patch 694): the saved phones in the editor's order, each labeled by its kind (the first
 * phone is Office and the second Cell when the label does not say, as the editor shows them).
 */
export function cardPhones(contact: Pick<KRContactRecord, 'phone' | 'phoneSecondary' | 'phoneKind' | 'phoneSecondaryKind' | 'otherPhones'>): Array<{ label: string; value: string }> {
  const all = [
    { kind: contact.phoneKind || 'office', value: contact.phone ?? '' },
    { kind: contact.phoneSecondaryKind || 'cell', value: contact.phoneSecondary ?? '' },
    ...(contact.otherPhones ?? []).map((phone) => ({ kind: phone.phoneKind || 'other', value: phone.phone })),
  ]
  return all.filter((phone) => phone.value.trim()).map((phone) => ({ label: PHONE_KIND_WORDS[phone.kind] ?? 'Phone', value: phone.value }))
}

function ContactPhoneLine({ label, value }: { label: string; value: string }) {
  return (
    <div className={`${LAYOUT_STYLES.phoneLine} ${STYLES.contactLine}`}>
      <PhoneIcon />
      <span className={STYLES.phoneLabel}>{label}</span>
      <span className={`${LAYOUT_STYLES.contactValue} ${STYLES.contactValue}`}>
        <span className={STYLES.contactValue}>{value || `No ${label.toLowerCase()} phone recorded`}</span>
        {value ? <KRCopyButton value={value} label={`${label.toLowerCase()} phone`} /> : null}
      </span>
    </div>
  )
}

/** A saved date of death (YYYY-MM-DD) as MM/DD/YYYY, read as a calendar day (no time zone shift). */
export function formatDeathDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  return match ? `${match[2]}/${match[3]}/${match[1]}` : value
}

type ContactClientState = 'client' | 'non-client' | 'group-client' | 'past-client' | 'proposal-sent' | 'proposal-declined'

const CLIENT_STATE_OPTIONS: ReadonlyArray<{ value: ContactClientState; label: string }> = [
  { value: 'client', label: 'Client' },
  { value: 'non-client', label: 'Non Client' },
  { value: 'group-client', label: 'Group Client' },
  { value: 'past-client', label: 'Past Client' },
  { value: 'proposal-sent', label: 'Proposal Sent' },
  { value: 'proposal-declined', label: 'Proposal Declined' },
]

/** The pill's state, from the contact: a proposal that is out or was declined first (docs/28), then the older rules. */
export function currentClientState(contact: KRContactRecord): ContactClientState {
  if (contact.clientStage === 'proposal_sent') return 'proposal-sent'
  if (contact.clientStage === 'proposal_declined') return 'proposal-declined'
  if (contact.clientType === 'group') return 'group-client'
  if (contact.clientStatus === 'inactive') return 'past-client'
  if (contact.isClient) return 'client'
  return 'non-client'
}

/**
 * The client-state pill: a status, not a menu (FB-0028, web patch 600; the requester: the dropdown was a leftover).
 * The state changes in the editor (the pencil), and a client account made by mistake is released in the Danger Zone.
 */
function ClientStateControl({ contact }: { contact: KRContactRecord }) {
  const current = currentClientState(contact)
  const currentLabel = CLIENT_STATE_OPTIONS.find((option) => option.value === current)?.label ?? 'Non Client'
  return (
    <span
      className={`${STYLES.pill} ${current === 'non-client' || current === 'proposal-declined' ? STYLES.pillMuted : current === 'proposal-sent' ? STYLES.pillProposal : STYLES.pillClient}`}
      data-kr-element="contact-client-state"
      title={current === 'proposal-sent' || current === 'proposal-declined' ? 'It changes with Accept, Decline or Send proposal.' : 'Client status. It changes in the contact editor.'}
    >
      {current === 'proposal-sent' ? proposalSentLabel(contact.clientProposalSentAt) : currentLabel}
    </span>
  )
}

export interface ContactIdentityDetailsProps {
  /** Contact to show. */
  contact: KRContactRecord
  /** Opens the contact editor. Absent: no pencil. */
  onEdit?: () => void
  /** Opens Projects & Matters with this matter chosen. */
  onOpenMatter?: (matterId: string) => void
  /** Opens a related contact as an open contact. */
  onOpenContact?: (contactId: string) => void
  /**
   * Opens Billing for the client account (web patch 696; B005, the requester, Dec 9, 2026: the button moved here from
   * the Detail tab's body, under the last identity field). Absent: no button (the Users screen's summary).
   */
  onOpenBilling?: (clientId: string) => void
}

/**
 * Renders the two-column identity details.
 *
 * @param props - The contact and the callbacks above.
 * @returns `<div data-kr-element="contact-identity-details">`.
 */
export default function ContactIdentityDetails({ contact, onEdit, onOpenBilling, onOpenMatter, onOpenContact }: ContactIdentityDetailsProps) {
  const address = formatContactAddress(contact)
  // What the three address buttons copy, with "City, ST, Zip" on its own line (FB-0004).
  const copyTexts = contactCopyTexts(contact)
  // Checked again before it becomes a link: only http and https.
  const website = websiteAddress(contact.website)
  const phones = cardPhones(contact)
  const relatedHover = useRelatedContactHover()
  // Related people and businesses by group (docs/28, web patch 723); one group called Other needs no heading.
  const related = relatedGroups(contact)
  const showGroups = related.length > 1 || (related.length === 1 && related[0]!.category !== 'other')
  // The client account whose people are open in the Account people dialog (web patch 673).
  const [peopleOf, setPeopleOf] = useState<string | null>(null)

  return (
    <div className={LAYOUT_STYLES.details} data-kr-element="contact-identity-details">
      {/* Identity summary: name, client state, address, email and phones */}
      <div className={LAYOUT_STYLES.detailsLeft}>
        <div className={LAYOUT_STYLES.nameRow}>
          <h2 className={`${LAYOUT_STYLES.name} ${STYLES.name}`} title={contact.displayName}>
            {contact.displayName}
          </h2>
          {onEdit ? (
            <button className={`${LAYOUT_STYLES.editButton} ${STYLES.editButton}`} aria-label="Edit contact" data-kr-element="contact-edit-button" title="Edit contact" type="button" onClick={onEdit}>
              ✎
            </button>
          ) : null}
        </div>
        <div className={LAYOUT_STYLES.pills} aria-label="Contact client state">
          <ClientStateControl contact={contact} />
          {contact.isClient && contact.clientNumber ? <span className={`${STYLES.pill} ${STYLES.pillClientNumber}`}>Client {contact.clientNumber}</span> : null}
          {/* Practice accounts (web patch 698; docs/19): the striped pill beside the client number. */}
          {contact.isClient && contact.clientIsPractice ? <PracticePill /> : null}
          {contact.isClient && contact.clientId ? (
            <button className={`${STYLES.pill} ${STYLES.pillButton}`} data-kr-action="contact-account-people" title="Who else belongs to this account, who receives the bills and who signs" type="button" onClick={() => setPeopleOf(contact.clientId)}>
              People
            </button>
          ) : null}
          {/* Accounts the person belongs to under another number: both numbers show (repository patch 137) */}
          {(contact.accountMemberships ?? [])
            .filter((membership) => membership.clientNumber !== contact.clientNumber)
            .map((membership) => (
              <span
                className={`${STYLES.pill} ${STYLES.pillMember}`}
                data-kr-element="contact-account-membership"
                key={membership.clientId}
                title={`${membership.roleLabel} on ${membership.displayName ?? `client ${membership.clientNumber}`}${membership.receivesBills ? ' · receives bills' : ''}`}
              >
                {membership.roleLabel}&nbsp;
                <KRCodeLink code={membership.clientId} kind="client">{membership.clientNumber}</KRCodeLink>
                <button aria-label={`Account people of client ${membership.clientNumber}`} className={STYLES.pillIconButton} title={`Account people of client ${membership.clientNumber}`} type="button" onClick={() => setPeopleOf(membership.clientId)}>
                  <KRHomebaseIcon className={LAYOUT_STYLES.pillIcon} name="pencil" />
                </button>
              </span>
            ))}
          {contact.dateOfDeath ? (
            <span className={`${STYLES.pill} ${STYLES.pillDeceased}`} data-kr-element="contact-deceased">
              Deceased {formatDeathDate(contact.dateOfDeath)}
            </span>
          ) : null}
        </div>
        <div className={`${LAYOUT_STYLES.identitySummary} ${STYLES.identitySummary}`} data-kr-element="contact-identity-summary">
          <div className={LAYOUT_STYLES.contactStack} aria-label="Primary contact summary">
            <div className={`${LAYOUT_STYLES.contactLine} ${STYLES.contactLine}`}>
              <MapPinIcon />
              <span className={LAYOUT_STYLES.contactBody}>
                {address ? (
                  <a className={`${LAYOUT_STYLES.addressLink} ${STYLES.contactBodyLink}`} href={googleMapsUrl(address)} rel="noreferrer" target="_blank" title="Open in Google Maps">
                    <span className={STYLES.mapLink}>{address}</span>
                  </a>
                ) : (
                  <span className={`${LAYOUT_STYLES.contactValue} ${STYLES.contactValue}`}>No address recorded</span>
                )}
              </span>
              {address ? (
                <span className={LAYOUT_STYLES.addressCopyRow}>
                  <KRCopyPreviewButton heading="Address" icon="map-pin" label="address only" value={copyTexts.address} />
                  <KRCopyPreviewButton heading="Name and Mailing Address" icon="mail" label="name and mailing address" value={copyTexts.nameAndAddress} />
                  <KRCopyPreviewButton heading="Full Letter Ready Contact Info" icon="contacts" label="full contact block" value={copyTexts.letterBlock} />
                </span>
              ) : null}
            </div>
            <ContactLine copyLabel="email" element="contact-email-row" icon={<MailIcon />} label="Email" value={contact.email ?? ''} />
            {/* The second email (web patch 695, B001): only when there is one. Two emails at most on the card, then "+n more" */}
            {contact.emailSecondary ? <ContactLine copyLabel="second email" element="contact-email-secondary-row" icon={<MailIcon />} label="Second email" value={contact.emailSecondary} /> : null}
            {contact.otherEmails?.length ? (
              <span className={`${LAYOUT_STYLES.moreEmails} ${STYLES.morePhones}`} data-kr-element="contact-more-emails" title={contact.otherEmails.map((entry) => entry.email).join(', ')}>
                +{contact.otherEmails.length} more (open Edit to see every email)
              </span>
            ) : null}
            {/* Website: only when there is one (web patch 635); opens in a new tab */}
            {website ? (
              <div className={`${LAYOUT_STYLES.contactLine} ${STYLES.contactLine}`} data-kr-element="contact-website-row">
                <GlobeIcon />
                <span className={`${LAYOUT_STYLES.contactValue} ${STYLES.contactValue}`}>
                  <a className={STYLES.contactBodyLink} href={website} rel="noreferrer" target="_blank" title={`Open ${website}`}>{websiteLabel(website)}</a>
                </span>
                <KRCopyButton value={website} label="website" />
              </div>
            ) : null}
            {/* Phones (web patch 694): the first four saved phones by kind, "+n more" past them, then the Fax */}
            <div className={LAYOUT_STYLES.phoneRow} data-kr-element="contact-phone-rows">
              {phones.length ? phones.slice(0, CARD_PHONE_LIMIT).map((phone, at) => <ContactPhoneLine key={`${at}-${phone.value}`} label={phone.label} value={phone.value} />) : <ContactPhoneLine label="Phone" value="" />}
              {phones.length > CARD_PHONE_LIMIT ? (
                <span className={`${LAYOUT_STYLES.morePhones} ${STYLES.morePhones}`} data-kr-element="contact-more-phones" title={phones.slice(CARD_PHONE_LIMIT).map((phone) => `${phone.label}: ${phone.value}`).join(', ')}>
                  +{phones.length - CARD_PHONE_LIMIT} more (open Edit to see every phone)
                </span>
              ) : null}
              <ContactPhoneLine label="Fax" value={contact.fax ?? ''} />
              {/* SSN or EIN: masked, the eye shows it, then a copy button (FB-0003) */}
              <ContactTaxIdLine contact={contact} />
            </div>
            {/* The client's billing account (web patch 696): navy with white text, under the SSN, one line */}
            {onOpenBilling ? (
              <button
                className={`${LAYOUT_STYLES.billingButton} ${STYLES.billingButton}`}
                data-kr-id="ContactDetailCard-Client-Billing-Account-Button"
                data-kr-element="contact-detail-billing-account"
                disabled={!contact.isClient || !contact.clientId}
                onClick={() => {
                  if (contact.clientId) onOpenBilling(contact.clientId)
                }}
                title={contact.isClient ? 'Open this client account in Billing' : 'This contact does not have a client account.'}
                type="button"
              >
                <span className={STYLES.billingButtonTitle}>Client Billing Account</span>
                <span className={STYLES.billingButtonText}>{contact.isClient ? `${contact.clientNumber || 'Client account'} · ${contact.clientStage && contact.clientStage !== 'client' ? CLIENT_STAGE_LABELS[contact.clientStage] : contact.clientStatus || 'active'}` : 'No client account'}</span>
              </button>
            ) : null}
          </div>
        </div>
        {/* Practice account (web patch 699): at the bottom of this column, apart from the SSN and the billing button */}
        <ContactPracticeAccount contact={contact} />
      </div>

      {/* Relationships: associated matters and related contacts */}
      <aside className={LAYOUT_STYLES.detailsRight} aria-label="Contact relationships">
        <div className={`${LAYOUT_STYLES.associationBlock} ${STYLES.associationBlock}`}>
          <h3 className={`${LAYOUT_STYLES.associationTitle} ${STYLES.associationTitle}`}>Associated Matters</h3>
          <div className={LAYOUT_STYLES.associationList}>
            {contact.relatedMatters.length ? (
              contact.relatedMatters.map((matter) => (
                <button
                  className={`${LAYOUT_STYLES.associationItem} ${STYLES.associationItem}`}
                  key={matter.id}
                  title={`${matter.matterNumber} — ${matter.title}`}
                  type="button"
                  onClick={() => onOpenMatter?.(matter.id)}
                >
                  <span className={STYLES.associationItemMeta}>{matter.matterNumber}</span>
                  <span>{matter.title}</span>
                </button>
              ))
            ) : (
              <p className={`${LAYOUT_STYLES.mutedText} ${STYLES.mutedText}`}>{contact.isClient ? 'No matters are linked to this contact.' : 'Not a client, so no matters.'}</p>
            )}
          </div>
        </div>
        <div className={`${LAYOUT_STYLES.associationBlock} ${STYLES.associationBlock}`}>
          <h3 className={`${LAYOUT_STYLES.associationTitle} ${STYLES.associationTitle}`}>Related Contacts</h3>
          <div className={LAYOUT_STYLES.relatedList}>
            {related.length ? (
              related.flatMap((group) => [
                ...(showGroups ? [<h4 className={`${LAYOUT_STYLES.groupTitle} ${STYLES.groupTitle}`} data-kr-element={`related-group-${group.category}`} key={group.category}>{group.label}</h4>] : []),
                ...group.lines.map((line) => {
                  const label = relatedContactLabel(line, relatedHover.directoryContact(line.id) ?? { clientNumber: line.clientNumber ?? null })
                  return (
                    <button
                      aria-label={`${label} — ${line.relationship}`}
                      className={`${LAYOUT_STYLES.relatedItem} ${STYLES.associationItem}`}
                      data-kr-action="open-related-contact"
                      key={`${line.id}:${line.relationship}`}
                      type="button"
                      onClick={() => {
                        relatedHover.close()
                        onOpenContact?.(line.id)
                      }}
                      onMouseEnter={(event) => relatedHover.show(line, event)}
                      onMouseLeave={relatedHover.scheduleClear}
                    >
                      <span className={LAYOUT_STYLES.relatedName}>{label}</span>
                      <span className={STYLES.associationItemMeta}>{line.relationship}</span>
                    </button>
                  )
                }),
              ])
            ) : (
              <p className={`${LAYOUT_STYLES.mutedText} ${STYLES.mutedText}`}>No related contacts recorded.</p>
            )}
          </div>
          {/* Related contact hover card (drawn into the body; the Related Entities box shares it) */}
          {relatedHover.card}
        </div>
        {/* A person's business roles, and businesses with no type yet, apart from the people (web patches 586 and 723) */}
        {contact.kind === 'individual' ? <ContactRelatedEntities entities={plainBusinesses(contact)} hover={relatedHover} onOpenContact={onOpenContact} /> : null}
      </aside>
      {/* Account people (drawn into the body): a joint account's people, an estate's Executor, who receives bills */}
      {peopleOf ? <ClientAccountPeopleDialog clientId={peopleOf} readOnly={!onEdit} onClose={() => setPeopleOf(null)} /> : null}
    </div>
  )
}
