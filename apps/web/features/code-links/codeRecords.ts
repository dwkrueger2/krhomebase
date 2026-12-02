// file: apps/web/features/code-links/codeRecords.ts
/**
 * The record panel's records (web patch 625): which IDs are open, one over another (Back drops the top one), and finding a
 * contact by a code in the browser's contact list. Pure.
 */

import type { RecordPanelSlot, KRCodeTarget } from '@/components/ui/codeLinks'
import type { KRContactRecord } from '@/features/contacts/types'

/** One open ID. `key` stays the same while its kind is being worked out (`any`). */
export interface RecordPanelEntry {
  key: number
  target: KRCodeTarget
}

/** The most IDs kept for Back; past it the oldest is dropped. */
export const RECORD_PANEL_DEPTH = 12

/** Two targets name the same record. */
export function sameTarget(left: KRCodeTarget, right: KRCodeTarget): boolean {
  return left.kind === right.kind && left.code.toUpperCase() === right.code.toUpperCase()
}

/** Opens an ID over the others; the one already on top stays as it is. */
export function pushEntry(entries: readonly RecordPanelEntry[], entry: RecordPanelEntry): RecordPanelEntry[] {
  const top = entries.at(-1)
  if (top && sameTarget(top.target, entry.target)) return [...entries]
  return [...entries, entry].slice(-RECORD_PANEL_DEPTH)
}

/**
 * Where a followed ID goes (web patch 626): the place of the screen it was followed in; else a place in the main window
 * (Tasks is open there); else over the page.
 */
export function slotFor(slots: readonly RecordPanelSlot[], from: Element | null | undefined, mainDocument: Document): RecordPanelSlot | null {
  return slots.find((entry) => from && entry.owner.contains(from)) ?? slots.find((entry) => entry.owner.ownerDocument === mainDocument) ?? null
}

/** The contact a client account id or client number names (its own contact first). */
export function contactForClientCode(contacts: readonly KRContactRecord[], code: string): KRContactRecord | null {
  const wanted = code.trim().toUpperCase()
  const matches = contacts.filter((contact) => (contact.clientId ?? '').toUpperCase() === wanted || (contact.isClient && (contact.clientNumber ?? '').toUpperCase() === wanted))
  return matches.find((contact) => contact.isClient) ?? matches[0] ?? null
}

/** The contact an ICID (individual), an ECID (entity) or a contact id names, in any case. */
export function contactForContactCode(contacts: readonly KRContactRecord[], code: string): KRContactRecord | null {
  const wanted = code.trim().toUpperCase()
  return contacts.find((contact) => contact.id.toUpperCase() === wanted || (contact.icid ?? '').toUpperCase() === wanted || (contact.ecid ?? '').toUpperCase() === wanted) ?? null
}

/** The contact whose page shows this client, matter or contact. */
export function contactForTarget(contacts: readonly KRContactRecord[], target: KRCodeTarget): KRContactRecord | null {
  if (target.kind === 'contact') return contactForContactCode(contacts, target.code)
  if (target.kind === 'client') return contactForClientCode(contacts, target.code)
  const owner = target.clientId ? contactForClientCode(contacts, target.clientId) : null
  return owner ?? contacts.find((contact) => contact.isClient && contact.relatedMatters?.some((matter) => matter.id === target.code)) ?? null
}

/** "Davis McClellan" out of the staff list's "DM1 - Davis McClellan". */
export function staffName(label: string): string {
  return label.includes(' - ') ? label.slice(label.indexOf(' - ') + 3) : label
}
