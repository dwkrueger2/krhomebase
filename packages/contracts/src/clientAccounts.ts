// file: packages/contracts/src/clientAccounts.ts
/**
 * The people of a client account (the joint-account plan, approved by the requester Dec 7, 2026; API patch 116;
 * migration 137). Help: `docs/help-docs/01_Client-and-Matter-Numbering.md`, "Shared and estate accounts".
 *
 * An account belongs to one person (`individual`), one business, trust or estate (`entity`), or to several people
 * together (`group`, shown as a "joint account"). Its people are `client_member` rows:
 *  - A joint account's members are the clients (husband and wife; two people together). Exactly one is Primary.
 *  - An entity's account lists the people who act for it: an estate's Executor, a trust's Trustee, a company's
 *    Authorized contact, and the people who work there (Employee, migration 150; the requester, Dec 9, 2026). The firm represents the executor or trustee in that capacity.
 *  - A person's own account may list others too (an Agent under a power of attorney, a Billing contact).
 * Each member says whether they receive the bills (the Send dialogs start with only those) and whether they sign the
 * engagement letter. A person with a date of death never receives bills.
 *
 * Routes:
 *   GET  /v1/clients/{clientId}/account   the account and its people
 *   PUT  /v1/clients/{clientId}/account   save its people (the whole list), its name, or make a person's account joint
 *   POST /v1/clients/joint                a new joint account with its General Matter and its members, in one save
 */

import { z } from 'zod'

/**
 * The roles a member may hold (`client_member.member_role`; executor to agent since migration 137; employee since
 * migration 150, API patch 127: a person who works for the business whose account it is).
 */
export const CLIENT_MEMBER_ROLES = ['primary', 'spouse', 'co_client', 'executor', 'administrator', 'trustee', 'guardian', 'agent', 'authorized_contact', 'employee', 'billing_contact', 'member', 'other'] as const
export const ClientMemberRole = z.enum(CLIENT_MEMBER_ROLES)
export type ClientMemberRole = z.infer<typeof ClientMemberRole>

/** How each role is shown. */
export const CLIENT_MEMBER_ROLE_LABELS: Record<ClientMemberRole, string> = {
  primary: 'Primary',
  spouse: 'Spouse',
  co_client: 'Co-client',
  executor: 'Executor',
  administrator: 'Administrator',
  trustee: 'Trustee',
  guardian: 'Guardian',
  agent: 'Agent (power of attorney)',
  authorized_contact: 'Authorized contact',
  employee: 'Employee',
  billing_contact: 'Billing contact',
  member: 'Member',
  other: 'Other',
}

/** The label of a stored role; an unknown value is shown as it is. */
export function clientMemberRoleLabel(role: string | null | undefined): string {
  return (role && CLIENT_MEMBER_ROLE_LABELS[role as ClientMemberRole]) || role || 'Member'
}

/** The account types as people say them. */
export const CLIENT_ACCOUNT_TYPE_LABELS: Record<string, string> = { individual: 'Person', entity: 'Business, trust or estate', group: 'Joint account' }

/** One person (or business) on an account, as saved. */
export const ClientMemberInput = z
  .object({
    individualId: z.string().trim().min(1).max(120).optional().describe('The person (`individual.id`). Give this or entityId.'),
    entityId: z.string().trim().min(1).max(120).optional().describe('The business (`entity.id`). Give this or individualId.'),
    role: ClientMemberRole.describe('What the member is to the account.'),
    isPrimary: z.boolean().describe("The account's main person; a joint account has exactly one."),
    receivesBills: z.boolean().describe('Invoices, statements and receipts are addressed to them by default.'),
    signsEngagement: z.boolean().describe('Signs the engagement letter.'),
  })
  .strict()
  .refine((member) => Boolean(member.individualId) !== Boolean(member.entityId), { message: 'Give individualId or entityId, not both.' })
export type ClientMemberInput = z.infer<typeof ClientMemberInput>

/** A member as the account read shows it. */
export const ClientAccountMember = z.object({
  id: z.string().describe('The `client_member` row.'),
  kind: z.enum(['individual', 'entity']),
  contactId: z.string().describe('The person or business.'),
  name: z.string(),
  code: z.string().nullable().describe('Their ICID or ECID.'),
  email: z.string().nullable().describe('Their primary email.'),
  dateOfDeath: z.string().nullable().describe('A person who has died: the date; never a recipient.'),
  role: z.string().describe('`member_role`.'),
  roleLabel: z.string(),
  isPrimary: z.boolean(),
  receivesBills: z.boolean(),
  signsEngagement: z.boolean(),
  startDate: z.string().nullable(),
})
export type ClientAccountMember = z.infer<typeof ClientAccountMember>

export const ClientAccountData = z.object({
  id: z.string(),
  clientNumber: z.string(),
  clientType: z.enum(['individual', 'entity', 'group']),
  typeLabel: z.string().describe('Person, Business, trust or estate, or Joint account.'),
  displayName: z.string(),
  status: z.string(),
  ownerKind: z.enum(['individual', 'entity']).nullable().describe("The account's own contact: a person's or an entity's account; null for a joint account."),
  ownerId: z.string().nullable(),
  ownerName: z.string().nullable(),
  members: z.array(ClientAccountMember).describe('The open members, Primary first.'),
  updatedAt: z.string().nullable(),
})
export type ClientAccountData = z.infer<typeof ClientAccountData>

export const ClientAccountParams = z.object({ clientId: z.string().trim().min(1).max(120).describe('The client account.') })

const memberList = z.array(ClientMemberInput).max(20)

export const ClientAccountBody = z
  .object({
    displayName: z.string().trim().min(1).max(200).optional().describe('A new name for the account (left out: unchanged).'),
    makeJoint: z
      .boolean()
      .optional()
      .describe("A person's account becomes a joint account. The person must be one of `members`; the number, the matters and the billing stay."),
    members: memberList.describe('The whole list of open members: a member left out is ended (its row kept with an end date).'),
    expectedUpdatedAt: z.string().nullable().optional().describe("The account's `updatedAt` when the editor opened; a different value refuses the save."),
  })
  .strict()
export type ClientAccountBody = z.infer<typeof ClientAccountBody>

export const JointAccountCreateBody = z
  .object({
    displayName: z.string().trim().min(1).max(200).describe('The account name ("Brian Yeang and Jennifer Yeang").'),
    clientNumber: z.string().trim().max(10).optional().describe('A free client number; left out, the next one.'),
    prospectStatus: z.enum(['prospect', 'proposed', 'memo_sent', 'engagement_sent', 'intake_complete', 'engaged']).optional().describe('Left out: engaged.'),
    members: memberList.min(2).describe('At least two people; exactly one Primary.'),
  })
  .strict()
export type JointAccountCreateBody = z.infer<typeof JointAccountCreateBody>

/** One account a contact belongs to as a member (the contact list's "both numbers"). */
export const ContactAccountMembership = z.object({
  clientId: z.string(),
  clientNumber: z.string(),
  displayName: z.string().nullable(),
  clientType: z.string(),
  role: z.string(),
  roleLabel: z.string(),
  isPrimary: z.boolean(),
  receivesBills: z.boolean(),
  signsEngagement: z.boolean(),
})
export type ContactAccountMembership = z.infer<typeof ContactAccountMembership>

/** The problems of a member list, as sentences; empty when it can be saved. Shared by the API and the editor. */
export function clientMembersProblems(
  members: readonly Pick<ClientMemberInput, 'individualId' | 'entityId' | 'isPrimary' | 'receivesBills'>[],
  accountType: 'individual' | 'entity' | 'group',
  ownerId: string | null = null,
): string[] {
  const problems: string[] = []
  const ids = members.map((member) => member.individualId ?? member.entityId ?? '')
  if (new Set(ids).size !== ids.length) problems.push('A person is listed twice.')
  const primaries = members.filter((member) => member.isPrimary).length
  if (accountType === 'group') {
    if (members.length < 1) problems.push('A joint account needs its people.')
    else if (primaries !== 1) problems.push('Mark exactly one person as Primary.')
  } else {
    if (primaries > 1) problems.push('Mark at most one person as Primary.')
    if (ownerId && ids.includes(ownerId)) problems.push("The account's own contact is not listed as a member.")
  }
  return problems
}
