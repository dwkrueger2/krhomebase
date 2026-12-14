// file: apps/web/features/communications/writerPhotos.ts
/**
 * The WorkStream writers' photos and details (FB-0019, Davis McClellan's request; web patch 586; details since web patch
 * 631): a user's picture is their linked contact's photo, found in the browser's contact list by `linkedUserId`, so no
 * WorkStream call changes and nothing is read for a hover card.
 */

import { contactPhotoPath } from '@krhomebase/contracts'
import type { ThumbSource } from '@/components/ui/photoThumbs.client'
import { contactAddressLines } from '@/features/contacts/contactCopyText'
import { normalizePhoneNumber } from '@/features/contacts/contactValidators'
import type { KRContactRecord } from '@/features/contacts/types'

/** A writer: where the photo is read and its circle (null without one), and the words of the hover card and the person card. */
export interface WriterPhoto {
  photo: ThumbSource | null
  email: string | null
  phone: string | null
  /** The street address, a line each; empty when it is not known. */
  addressLines: string[]
  staffCode: string | null
}

/** Staff codes by user id, from the staff choices ("SAM1 - Sam Staff": the code is before the dash). */
export function staffCodesOf(staff: ReadonlyArray<{ id: string; label: string }>): Map<string, string> {
  return new Map(staff.flatMap((option) => (option.label.includes(' - ') ? [[option.id, option.label.split(' - ')[0]!] as const] : [])))
}

/**
 * Each user id with a linked contact.
 *
 * @param contacts - The browser's contact list.
 * @param staffCodes - Staff codes by user id, where they are known.
 */
export function writerPhotosOf(contacts: readonly KRContactRecord[], staffCodes: ReadonlyMap<string, string> = new Map()): Map<string, WriterPhoto> {
  const rVal = new Map<string, WriterPhoto>()
  for (const contact of contacts) {
    if (!contact.linkedUserId) continue
    rVal.set(contact.linkedUserId, {
      photo: contact.photo ? { src: contactPhotoPath(contact.id, contact.photo.assetId), crop: contact.photo } : null,
      email: contact.email,
      phone: contact.phone ? normalizePhoneNumber(contact.phone).value || contact.phone : null,
      addressLines: contactAddressLines(contact),
      staffCode: staffCodes.get(contact.linkedUserId) ?? null,
    })
  }
  return rVal
}
