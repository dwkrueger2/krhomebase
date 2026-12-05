// file: apps/api/src/features/billing/office.ts
/**
 * Office state (repository patch 118, API patch 103, migration 118; the requester, Dec 4, 2026): clients and invoices
 * are attributed to a firm office (Texas or Kansas), and an invoice defaults to its client's.
 *
 * The office a document carries, first that applies:
 *  1. the invoice's own choice ("Preferred Invoice State" in the invoice editor; `invoice.office_location_id`);
 *  2. the client's chosen office (`client.office_location_id`, set on the Billing Overview);
 *  3. the office in the state of the client's billing (or main) address;
 *  4. null, which `buildLetterhead` reads as the primary office.
 * A chosen id that is no longer an office of the firm profile is passed over, so a removed office never blanks a
 * letterhead. Pure: the caller reads the firm profile and the address state.
 */

import type { FirmProfile } from '@krhomebase/contracts'

/** True when `officeId` is an office of the firm profile. */
export function isFirmOffice(profile: FirmProfile, officeId: string | null | undefined): officeId is string {
  return Boolean(officeId && profile.locations.some((location) => location.id === officeId))
}

/** The office in a state (the primary one when the firm has two there), or null. */
export function officeInState(profile: FirmProfile, state: string | null | undefined): string | null {
  const wanted = state?.trim().toUpperCase()
  if (!wanted) return null
  const inState = profile.locations.filter((location) => location.state.trim().toUpperCase() === wanted)
  return (inState.find((location) => location.isPrimary) ?? inState[0])?.id ?? null
}

/** The office a client's documents carry (steps 2 to 4 above). */
export function clientOffice(profile: FirmProfile, chosen: string | null | undefined, addressState: string | null | undefined): string | null {
  return isFirmOffice(profile, chosen) ? chosen : officeInState(profile, addressState)
}

/** The office an invoice carries (steps 1 to 4 above), given its client's. */
export function invoiceOffice(profile: FirmProfile, chosen: string | null | undefined, clientDefault: string | null): string | null {
  return isFirmOffice(profile, chosen) ? chosen : clientDefault
}
