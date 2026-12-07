// file: packages/contracts/src/billTo.ts
/**
 * Bill to (the requester, Dec 2, 2026, repository patch 96): who a bill is titled to and who pays it, when that is not the
 * client. The work, the time, the matter and the account stay the client's; the payer does not become a client.
 *
 * Where it is kept (JSON, migration 096):
 *   `matter.bill_to_json`   the matter's usual payer; a new invoice on the matter starts with it
 *   `invoice.bill_to_json`  the payer on one bill, as it was when the bill was saved
 *
 * The name, address and email are a copy, as on a printed bill. `contactId` only says which contact they were filled in
 * from; a later change to that contact does not change a bill.
 */

import { z } from 'zod'

/** What the payer box is called on a bill (API patch 116): `bill_to` prints "Bill to", `guarantor` prints "Guarantor". */
export const BILL_TO_LABELS = ['bill_to', 'guarantor'] as const
export const BillToLabel = z.enum(BILL_TO_LABELS)
export type BillToLabel = z.infer<typeof BillToLabel>

/** The heading a bill prints over its payer: "Guarantor" when chosen, else "Bill to". */
export function billToHeading(billTo: { label?: BillToLabel | null } | null | undefined): string {
  return billTo?.label === 'guarantor' ? 'Guarantor' : 'Bill to'
}

/** The most address lines a Bill to keeps (street, unit, city line, country and so on). */
export const BILL_TO_MAX_ADDRESS_LINES = 6

export const BillTo = z
  .object({
    name: z.string().trim().min(1, 'Enter the name the bill is titled to.').max(200).describe('The name printed after "Bill to" (a person, a trust, an estate or a company).'),
    addressLines: z
      .array(z.string().trim().min(1).max(160))
      .max(BILL_TO_MAX_ADDRESS_LINES)
      .describe('The mailing address, one printed line each; empty when none.'),
    email: z.string().trim().max(254).email('Enter a full email address.').nullable().describe("The payer's email, used first when the bill or its receipt is emailed; null when none."),
    contactKind: z.enum(['individual', 'entity']).nullable().describe('The kind of contact this was filled in from; null when it was typed.'),
    contactId: z.string().trim().min(1).max(120).nullable().describe('That contact (`individual.id` or `entity.id`); null when it was typed. Information only.'),
    label: BillToLabel.optional().describe('What the payer is called on the bill: "Bill to" (left out) or "Guarantor" (the requester, Dec 7, 2026: "it would be nice for the user to have the choice"). API patch 116.'),
  })
  .strict()
export type BillTo = z.infer<typeof BillTo>

/** Reads a saved `bill_to_json` value; null for none or for a value that does not fit. */
export function parseBillTo(json: string | null | undefined): BillTo | null {
  let rVal: BillTo | null = null
  if (json) {
    try {
      const parsed = BillTo.safeParse(JSON.parse(json))
      rVal = parsed.success ? parsed.data : null
    } catch {
      rVal = null
    }
  }
  return rVal
}

/** The text saved in a `bill_to_json` column; null for none. The keys are always in the same order. */
export function billToJson(billTo: BillTo | null | undefined): string | null {
  let rVal: string | null = null
  if (billTo) {
    rVal = JSON.stringify({
      name: billTo.name,
      addressLines: billTo.addressLines,
      email: billTo.email,
      contactKind: billTo.contactKind,
      contactId: billTo.contactId,
      // Written only when chosen, so a Bill to saved before API patch 116 reads back as the same text.
      ...(billTo.label === 'guarantor' ? { label: 'guarantor' } : {}),
    })
  }
  return rVal
}

/** Whether two Bill to values say the same thing (both none counts as the same). */
export function sameBillTo(a: BillTo | null | undefined, b: BillTo | null | undefined): boolean {
  return billToJson(a) === billToJson(b)
}
