// file: apps/api/src/features/client-accounts/rules.ts
/**
 * The people of a client account (the joint-account plan, approved by the requester Dec 7, 2026; API patch 116).
 * Shapes, roles and the shared list check are in contracts `clientAccounts.ts`.
 *
 * Rules:
 *  - Reading writes nothing.
 *  - A save sends the whole list of open members. A member already open is changed in place (role and flags); a new
 *    one gets a new row; one left out is ended with today's date (the row stays, so the history shows who was on the
 *    account). One batch with one `audit_log` row (resource `clients`), which names the people, never their emails.
 *  - A joint account has exactly one Primary; a person's or an entity's account at most one, and never lists its own
 *    contact (it is the account).
 *  - `makeJoint` turns a person's account into a joint account: the person must be in the list. The number, the
 *    matters, the invoices and the payments stay on the same account id, so nothing in billing moves.
 *  - Every person named must exist; a person with a date of death may stay on an account (the decedent of an estate
 *    is not a member, but an earlier member may die) but never receives bills (422 CLIENT_MEMBER_DECEASED).
 *  - `expectedUpdatedAt` refuses a save made over someone else's (409 CLIENT_ACCOUNT_CONFLICT).
 *  - A new joint account is the account, its General Matter (`<number>.0`, as every new client gets) and its
 *    members in one batch; the number is the one asked for (it must be free) or the next.
 */

import {
  CLIENT_ACCOUNT_TYPE_LABELS,
  clientMemberRoleLabel,
  clientMembersProblems,
  type ClientAccountBody,
  type ClientAccountData,
  type ClientMemberInput,
  type JointAccountCreateBody,
} from '@krhomebase/contracts'
import type { ContactEditQueries } from '../contact-edits/queries.ts'
import { nextClientNumber, normalizeClientNumber, type Actor } from '../contact-edits/rules.ts'
import type { AccountRow, ClientAccountQueries, MemberRow } from './queries.ts'

/** A refused save, with its stable code. */
export class ClientAccountError extends Error {
  constructor(
    readonly code: string,
    readonly status: 404 | 409 | 422,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message)
  }
}

/** The account and its open members in the API's shape. */
export function serializeAccount(row: AccountRow, members: MemberRow[]): ClientAccountData {
  return {
    id: row.id,
    clientNumber: row.client_number,
    clientType: row.client_type,
    typeLabel: CLIENT_ACCOUNT_TYPE_LABELS[row.client_type] ?? row.client_type,
    displayName: row.display_name,
    status: row.status,
    ownerKind: row.individual_id ? 'individual' : row.entity_id ? 'entity' : null,
    ownerId: row.individual_id ?? row.entity_id ?? null,
    ownerName: row.owner_name?.trim() || null,
    members: members.map((member) => ({
      id: member.id,
      kind: member.individual_id ? ('individual' as const) : ('entity' as const),
      contactId: member.individual_id ?? member.entity_id ?? '',
      name: member.name?.trim() || 'Unnamed contact',
      code: member.code ?? null,
      email: member.email ?? null,
      dateOfDeath: member.date_of_death ?? null,
      role: member.member_role,
      roleLabel: clientMemberRoleLabel(member.member_role),
      isPrimary: Number(member.is_primary) === 1,
      receivesBills: Number(member.receives_bills) === 1,
      signsEngagement: Number(member.signs_engagement) === 1,
      startDate: member.start_date ?? null,
    })),
    updatedAt: row.updated_at ?? null,
  }
}

/** The account with its people; 404 when there is no such account. */
export async function readAccount(q: ClientAccountQueries, clientId: string): Promise<ClientAccountData> {
  const row = await q.account(clientId)
  if (!row) throw new ClientAccountError('CLIENT_ACCOUNT_NOT_FOUND', 404, 'No such client account.')
  return serializeAccount(row, await q.members(clientId))
}

const flag = (value: boolean): 0 | 1 => (value ? 1 : 0)
const contactIdOf = (member: Pick<ClientMemberInput, 'individualId' | 'entityId'>) => member.individualId ?? member.entityId ?? ''

/** Checks the list (shared rule), that every person exists, and that nobody who has died receives bills. */
async function checkMembers(q: ClientAccountQueries, members: readonly ClientMemberInput[], accountType: 'individual' | 'entity' | 'group', ownerId: string | null): Promise<void> {
  const problems = clientMembersProblems(members, accountType, ownerId)
  if (problems.length) throw new ClientAccountError('VALIDATION_CLIENT_MEMBERS', 422, problems[0]!, { problems })
  const individualIds = members.flatMap((member) => (member.individualId ? [member.individualId] : []))
  const entityIds = members.flatMap((member) => (member.entityId ? [member.entityId] : []))
  const parties = await q.parties(individualIds, entityIds)
  const missing = members.filter((member) => !parties.some((party) => party.id === contactIdOf(member)))
  if (missing.length) throw new ClientAccountError('CLIENT_MEMBER_NOT_FOUND', 422, 'A person chosen for the account no longer exists.', { contactIds: missing.map(contactIdOf) })
  const deceased = members.filter((member) => member.receivesBills && parties.some((party) => party.id === contactIdOf(member) && party.date_of_death))
  if (deceased.length) throw new ClientAccountError('CLIENT_MEMBER_DECEASED', 422, 'A person who has died cannot receive the bills.', { contactIds: deceased.map(contactIdOf) })
}

/**
 * Saves an account's people (the whole list), its name, or makes a person's account a joint account. One batch.
 *
 * @param now - The time of the save (ISO); its date is a new member's start and an ended member's end.
 */
export async function saveAccount(q: ClientAccountQueries, clientId: string, body: ClientAccountBody, actor: Actor, now: string): Promise<ClientAccountData> {
  const account = await q.account(clientId)
  if (!account) throw new ClientAccountError('CLIENT_ACCOUNT_NOT_FOUND', 404, 'No such client account.')
  if (body.expectedUpdatedAt !== undefined && body.expectedUpdatedAt !== null && body.expectedUpdatedAt !== account.updated_at) {
    throw new ClientAccountError('CLIENT_ACCOUNT_CONFLICT', 409, 'Another person changed this account. Reload it and try again.')
  }
  if (body.makeJoint && account.client_type !== 'individual') throw new ClientAccountError('CLIENT_ACCOUNT_NOT_A_PERSON', 422, "Only a person's account can become a joint account.")
  if (body.makeJoint && !body.members.some((member) => member.individualId === account.individual_id)) {
    throw new ClientAccountError('CLIENT_ACCOUNT_OWNER_MISSING', 422, 'List the account\'s own person among the people of the joint account.')
  }
  const accountType = body.makeJoint ? 'group' : account.client_type
  await checkMembers(q, body.members, accountType, accountType === 'group' ? null : (account.individual_id ?? account.entity_id))

  const today = now.slice(0, 10)
  const current = await q.members(clientId)
  const statements: D1PreparedStatement[] = []
  const displayName = body.displayName ?? account.display_name
  if (body.makeJoint) statements.push(q.makeGroup(clientId, account.individual_id!, displayName, now))
  statements.push(q.touchAccount(clientId, displayName, now))
  const added: string[] = []
  const changed: string[] = []
  for (const member of body.members) {
    const existing = current.find((row) => (row.individual_id ?? row.entity_id) === contactIdOf(member))
    const values = { role: member.role, isPrimary: flag(member.isPrimary), receivesBills: flag(member.receivesBills), signsEngagement: flag(member.signsEngagement), now }
    if (!existing) {
      statements.push(q.insertMember({ id: `cm_${crypto.randomUUID()}`, clientId, individualId: member.individualId ?? null, entityId: member.entityId ?? null, startDate: today, ...values }))
      added.push(contactIdOf(member))
    } else if (existing.member_role !== member.role || Number(existing.is_primary) !== values.isPrimary || Number(existing.receives_bills) !== values.receivesBills || Number(existing.signs_engagement) !== values.signsEngagement) {
      statements.push(q.updateMember(existing.id, values))
      changed.push(contactIdOf(member))
    }
  }
  const ended = current.filter((row) => !body.members.some((member) => contactIdOf(member) === (row.individual_id ?? row.entity_id)))
  for (const row of ended) statements.push(q.endMember(row.id, today, now))
  statements.push(
    q.audit({
      requestId: actor.requestId,
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      resource: 'clients',
      action: body.makeJoint ? 'MAKE_JOINT' : 'MEMBERS',
      targetTable: 'client',
      targetId: clientId,
      clientId,
      newJson: { clientNumber: account.client_number, displayName, added, changed, ended: ended.map((row) => row.individual_id ?? row.entity_id) },
    }),
  )
  await q.run(statements)
  return readAccount(q, clientId)
}

/** A new joint account with its General Matter and its members, in one batch. */
export async function createJointAccount(q: ClientAccountQueries, edits: ContactEditQueries, body: JointAccountCreateBody, actor: Actor, now: string): Promise<ClientAccountData> {
  await checkMembers(q, body.members, 'group', null)
  const requested = body.clientNumber?.trim() ? normalizeClientNumber(body.clientNumber) : null
  if (body.clientNumber?.trim() && !requested) throw new ClientAccountError('VALIDATION_INVALID_CLIENT_NUMBER', 422, 'Client number must be a positive whole number.')
  const clientNumber = requested ?? nextClientNumber(await edits.allClientNumbers())
  const taken = (await edits.clientsByNumber(clientNumber))[0]
  if (taken) throw new ClientAccountError('VALIDATION_CLIENT_NUMBER_ALREADY_ASSIGNED', 422, `Client number ${clientNumber} is already assigned to ${taken.display_name}.`)
  const clientId = `cli_${crypto.randomUUID()}`
  const matterId = `mat_${crypto.randomUUID()}`
  const today = now.slice(0, 10)
  const statements: D1PreparedStatement[] = [
    edits.insertClient({ id: clientId, clientNumber, clientType: 'group', contactId: null, displayName: body.displayName, prospectStatus: body.prospectStatus ?? 'engaged', createdByUserId: actor.userId, now }),
    edits.insertGeneralMatter(matterId, clientNumber, actor.userId, now),
    edits.insertPrimaryClientParty(`mpa_${crypto.randomUUID()}`, matterId, clientId, now),
    ...body.members.map((member) =>
      q.insertMember({ id: `cm_${crypto.randomUUID()}`, clientId, individualId: member.individualId ?? null, entityId: member.entityId ?? null, role: member.role, isPrimary: flag(member.isPrimary), receivesBills: flag(member.receivesBills), signsEngagement: flag(member.signsEngagement), startDate: today, now }),
    ),
    q.audit({
      requestId: actor.requestId,
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      resource: 'clients',
      action: 'CREATE',
      targetTable: 'client',
      targetId: clientId,
      clientId,
      newJson: { clientNumber, clientType: 'group', generalMatterNumber: `${clientNumber}.0`, members: body.members.map(contactIdOf) },
    }),
  ]
  try {
    await q.run(statements)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message.includes('client.client_number') || message.includes('client_client_number')) {
      throw new ClientAccountError('VALIDATION_CLIENT_NUMBER_ALREADY_ASSIGNED', 422, `Client number ${clientNumber} was just taken. Try again.`)
    }
    throw error
  }
  return readAccount(q, clientId)
}
