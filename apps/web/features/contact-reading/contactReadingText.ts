// file: apps/web/features/contact-reading/contactReadingText.ts
/** Words for Read with AI's test (web patch 636; the fax and phone kinds, web patch 663). Pure functions. */

import type { ContactReading, ContactReadingField } from '@krhomebase/contracts'

const LABELS: Record<ContactReadingField, string> = {
  firstName: 'First',
  middleName: 'Middle',
  lastName: 'Last',
  suffix: 'Suffix',
  legalName: 'Business',
  entitySubtype: 'Kind',
  email: 'Email',
  phone: 'Phone',
  phoneKind: 'Phone is',
  phoneSecondary: 'Phone 2',
  phoneSecondaryKind: 'Phone 2 is',
  fax: 'Fax',
  website: 'Website',
  addressLine1: 'Street',
  addressLine2: 'Suite',
  city: 'City',
  state: 'State',
  postalCode: 'ZIP',
  notes: 'Notes',
}

/** A reading as label and value pairs: person or business first, then each field found. */
export function readingLines({ fields, kind }: Pick<ContactReading, 'fields' | 'kind'>): Array<[string, string]> {
  const read = kind === 'individual' ? 'A person' : kind === 'entity' ? 'A business' : 'Not sure'
  const found = (Object.keys(LABELS) as ContactReadingField[]).flatMap((name): Array<[string, string]> => (fields[name] ? [[LABELS[name], fields[name]]] : []))
  return [['Read as', read], ...found]
}

/** A failure as one line: the sentence, then the codes and the request id when known. */
export function failureLine(error: unknown): string {
  if (!(error instanceof Error)) return 'The test did not complete.'
  const { code, detail, requestId } = error as Error & { code?: string; detail?: string | null; requestId?: string | null }
  const parts = [code, detail, requestId ? `request ${requestId}` : null].filter(Boolean)
  return parts.length ? `${error.message} (${parts.join(' · ')})` : error.message
}
