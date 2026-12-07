// file: apps/web/features/billing/billToDraft.ts
/**
 * Bill to (the requester, Dec 2, 2026): the rules behind the Bill to dialog, the send dialogs and Post Payment, kept
 * apart from the screens so they can be tested without a browser.
 *
 * A Bill to names the person a bill is titled to and who pays it, when that is not the client
 * (`packages/contracts/src/billTo.ts`). Choosing a contact only fills in the fields; it never makes that contact a
 * client, and a later change to the contact does not change a bill.
 */

import { BillTo, BILL_TO_MAX_ADDRESS_LINES, recipientSuggestionLabel, type BillToLabel } from '@krhomebase/contracts'
import type { EmailRecipientSuggestion } from '@/components/dialogs/emailTypes'
import { contactAddressLines } from '@/features/contacts/contactCopyText'
import type { KRContactRecord } from '@/features/contacts/types'

/** The dialog's working copy: text as typed (the address is one line per printed line). */
export interface BillToDraft {
  name: string
  address: string
  email: string
  contactKind: BillTo['contactKind']
  contactId: string | null
  /** What the payer is called on the bill: Bill to or Guarantor (web patch 673; API patch 116). */
  label: BillToLabel
}

/** The working copy of a saved Bill to; blank for none. */
export function billToDraftOf(billTo: BillTo | null | undefined): BillToDraft {
  const rVal: BillToDraft = {
    name: billTo?.name ?? '',
    address: billTo?.addressLines.join('\n') ?? '',
    email: billTo?.email ?? '',
    contactKind: billTo?.contactKind ?? null,
    contactId: billTo?.contactId ?? null,
    label: billTo?.label ?? 'bill_to',
  }
  return rVal
}

/** The working copy filled in from a contact: its name, mailing address and email. */
export function billToDraftFromContact(
  contact: Pick<KRContactRecord, 'id' | 'kind' | 'displayName' | 'email' | 'addressLine1' | 'addressLine2' | 'city' | 'state' | 'postalCode'>,
): BillToDraft {
  const rVal: BillToDraft = {
    name: contact.displayName.trim(),
    address: contactAddressLines(contact).join('\n'),
    email: contact.email?.trim() ?? '',
    contactKind: contact.kind,
    contactId: contact.id,
    label: 'bill_to',
  }
  return rVal
}

/**
 * Checks the working copy.
 *
 * @param draft - The typed values.
 * @param clientName - The client's name: a bill titled to the client has no Bill to.
 * @returns The Bill to, or one sentence that says what to fix.
 */
export function billToFromDraft(draft: BillToDraft, clientName: string): { billTo: BillTo; problem: null } | { billTo: null; problem: string } {
  const name = draft.name.trim()
  const addressLines = draft.address
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  if (!name) return { billTo: null, problem: 'Enter the name the bill is titled to.' }
  if (name.toLowerCase() === clientName.trim().toLowerCase()) return { billTo: null, problem: 'That is the client. Press Bill the Client instead.' }
  if (addressLines.length > BILL_TO_MAX_ADDRESS_LINES) return { billTo: null, problem: `Use at most ${BILL_TO_MAX_ADDRESS_LINES} address lines.` }
  const parsed = BillTo.safeParse({ name, addressLines, email: draft.email.trim() || null, contactKind: draft.contactKind, contactId: draft.contactId, ...(draft.label === 'guarantor' ? { label: 'guarantor' } : {}) })
  if (!parsed.success) return { billTo: null, problem: parsed.error.issues[0]?.message ?? 'Check the Bill to.' }
  return { billTo: parsed.data, problem: null }
}

/** "Pat Payer · 100 Example Rd, Dallas, TX, 75001 · pat@example.com" for the one-line summary. */
export function billToSummary(billTo: BillTo): string {
  const rVal = [billTo.name, billTo.addressLines.join(', '), billTo.email ?? ''].filter(Boolean).join(' · ')
  return rVal
}

/**
 * The addresses a send dialog offers. With a payer who is not the client, the payer's address comes first and is the
 * only one chosen; the client's addresses stay on offer but are not chosen.
 */
export function billToSuggestions(
  recipients: readonly (EmailRecipientSuggestion & { role?: string | null })[],
  billTo: { name: string; email: string | null; label?: BillToLabel | null } | null | undefined,
): EmailRecipientSuggestion[] {
  if (!billTo) return recipients.map((item) => ({ email: item.email, label: recipientSuggestionLabel(item), primary: item.primary }))
  const payerEmail = billTo.email?.toLowerCase() ?? ''
  const others = recipients.filter((item) => item.email.toLowerCase() !== payerEmail).map((item) => ({ email: item.email, label: recipientSuggestionLabel(item), primary: false }))
  const rVal = billTo.email ? [{ email: billTo.email, label: `${billTo.name} (${billTo.label === 'guarantor' ? 'guarantor' : 'billed to'})`, primary: true }, ...others] : others
  return rVal
}

/** The payer of the chosen invoices when every one of them is billed to the same person; null for the client or a mix. */
export function sharedBillTo(invoices: readonly { billTo?: BillTo | null }[]): BillTo | null {
  const first = invoices[0]?.billTo ?? null
  const rVal = first && invoices.every((invoice) => invoice.billTo?.name === first.name) ? first : null
  return rVal
}

/**
 * The `payerName` a payment is posted with. Left out when the client paid a bill titled to the client; otherwise the
 * name is always said, so the API does not have to guess.
 */
export function payerNameToPost(receivedFrom: string, clientName: string, billTo: BillTo | null): string | undefined {
  const name = receivedFrom.trim() || billTo?.name || clientName.trim()
  const rVal = !billTo && name === clientName.trim() ? undefined : name
  return rVal
}
