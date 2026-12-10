'use client'
// file: apps/web/features/contacts/components/ContactEditPasteCard.client.tsx
/**
 * The contact editor (web patch 657; the requester, Dec 4 and Dec 5, 2026), drawn by `ContactEditPasteForm`. It edits
 * the one draft `ContactEditDialog` holds; this card only draws.
 *
 * Web patch 665 (the requester, Dec 6, 2026: "I think this concludes the contact editor design. Remove Legacy editor"):
 * this design is the only contact editor. It moved from `apps/test/client-editor-dialog` into `features/contacts`;
 * the Legacy card (`ContactEditCard`) is gone, its shared parts are in `ContactEditParts.client.tsx`, and the
 * development-only width check (`apps/test/checks`) is no longer drawn here. The notes below keep their history.
 *
 *  - **Paste:** text pasted into the paste box is read at once by the patterns; **Read with AI** only when pressed. A
 *    read value replaces the saved one: **blue** where the field was empty, **orange** where it replaced a value, dashed
 *    where it is only a guess. Each changed field has a small revert button; **Revert all** sits by the paste box.
 *  - **People in the text** (`people`, from `ContactEditPasteForm`): a column beside the form (see web patch 661 below).
 *  - **Every field of the Legacy design** is here (`contactEditPasteCard.test.tsx` checks each one shows).
 *
 * Step 1 of the critique plan (web patch 659; the requester, Dec 5, 2026: "The form still takes up a lot of vertical
 * space"): one label column, 24px fields and 4px between rows (Density Contract); Save Changes in the header beside
 * Close; a business's registration and compliance folded behind one line; Notes 2 rows.
 *
 * Web patch 660 (the requester, Dec 5, 2026): boxes sized to what they hold (`LAYOUT_STYLES.width`, checked by
 * `useFieldWidthCheck` from `apps/test/checks`); the client account first; Save Changes in Active Blue with a Firm Navy
 * hover; values at 600 weight; Re-apply after Revert all; the address folded behind one summary line.
 *
 * Web patch 661 (the requester, Dec 6, 2026):
 *  - **The paste box is a small square** (144px) in the left half of the top; once text is in it, it becomes the button
 *    **Input received - click to view**, which opens a small pop-up (half the card's width and height, scrolling) with
 *    the text, **Clear input** and the X. Clearing lets the next paste be read again ("when I repasted text it did not
 *    re-read"). **Read with AI** and **Revert all** (or **Re-apply**) sit beside the square.
 *  - **The client account is the right half of the top:** Is Client, the number, the Default office and, for a person,
 *    Is Attorney ("put the Is Attorney on the row ... contact-edit-paste-client").
 *  - **One grid for the form** (`LAYOUT_STYLES.form`): every row is the label, a first box, a short label and the rest,
 *    so boxes line up down the card ("it would look better if it still had a grid appearance").
 *  - **Phones are named by a list** (Cell, Office, Home, Fax, Other) in place of the label, as the Legacy design did.
 *    The kind is not saved yet: the API holds an Office, a Cell and a Fax number (see the task list).
 *  - **The Legacy frame** (2px, dark, rounded) is drawn around the email and phones and around the addresses.
 *  - **More than one address** (API patch 108): each further address is its own folded row; the house-with-plus icon
 *    adds one, the bin takes one off. The pasted address always goes to the first.
 *  - **Wording:** the paste box's placeholder is the requester's sentence; "The pasted text is not saved" and "Read
 *    with AI sends this text to the firm's AI model" are hover text now, not lines on the card.
 *  - **Step 2 of the critique plan:** the people in the text are a column beside the form. While one of them is shown,
 *    the form is dimmed and the column is framed in Active Blue with a band naming the new contact, so it is clear the
 *    fields there are a different person.
 *
 * Web patch 662 (the requester, Dec 6, 2026):
 *  - **Phones are rows added with + Phone** (the handset-with-plus icon); the Fax box is gone, Fax is one of the kinds.
 *    The contact holds three numbers (`phone`, `phoneSecondary`, `fax`): a row named Fax holds the fax number, any
 *    other kind holds one of the two phone numbers, so at most one row is Fax and at most two are phones. Choosing Fax
 *    (or leaving it) moves the number to that slot. Cell, Office, Home and Other are not saved yet (see the task list).
 *  - **Clear input** resets the whole paste (`ContactEditPasteForm`).
 *  - "This individual has a KRHomebase user account".
 *  - **The Default office lines up** with the client number: Is Client takes the office label's width.
 *  - **Date of birth and the formation date** are the family's `KRDatePicker` (`components/ui/date-time`), as in the
 *    Legacy design (date and time picker plan, stage D6): typed MM/DD/YYYY with the keys, the value still `YYYY-MM-DD`.
 *
 * Web patch 663 (the requester, Dec 6, 2026: "having the locating more than the default numbers (Office) (Cell) should
 * add a phone row entry, and revert should delete it if that phone number was not part of the previous set"):
 *  - A number a paste or a reading puts into a slot no row shows gets its row, named by its label in the text
 *    (`pasteKinds`: Home, Office, Cell; the fax is Fax). A row already there takes the label's kind while it is marked.
 *  - Reverted (the field's revert, Revert all, Clear input): a row the paste added goes again when its number is back
 *    to empty, and a kind the paste set goes back to what it was.
 *
 * Web patch 666 (API patch 110; the requester, Dec 6, 2026: "Yes build the phone and address kind API"):
 *  - **The phone kinds are saved.** The draft holds `phoneKind` and `phoneSecondaryKind`; the rows open with them (or
 *    Office and Cell when the saved label does not say, `shownPhoneKind`) and write a changed kind back to the draft,
 *    whether it was chosen or set by a paste. The API keeps it in the number's label. The notes above that say "not
 *    saved yet" are history.
 *  - **Each address has a Kind list** (Home, Mailing, Business, Billing, Registered office) in its heading, shown while
 *    folded too; it is saved on the address's link (`address_type_lookup_id`).
 *
 * Web patch 694 (API patch 128; the requester, Dec 9, 2026: "lets fix this to add up to 10 separate phone number"):
 *  - **Up to ten phones and a fax.** After the two phone slots, + Phone adds rows held in the draft's `otherPhones`
 *    (`CONTACT_MAX_OTHER_PHONES` of them), any kind, the same kind more than once (two offices). Their rows come after the
 *    slot rows, built from the draft, so a revert or a reload redraws them. Fax is still one number: choosing Fax on an
 *    extra row moves its number to the fax slot while that is free; leaving Fax with both phone slots full makes it an
 *    extra row. Removing a phone slot's row while extra rows exist moves the first extra number into that slot, as the
 *    API would read it after the save.
 *
 * Web patch 695 (API patch 129; B001, the requester, Dec 9, 2026: a primary and a secondary email):
 *  - **A second email.** The envelope button at the end of the Website row opens an **Email 2** row (the draft's
 *    `emailSecondary`); the row also shows whenever the contact holds one. Its wastebasket empties it and hides the row
 *    (the API ends the row on save). The paste fills only the first.
 *  - **Up to ten emails** (B001, the requester, Dec 9, 2026: "only two will display on the contact card, but we can add
 *    multiple emails"). With Email 2 shown, the same button adds Email 3 and on, held in the draft's `otherEmails`
 *    (`CONTACT_MAX_OTHER_EMAILS` of them), each with its wastebasket. Removing Email 2 while more rows exist moves the
 *    next one up into it, as the API would read it after the save.
 */

import { useEffect, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from 'react'
import { CONTACT_MAX_EMAILS, CONTACT_MAX_OTHER_EMAILS, CONTACT_MAX_OTHER_PHONES, CONTACT_MAX_PHONES } from '@krhomebase/contracts'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import KRDatePicker from '@/components/ui/date-time/KRDatePicker.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import type { ContactFieldProblems } from '@/features/contacts/contactSaveProblems'
import { formatTaxId } from '@/features/contacts/taxIdFormat'
import type { KRContactAddress, KRContactDraft, KRContactRecord } from '@/features/contacts/types'
import { ClientEditCardCurrentMatters, ClientEditCardRelatedContacts, getIndividualDisplayName, type ClientNumberAvailability } from '@/features/contacts/components/ContactEditParts.client'
import { ContactEditRelatedEntities } from '@/features/contacts/components/ContactEditRelatedEntities.client'
import ContactOfficeField, { type ClientOfficeChoice } from '@/features/contacts/components/ContactOfficeField.client'
import { contactFieldMark, ContactFieldMarksContext } from '@/features/contacts/components/contactFieldMarks.client'
import IndividualSearch from '@/features/contacts/components/IndividualSearch.client'
import { contactTypeLabel, ENTITY_SUBTYPE_OPTIONS, markedFields, pasteTone, shownAddressType, shownPhoneKind, type PastedPhoneKinds, type PasteDraftField, type PasteMarks } from '../contactEditPaste'

/** Prefix values of a person's name (the Legacy design's list). */
const TITLE_PREFIX_OPTIONS = ['', 'Mr.', 'Mrs.', 'Ms.', 'Dr.', 'Judge']

// The business lists, kept from the Legacy editor's `EntityEditSections` (removed in web patch 665).
const PARTNERSHIP_OPTIONS = [['', '(none)'], ['lp', 'LP'], ['llp', 'LLP'], ['gp', 'GP'], ['lllp', 'LLLP']] as const
const MANAGEMENT_OPTIONS = [['', '(none)'], ['member_managed', 'Member managed'], ['manager_managed', 'Manager managed'], ['board_managed', 'Board managed'], ['unknown', 'Unknown']] as const
const ENTITY_STATUS_OPTIONS = [['active', 'Active'], ['inactive', 'Inactive'], ['pending', 'Pending'], ['dissolved', 'Dissolved'], ['forfeited', 'Forfeited'], ['reinstated', 'Reinstated']] as const
const BOI_OPTIONS = [['unknown', 'Unknown'], ['filed', 'Filed'], ['not_required', 'Not required'], ['pending', 'Pending'], ['exempt', 'Exempt']] as const

/** What a phone is (the Legacy design's list, with Other; the requester, Dec 6, 2026). */
const PHONE_KIND_OPTIONS = [['cell', 'Cell'], ['office', 'Office'], ['home', 'Home'], ['fax', 'Fax'], ['other', 'Other']] as const
/** The three phone numbers the API holds, and the kind each starts as. Slot 2 is the fax number. */
const PHONE_SLOTS = [['phone', 'office'], ['phoneSecondary', 'cell'], ['fax', 'fax']] as const
type PhoneSlot = 0 | 1 | 2
const FAX_SLOT: PhoneSlot = 2

/** One phone row: which of the three numbers it holds, and what it is called. */
interface PhoneRow {
  slot: PhoneSlot
  kind: string
  /** Added by a paste (web patch 663): it goes again when its number is reverted to empty. */
  fromPaste?: boolean
  /** The kind before a paste named the number (web patch 663), put back on revert. */
  savedKind?: string
}

/** What an address is (web patch 666): the `address_type` values of the `lookup` table, in its order. */
const ADDRESS_TYPE_OPTIONS = [['home', 'Home'], ['mailing', 'Mailing'], ['billing', 'Billing'], ['business', 'Office'], ['registered_office', 'Registered office']] as const

/**
 * The rows a contact opens with: the first phone always, then each other number that holds a value. Each phone row
 * takes its saved kind, or Office and Cell when the label does not say (web patch 666).
 */
function phoneRowsOf(draft: Pick<KRContactDraft, 'phone' | 'phoneSecondary' | 'fax' | 'phoneKind' | 'phoneSecondaryKind'>): PhoneRow[] {
  const rows: PhoneRow[] = [{ slot: 0, kind: shownPhoneKind('phone', draft.phoneKind) }]
  if (draft.phoneSecondary?.trim()) rows.push({ slot: 1, kind: shownPhoneKind('phoneSecondary', draft.phoneSecondaryKind) })
  if (draft.fax?.trim()) rows.push({ slot: FAX_SLOT, kind: 'fax' })
  return rows
}

/** The compliance fields a refused save may name; any of them opens the fold. */
const COMPLIANCE_FIELDS = ['ein', 'stateOfFormation', 'entityStatus', 'formationDate', 'partnershipType', 'managementStructure', 'sosFileNumber', 'stateTaxpayerNumber', 'boiStatus', 'boiConfirmationNumber'] as const

/** The address fields; a paste or a refusal on any of them opens the address. */
const ADDRESS_FIELDS = ['addressLine1', 'addressLine2', 'city', 'state', 'postalCode'] as const

/** The draft field and kind field of each phone slot (the fax has no kind). */
const SLOT_KIND_FIELD = { phone: 'phoneKind', phoneSecondary: 'phoneSecondaryKind' } as const

/** At most this many addresses after the first (the API's limit). */
const MAX_OTHER_ADDRESSES = 5

const EMPTY_ADDRESS: KRContactAddress = { addressLine1: '', addressLine2: '', city: '', state: '', postalCode: '' }

/** One line for an address: street, suite, city, state and ZIP. */
function addressLine(address: Pick<KRContactAddress, 'addressLine1' | 'addressLine2' | 'city' | 'state' | 'postalCode'>): string {
  const place = [address.city, [address.state, address.postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  return [address.addressLine1, address.addressLine2, place].map((part) => part?.trim() ?? '').filter(Boolean).join(', ')
}

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  label: 'text-[11px] font-[780] leading-[1.15] text-(color:--kr-theme-text-muted)',
  // Values at 600 weight (web patch 660); placeholders stay light. No width here: each box is given its own.
  input: 'h-[24px] min-w-0 rounded-[2px] border border-(--kr-theme-line) bg-[color-mix(in_srgb,var(--kr-theme-muted-surface)_72%,var(--kr-theme-card-surface))] px-[5px] text-[12px] font-[600] text-(color:--kr-theme-text) outline-none placeholder:font-normal placeholder:text-(color:--kr-theme-text-muted) focus:border-(--kr-theme-brand-primary-active) disabled:cursor-not-allowed disabled:opacity-60',
  textarea: 'w-full min-w-0 resize-y rounded-[2px] border border-(--kr-theme-line) bg-[color-mix(in_srgb,var(--kr-theme-muted-surface)_72%,var(--kr-theme-card-surface))] px-[5px] py-[3px] text-[12px] font-[600] leading-[1.35] text-(color:--kr-theme-text) outline-none placeholder:font-normal placeholder:text-(color:--kr-theme-text-muted) focus:border-(--kr-theme-brand-primary-active) disabled:cursor-not-allowed disabled:opacity-60',
  // The paste square: the placeholder wraps in it, at 11px
  pasteBox: 'resize-none rounded-[2px] border border-dashed border-(--kr-theme-brand-primary-active) bg-[color-mix(in_srgb,var(--kr-theme-muted-surface)_72%,var(--kr-theme-card-surface))] px-[5px] py-[3px] text-[11px] font-[600] leading-[1.25] text-(color:--kr-theme-text) outline-none placeholder:font-normal placeholder:text-(color:--kr-theme-text-muted) focus:border-solid disabled:cursor-not-allowed disabled:opacity-60',
  // Text received: the square becomes a button that opens the text
  pasteReceived: 'cursor-pointer rounded-[2px] border border-(--kr-theme-brand-primary-active) bg-[color-mix(in_srgb,var(--kr-theme-brand-primary-active)_8%,var(--kr-theme-card-surface))] text-[11px] font-bold leading-[1.25] text-(color:--kr-theme-text) transition-[background-color,border-color] duration-100 hover:border-(--kr-theme-brand-primary) hover:bg-[color-mix(in_srgb,var(--kr-theme-brand-primary-active)_18%,var(--kr-theme-card-surface))]',
  // A short label between boxes on one line, right against its box
  inlineLabel: 'whitespace-nowrap text-right text-[11px] font-[780] leading-[1.15] text-(color:--kr-theme-text-muted)',
  // A paste filled an empty field: bright blue. A paste replaced a value: bright orange. A guess: dashed.
  filled: 'border-2! border-(--kr-theme-accent2)! bg-[color-mix(in_srgb,var(--kr-theme-accent2)_10%,var(--kr-theme-card-surface))]!',
  replaced: 'border-2! border-(--kr-theme-orange)! bg-[color-mix(in_srgb,var(--kr-theme-orange)_10%,var(--kr-theme-card-surface))]!',
  unsure: 'border-dashed!',
  revert: 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-(color:--kr-theme-text-muted) hover:border-(--kr-theme-brand-primary) hover:text-(color:--kr-theme-text) disabled:cursor-not-allowed disabled:opacity-50',
  smallButton: 'cursor-pointer rounded-[2px] border border-(--kr-theme-brand-primary-active) bg-transparent text-[11px] font-bold text-(color:--kr-theme-text) hover:enabled:bg-(--kr-theme-brand-primary) hover:enabled:text-(color:--kr-theme-text-inverse) disabled:cursor-not-allowed disabled:opacity-50',
  revertAll: 'cursor-pointer rounded-[2px] border border-(--kr-theme-orange) bg-transparent text-[11px] font-bold text-(color:--kr-theme-text) hover:enabled:bg-(--kr-theme-orange) hover:enabled:text-white disabled:cursor-not-allowed disabled:opacity-50',
  // An icon-only button (add an address, take one off, close the pop-up)
  iconButton: 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-transparent text-(color:--kr-theme-text-muted) transition-[background-color,border-color,color] duration-100 hover:enabled:border-(--kr-theme-brand-primary) hover:enabled:bg-(--kr-theme-brand-primary) hover:enabled:text-(color:--kr-theme-text-inverse) disabled:cursor-not-allowed disabled:opacity-40',
  // What the paste or the AI did: the text color, so it reads.
  status: 'm-0 text-[11px] font-[600] leading-[1.3] text-(color:--kr-theme-text)',
  hint: 'm-0 text-[11px] leading-[1.3] text-(color:--kr-theme-text-muted)',
  section: 'border-t border-(--kr-theme-line)',
  // The Legacy design's frame around the phones and the address (2px, dark, rounded; the requester, Dec 6, 2026)
  frame: 'rounded-[8px] border-2 border-[color-mix(in_srgb,var(--kr-theme-text)_72%,transparent)]',
  // A section with no frame keeps the same 2px so its boxes line up with the framed ones
  noFrame: 'border-2 border-transparent',
  notice: 'rounded-[2px] border border-(--kr-theme-warning) bg-(--kr-theme-muted-surface) text-[12px] text-(color:--kr-theme-text)',
  error: 'm-0 text-[11px] leading-[1.35] text-(color:--kr-theme-danger)',
  close: 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-transparent text-[12px] font-extrabold text-(color:--kr-theme-text) hover:enabled:border-(--kr-theme-brand-primary) hover:enabled:bg-(--kr-theme-brand-primary) hover:enabled:text-(color:--kr-theme-text-inverse) disabled:cursor-not-allowed disabled:opacity-[0.56]',
  // Active Blue, white text; Firm Navy and a 1px shadow under the pointer, in 100ms (DESIGN.md, Hover).
  save: 'cursor-pointer rounded-[2px] border border-(--kr-theme-brand-primary-active) bg-(--kr-theme-brand-primary-active) text-[12px] font-extrabold text-white transition-[background-color,border-color,box-shadow] duration-100 enabled:hover:border-(--kr-theme-brand-primary) enabled:hover:bg-(--kr-theme-brand-primary) enabled:hover:shadow-[0_1px_2px_rgba(0,30,58,0.35)] disabled:cursor-wait disabled:opacity-70',
  check: 'text-[12px] font-bold text-(color:--kr-theme-text)',
  checkBox: 'size-[14px] accent-(--kr-theme-brand-primary)',
  // What the client number check found
  found: 'text-[11px] font-bold text-(color:--kr-theme-text-muted)',
  foundGood: 'text-[11px] font-bold text-(color:--kr-theme-success)',
  foundBad: 'text-[11px] font-bold text-(color:--kr-theme-danger)',
  person: 'truncate text-[12px] text-(color:--kr-theme-text)',
  personNone: 'truncate text-[12px] italic text-(color:--kr-theme-text-muted)',
  fold: 'cursor-pointer rounded-[2px] border-0 bg-transparent text-[11px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted) hover:enabled:text-(color:--kr-theme-text) disabled:cursor-default',
  foldSummary: 'truncate text-[12px] font-[600] text-(color:--kr-theme-text)',
  foldNone: 'truncate text-[12px] italic text-(color:--kr-theme-text-muted)',
  // The pop-up with the pasted text
  popup: 'rounded-[2px] border border-(--kr-theme-brand-primary-active) bg-(--kr-theme-card-surface) shadow-[0_10px_28px_rgba(0,30,58,0.28)]',
  popupTitle: 'text-[11px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted)',
  popupText: 'm-0 whitespace-pre-wrap break-words text-[12px] leading-[1.4] text-(color:--kr-theme-text)',
  // Step 2: the form while one of the other people is shown
  formAside: 'opacity-45 transition-opacity duration-100',
  // The development width check's line under the card
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  body: 'gap-[6px] p-[var(--kr-theme-padding-2-6,2px_6px)] grid',
  // The card: the form alone (720px), or the form and the people in the text beside it
  columns: 'gap-x-[10px] gap-y-[6px] grid grid-cols-[720px] items-start',
  columnsSide: 'gap-x-[10px] gap-y-[6px] grid grid-cols-[720px_380px] items-start',
  main: 'gap-[6px] grid min-w-0',
  notice: 'px-[6px] py-[3px] gap-x-[6px] flex flex-wrap items-baseline',
  // The top: the paste (left) and the client account (right)
  top: 'gap-x-[12px] grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start',
  pasteSide: 'gap-[3px] grid min-w-0',
  pasteRow: 'gap-[6px] flex min-w-0 items-start',
  pasteBox: 'h-[76px] w-[150px] shrink-0',
  pasteButtons: 'gap-[4px] flex min-w-0 flex-col items-start',
  aiLine: 'gap-[4px] flex min-h-[15px] items-center',
  smallButton: 'h-[22px] px-[8px]',
  clientSide: 'gap-y-[4px] grid min-w-0 content-start',
  // Gap 6px and Is Client as wide as the office label, so the number and the office list start at one line
  clientLine: 'gap-x-[6px] flex min-w-0 flex-wrap items-center',
  isClient: 'w-[86px] shrink-0',
  // The office: its label and select, one line
  officeGroup: 'gap-x-[6px] grid min-w-0 grid-cols-[86px_minmax(0,1fr)] items-center',
  // One grid for the form: label, first box, short label, the rest. Every section uses it, so boxes line up.
  form: 'gap-x-[6px] gap-y-[4px] grid min-w-0 grid-cols-[88px_262px_60px_minmax(0,1fr)] items-center',
  formSection: 'px-[4px] py-[3px]',
  spanRest: 'col-span-3 min-w-0',
  rest: 'gap-x-[6px] flex min-w-0 items-center',
  nameRow: 'gap-[3px] grid grid-cols-[64px_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1fr)_52px] items-center',
  field: 'gap-[2px] flex min-w-0 items-center',
  // How wide a box is, by what it holds (the width check's numbers, at 12px)
  width: {
    full: 'w-full',
    state: 'w-[44px]',
    number: 'w-[72px]',
    zip: 'w-[88px]',
    partnership: 'w-[88px]',
    taxId: 'w-[108px]',
    phone: 'w-[118px]',
    phoneKind: 'w-[62px]',
    phoneKindFirst: 'w-[84px]',
    // The Kind list in an address heading (web patch 666): "Registered office" fits.
    addressType: 'w-[118px]',
    date: 'w-[128px]',
    status: 'w-[128px]',
    short: 'w-[150px]',
    select: 'w-[160px]',
    city: 'w-[170px]',
    file: 'w-[150px]',
    confirm: 'w-[180px]',
    web: 'w-[220px]',
    email: 'w-[240px]',
    street: 'w-[260px]',
  },
  // A box that takes the rest of its line (a business's legal name)
  grow: 'min-w-0 flex-1',
  revert: 'size-[18px] p-0 grid shrink-0 place-items-center',
  revertIcon: 'size-[11px]',
  section: 'pt-[4px] gap-[4px] grid min-w-0',
  // Rows of the form grid that fold or repeat: no box of their own, so their cells sit in the grid.
  rows: 'contents',
  // The whole card, so the width check can find its boxes; it draws nothing of its own.
  checkArea: 'contents',
  check: 'gap-[5px] flex min-w-0 items-center',
  checkButton: 'h-[22px] px-[6px]',
  foundIcon: 'size-[12px]',
  pickPerson: 'gap-[3px] grid w-full max-w-[460px] min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center',
  foldRow: 'gap-[6px] flex min-w-0 items-center',
  foldButton: 'h-[22px] px-0 gap-[4px] flex shrink-0 items-center',
  foldIcon: 'size-[12px]',
  addressHead: 'gap-[6px] flex min-w-0 items-center justify-between',
  // The Kind list and the button at the end of an address heading (web patch 666)
  headTools: 'gap-[3px] flex shrink-0 items-center',
  iconButton: 'size-[22px] p-0 grid shrink-0 place-items-center',
  // + Phone at the end of the last phone line
  pushRight: 'ml-auto',
  icon: 'size-[14px]',
  // Under Notes: matters beside related contacts, as in the Legacy design.
  related: 'pt-[4px] gap-x-[10px] gap-y-[4px] grid min-w-0 grid-cols-[minmax(150px,0.7fr)_minmax(0,1.6fr)] items-start',
  /** Web patch 693: Related entities under Related contacts, in the same column. */
  relatedSecond: 'col-start-2 min-w-0',
  button: 'h-[26px] px-[10px]',
  // The save button keeps its place while hidden, so nothing moves when it appears.
  hidden: 'invisible',
  headerControls: 'gap-[6px] flex items-center',
  // The pop-up: half the card's width and height (at least 160px), its text scrolling
  popupFrame: 'relative',
  popup: 'p-[6px] gap-[4px] absolute left-[0] top-[0] z-[20] grid h-[50%] min-h-[160px] w-[50%] min-w-[280px] grid-rows-[auto_minmax(0,1fr)]',
  popupHead: 'gap-[6px] flex items-center justify-between',
  popupActions: 'gap-[4px] flex items-center',
  popupText: 'pr-[2px] min-h-0 overflow-y-auto',
} as const

/** What the card needs from the dialog (also what `ContactEditPasteForm` takes). */
export interface ContactEditPasteCardBaseProps {
  contact: KRContactRecord
  draft: KRContactDraft
  onDraftChange: (draft: KRContactDraft) => void
  savingContact?: boolean
  /** The draft differs from the saved contact (or the office changed): Save Changes shows. */
  dirty: boolean
  /** Save may be pressed (the contact is loaded and nothing is saving). */
  canSave: boolean
  onSave: () => void
  onClose: () => void
  errorMessage?: string
  fieldProblems?: ContactFieldProblems
  /** Beside Close: the switch back to Legacy (development only). */
  headerControls?: ReactNode
  onEditRelatedContact?: (contactId: string) => void
  plain?: boolean
  /** Create mode (web patch 667, docs/17 stage 3): the header's words ("New Lead"); left out, "Edit <type>". */
  title?: string
  /** Create mode: the save button's words ("Create"); left out, "Save Changes". */
  saveLabel?: string
  /** Create mode: the type list, drawn first in the form. */
  typeControl?: ReactNode
  // The client account, as in the Legacy design
  clientNumberAvailability?: ClientNumberAvailability
  clientNumberAvailabilityNumber?: string | null
  clientNumberAssignedTo?: string | null
  clientNumberSuggestionLoading?: boolean
  clientNumberChanged?: boolean
  onCheckClientNumberAvailability?: () => void | Promise<void>
  /**
   * Web patch 676 (the requester, Dec 7, 2026: "the People Button for the Create/Edit dialogs"): opens Account people
   * for this client account, or, before it exists, for the account the save will make. Left out: no People button.
   */
  onOpenPeople?: () => void
  /** The people on the account (saved, or kept for the save), shown on the button. */
  peopleCount?: number
  /** The button's tip: what it opens and when the people are saved. */
  peopleTitle?: string
}

export interface ContactEditPasteCardProps extends ContactEditPasteCardBaseProps {
  /** A client's Default office; the row shows only when Billing gives offices. */
  office?: ClientOfficeChoice
  // The paste
  marks: PasteMarks
  onRevert: (field: PasteDraftField) => void
  onRevertAll: () => void
  /** After Revert all: how many pasted values Re-apply puts back (0: no Re-apply). */
  reapplyCount?: number
  onReapply?: () => void
  pasteText: string
  /** What the last paste did; '' before the first. */
  pasteStatus: string
  onPasteText: (text: string, read: boolean) => void
  /** Clear input: the text goes, so the next paste is read again (left out: the text is emptied). */
  onClearPaste?: () => void
  aiOn: boolean
  aiReading: boolean
  aiStatus: string
  onReadWithAi: () => void
  onStopAi: () => void
  /** The column beside the form: the people in the text (step 2 of the critique plan). */
  people?: ReactNode
  /** One of the other people is shown in that column: the form is dimmed. */
  personActive?: boolean
  /** What the pasted or read phone numbers are, from their labels (web patch 663). */
  pasteKinds?: PastedPhoneKinds
}

const NO_FIELD_PROBLEMS: ContactFieldProblems = {}

/** The words of one option list for a value ('' when not found). */
function optionWords(options: ReadonlyArray<readonly [string, string]>, value: string | null | undefined): string {
  return options.find(([key]) => key === (value ?? ''))?.[1] ?? ''
}

/** See the file comment. */
export default function ContactEditPasteCard(props: ContactEditPasteCardProps) {
  const { contact, draft, onDraftChange, savingContact = false, dirty, canSave, onSave, onClose, errorMessage = '', fieldProblems = NO_FIELD_PROBLEMS, headerControls = null, office, onEditRelatedContact, plain = false, title, saveLabel = 'Save Changes', typeControl = null, marks, onRevert, onRevertAll, reapplyCount = 0, onReapply, pasteText, pasteStatus, onPasteText, onClearPaste, aiOn, aiReading, aiStatus, onReadWithAi, onStopAi, people = null, personActive = false, pasteKinds } = props
  const person = contact.kind === 'individual'
  const busy = savingContact || aiReading
  const marked = markedFields(draft, marks)
  const [complianceOpen, setComplianceOpen] = useState(false)
  const complianceRefused = COMPLIANCE_FIELDS.some((field) => Boolean(fieldProblems[field as keyof ContactFieldProblems]))
  const showCompliance = complianceOpen || complianceRefused
  const showOffice = Boolean(office?.record && (office.record.offices?.length ?? 0) > 0)
  // The first address: folded behind its summary once it holds one; open when empty, marked or refused.
  const savedAddress = addressLine(draft)
  const [addressOpen, setAddressOpen] = useState(!savedAddress)
  // Web patch 695 (B001): the second email's row shows while it holds an address or after Add email.
  const [emailSecondaryOpen, setEmailSecondaryOpen] = useState(false)
  const extraEmails = draft.otherEmails ?? []
  const showEmailSecondary = emailSecondaryOpen || Boolean(draft.emailSecondary) || extraEmails.length > 0
  const emailFull = showEmailSecondary && extraEmails.length >= CONTACT_MAX_OTHER_EMAILS
  /** The envelope button: Email 2 first, then one more row (web patch 695). */
  const addEmail = (): void => {
    if (!showEmailSecondary) {
      setEmailSecondaryOpen(true)
      return
    }
    if (emailFull) return
    onDraftChange({ ...draft, otherEmails: [...extraEmails, { email: '' }] })
  }
  /** Email 2's wastebasket: the next email moves up into it, else it is emptied and its row hidden. */
  const removeEmailSecondary = (): void => {
    const [next, ...rest] = extraEmails
    if (next) {
      onDraftChange({ ...draft, emailSecondary: next.email, otherEmails: rest })
      return
    }
    setEmailSecondaryOpen(false)
    onDraftChange({ ...draft, emailSecondary: '' })
  }
  /** Changes or takes off one email after the first two. */
  const setExtraEmail = (at: number, email: string | null): void => {
    onDraftChange({ ...draft, otherEmails: email === null ? extraEmails.filter((_, index) => index !== at) : extraEmails.map((each, index) => (index === at ? { ...each, email } : each)) })
  }
  // Each further address: open while it is new or being typed (by its place in the list).
  const [othersOpen, setOthersOpen] = useState<readonly boolean[]>([])
  // The phone rows (+ Phone adds one; see the file comment)
  const [phoneRows, setPhoneRows] = useState<readonly PhoneRow[]>(() => phoneRowsOf(draft))
  // The paste square: being typed in (it stays a box), and the pop-up with the text
  const [pasteTyping, setPasteTyping] = useState(false)
  const [pasteViewOpen, setPasteViewOpen] = useState(false)
  // Folded again when another contact opens, or this one loads or is saved (the draft is read then, not on each key).
  useEffect(() => {
    setAddressOpen(!addressLine(draft))
    setOthersOpen([])
    setPhoneRows(phoneRowsOf(draft))
    setPasteViewOpen(false)
  }, [contact.id, contact.updatedAt, contact.detailsLoaded])
  // The rows follow the paste (web patch 663; see the file comment): a number filled in a slot no row shows gets its row,
  // named by its label; a marked number takes its label's kind; reverted, a row the paste added goes and a kind comes back.
  useEffect(() => {
    let rows = phoneRows
    for (const slot of [0, 1, FAX_SLOT] as const) {
      const field = PHONE_SLOTS[slot][0]
      const value = (draft[field] ?? '').trim()
      const marked = Boolean(marks[field])
      const named = field === 'fax' ? 'fax' : pasteKinds?.[field]
      const at = rows.findIndex((row) => row.slot === slot)
      const row = rows[at]
      if (!row) {
        if (value) rows = [...rows, { slot, kind: (marked && named) || PHONE_SLOTS[slot][1], fromPaste: marked }]
        continue
      }
      let next: PhoneRow | null = row
      if (marked && value && named && row.kind !== named) next = { ...row, kind: named, savedKind: row.savedKind ?? row.kind }
      else if (!marked && row.fromPaste && !value && rows.length > 1) next = null
      else if (!marked && row.savedKind !== undefined) next = { slot: row.slot, kind: row.savedKind, ...(row.fromPaste ? { fromPaste: true } : {}) }
      if (next !== row) rows = next ? rows.map((each, index) => (index === at ? next! : each)) : rows.filter((_, index) => index !== at)
    }
    if (rows !== phoneRows) setPhoneRows(rows)
  }, [draft.phone, draft.phoneSecondary, draft.fax, marks, pasteKinds])
  // Web patch 666 (API patch 110): a phone row's kind is saved, so the draft follows the rows: a kind chosen, set by a
  // paste or put back by a revert. A row that shows what the draft already shows writes nothing, so opening is clean.
  useEffect(() => {
    let next = draft
    for (const row of phoneRows) {
      if (row.slot === FAX_SLOT) continue
      const field = PHONE_SLOTS[row.slot][0] === 'phone' ? 'phone' : 'phoneSecondary'
      const kindField = field === 'phone' ? 'phoneKind' : 'phoneSecondaryKind'
      if (shownPhoneKind(field, next[kindField]) !== row.kind) next = { ...next, [kindField]: row.kind }
    }
    if (next !== draft) onDraftChange(next)
  }, [phoneRows])
  useEffect(() => {
    if (!pasteText) setPasteViewOpen(false)
  }, [pasteText])
  const addressForced = ADDRESS_FIELDS.some((field) => Boolean(pasteTone(draft, marks, field)) || Boolean(fieldProblems[field as keyof ContactFieldProblems]))
  const showAddress = addressOpen || addressForced
  const others = draft.otherAddresses ?? []

  /** The small revert button of a marked field. */
  const revert = (field: PasteDraftField): ReactNode => {
    if (!pasteTone(draft, marks, field)) return null
    const before = marks[field]?.before ?? ''
    return (
      <button aria-label={`Revert ${field}`} className={`${LAYOUT_STYLES.revert} ${STYLES.revert}`} data-kr-action="contact-edit-revert-field" disabled={busy} title={`Revert to ${before ? `"${before}"` : 'empty'}`} type="button" onClick={() => onRevert(field)}>
        <KRHomebaseIcon className={LAYOUT_STYLES.revertIcon} name="undo" />
      </button>
    )
  }

  /** The classes a field's paste mark and refusal mark add. */
  const markClasses = (field: PasteDraftField): string => {
    const tone = pasteTone(draft, marks, field)
    const problem = contactFieldMark(fieldProblems, field as keyof ContactFieldProblems)
    return [tone === 'filled' ? STYLES.filled : tone === 'replaced' ? STYLES.replaced : '', tone && marks[field]?.unsure ? STYLES.unsure : '', problem.input].filter(Boolean).join(' ')
  }

  /**
   * One text field with its marks and revert button. `width` sizes the box (`LAYOUT_STYLES.width`) or, as
   * `LAYOUT_STYLES.grow`, lets it take the rest of its line; the revert button sits after the box.
   */
  const input = (field: PasteDraftField, label: string, options: { limit?: number; type?: string; width?: string } = {}): ReactNode => {
    const { limit = 200, type = 'text', width = LAYOUT_STYLES.width.full } = options
    const problem = contactFieldMark(fieldProblems, field as keyof ContactFieldProblems)
    const tone = pasteTone(draft, marks, field)
    const words = tone ? `${label}: ${tone === 'filled' ? 'filled from the paste' : 'changed by the paste'}${marks[field]?.unsure ? ' (a guess: check it)' : ''}.` : label
    const growing = width === LAYOUT_STYLES.grow
    return (
      <span className={`${LAYOUT_STYLES.field} ${growing ? LAYOUT_STYLES.grow : ''}`}>
        <span className={`${growing ? 'min-w-0 flex-1' : width} ${LAYOUT_STYLES.field}`}>
          <input
            aria-label={label}
            autoComplete="off"
            className={`${STYLES.input} ${LAYOUT_STYLES.width.full} ${markClasses(field)}`}
            data-kr-element={`contact-edit-paste-${field}`}
            disabled={busy}
            maxLength={limit}
            placeholder={label}
            title={problem.props.title ?? words}
            type={type}
            value={(draft[field as keyof KRContactDraft] as string | undefined) ?? ''}
            {...(problem.props['aria-invalid'] ? { 'aria-invalid': true } : {})}
            onChange={(event) => onDraftChange({ ...draft, [field]: event.target.value })}
          />
        </span>
        {revert(field)}
      </span>
    )
  }

  /** A plain field (no paste marks): a business's compliance and a person's other details. */
  const plainInput = (field: keyof KRContactDraft & keyof ContactFieldProblems, label: string, options: { type?: string; onBlur?: () => void; upper?: number; width?: string } = {}): ReactNode => {
    const problem = contactFieldMark(fieldProblems, field)
    return (
      <input
        {...problem.props}
        aria-label={label}
        autoComplete="off"
        className={`${STYLES.input} ${options.width ?? LAYOUT_STYLES.width.full} ${problem.input}`}
        data-kr-element={`contact-edit-paste-${field}`}
        disabled={busy}
        type={options.type ?? 'text'}
        value={(draft[field] as string | undefined) ?? ''}
        onBlur={options.onBlur}
        onChange={(event) => onDraftChange({ ...draft, [field]: options.upper ? event.target.value.toUpperCase().slice(0, options.upper) : event.target.value })}
      />
    )
  }

  /** A date field: the family's date picker (`YYYY-MM-DD`; a date of birth or a formation date is never after today). */
  const dateInput = (field: 'dob' | 'dateOfDeath' | 'formationDate', label: string): ReactNode => {
    const problem = contactFieldMark(fieldProblems, field)
    return (
      <KRDatePicker
        aria-invalid={problem.props['aria-invalid']}
        aria-label={label}
        className={LAYOUT_STYLES.width.date}
        disabled={busy}
        fieldClassName={`${STYLES.input} ${LAYOUT_STYLES.width.full} ${problem.input}`}
        markerElement={`contact-edit-paste-${field}`}
        noFuture
        title={problem.props.title}
        value={(draft[field] ?? '').slice(0, 10)}
        onChange={(value) => onDraftChange({ ...draft, [field]: value })}
      />
    )
  }

  /** A select of one option list. */
  const select = (field: keyof KRContactDraft, label: string, list: ReadonlyArray<readonly [string, string]>, fallback = '', width: string = LAYOUT_STYLES.width.select): ReactNode => (
    <select aria-label={label} className={`${STYLES.input} ${width}`} data-kr-element={`contact-edit-paste-${field}`} disabled={busy} value={(draft[field] as string | undefined) || fallback} onChange={(event) => onDraftChange({ ...draft, [field]: event.target.value })}>
      {list.map(([value, words]) => <option key={value} value={value}>{words}</option>)}
    </select>
  )

  const label = (words: string, field?: keyof ContactFieldProblems): ReactNode => <span className={`${STYLES.label} ${field ? contactFieldMark(fieldProblems, field).label : ''}`}>{words}</span>
  /** The short label of the grid's third column. */
  const shortLabel = (words: string, field?: keyof ContactFieldProblems): ReactNode => <span className={`${STYLES.inlineLabel} ${field ? contactFieldMark(fieldProblems, field).label : ''}`}>{words}</span>
  /** A short label and its box, inside the last column. */
  const group = (words: string, box: ReactNode, field?: keyof ContactFieldProblems): ReactNode => (
    <span className={LAYOUT_STYLES.field}>
      <span className={`${STYLES.inlineLabel} ${field ? contactFieldMark(fieldProblems, field).label : ''}`}>{words}</span>
      {box}
    </span>
  )

  /** A phone slot no row holds (the two phone numbers first), or null. */
  const freeSlot = (slots: readonly PhoneSlot[]): PhoneSlot | null => slots.find((slot) => !phoneRows.some((row) => row.slot === slot)) ?? null
  /**
   * A row's kind changed. Choosing Fax moves its number into the fax slot; leaving Fax moves it into a free phone slot
   * (the options that cannot be taken are off: see `phoneKind`).
   */
  const changePhoneKind = (at: number, kind: string): void => {
    const row = phoneRows[at]
    if (!row) return
    const toSlot: PhoneSlot | null = kind === 'fax' ? (row.slot === FAX_SLOT ? FAX_SLOT : freeSlot([FAX_SLOT])) : row.slot !== FAX_SLOT ? row.slot : freeSlot([0, 1])
    // Web patch 694: leaving Fax with both phone slots full makes the number an extra phone.
    if (toSlot === null && row.slot === FAX_SLOT && kind !== 'fax' && extraPhones.length < CONTACT_MAX_OTHER_PHONES) {
      setExtraPhones([...extraPhones, { phone: draft.fax ?? '', phoneKind: kind }], { fax: '' })
      setPhoneRows(phoneRows.filter((_, index) => index !== at))
      return
    }
    if (toSlot === null) return
    if (toSlot !== row.slot) {
      const from = PHONE_SLOTS[row.slot][0]
      const to = PHONE_SLOTS[toSlot][0]
      onDraftChange({ ...draft, [to]: draft[from] ?? '', [from]: '' })
    }
    setPhoneRows(phoneRows.map((each, index) => (index === at ? { slot: toSlot, kind } : each)))
  }
  // Web patch 694: the phones after the two slots, one row each after the slot rows.
  const extraPhones = draft.otherPhones ?? []
  const totalPhoneRows = phoneRows.length + extraPhones.length
  const faxRowShown = phoneRows.some((row) => row.slot === FAX_SLOT)
  /** The extra phone a combined row index points at, or -1 for a slot row. */
  const extraAt = (at: number): number => (at >= phoneRows.length ? at - phoneRows.length : -1)
  const setExtraPhones = (list: NonNullable<KRContactDraft['otherPhones']>, more: Partial<KRContactDraft> = {}): void => onDraftChange({ ...draft, ...more, otherPhones: list })
  /** + Phone: a new row in the first free phone slot, else an extra phone (web patch 694); the fax is chosen by its kind. */
  const addPhone = (): void => {
    const slot = freeSlot([0, 1])
    if (slot !== null) {
      setPhoneRows([...phoneRows, { slot, kind: 'cell' }])
      return
    }
    if (extraPhones.length >= CONTACT_MAX_OTHER_PHONES) return
    setExtraPhones([...extraPhones, { phone: '', phoneKind: 'cell' }])
  }
  /**
   * Takes a row off: its number is emptied (taken off the contact when saved). A phone slot's row with extra phones after
   * it takes the first extra number instead (web patch 694), so the slots stay filled as the API reads them.
   */
  const removePhone = (at: number): void => {
    const extra = extraAt(at)
    if (extra >= 0) {
      setExtraPhones(extraPhones.filter((_, index) => index !== extra))
      return
    }
    const row = phoneRows[at]
    if (!row || totalPhoneRows < 2) return
    const field = PHONE_SLOTS[row.slot][0]
    const next = extraPhones[0]
    if (row.slot !== FAX_SLOT && next && field !== 'fax') {
      const kindField = SLOT_KIND_FIELD[field]
      const kind = next.phoneKind || PHONE_SLOTS[row.slot][1]
      setExtraPhones(extraPhones.slice(1), { [field]: next.phone, [kindField]: kind })
      setPhoneRows(phoneRows.map((each, index) => (index === at ? { slot: row.slot, kind } : each)))
      return
    }
    onDraftChange({ ...draft, [field]: '' })
    setPhoneRows(phoneRows.filter((_, index) => index !== at))
  }
  /** An extra phone's kind changed (web patch 694): Fax moves its number to the free fax slot. */
  const changeExtraKind = (extra: number, kind: string): void => {
    const entry = extraPhones[extra]
    if (!entry) return
    if (kind === 'fax') {
      if (faxRowShown) return
      setExtraPhones(extraPhones.filter((_, index) => index !== extra), { fax: entry.phone })
      setPhoneRows([...phoneRows, { slot: FAX_SLOT, kind: 'fax' }])
      return
    }
    setExtraPhones(extraPhones.map((each, index) => (index === extra ? { ...each, phoneKind: kind } : each)))
  }

  /** The kind list of one phone row (in place of its label). */
  const phoneKind = (at: number, width: string): ReactNode => {
    const extra = extraAt(at)
    if (extra >= 0) {
      const entry = extraPhones[extra]
      return (
        <select
          aria-label={`Phone ${at + 1} kind`}
          className={`${STYLES.input} ${width}`}
          data-kr-element={`contact-edit-phone-kind-${at}`}
          disabled={busy}
          title="What this number is, saved with it. Two numbers may be the same kind. Fax is saved as the fax number."
          value={entry?.phoneKind || 'other'}
          onChange={(event) => changeExtraKind(extra, event.target.value)}
        >
          {PHONE_KIND_OPTIONS.map(([value, words]) => <option disabled={value === 'fax' && faxRowShown} key={value} value={value}>{words}</option>)}
        </select>
      )
    }
    const row = phoneRows[at]
    if (!row) return <span />
    const faxTaken = row.slot !== FAX_SLOT && phoneRows.some((each) => each.slot === FAX_SLOT)
    // Web patch 694: a fax may become a phone while there is room for an extra one.
    const phonesTaken = row.slot === FAX_SLOT && freeSlot([0, 1]) === null && extraPhones.length >= CONTACT_MAX_OTHER_PHONES
    return (
      <select
        aria-label={`Phone ${at + 1} kind`}
        className={`${STYLES.input} ${width}`}
        data-kr-element={`contact-edit-phone-kind-${at}`}
        disabled={busy}
        title="What this number is, saved with it. Fax is saved as the fax number."
        value={row.kind}
        onChange={(event) => changePhoneKind(at, event.target.value)}
      >
        {PHONE_KIND_OPTIONS.map(([value, words]) => <option disabled={value === 'fax' ? faxTaken : phonesTaken} key={value} value={value}>{words}</option>)}
      </select>
    )
  }
  /** The number of one phone row, its revert and its bin. */
  const phoneNumber = (at: number): ReactNode => {
    const extra = extraAt(at)
    if (extra >= 0) {
      const entry = extraPhones[extra]
      const words = optionWords(PHONE_KIND_OPTIONS, entry?.phoneKind || 'other') || 'Phone'
      return (
        <>
          <span className={`${LAYOUT_STYLES.field} ${LAYOUT_STYLES.width.phone}`}>
            <input
              aria-label={`${words} (phone ${at + 1})`}
              autoComplete="off"
              className={`${STYLES.input} ${LAYOUT_STYLES.width.full}`}
              data-kr-element={`contact-edit-other-phone-${extra}`}
              disabled={busy}
              maxLength={40}
              placeholder={words}
              value={entry?.phone ?? ''}
              onChange={(event) => setExtraPhones(extraPhones.map((each, index) => (index === extra ? { ...each, phone: event.target.value } : each)))}
            />
          </span>
          <button aria-label={`Remove phone ${at + 1}`} className={`${LAYOUT_STYLES.iconButton} ${STYLES.iconButton}`} data-kr-action="contact-edit-remove-phone" disabled={busy} title="Remove this number (it is taken off the contact when you save)" type="button" onClick={() => removePhone(at)}>
            <KRHomebaseIcon className={LAYOUT_STYLES.icon} name="trash" />
          </button>
        </>
      )
    }
    const row = phoneRows[at]
    if (!row) return null
    return (
      <>
        {input(PHONE_SLOTS[row.slot][0], optionWords(PHONE_KIND_OPTIONS, row.kind) || 'Phone', { limit: 40, width: LAYOUT_STYLES.width.phone })}
        {totalPhoneRows > 1 ? (
          <button aria-label={`Remove phone ${at + 1}`} className={`${LAYOUT_STYLES.iconButton} ${STYLES.iconButton}`} data-kr-action="contact-edit-remove-phone" disabled={busy} title="Remove this number (it is taken off the contact when you save)" type="button" onClick={() => removePhone(at)}>
            <KRHomebaseIcon className={LAYOUT_STYLES.icon} name="trash" />
          </button>
        ) : null}
      </>
    )
  }
  // Web patch 694: ten phones in all (the two slots and the extra ones); the fax is its own number.
  const phoneFull = freeSlot([0, 1]) === null && extraPhones.length >= CONTACT_MAX_OTHER_PHONES
  const addPhoneButton: ReactNode = (
    <button aria-label="Add phone" className={`${LAYOUT_STYLES.iconButton} ${LAYOUT_STYLES.pushRight} ${STYLES.iconButton}`} data-kr-action="contact-edit-add-phone" disabled={busy || phoneFull} title={phoneFull ? `At most ${CONTACT_MAX_PHONES} phones and a fax` : 'Add phone (choose Fax in its list for the fax number)'} type="button" onClick={addPhone}>
      <KRHomebaseIcon className={LAYOUT_STYLES.icon} name="addPhone" />
    </button>
  )
  // Two phone rows to a line of the grid: kind and number, then kind and number.
  const phonePairs: number[][] = []
  for (let at = 0; at < totalPhoneRows; at += 2) phonePairs.push(totalPhoneRows > at + 1 ? [at, at + 1] : [at])

  /** Changes one field of a further address. */
  const changeOther = (at: number, field: keyof KRContactAddress, value: string): void => {
    onDraftChange({ ...draft, otherAddresses: others.map((address, index) => (index === at ? { ...address, [field]: field === 'state' ? value.toUpperCase().slice(0, 2) : value } : address)) })
  }
  /** One box of a further address. */
  const otherInput = (at: number, field: Exclude<keyof KRContactAddress, 'id'>, words: string, width: string, limit = 200): ReactNode => (
    <input aria-label={`${words}, address ${at + 2}`} autoComplete="off" className={`${STYLES.input} ${width}`} data-kr-element={`contact-edit-other-${field}-${at}`} disabled={busy} maxLength={limit} placeholder={words} type="text" value={others[at]?.[field] ?? ''} onChange={(event) => changeOther(at, field, event.target.value)} />
  )
  /** The Kind list of an address (web patch 666), in its heading. `at` -1 is the first address. No empty choice: the default shows (web patch 670, `shownAddressType`). */
  const addressType = (at: number): ReactNode => (
    <select
      aria-label={at < 0 ? 'Address kind' : `Address ${at + 2} kind`}
      className={`${STYLES.input} ${LAYOUT_STYLES.width.addressType}`}
      data-kr-element={at < 0 ? 'contact-edit-address-type' : `contact-edit-other-address-type-${at}`}
      disabled={busy}
      title="What this address is"
      value={shownAddressType(contact.kind, at < 0 ? draft.addressType : others[at]?.addressType)}
      onChange={(event) => (at < 0 ? onDraftChange({ ...draft, addressType: event.target.value }) : changeOther(at, 'addressType', event.target.value))}
    >
      {ADDRESS_TYPE_OPTIONS.map(([value, words]) => <option key={value} value={value}>{words}</option>)}
    </select>
  )
  const addOther = (): void => {
    if (others.length >= MAX_OTHER_ADDRESSES) return
    onDraftChange({ ...draft, otherAddresses: [...others, { ...EMPTY_ADDRESS }] })
    setOthersOpen([...others.map((_, index) => othersOpen[index] ?? false), true])
  }
  const removeOther = (at: number): void => {
    onDraftChange({ ...draft, otherAddresses: others.filter((_, index) => index !== at) })
    setOthersOpen(othersOpen.filter((_, index) => index !== at))
  }

  // The client number check, in words beside the number (the Legacy card's states).
  const availability = props.clientNumberAvailability ?? 'idle'
  const shownNumber = props.clientNumberAvailabilityNumber ?? draft.clientNumber
  let found: ReactNode = null
  if (props.clientNumberSuggestionLoading) found = <span className={STYLES.found}>Suggesting...</span>
  else if (props.clientNumberChanged && draft.isClient) {
    if (!draft.clientNumber) found = <span className={STYLES.found} title="Number is estimated; actual number will be determined on save.">Set on save</span>
    else if (availability === 'checking') found = <span className={STYLES.found}>Checking...</span>
    else if (availability === 'available') found = <span className={`${LAYOUT_STYLES.check} ${STYLES.foundGood}`}><KRHomebaseIcon className={LAYOUT_STYLES.foundIcon} name="check" />{shownNumber} is available</span>
    else if (availability === 'assigned') found = <span className={STYLES.foundBad} role="alert">{`${shownNumber} is assigned to ${props.clientNumberAssignedTo ?? 'another contact'}`}</span>
    else if (availability === 'invalid') found = <span className={STYLES.foundBad} role="alert">Enter a positive whole number.</span>
    else found = <button className={`${LAYOUT_STYLES.checkButton} ${STYLES.smallButton}`} disabled={busy} title="Check client number availability" type="button" onClick={() => void props.onCheckClientNumberAvailability?.()}>Check</button>
  }

  // A business's compliance in one line while folded.
  const complianceSummary = [
    draft.ein ? `EIN ${draft.ein}` : '',
    optionWords(ENTITY_STATUS_OPTIONS, draft.entityStatus || 'active'),
    draft.stateOfFormation ?? '',
    draft.sosFileNumber ? `SOS ${draft.sosFileNumber}` : '',
  ].filter(Boolean).join(' · ')

  /** Clear input: the text goes and the pop-up closes, so the next paste is read again. */
  const clearPaste = (): void => {
    setPasteViewOpen(false)
    setPasteTyping(false)
    if (onClearPaste) onClearPaste()
    else onPasteText('', false)
  }
  /** Escape closes the pop-up only, not the editor. */
  const popupKeys = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Escape') return
    event.stopPropagation()
    setPasteViewOpen(false)
  }

  const pasteSquare: ReactNode = pasteText && !pasteTyping ? (
    <button aria-haspopup="dialog" className={`${LAYOUT_STYLES.pasteBox} ${STYLES.pasteReceived}`} data-kr-element="contact-edit-paste" disabled={savingContact} title="The pasted text is not saved. Click to see it or clear it." type="button" onClick={() => setPasteViewOpen(true)}>
      Input received - click to view
    </button>
  ) : (
    <textarea
      aria-label="Paste contact text"
      className={`${LAYOUT_STYLES.pasteBox} ${STYLES.pasteBox}`}
      data-kr-element="contact-edit-paste"
      disabled={busy}
      maxLength={5000}
      placeholder="Paste contact information from an email signature, an address or a letter to pre-populate the input fields."
      title="The pasted text is not saved."
      value={pasteText}
      onBlur={() => {
        setPasteTyping(false)
        onPasteText(pasteText, true)
      }}
      onChange={(event: ChangeEvent<HTMLTextAreaElement>) => {
        const pasted = /^insertFrom(?:Paste|Drop)/.test((event.nativeEvent as InputEvent).inputType ?? '')
        setPasteTyping(!pasted)
        onPasteText(event.target.value, pasted)
      }}
      onFocus={() => setPasteTyping(true)}
    />
  )

  // @formatter:off
  return (
    <ContactFieldMarksContext.Provider value={fieldProblems}>
    <KRModuleCard
      krId="ContactEditPasteCard-Dialog"
      plain={plain}
      title={title ?? `Edit ${contactTypeLabel(contact, draft)}`}
      bodyClassName={LAYOUT_STYLES.body}
      actions={
        <span className={LAYOUT_STYLES.headerControls} data-kr-element="contact-edit-actions">
          {headerControls}
          {/* Save Changes: Active Blue while there is something to save; its place is kept */}
          <button className={`${LAYOUT_STYLES.button} ${STYLES.save} ${dirty ? '' : LAYOUT_STYLES.hidden}`} data-kr-element="contact-save" disabled={!dirty || !canSave || savingContact} type="button" onClick={onSave}>
            {savingContact ? 'Saving...' : saveLabel}
          </button>
          <button className={`${LAYOUT_STYLES.button} ${STYLES.close}`} data-kr-element="contact-edit-close" disabled={savingContact} type="button" onClick={onClose}>Close</button>
        </span>
      }
    >
      <div className={LAYOUT_STYLES.checkArea}>
      <div className={people ? LAYOUT_STYLES.columnsSide : LAYOUT_STYLES.columns}>
      <div className={`${LAYOUT_STYLES.main} ${LAYOUT_STYLES.popupFrame} ${personActive ? STYLES.formAside : ''}`} data-kr-element="contact-edit-main">
      {typeControl}
      {/* Linked account checkpoint: a person's email is also their login */}
      {contact.linkedUserId ? (
        <div className={`${LAYOUT_STYLES.notice} ${STYLES.notice}`} role="status">
          <strong>{contact.isCurrentUser ? 'This is You' : 'This individual has a KRHomebase user account'}</strong>
          <span>{contact.canEditLoginEmail ? 'Email is the login email for this account.' : 'Only Super Admin or this user can change the login email.'}</span>
          {draft.email.trim().toLowerCase() !== (contact.email ?? '').trim().toLowerCase() ? (
            <span>{contact.isCurrentUser ? 'You are about to save your email. This will change your login email and you will be logged out and forced to log back in.' : 'Saving this email changes the user’s login email and signs them out.'}</span>
          ) : null}
        </div>
      ) : null}

      {/* The top: the paste square and its buttons (left), the client account (right) */}
      <div className={LAYOUT_STYLES.top}>
        <section aria-label="Paste contact text" className={LAYOUT_STYLES.pasteSide} data-kr-element="contact-edit-paste-section">
          <div className={LAYOUT_STYLES.pasteRow}>
            {pasteSquare}
            <span className={LAYOUT_STYLES.pasteButtons}>
              {aiOn && !aiReading ? <button className={`${LAYOUT_STYLES.smallButton} ${STYLES.smallButton}`} data-kr-action="contact-edit-read-ai" disabled={savingContact || !pasteText.trim()} title="Sends this text to the firm's AI model" type="button" onClick={onReadWithAi}>Read with AI</button> : null}
              {aiReading ? <button className={`${LAYOUT_STYLES.smallButton} ${STYLES.smallButton}`} data-kr-action="contact-edit-stop-ai" type="button" onClick={onStopAi}>Stop</button> : null}
              {/* Revert all while fields are marked; then Re-apply puts the pasted values back */}
              {!marked.length && reapplyCount && onReapply ? (
                <button className={`${LAYOUT_STYLES.smallButton} ${STYLES.smallButton}`} data-kr-element="contact-edit-reapply" disabled={busy} title="Put the pasted values back in, marked again" type="button" onClick={onReapply}>Re-apply ({reapplyCount})</button>
              ) : (
                <button className={`${LAYOUT_STYLES.smallButton} ${STYLES.revertAll} ${marked.length ? '' : LAYOUT_STYLES.hidden}`} data-kr-element="contact-edit-revert-all" disabled={busy || !marked.length} title="Put every marked field back as it was saved" type="button" onClick={onRevertAll}>Revert all ({marked.length})</button>
              )}
            </span>
          </div>
          {pasteStatus ? <p className={STYLES.status} role="status">{pasteStatus}</p> : null}
          {aiReading || aiStatus ? (
            <div className={LAYOUT_STYLES.aiLine}>
              {aiReading ? <RainbowBusySpinner ariaLabel="The AI is reading" busy size={12} /> : null}
              <p className={STYLES.status} role="status">{aiReading ? 'The AI is reading...' : aiStatus}</p>
            </div>
          ) : null}
        </section>

        {/* The client account (the requester, Dec 6, 2026: "Client Account Information in the right column") */}
        <section className={LAYOUT_STYLES.clientSide} data-kr-element="contact-edit-paste-client">
          <div className={LAYOUT_STYLES.clientLine} data-kr-element="contact-edit-card-IsClientFields">
            <label className={`${LAYOUT_STYLES.check} ${LAYOUT_STYLES.isClient} ${STYLES.check}`}>
              <input checked={draft.isClient ?? false} className={STYLES.checkBox} disabled={busy} type="checkbox" onChange={(event) => onDraftChange({ ...draft, isClient: event.target.checked })} />
              <span>Is Client</span>
            </label>
            <input
              aria-invalid={availability === 'assigned' || availability === 'invalid' ? true : undefined}
              aria-label="Client Number"
              className={`${STYLES.input} ${LAYOUT_STYLES.width.number}`}
              data-kr-element="contact-client-number"
              disabled={!draft.isClient || busy}
              inputMode="numeric"
              placeholder="Number"
              type="text"
              value={draft.clientNumber ?? ''}
              onChange={(event) => onDraftChange({ ...draft, clientNumber: event.target.value.replace(/[^0-9]/g, '') })}
            />
            {found}
            {props.onOpenPeople ? (
              <button className={`${LAYOUT_STYLES.checkButton} ${STYLES.smallButton}`} data-kr-action="contact-edit-people" disabled={busy} title={props.peopleTitle ?? 'Account people: who belongs to this client account'} type="button" onClick={props.onOpenPeople}>
                People{props.peopleCount ? ` (${props.peopleCount})` : ''}
              </button>
            ) : null}
            {person ? (
              <label className={`${LAYOUT_STYLES.check} ${STYLES.check}`} data-kr-element="contact-attorney-status-row">
                <input checked={draft.isAttorney ?? false} className={STYLES.checkBox} disabled={busy} type="checkbox" onChange={(event) => onDraftChange({ ...draft, isAttorney: event.target.checked })} />
                <span>Is Attorney</span>
              </label>
            ) : null}
          </div>
          {office && showOffice ? <ContactOfficeField choice={office} disabled={busy} rowClassName={LAYOUT_STYLES.officeGroup} /> : null}
        </section>
      </div>

      {/* Name, and a person's other details or a business's type and people */}
      <section className={`${LAYOUT_STYLES.form} ${LAYOUT_STYLES.formSection} ${STYLES.noFrame} ${STYLES.section}`} data-kr-element="contact-edit-paste-name">
        {person ? (
          <>
            {label('Name', 'firstName')}
            <div className={`${LAYOUT_STYLES.spanRest} ${LAYOUT_STYLES.nameRow}`}>
              <select aria-label="Title prefix" className={`${STYLES.input} ${LAYOUT_STYLES.width.full}`} data-kr-element="contact-edit-title-prefix-field" disabled={busy} title="Title prefix" value={draft.titlePrefix ?? ''} onChange={(event) => onDraftChange({ ...draft, titlePrefix: event.target.value })}>
                {TITLE_PREFIX_OPTIONS.map((option) => <option key={option} value={option}>{option || '—'}</option>)}
              </select>
              {input('firstName', 'First name', { limit: 120 })}
              {input('middleName', 'Middle', { limit: 120 })}
              {input('lastName', 'Last name', { limit: 120 })}
              {input('suffix', 'Suffix', { limit: 40 })}
            </div>
            {label('Preferred name', 'preferredName')}
            <span className={LAYOUT_STYLES.rest}>{plainPreferredName()}</span>
            {shortLabel('Born', 'dob')}
            <span className={LAYOUT_STYLES.rest}>
              {dateInput('dob', 'Date of birth')}
              {/* Date of death (web patch 673): a vital record; a person who has died is never offered as a recipient */}
              {group('Died', dateInput('dateOfDeath', 'Date of death'), 'dateOfDeath')}
              {group('SSN', plainInput('ssn', 'SSN', { width: LAYOUT_STYLES.width.taxId, onBlur: () => {
                const formatted = formatTaxId('individual', draft.ssn)
                if (formatted !== (draft.ssn ?? '')) onDraftChange({ ...draft, ssn: formatted })
              } }), 'ssn')}
            </span>
          </>
        ) : (
          <>
            {label('Business', 'displayName')}
            <span className={`${LAYOUT_STYLES.spanRest} ${LAYOUT_STYLES.rest}`}>{input('displayName', 'Full legal name', { limit: 300, width: LAYOUT_STYLES.grow })}</span>
            {label('Entity type')}
            <span className={LAYOUT_STYLES.field}>
              <select aria-label="Entity type" className={`${STYLES.input} ${LAYOUT_STYLES.width.select} ${markClasses('entitySubtype')}`} data-kr-element="contact-edit-paste-entitySubtype" disabled={busy} value={draft.entitySubtype || 'unknown'} onChange={(event) => onDraftChange({ ...draft, entitySubtype: event.target.value })}>
                {ENTITY_SUBTYPE_OPTIONS.map(([value, words]) => <option key={value} value={value}>{words}</option>)}
              </select>
              {revert('entitySubtype')}
            </span>
            {shortLabel('Status')}
            <span className={LAYOUT_STYLES.rest}>{select('entityStatus', 'Entity status', ENTITY_STATUS_OPTIONS, 'active', LAYOUT_STYLES.width.status)}</span>
            {label('Point of contact')}
            <span className={LAYOUT_STYLES.spanRest}>
              <EntityPersonPick busy={busy} current={contact.pointOfContact?.displayName || contact.pointOfContactName || ''} empty="None recorded" onPick={(picked) => onDraftChange({ ...draft, pointOfContactId: picked?.id ?? null })} />
            </span>
            {label('Registered agent')}
            <span className={LAYOUT_STYLES.spanRest}>
              <EntityPersonPick busy={busy} current={contact.registeredAgent?.displayName || draft.registeredAgentName || ''} empty="None recorded" onPick={(picked) => onDraftChange({ ...draft, registeredAgentId: picked?.id ?? null, ...(picked ? { registeredAgentName: picked.name } : {}) })} />
            </span>
          </>
        )}
      </section>

      {/* Email and website; the phones, each named by its list (the Legacy frame around them) */}
      <section className={`${LAYOUT_STYLES.form} ${LAYOUT_STYLES.formSection} ${STYLES.frame}`} data-kr-element="contact-edit-paste-contact-methods">
        {label('Email', 'email')}
        {input('email', person ? 'Email' : 'Company email', { limit: 254, type: 'email', width: LAYOUT_STYLES.width.email })}
        {shortLabel('Website', 'website')}
        <span className={LAYOUT_STYLES.rest}>
          {input('website', 'Website', { width: LAYOUT_STYLES.width.web })}
          <button aria-label="Add email" className={`${LAYOUT_STYLES.iconButton} ${LAYOUT_STYLES.pushRight} ${STYLES.iconButton}`} data-kr-action="contact-edit-add-email" disabled={busy || emailFull} title={emailFull ? `At most ${CONTACT_MAX_EMAILS} emails` : 'Add an email (the contact card shows the first two)'} type="button" onClick={addEmail}>
            <KRHomebaseIcon className={LAYOUT_STYLES.icon} name="addEmail" />
          </button>
        </span>
        {showEmailSecondary ? (
          <>
            {label('Email 2', 'emailSecondary')}
            {input('emailSecondary', person ? 'Second email' : 'Second company email', { limit: 254, type: 'email', width: LAYOUT_STYLES.width.email })}
            <span />
            <span className={LAYOUT_STYLES.rest}>
              <button aria-label="Remove the second email" className={`${LAYOUT_STYLES.iconButton} ${STYLES.iconButton}`} data-kr-action="contact-edit-remove-email-secondary" disabled={busy} title="Remove the second email (it is taken off the contact when you save)" type="button" onClick={removeEmailSecondary}>
                <KRHomebaseIcon className={LAYOUT_STYLES.icon} name="trash" />
              </button>
            </span>
          </>
        ) : null}
        {/* Web patch 695: Email 3 and on (the draft's otherEmails) */}
        {extraEmails.map((entry, at) => (
          <div className={LAYOUT_STYLES.rows} key={`email-${at}`}>
            {label(`Email ${at + 3}`)}
            <span className={LAYOUT_STYLES.field}>
              <span className={`${LAYOUT_STYLES.width.email} ${LAYOUT_STYLES.field}`}>
                <input
                  aria-label={`Email ${at + 3}`}
                  autoComplete="off"
                  className={`${STYLES.input} ${LAYOUT_STYLES.width.full}`}
                  data-kr-element={`contact-edit-other-email-${at}`}
                  disabled={busy}
                  maxLength={254}
                  placeholder={person ? 'Email' : 'Company email'}
                  type="email"
                  value={entry.email}
                  onChange={(event) => setExtraEmail(at, event.target.value)}
                />
              </span>
            </span>
            <span />
            <span className={LAYOUT_STYLES.rest}>
              <button aria-label={`Remove email ${at + 3}`} className={`${LAYOUT_STYLES.iconButton} ${STYLES.iconButton}`} data-kr-action="contact-edit-remove-other-email" disabled={busy} title="Remove this email (it is taken off the contact when you save)" type="button" onClick={() => setExtraEmail(at, null)}>
                <KRHomebaseIcon className={LAYOUT_STYLES.icon} name="trash" />
              </button>
            </span>
          </div>
        ))}
        {phonePairs.map(([first = 0, second], line) => (
          <div className={LAYOUT_STYLES.rows} key={`phones-${line}`}>
            {phoneKind(first, LAYOUT_STYLES.width.phoneKindFirst)}
            <span className={LAYOUT_STYLES.rest}>{phoneNumber(first)}</span>
            {second === undefined ? <span /> : phoneKind(second, LAYOUT_STYLES.width.phoneKind)}
            <span className={LAYOUT_STYLES.rest}>
              {second === undefined ? null : phoneNumber(second)}
              {line === phonePairs.length - 1 ? addPhoneButton : null}
            </span>
          </div>
        ))}
      </section>

      {/* Addresses: the first, then each further one, folded behind its summary (the Legacy frame around them) */}
      <section className={`${LAYOUT_STYLES.form} ${LAYOUT_STYLES.formSection} ${STYLES.frame}`} data-kr-element="contact-edit-paste-address">
        <button aria-expanded={showAddress} className={`${LAYOUT_STYLES.foldButton} ${STYLES.fold}`} data-kr-action="contact-edit-address-fold" disabled={addressForced} type="button" onClick={() => setAddressOpen(!showAddress)}>
          <KRHomebaseIcon className={`${LAYOUT_STYLES.foldIcon} ${showAddress ? 'rotate-180' : ''}`} name="chevron" />
          Address
        </button>
        <span className={`${LAYOUT_STYLES.spanRest} ${LAYOUT_STYLES.addressHead}`}>
          {showAddress ? <span /> : <span className={savedAddress ? STYLES.foldSummary : STYLES.foldNone} title={savedAddress}>{savedAddress || 'No address'}</span>}
          <span className={LAYOUT_STYLES.headTools}>
            {addressType(-1)}
            <button aria-label="Add address" className={`${LAYOUT_STYLES.iconButton} ${STYLES.iconButton}`} data-kr-action="contact-edit-add-address" disabled={busy || others.length >= MAX_OTHER_ADDRESSES} title={others.length >= MAX_OTHER_ADDRESSES ? `At most ${MAX_OTHER_ADDRESSES + 1} addresses` : 'Add address'} type="button" onClick={addOther}>
              <KRHomebaseIcon className={LAYOUT_STYLES.icon} name="addAddress" />
            </button>
          </span>
        </span>
        {/* Drawn while folded, so a paste or a refusal can open it */}
        <div className={LAYOUT_STYLES.rows} hidden={!showAddress}>
          {label('Street', 'addressLine1')}
          {input('addressLine1', 'Street', { width: LAYOUT_STYLES.width.street })}
          {shortLabel('Suite', 'addressLine2')}
          <span className={LAYOUT_STYLES.rest}>{input('addressLine2', 'Suite or unit', { width: LAYOUT_STYLES.width.short })}</span>
          {label('City', 'city')}
          {input('city', 'City', { limit: 120, width: LAYOUT_STYLES.width.city })}
          {shortLabel('State', 'state')}
          <span className={LAYOUT_STYLES.rest}>
            {input('state', 'State', { limit: 40, width: LAYOUT_STYLES.width.state })}
            {group('ZIP', input('postalCode', 'ZIP', { limit: 20, width: LAYOUT_STYLES.width.zip }), 'postalCode')}
          </span>
        </div>
        {others.map((address, at) => {
          const open = othersOpen[at] ?? false
          const summary = addressLine(address)
          return (
            <div className={LAYOUT_STYLES.rows} data-kr-element={`contact-edit-other-address-${at}`} key={address.id ?? `new-${at}`}>
              <button aria-expanded={open} className={`${LAYOUT_STYLES.foldButton} ${STYLES.fold}`} data-kr-action="contact-edit-other-address-fold" type="button" onClick={() => setOthersOpen(others.map((_, index) => (index === at ? !open : (othersOpen[index] ?? false))))}>
                <KRHomebaseIcon className={`${LAYOUT_STYLES.foldIcon} ${open ? 'rotate-180' : ''}`} name="chevron" />
                {`Address ${at + 2}`}
              </button>
              <span className={`${LAYOUT_STYLES.spanRest} ${LAYOUT_STYLES.addressHead}`}>
                {open ? <span /> : <span className={summary ? STYLES.foldSummary : STYLES.foldNone} title={summary}>{summary || 'Empty: not saved'}</span>}
                <span className={LAYOUT_STYLES.headTools}>
                  {addressType(at)}
                  <button aria-label={`Remove address ${at + 2}`} className={`${LAYOUT_STYLES.iconButton} ${STYLES.iconButton}`} data-kr-action="contact-edit-remove-address" disabled={busy} title="Remove this address (it is taken off the contact when you save)" type="button" onClick={() => removeOther(at)}>
                    <KRHomebaseIcon className={LAYOUT_STYLES.icon} name="trash" />
                  </button>
                </span>
              </span>
              <div className={LAYOUT_STYLES.rows} hidden={!open}>
                {label('Street')}
                {otherInput(at, 'addressLine1', 'Street', LAYOUT_STYLES.width.street)}
                {shortLabel('Suite')}
                <span className={LAYOUT_STYLES.rest}>{otherInput(at, 'addressLine2', 'Suite or unit', LAYOUT_STYLES.width.short)}</span>
                {label('City')}
                {otherInput(at, 'city', 'City', LAYOUT_STYLES.width.city, 120)}
                {shortLabel('State')}
                <span className={LAYOUT_STYLES.rest}>
                  {otherInput(at, 'state', 'State', LAYOUT_STYLES.width.state, 2)}
                  {group('ZIP', otherInput(at, 'postalCode', 'ZIP', LAYOUT_STYLES.width.zip, 20))}
                </span>
              </div>
            </div>
          )
        })}
      </section>

      {/* A business's registration and compliance, folded behind one line */}
      {person ? null : (
        <section className={`${LAYOUT_STYLES.section} ${STYLES.section}`} data-kr-element="contact-edit-paste-compliance">
          <div className={LAYOUT_STYLES.foldRow}>
            <button aria-expanded={showCompliance} className={`${LAYOUT_STYLES.foldButton} ${STYLES.fold}`} data-kr-action="contact-edit-compliance-fold" type="button" onClick={() => setComplianceOpen(!showCompliance)}>
              <KRHomebaseIcon className={`${LAYOUT_STYLES.foldIcon} ${showCompliance ? 'rotate-180' : ''}`} name="chevron" />
              Registration and compliance
            </button>
            {showCompliance ? null : <span className={complianceSummary ? STYLES.foldSummary : STYLES.foldNone}>{complianceSummary || 'Nothing recorded'}</span>}
          </div>
          {/* Drawn while folded, so the fields keep their values and a refused field can open it */}
          <div className={`${LAYOUT_STYLES.form} ${LAYOUT_STYLES.formSection} ${STYLES.noFrame}`} hidden={!showCompliance}>
            {label('EIN', 'ein')}
            {plainInput('ein', 'EIN', { width: LAYOUT_STYLES.width.taxId, onBlur: () => {
              const formatted = formatTaxId('entity', draft.ein)
              if (formatted !== (draft.ein ?? '')) onDraftChange({ ...draft, ein: formatted })
            } })}
            {shortLabel('Formed in', 'stateOfFormation')}
            <span className={LAYOUT_STYLES.rest}>
              {plainInput('stateOfFormation', 'State of registration / formation', { upper: 2, width: LAYOUT_STYLES.width.state })}
              {group('on', dateInput('formationDate', 'Formation date'), 'formationDate')}
            </span>
            {label('Partnership')}
            {select('partnershipType', 'Partnership type', PARTNERSHIP_OPTIONS, '', LAYOUT_STYLES.width.partnership)}
            {shortLabel('Managed')}
            <span className={LAYOUT_STYLES.rest}>{select('managementStructure', 'Management', MANAGEMENT_OPTIONS)}</span>
            {label('SOS file #', 'sosFileNumber')}
            {plainInput('sosFileNumber', 'SOS file number', { width: LAYOUT_STYLES.width.file })}
            {shortLabel('Taxpayer #', 'stateTaxpayerNumber')}
            <span className={LAYOUT_STYLES.rest}>{plainInput('stateTaxpayerNumber', 'State taxpayer number', { width: LAYOUT_STYLES.width.file })}</span>
            {label('BOI status')}
            {select('boiStatus', 'BOI status', BOI_OPTIONS, 'unknown', LAYOUT_STYLES.width.status)}
            {shortLabel('Conf. #', 'boiConfirmationNumber')}
            <span className={LAYOUT_STYLES.rest}>{plainInput('boiConfirmationNumber', 'BOI confirmation', { width: LAYOUT_STYLES.width.confirm })}</span>
            {label('Foreign')}
            <span className={`${LAYOUT_STYLES.spanRest} ${STYLES.hint}`}>Record foreign registrations in the notes for now.</span>
          </div>
        </section>
      )}

      {/* Notes: a paste adds under what is there */}
      <section className={`${LAYOUT_STYLES.form} ${LAYOUT_STYLES.formSection} ${STYLES.noFrame}`} data-kr-element="contact-edit-paste-notes">
        {label('Notes', 'notes')}
        <span className={`${LAYOUT_STYLES.spanRest} ${LAYOUT_STYLES.field}`}>
          <textarea aria-label="Notes" className={`${STYLES.textarea} ${markClasses('notes')}`} data-kr-element="contact-edit-paste-notes-field" disabled={busy} rows={2} value={draft.notes} onChange={(event) => onDraftChange({ ...draft, notes: event.target.value })} />
          {revert('notes')}
        </span>
      </section>

      {/* Current matters and related contacts, as in the Legacy design */}
      <div className={`${LAYOUT_STYLES.related} ${STYLES.section}`} data-kr-element="contact-related-records">
        <ClientEditCardCurrentMatters contact={contact} />
        <ClientEditCardRelatedContacts contact={contact} draft={draft} onDraftChange={onDraftChange} onEditRelatedContact={onEditRelatedContact} savingContact={busy} />
        {/* Web patch 693: a person's businesses, linked from the person's side (the same link as the business's Related contacts). */}
        {person ? (
          <div className={LAYOUT_STYLES.relatedSecond}>
            <ContactEditRelatedEntities contact={contact} draft={draft} onDraftChange={onDraftChange} onEditRelatedContact={onEditRelatedContact} savingContact={busy} />
          </div>
        ) : null}
      </div>

      {errorMessage ? <p className={STYLES.error} role="alert">{errorMessage}</p> : null}

      {/* The pasted text: half the card's width and height, scrolling; Clear input lets the next paste be read */}
      {pasteViewOpen && pasteText ? (
        <div aria-label="Pasted text" aria-modal="false" className={`${LAYOUT_STYLES.popup} ${STYLES.popup}`} data-kr-element="contact-edit-paste-view" role="dialog" onKeyDown={popupKeys}>
          <div className={LAYOUT_STYLES.popupHead}>
            <span className={STYLES.popupTitle}>Pasted text</span>
            <span className={LAYOUT_STYLES.popupActions}>
              <button autoFocus className={`${LAYOUT_STYLES.smallButton} ${STYLES.revertAll}`} data-kr-action="contact-edit-paste-clear" disabled={busy} title="Empty the paste box and put every pasted value back as it was saved" type="button" onClick={clearPaste}>Clear input</button>
              <button aria-label="Close the pasted text" className={`${LAYOUT_STYLES.iconButton} ${STYLES.iconButton}`} data-kr-action="contact-edit-paste-view-close" title="Close" type="button" onClick={() => setPasteViewOpen(false)}>
                <KRHomebaseIcon className={LAYOUT_STYLES.icon} name="close" />
              </button>
            </span>
          </div>
          <div className={LAYOUT_STYLES.popupText}>
            <p className={STYLES.popupText}>{pasteText}</p>
          </div>
        </div>
      ) : null}
      </div>

      {/* Step 2: the people in the text, beside the form */}
      {people}
      </div>
      </div>
    </KRModuleCard>
    </ContactFieldMarksContext.Provider>
  )

  /** Preferred name: also renames the person, as the Legacy design does. */
  function plainPreferredName(): ReactNode {
    const problem = contactFieldMark(fieldProblems, 'preferredName')
    return (
      <input
          {...problem.props}
          aria-label="Preferred name"
          autoComplete="off"
          className={`${STYLES.input} ${LAYOUT_STYLES.width.short} ${problem.input}`}
          data-kr-element="contact-edit-paste-preferredName"
          disabled={busy}
          maxLength={120}
          value={draft.preferredName ?? ''}
          onChange={(event) => {
            const next = { ...draft, preferredName: event.target.value }
            onDraftChange({ ...next, displayName: getIndividualDisplayName(next) })
          }}
        />
    )
  }
}

/** A business's point of contact or registered agent: who it is now, and a search to choose another. */
function EntityPersonPick({ busy, current, empty, onPick }: { busy: boolean; current: string; empty: string; onPick: (picked: { id: string; name: string } | null) => void }) {
  const [chosen, setChosen] = useState<string | null>(null)
  const name = chosen ?? current
  return (
    <span className={LAYOUT_STYLES.pickPerson}>
      <span className={name ? STYLES.person : STYLES.personNone} title={name || empty}>{name || empty}</span>
      <IndividualSearch
        disabled={busy}
        label="Search individual"
        onAddLater={() => {
          setChosen('')
          onPick(null)
        }}
        onSelect={(selected) => {
          setChosen(selected.displayName)
          onPick({ id: selected.id, name: selected.displayName })
        }}
      />
    </span>
  )
}
