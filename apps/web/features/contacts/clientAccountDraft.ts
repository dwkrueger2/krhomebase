// file: apps/web/features/contacts/clientAccountDraft.ts
/**
 * The rules behind the Account people dialog (web patch 673; API patch 116, repository patch 137): a client
 * account's people as rows the dialog changes, the body it saves, and the sentences that say why it cannot save yet.
 *
 * An account belongs to a person, a business (a trust or an estate too) or to several people (a joint account). Its
 * own contact is never a row here, except in a joint account, where every person is a row and one is Primary. A
 * person's account becomes a joint account with `makeJoint`: the person is put in the list as Primary, receiving
 * bills and signing, and the others are added beside them.
 *
 * Pure: no React, no browser. The member-list sentences are the contracts' (`clientMembersProblems`), shared with the
 * API, so the dialog and the API refuse the same lists.
 */

import { CLIENT_MEMBER_ROLES, clientMembersProblems, type ClientAccountBody, type ClientAccountData, type ClientMemberInput, type ClientMemberRole } from '@krhomebase/contracts'
import type { KRContactRecord } from './types'

/** One person or business on the account, as the dialog shows it. */
export interface AccountMemberDraft {
  kind: 'individual' | 'entity'
  contactId: string
  name: string
  /** Their ICID or ECID. */
  code: string | null
  /** A person who has died never receives bills. */
  dateOfDeath: string | null
  role: ClientMemberRole
  isPrimary: boolean
  receivesBills: boolean
  signsEngagement: boolean
}

/** The whole dialog's draft. */
export interface AccountDraft {
  displayName: string
  /** A person's account is being made a joint account. */
  makeJoint: boolean
  members: AccountMemberDraft[]
}

/** What kind of list the draft is: a joint account once `makeJoint` is chosen. */
export function draftAccountType(account: Pick<ClientAccountData, 'clientType'>, draft: Pick<AccountDraft, 'makeJoint'>): 'individual' | 'entity' | 'group' {
  return draft.makeJoint ? 'group' : account.clientType
}

/** The draft of an account as read. A role the list does not know reads as Other. */
export function accountDraftOf(account: ClientAccountData): AccountDraft {
  const rVal: AccountDraft = {
    displayName: account.displayName,
    makeJoint: false,
    members: account.members.map((member) => ({
      kind: member.kind,
      contactId: member.contactId,
      name: member.name,
      code: member.code,
      dateOfDeath: member.dateOfDeath,
      role: knownRole(member.role),
      isPrimary: member.isPrimary,
      receivesBills: member.receivesBills,
      signsEngagement: member.signsEngagement,
    })),
  }
  return rVal
}

function knownRole(role: string): ClientMemberRole {
  return (CLIENT_MEMBER_ROLES as readonly string[]).includes(role) ? (role as ClientMemberRole) : 'other'
}

/** The role a new row starts with: a joint account's co-client; on a business, trust or estate the person to reach. */
export function defaultRole(accountType: 'individual' | 'entity' | 'group'): ClientMemberRole {
  return accountType === 'group' ? 'co_client' : 'authorized_contact'
}

/** Adds a contact as a row (nothing when it is already listed or is the account's own contact outside a joint account). */
export function withMember(draft: AccountDraft, contact: Pick<KRContactRecord, 'id' | 'kind' | 'displayName' | 'icid' | 'ecid' | 'dateOfDeath'>, accountType: 'individual' | 'entity' | 'group'): AccountDraft {
  if (draft.members.some((member) => member.contactId === contact.id)) return draft
  const member: AccountMemberDraft = {
    kind: contact.kind === 'entity' ? 'entity' : 'individual',
    contactId: contact.id,
    name: contact.displayName,
    code: (contact.kind === 'entity' ? contact.ecid : contact.icid) ?? null,
    dateOfDeath: contact.dateOfDeath ?? null,
    role: defaultRole(accountType),
    isPrimary: accountType === 'group' && !draft.members.some((row) => row.isPrimary),
    receivesBills: false,
    signsEngagement: false,
  }
  return { ...draft, members: [...draft.members, member] }
}

/**
 * Starts making a person's account a joint account: the person becomes the Primary row (receiving bills and signing)
 * and the name is suggested from the people listed. Nothing for an account that is not a person's.
 */
export function startJoint(account: ClientAccountData, draft: AccountDraft, owner: { code: string | null; dateOfDeath: string | null } = { code: null, dateOfDeath: null }): AccountDraft {
  if (account.clientType !== 'individual' || !account.ownerId || draft.makeJoint) return draft
  const ownerRow: AccountMemberDraft = {
    kind: 'individual',
    contactId: account.ownerId,
    name: account.ownerName ?? account.displayName,
    code: owner.code,
    dateOfDeath: owner.dateOfDeath,
    role: 'primary',
    isPrimary: true,
    receivesBills: true,
    signsEngagement: true,
  }
  const others = draft.members.filter((member) => member.contactId !== account.ownerId).map((member) => ({ ...member, isPrimary: false }))
  const members = [ownerRow, ...others]
  return { displayName: jointName(members) || draft.displayName, makeJoint: true, members }
}

/** A joint account's suggested name: "Brian Yeang and Jennifer Yeang", or "A, B and C". */
export function jointName(members: readonly Pick<AccountMemberDraft, 'name'>[]): string {
  const names = members.map((member) => member.name.trim()).filter(Boolean)
  if (names.length <= 2) return names.join(' and ')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** Marks one row Primary and every other row not (a joint account has exactly one). */
export function withPrimary(draft: AccountDraft, contactId: string): AccountDraft {
  return { ...draft, members: draft.members.map((member) => ({ ...member, isPrimary: member.contactId === contactId })) }
}

/** The member list the API takes. */
export function memberInputs(members: readonly AccountMemberDraft[]): ClientMemberInput[] {
  return members.map((member) => ({
    ...(member.kind === 'entity' ? { entityId: member.contactId } : { individualId: member.contactId }),
    role: member.role,
    isPrimary: member.isPrimary,
    receivesBills: member.receivesBills,
    signsEngagement: member.signsEngagement,
  }))
}

/** Why the draft cannot be saved, as sentences; empty when it can. */
export function accountDraftProblems(account: ClientAccountData, draft: AccountDraft): string[] {
  const accountType = draftAccountType(account, draft)
  const problems = clientMembersProblems(memberInputs(draft.members), accountType, accountType === 'group' ? null : account.ownerId)
  for (const member of draft.members) {
    if (member.dateOfDeath && member.receivesBills) problems.push(`${member.name} has died and cannot receive bills.`)
  }
  if (!draft.displayName.trim()) problems.push('Give the account a name.')
  return problems
}

/** The save body: the name only when changed, `makeJoint` only when chosen. */
export function accountBody(account: ClientAccountData, draft: AccountDraft): ClientAccountBody {
  const name = draft.displayName.trim()
  return {
    ...(name !== account.displayName ? { displayName: name } : {}),
    ...(draft.makeJoint ? { makeJoint: true } : {}),
    members: memberInputs(draft.members),
    expectedUpdatedAt: account.updatedAt,
  }
}

/** Whether the draft differs from the account as read (the Unsaved Changes Standard: different, not touched). */
export function accountDraftChanged(account: ClientAccountData, draft: AccountDraft): boolean {
  return JSON.stringify(accountDraftOf(account)) !== JSON.stringify(draft)
}

/**
 * A client account that is not saved yet (web patch 676): the contact editor's **People** for a contact being made a
 * client, before the account exists. The dialog shows it as a real account would be shown; its people are kept by the
 * editor and saved once the account is made (`pendingMembersBody`). `members` are the rows kept from an earlier opening;
 * `ownerId` is the contact's id when it is already saved (an existing contact being made a client), so it cannot be added.
 */
export function pendingAccount(clientType: 'individual' | 'entity', ownerName: string, members: readonly AccountMemberDraft[] = [], ownerId: string | null = null): ClientAccountData {
  return {
    id: '',
    clientNumber: '',
    clientType,
    typeLabel: clientType === 'entity' ? 'Business, trust or estate' : 'Person',
    displayName: ownerName.trim() || 'New client',
    status: 'pending',
    ownerKind: clientType,
    ownerId,
    ownerName: ownerName.trim() || null,
    members: members.map((member) => ({
      id: '',
      kind: member.kind,
      contactId: member.contactId,
      name: member.name,
      code: member.code,
      email: null,
      dateOfDeath: member.dateOfDeath,
      role: member.role,
      roleLabel: member.role,
      isPrimary: member.isPrimary,
      receivesBills: member.receivesBills,
      signsEngagement: member.signsEngagement,
      startDate: null,
    })),
    updatedAt: null,
  }
}

/**
 * The save that gives a newly made account the people chosen before it existed (web patch 676): the whole list, with
 * the account's `updatedAt` as read just after it was made. Null when nobody was chosen.
 */
export function pendingMembersBody(account: Pick<ClientAccountData, 'updatedAt'>, members: readonly AccountMemberDraft[]): ClientAccountBody | null {
  if (!members.length) return null
  return { members: memberInputs(members), expectedUpdatedAt: account.updatedAt }
}
