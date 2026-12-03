// file: apps/web/features/communications/workstreamEntryContext.ts
/**
 * Entry Context (the requester, Nov 30, 2026; web patch 601): what the WorkStream entry being written is about, as
 * rows a person can copy or insert into the note. The panel beside the composer (`CommunicationAttributionPanel`,
 * `data-kr-id="communication-attribution-panel"`) draws them.
 *
 * **Where the context comes from** (no database read; the browser's contact list only):
 *  - the client chosen in the composer (and its matter);
 *  - the chips already in the note (`data-ws-tag`, `workstreamTags.ts`): a client chip (`@@`), a matter chip (`##`,
 *    its client), and a contact chip (`!!` non-client or `$$` business). A lead chip (`!!` on a lead) is not listed:
 *    the lead's details are not in the contact list.
 *
 * **What a client shows:** the client (its number links to it), the matters chosen or tagged, the client's own
 * contacts (both people of a joint client, or the business), and each one's related contacts and businesses (a
 * business's point of contact and registered agent too), with phone, email and address.
 *
 * **Insert** (`WorkstreamInsertion`, put in by `insertIntoWorkstreamEditor`): a name goes in as a chip (the client,
 * matter or contact it names), a phone number formatted `(555) 010-0000`, an email as a `mailto:` link in lower case,
 * an address on one line. **Copy** puts the row's text on the clipboard.
 *
 * **Where a chip is** (`entryContextPlace`, web patch 638): the person whose line a contact's or client's chip opens.
 *
 * Pure functions only; the panel is the client half.
 */

import { websiteAddress, websiteLabel } from '@krhomebase/contracts'
import type { KRCodeTarget } from '@/components/ui/codeLinks'
import { contactAddressLines } from '@/features/contacts/contactCopyText'
import { normalizePhoneNumber } from '@/features/contacts/contactValidators'
import type { KRContactRecord, KRRelatedMatter } from '@/features/contacts/types'
import type { WorkstreamTagCandidate } from './workstreamTags'

/** What Insert puts into the note at the caret: plain text, a link, or a chip. */
export type WorkstreamInsertion =
  | { kind: 'text'; text: string }
  | { kind: 'link'; text: string; href: string }
  | { kind: 'chip'; candidate: WorkstreamTagCandidate }

/** One copyable line of a person: the name, a phone, the email, the website or the address. */
export interface EntryContextField {
  kind: 'name' | 'phone' | 'email' | 'website' | 'address'
  /** "Phone", "Phone 2", "Email", "Website", "Address" (the name has none drawn). */
  label: string
  /** What is shown and copied. */
  text: string
  insert: WorkstreamInsertion
}

/** A person or business in the panel. */
export interface EntryContextPerson {
  key: string
  name: EntryContextField
  /** Grey words after the name: "Client", "Spouse", "Point of contact", "Business". */
  meta: string
  fields: EntryContextField[]
}

/** A matter of a client in the panel. */
export interface EntryContextMatter {
  key: string
  number: string
  title: string
  code: KRCodeTarget
  insert: WorkstreamInsertion
}

/** One client (or one tagged contact who is not a client) and the people around it. */
export interface EntryContextGroup {
  key: string
  /** "Client 090 · Best In Class", or the contact's name. */
  heading: string
  /** The client's code link (none for a contact group). */
  code: KRCodeTarget | null
  codeLabel: string | null
  /** The client's own chip (none for a contact group). */
  insert: WorkstreamInsertion | null
  matters: EntryContextMatter[]
  people: EntryContextPerson[]
}

/** A chip found in the note. */
export interface WorkstreamNoteChip {
  kind: string
  code: string
  clientId: string | null
}

/** At most this many groups and people per group, so the panel stays short. */
const MAX_GROUPS = 4
const MAX_PEOPLE = 10

/**
 * The key of the person a pressed chip stands for: the contact, or the client's first person. Null when they are not
 * listed (a lead, a matter, a contact left out), so the caller opens the record instead.
 */
export function entryContextPlace(groups: readonly EntryContextGroup[], target: KRCodeTarget): string | null {
  const people = groups.flatMap((group) => group.people)
  if (target.kind === 'contact') {
    const isThem = (person: EntryContextPerson) => person.key === target.code || (person.name.insert.kind === 'chip' && person.name.insert.candidate.target.code === target.code)
    return people.find(isThem)?.key ?? null
  }
  if (target.kind !== 'client') return null
  return groups.find((group) => group.key === `client:${target.code}` || group.code?.code === target.code)?.people[0]?.key ?? null
}

/** The chips in a note's HTML, in order (see `workstreamTagChipAttributes` for their shape). */
export function workstreamNoteChips(html: string | null | undefined): WorkstreamNoteChip[] {
  if (!html || !html.includes('data-ws-tag')) return []
  const chips: WorkstreamNoteChip[] = []
  for (const match of html.matchAll(/<span\b[^>]*\bdata-ws-tag="[^"]*"[^>]*>/g)) {
    const tag = match[0]
    const read = (name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1] ?? null
    const kind = read('data-ws-tag')
    const code = read('data-ws-code')
    if (kind && code) chips.push({ kind, code, clientId: read('data-ws-client') })
  }
  return chips
}

/** The note's chips as one string: the composer keeps a new HTML for the panel only when this changes (not every key). */
export function workstreamNoteChipKey(html: string | null | undefined): string {
  return workstreamNoteChips(html).map((chip) => `${chip.kind}:${chip.code}:${chip.clientId ?? ''}`).join('|')
}

/** A phone as `(555) 010-0000` when it has 10 digits (or 11 with a leading 1); otherwise as typed. */
export function entryContextPhone(value: string): string {
  const normalized = normalizePhoneNumber(value)
  return normalized.ok ? normalized.value : value.trim()
}

/** The client's name: the account's own ("Ann & Bob Example"), else the contact's. */
function clientName(contact: KRContactRecord): string {
  return contact.clientDisplayName?.trim() || contact.displayName
}

/** The chip for a client account. */
function clientChip(client: KRContactRecord): WorkstreamInsertion {
  return {
    kind: 'chip',
    candidate: {
      kind: 'client',
      key: `client:${client.clientId}`,
      label: [client.clientNumber, clientName(client)].filter(Boolean).join(' '),
      meta: 'Client',
      target: { kind: 'client', code: client.clientNumber ?? client.clientId ?? client.id },
      contact: client,
    },
  }
}

/** The chip for a person or a business (it opens the contact). */
function contactChip(contact: Pick<KRContactRecord, 'id' | 'kind' | 'displayName' | 'icid' | 'ecid'>): WorkstreamInsertion {
  const entity = contact.kind === 'entity'
  return {
    kind: 'chip',
    candidate: {
      kind: entity ? 'entity' : 'person',
      key: `${entity ? 'entity' : 'person'}:${contact.id}`,
      label: contact.displayName,
      meta: entity ? 'Business' : 'Contact',
      target: { kind: 'contact', code: (entity ? contact.ecid : contact.icid) ?? contact.id },
    },
  }
}

/** A person's rows: the name (a chip), each phone, the email and the address, where present. */
function personOf(contact: KRContactRecord, meta: string): EntryContextPerson {
  const fields: EntryContextField[] = []
  const phones: Array<[string, string | null | undefined]> = [['Phone', contact.phone], ['Phone 2', contact.phoneSecondary]]
  for (const [label, value] of phones) {
    if (!value?.trim()) continue
    const text = entryContextPhone(value)
    fields.push({ kind: 'phone', label, text, insert: { kind: 'text', text } })
  }
  const email = contact.email?.trim().toLowerCase()
  if (email) fields.push({ kind: 'email', label: 'Email', text: email, insert: { kind: 'link', text: email, href: `mailto:${email}` } })
  // A saved website is always http or https (contracts `website.ts`); it is checked again before it becomes a link.
  const website = websiteAddress(contact.website)
  if (website) fields.push({ kind: 'website', label: 'Website', text: websiteLabel(website), insert: { kind: 'link', text: websiteLabel(website), href: website } })
  const address = contactAddressLines(contact).join(', ')
  if (address) fields.push({ kind: 'address', label: 'Address', text: address, insert: { kind: 'text', text: address } })
  return {
    key: contact.id,
    name: { kind: 'name', label: 'Name', text: contact.displayName, insert: contactChip(contact) },
    meta,
    fields,
  }
}

/** A related person the contact list does not hold: the name alone. */
function nameOnly(id: string, displayName: string, code: string | null | undefined, kind: KRContactRecord['kind'], meta: string): EntryContextPerson {
  return {
    key: id,
    name: { kind: 'name', label: 'Name', text: displayName, insert: contactChip({ id, kind, displayName, icid: kind === 'individual' ? code : null, ecid: kind === 'entity' ? code : null }) },
    meta,
    fields: [],
  }
}

/**
 * The people around one or more contacts: each contact itself, then its related contacts and businesses, and a
 * business's point of contact and registered agent. Anyone already listed (`seen`) is left out.
 */
function peopleAround(members: readonly KRContactRecord[], memberMeta: (contact: KRContactRecord) => string, byId: ReadonlyMap<string, KRContactRecord>, seen: Set<string>): EntryContextPerson[] {
  const people: EntryContextPerson[] = []
  const add = (person: EntryContextPerson | null) => {
    if (!person || seen.has(person.key) || people.length >= MAX_PEOPLE) return
    seen.add(person.key)
    people.push(person)
  }
  const related = (id: string, displayName: string, code: string | null | undefined, kind: KRContactRecord['kind'], meta: string) => {
    const record = byId.get(id)
    add(record ? personOf(record, meta) : nameOnly(id, displayName, code, kind, meta))
  }
  for (const member of members) add(personOf(member, memberMeta(member)))
  for (const member of members) {
    if (member.pointOfContact) related(member.pointOfContact.id, member.pointOfContact.displayName, member.pointOfContact.icid, 'individual', 'Point of contact')
    if (member.registeredAgent) related(member.registeredAgent.id, member.registeredAgent.displayName, member.registeredAgent.icid, 'individual', 'Registered agent')
    for (const contact of member.relatedContacts ?? []) related(contact.id, contact.displayName, contact.icid, byId.get(contact.id)?.kind ?? 'individual', contact.relationship?.trim() || 'Related')
    for (const entity of member.relatedEntities ?? []) related(entity.id, entity.displayName, entity.ecid, 'entity', entity.role || 'Business')
  }
  return people
}

/**
 * The Entry Context groups for a WorkStream entry (see the file comment).
 *
 * @param input.contacts - The browser's contact list (the data store).
 * @param input.clientId - The client chosen in the composer, or null.
 * @param input.matterId - The matter chosen in the composer, or null.
 * @param input.html - The note's HTML (its chips add clients, matters and contacts).
 */
export function workstreamEntryContext(input: { contacts: readonly KRContactRecord[]; clientId?: string | null; matterId?: string | null; html?: string | null }): EntryContextGroup[] {
  const { contacts } = input
  const byId = new Map(contacts.map((contact) => [contact.id, contact]))
  const chips = workstreamNoteChips(input.html)

  // The clients in order (the chosen one first), and the matters wanted for each.
  const clientIds: string[] = []
  const mattersWanted = new Map<string, Set<string>>()
  const wantClient = (clientId: string | null | undefined, matterId?: string | null) => {
    if (!clientId) return
    if (!clientIds.includes(clientId)) clientIds.push(clientId)
    if (matterId) mattersWanted.set(clientId, new Set([...(mattersWanted.get(clientId) ?? []), matterId]))
  }
  const clientByCode = (code: string) => contacts.find((contact) => contact.isClient && contact.clientId && (contact.clientId === code || contact.clientNumber === code))
  const matterOwner = (matterId: string) => contacts.find((contact) => contact.isClient && contact.clientId && contact.relatedMatters?.some((matter) => matter.id === matterId))
  wantClient(input.clientId, input.matterId)
  const taggedContacts: KRContactRecord[] = []
  for (const chip of chips) {
    if (chip.kind === 'client') wantClient(clientByCode(chip.code)?.clientId)
    else if (chip.kind === 'matter') wantClient(chip.clientId || matterOwner(chip.code)?.clientId, chip.code)
    else if (chip.kind === 'contact') {
      const found = contacts.find((contact) => contact.id === chip.code || contact.icid === chip.code || contact.ecid === chip.code)
      if (!found) continue
      if (found.isClient && found.clientId) wantClient(found.clientId)
      else if (!taggedContacts.includes(found)) taggedContacts.push(found)
    }
  }

  const seen = new Set<string>()
  const groups: EntryContextGroup[] = []
  for (const clientId of clientIds.slice(0, MAX_GROUPS)) {
    const members = contacts.filter((contact) => contact.isClient && contact.clientId === clientId)
    const first = members[0]
    if (!first) continue
    const known = new Map<string, KRRelatedMatter>()
    for (const member of members) for (const matter of member.relatedMatters ?? []) known.set(matter.id, matter)
    const matters = [...(mattersWanted.get(clientId) ?? [])].flatMap((matterId): EntryContextMatter[] => {
      const matter = known.get(matterId)
      if (!matter) return []
      return [{
        key: matter.id,
        number: matter.matterNumber,
        title: matter.title,
        code: { kind: 'matter', code: matter.id, clientId },
        insert: { kind: 'chip', candidate: { kind: 'matter', key: `matter:${matter.id}`, label: matter.matterNumber, meta: matter.title, target: { kind: 'matter', code: matter.id, clientId }, matter: { id: matter.id, number: matter.matterNumber, label: matter.title, clientId }, contact: first } },
      }]
    })
    groups.push({
      key: `client:${clientId}`,
      heading: clientName(first),
      code: { kind: 'client', code: first.clientNumber ?? clientId },
      codeLabel: first.clientNumber ? `Client ${first.clientNumber}` : 'Client',
      insert: clientChip(first),
      matters,
      people: peopleAround(members, (member) => (member.kind === 'entity' ? 'Client business' : 'Client'), byId, seen),
    })
  }
  for (const contact of taggedContacts) {
    if (groups.length >= MAX_GROUPS || seen.has(contact.id)) continue
    groups.push({
      key: `contact:${contact.id}`,
      heading: contact.displayName,
      code: null,
      codeLabel: null,
      insert: null,
      matters: [],
      people: peopleAround([contact], (member) => (member.kind === 'entity' ? 'Business' : member.typeLabel || 'Contact'), byId, seen),
    })
  }
  return groups
}
