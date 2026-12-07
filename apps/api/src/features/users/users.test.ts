// file: apps/api/src/features/users/users.test.ts
/**
 * Users and Invites (Settings plan, stage 4d) against an in-memory Schema 9.0, with the mailer not configured (no
 * test reaches Google). Made-up people only. Checks: the list (names, role sets, employee, invitations with their
 * shown status, no writes), create by invitation (person, user, employee, role sets, invitation row with a hashed
 * token, the link returned because no email went out) and active at once, the duplicate refusals, the status and
 * role set rules, staff codes, enrollment, resend, cancel and delete, other roles refused, and audit rows. Stage
 * 4d-2: the professional title, the attorney flag and bar admissions (kept, changed, cleared), sessions ended on
 * deactivation, and the sign-in identities and phone in the list.
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/users/users.test.ts
 */

import type { DatabaseSync } from 'node:sqlite'
import { ErrorEnvelope, UserSavedData, UsersData } from '@krhomebase/contracts'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'
import { inviteDisplayStatus, storedRole } from './rules.ts'

const app = createApp()
let env: { db: D1Database; sqlite: DatabaseSync }
const run = (sql: string, ...values: Array<string | number | null>) => env.sqlite.prepare(sql).run(...values)
const one = <T,>(sql: string) => env.sqlite.prepare(sql).get() as T
const FUTURE = '2099-01-01T00:00:00.000Z'
const PAST = '2001-01-01T00:00:00.000Z'

beforeEach(() => {
  env = createTestD1({ fullSchema: true })
  clearSessionCache()
  run(`INSERT INTO role_set (id, role_key, label, role_family, is_system, is_assignable, sort_order) VALUES
    ('role_super_admin', 'super_admin', 'Super Admin', 'system', 1, 1, 10),
    ('role_attorney', 'attorney', 'Attorney', 'operations', 1, 1, 20),
    ('role_manager', 'manager', 'Manager', 'operations', 1, 1, 45),
    ('role_staff', 'staff', 'Staff', 'operations', 1, 1, 60),
    ('role_unassigned', 'unassigned', 'Do Not Assign a Role', 'system', 1, 0, 999)`)
  run(`INSERT INTO individual (id, first_name, last_name, preferred_name) VALUES ('i-admin', 'Ada', 'Admin', NULL), ('i-sam', 'Samuel', 'Staff', 'Sam')`)
  run(`INSERT INTO user (id, individual_id, email, password_hash, role, role_set_id) VALUES ('u-admin', 'i-admin', 'admin@example.com', 'x', 'super_admin', 'role_super_admin'), ('u-sam', 'i-sam', 'sam@example.com', 'x', 'staff', 'role_staff')`)
  run(`INSERT INTO user (id, email, password_hash, role, is_active, account_status) VALUES ('u-gone', 'gone@example.com', 'x', 'staff', 0, 'deactivated')`)
  run(`INSERT INTO employee (id, user_id, employee_number, staff_code) VALUES ('emp-sam', 'u-sam', '007', 'SAM')`)
  run(`INSERT INTO user_role_set (id, user_id, role_set_id, is_primary) VALUES ('urs-a', 'u-admin', 'role_super_admin', 1), ('urs-s', 'u-sam', 'role_staff', 1)`)
  run(`INSERT INTO user_invite (id, email, role, invite_token_hash, status, expires_at, created_at) VALUES
    ('inv-open', 'open@example.com', 'staff', 'h1', 'pending', '${FUTURE}', '2026-11-01T00:00:00.000Z'),
    ('inv-old', 'old@example.com', 'staff', 'h2', 'pending', '${PAST}', '2026-10-01T00:00:00.000Z'),
    ('inv-done', 'sam@example.com', 'staff', 'h3', 'accepted', '${FUTURE}', '2026-09-01T00:00:00.000Z')`)
})

async function call(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown, role = 'super_admin') {
  clearSessionCache()
  const init: RequestInit = { method, headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json' } }
  if (body !== undefined) init.body = JSON.stringify(body)
  return app.request(path, init, signedInEnv(role, { krhomebase: env.db, KR_APP_BASE_URL: 'https://app.example.com' }, 'u-admin'))
}

async function saved(res: Response) {
  expect(res.status).toBe(200)
  return UserSavedData.parse(((await res.json()) as { data: unknown }).data)
}

async function errorCode(res: Response, status: number) {
  expect(res.status).toBe(status)
  return ErrorEnvelope.parse(await res.json()).error.code
}

const auditCount = () => one<{ n: number }>(`SELECT COUNT(*) AS n FROM audit_log WHERE resource = 'users'`).n
const newUser = { firstName: 'Nora', lastName: 'New', email: 'Nora@Example.com', phone: '(555) 123-4567', roleSetId: 'role_manager', workerClassification: 'employee', activation: 'invite', inviteExpirationDays: 3 }

describe('GET /v1/users', () => {
  it('lists users with names, role sets and employee records, and invitations not accepted, without writing', async () => {
    const res = await call('GET', '/v1/users')
    expect(res.status).toBe(200)
    const data = UsersData.parse(((await res.json()) as { data: unknown }).data)
    const sam = data.users.find((row) => row.id === 'u-sam')!
    expect(sam).toMatchObject({ name: 'Samuel Staff (Sam)', roleSetIds: ['role_staff'], primaryRoleSetId: 'role_staff', employee: { staffCode: 'SAM', employeeNumber: '007' } })
    expect(data.users.find((row) => row.id === 'u-gone')?.accountStatus).toBe('deactivated')
    expect(data.invites.map((row) => [row.id, row.displayStatus])).toEqual([
      ['inv-open', 'pending'],
      ['inv-old', 'expired'],
    ])
    expect(data.roleSets.map((row) => row.id)).toContain('role_manager')
    expect(one<{ status: string }>(`SELECT status FROM user_invite WHERE id = 'inv-old'`).status).toBe('pending')
  })

  it('refuses other roles', async () => {
    expect(await errorCode(await call('GET', '/v1/users', undefined, 'staff'), 403)).toBeTruthy()
  })
})

describe('POST /v1/users', () => {
  it('creates an invited employee with a person, role sets and a hashed invitation, and returns the link when no email went out', async () => {
    const data = await saved(await call('POST', '/v1/users', newUser))
    const userId = data.userId!
    const user = one<{ email: string; role: string; role_set_id: string; is_active: number; account_status: string }>(`SELECT email, role, role_set_id, is_active, account_status FROM user WHERE id = '${userId}'`)
    expect(user).toEqual({ email: 'nora@example.com', role: 'staff', role_set_id: 'role_manager', is_active: 0, account_status: 'pending' })
    const roles = env.sqlite.prepare(`SELECT role_set_id, is_primary FROM user_role_set WHERE user_id = ? ORDER BY role_set_id`).all(userId)
    expect(roles).toEqual([
      { role_set_id: 'role_manager', is_primary: 1 },
      { role_set_id: 'role_staff', is_primary: 0 },
    ])
    expect(one<{ employee_number: string; staff_code: string; employment_status: string }>(`SELECT employee_number, staff_code, employment_status FROM employee WHERE user_id = '${userId}'`)).toEqual({ employee_number: '008', staff_code: '008', employment_status: 'inactive' })
    expect(one<{ n: number }>(`SELECT COUNT(*) AS n FROM individual_contact_method`).n).toBe(2)
    expect(data.invitation).toMatchObject({ emailSent: false, reason: 'GOOGLE_WORKSPACE_MAILER_NOT_CONFIGURED' })
    const token = new URL(data.invitation!.inviteUrl!).searchParams.get('invite')!
    expect(data.invitation!.inviteUrl).toMatch(/^https:\/\/app\.example\.com\/login\?invite=/)
    const invite = one<{ invite_token_hash: string; expires_at: string; sent_at: string | null }>(`SELECT invite_token_hash, expires_at, sent_at FROM user_invite WHERE id = '${data.invitation!.inviteId}'`)
    expect(invite.invite_token_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(invite.invite_token_hash).not.toContain(token)
    expect(invite.sent_at).toBeNull()
    expect(auditCount()).toBe(2)
  })

  it('creates an active user at once without an invitation, and refuses "Do Not Assign a Role" for that', async () => {
    const data = await saved(await call('POST', '/v1/users', { ...newUser, activation: 'activate', workerClassification: 'unspecified' }))
    expect(data.invitation).toBeNull()
    expect(one<{ is_active: number }>(`SELECT is_active FROM user WHERE id = '${data.userId}'`).is_active).toBe(1)
    expect(await errorCode(await call('POST', '/v1/users', { ...newUser, email: 'x@example.com', activation: 'activate', roleSetId: null }), 422)).toBe('USER_ROLE_SET_REQUIRED')
  })

  it('refuses duplicates and invites an inactive account again', async () => {
    expect(await errorCode(await call('POST', '/v1/users', { ...newUser, email: 'open@example.com' }), 409)).toBe('PENDING_INVITE_ALREADY_EXISTS')
    expect(await errorCode(await call('POST', '/v1/users', { ...newUser, email: 'sam@example.com' }), 409)).toBe('USER_EMAIL_ALREADY_EXISTS')
    run(`INSERT INTO user_sso_identity (id, user_id, provider, provider_subject, email) VALUES ('usi-1', 'u-sam', 'google', 'g-1', 'other@example.com')`)
    expect(await errorCode(await call('POST', '/v1/users', { ...newUser, email: 'other@example.com' }), 409)).toBe('USER_SSO_EMAIL_ALREADY_EXISTS')
    const again = await saved(await call('POST', '/v1/users', { ...newUser, email: 'gone@example.com' }))
    expect(again.userId).toBe('u-gone')
    expect(one<{ n: number }>(`SELECT COUNT(*) AS n FROM user WHERE email = 'gone@example.com'`).n).toBe(1)
  })

  // docs/17 stage 6 (the requester, Dec 6, 2026): Add user may use a person contact already saved.
  it('uses a chosen contact: keeps its name, adds the login email (not primary) and no phone when it has one, and adds a note', async () => {
    run(`INSERT INTO individual (id, first_name, last_name, notes) VALUES ('i-cora', 'Cora', 'Contact', 'Met at the bar lunch.')`)
    run(`INSERT INTO individual_contact_method (id, individual_id, contact_type, value, is_primary) VALUES
      ('m-cora-e', 'i-cora', 'email', 'cora@home.example', 1), ('m-cora-p', 'i-cora', 'phone', '(555) 000-1111', 1)`)
    const data = await saved(await call('POST', '/v1/users', { ...newUser, firstName: 'Corinne', email: 'cora@firm.example', individualId: 'i-cora' }))
    const user = one<{ individual_id: string }>(`SELECT individual_id FROM user WHERE id = '${data.userId}'`)
    expect(user.individual_id).toBe('i-cora')
    expect(one<{ n: number }>(`SELECT COUNT(*) AS n FROM individual WHERE first_name IN ('Nora', 'Corinne')`).n).toBe(0)
    const person = one<{ first_name: string; notes: string }>(`SELECT first_name, notes FROM individual WHERE id = 'i-cora'`)
    expect(person.first_name).toBe('Cora')
    expect(person.notes).toMatch(/^Met at the bar lunch\.\n\nBecame a KR Homebase user \(login cora@firm\.example\) on [A-Z][a-z]{2} \d{1,2}, \d{4}\.$/)
    const methods = env.sqlite.prepare(`SELECT contact_type, value, is_primary FROM individual_contact_method WHERE individual_id = 'i-cora' ORDER BY contact_type, value`).all()
    expect(methods).toEqual([
      { contact_type: 'email', value: 'cora@firm.example', is_primary: 0 },
      { contact_type: 'email', value: 'cora@home.example', is_primary: 1 },
      { contact_type: 'phone', value: '(555) 000-1111', is_primary: 1 },
    ])
    const audit = one<{ new_json: string }>(`SELECT new_json FROM audit_log WHERE resource = 'users' AND action = 'CREATE'`)
    expect(audit.new_json).toContain('i-cora')
  })

  it('adds no second login email when the chosen contact already has it, and the phone when it has none', async () => {
    run(`INSERT INTO individual (id, first_name, last_name) VALUES ('i-dee', 'Dee', 'Done')`)
    run(`INSERT INTO individual_contact_method (id, individual_id, contact_type, value, is_primary) VALUES ('m-dee', 'i-dee', 'email', 'Dee@Firm.example', 1)`)
    await saved(await call('POST', '/v1/users', { ...newUser, email: 'dee@firm.example', individualId: 'i-dee' }))
    const methods = env.sqlite.prepare(`SELECT contact_type, value FROM individual_contact_method WHERE individual_id = 'i-dee' ORDER BY contact_type`).all()
    expect(methods).toEqual([
      { contact_type: 'email', value: 'Dee@Firm.example' },
      { contact_type: 'phone', value: '(555) 123-4567' },
    ])
    expect(one<{ notes: string }>(`SELECT notes FROM individual WHERE id = 'i-dee'`).notes).toMatch(/^Became a KR Homebase user \(login dee@firm\.example\)/)
  })

  it('refuses a contact that is missing, merged away, already a user, or not the person of the account invited again', async () => {
    const before = auditCount()
    expect(await errorCode(await call('POST', '/v1/users', { ...newUser, individualId: 'i-nobody' }), 422)).toBe('USER_PERSON_NOT_FOUND')
    expect(await errorCode(await call('POST', '/v1/users', { ...newUser, individualId: 'i-sam' }), 409)).toBe('USER_PERSON_ALREADY_USER')
    run(`INSERT INTO individual (id, first_name, last_name) VALUES ('i-merged', 'Mo', 'Merged')`)
    run(`INSERT INTO contact_resolution (id, source_kind, source_contact_id, target_kind, target_contact_id, operation) VALUES ('cr-1', 'individual', 'i-merged', 'individual', 'i-sam', 'merge')`)
    expect(await errorCode(await call('POST', '/v1/users', { ...newUser, individualId: 'i-merged' }), 422)).toBe('USER_PERSON_NOT_FOUND')
    expect(await errorCode(await call('POST', '/v1/users', { ...newUser, email: 'gone@example.com', individualId: 'i-merged' }), 422)).toBe('USER_PERSON_MISMATCH')
    expect(auditCount()).toBe(before)
    expect(one<{ n: number }>(`SELECT COUNT(*) AS n FROM user WHERE email = 'nora@example.com'`).n).toBe(0)
  })

  it('marks a lapsed pending invitation expired when the same email is invited again', async () => {
    await saved(await call('POST', '/v1/users', { ...newUser, email: 'old@example.com' }))
    expect(one<{ status: string }>(`SELECT status FROM user_invite WHERE id = 'inv-old'`).status).toBe('expired')
  })
})

describe('PUT /v1/users/{userId}', () => {
  const change = { accountStatus: 'active', staffCode: 'SAM', roleSetIds: ['role_staff', 'role_attorney'], primaryRoleSetId: 'role_attorney' }

  it('changes role sets, the primary and the stored role in one save', async () => {
    await saved(await call('PUT', '/v1/users/u-sam', change))
    expect(one<{ role: string; role_set_id: string }>(`SELECT role, role_set_id FROM user WHERE id = 'u-sam'`)).toEqual({ role: 'attorney', role_set_id: 'role_attorney' })
    const rows = env.sqlite.prepare(`SELECT role_set_id, is_primary, is_active FROM user_role_set WHERE user_id = 'u-sam' ORDER BY role_set_id`).all()
    expect(rows).toEqual([
      { role_set_id: 'role_attorney', is_primary: 1, is_active: 1 },
      { role_set_id: 'role_staff', is_primary: 0, is_active: 1 },
    ])
    await saved(await call('PUT', '/v1/users/u-sam', { ...change, staffCode: null, roleSetIds: ['role_attorney'] }))
    expect(one<{ is_active: number }>(`SELECT is_active FROM user_role_set WHERE id = 'urs-s'`).is_active).toBe(0)
  })

  it('applies the status, self, super admin, role set and staff code rules', async () => {
    expect(await errorCode(await call('PUT', '/v1/users/u-admin', { ...change, accountStatus: 'deactivated', roleSetIds: ['role_super_admin'], primaryRoleSetId: 'role_super_admin', staffCode: null }), 422)).toBe('SUPER_ADMIN_OR_SELF_STATUS_CHANGE_BLOCKED')
    expect(await errorCode(await call('PUT', '/v1/users/u-admin', { accountStatus: 'active', staffCode: null, roleSetIds: ['role_attorney'], primaryRoleSetId: 'role_attorney' }), 422)).toBe('SELF_SUPER_ADMIN_DEMOTION_BLOCKED')
    expect(await errorCode(await call('PUT', '/v1/users/u-sam', { ...change, roleSetIds: ['role_unassigned'], primaryRoleSetId: 'role_unassigned' }), 422)).toBe('ROLE_SET_NOT_ASSIGNABLE')
    expect(await errorCode(await call('PUT', '/v1/users/u-sam', { ...change, primaryRoleSetId: 'role_manager' }), 422)).toBe('PRIMARY_ROLE_SET_INVALID')
    expect(await errorCode(await call('PUT', '/v1/users/u-sam', { ...change, staffCode: null }), 422)).toBe('STAFF_CODE_REQUIRED')
    expect(await errorCode(await call('PUT', '/v1/users/u-gone', { ...change, accountStatus: 'deactivated', roleSetIds: [], primaryRoleSetId: null, staffCode: 'GO' }), 422)).toBe('USER_NOT_EMPLOYEE')
    expect(await errorCode(await call('PUT', '/v1/users/nobody', change), 404)).toBe('USER_NOT_FOUND')
    expect(auditCount()).toBe(0)
  })

  it('upper-cases the staff code and refuses one another employee has', async () => {
    run(`INSERT INTO employee (id, user_id, employee_number, staff_code) VALUES ('emp-admin', 'u-admin', '001', 'ADA')`)
    expect(await errorCode(await call('PUT', '/v1/users/u-sam', { ...change, staffCode: 'ada' }), 409)).toBe('STAFF_CODE_IN_USE')
    await saved(await call('PUT', '/v1/users/u-sam', { ...change, staffCode: 'sm1' }))
    expect(one<{ staff_code: string }>(`SELECT staff_code FROM employee WHERE id = 'emp-sam'`).staff_code).toBe('SM1')
  })
})

describe('PUT /v1/users/{userId}: title, attorney and bar admissions (stage 4d-2)', () => {
  const change = { accountStatus: 'active', staffCode: 'SAM', roleSetIds: ['role_staff'], primaryRoleSetId: 'role_staff' }
  const texas = { id: null, jurisdiction: 'Texas', registrationNumber: '24000001', admittedOn: '2010-11-05', expiresOn: '', status: 'active' }

  beforeEach(() => {
    run(`INSERT INTO lookup (id, category, value, label) VALUES ('lk_employee_cert_law_license', 'employee_certification_type', 'law_license', 'Law license')`)
  })

  it('saves the title, the attorney flag and the admissions, then updates and clears them', async () => {
    const first = await saved(await call('PUT', '/v1/users/u-sam', { ...change, jobTitle: 'Associate', isAttorney: true, barAdmissions: [texas] }))
    const sam = first.users.users.find((row) => row.id === 'u-sam')!
    expect(sam).toMatchObject({ isAttorney: true, employee: { jobTitle: 'Associate', barAdmissions: [{ jurisdiction: 'Texas', registrationNumber: '24000001', admittedOn: '2010-11-05', status: 'active' }] } })
    const storedId = sam.employee!.barAdmissions[0]!.id!
    expect(one<{ certification_type_lookup_id: string; description: string }>(`SELECT certification_type_lookup_id, description FROM employee_certification`)).toEqual({ certification_type_lookup_id: 'lk_employee_cert_law_license', description: 'Bar admission - Texas' })

    // A save that leaves the admissions out keeps them; one that names them changes them.
    await saved(await call('PUT', '/v1/users/u-sam', change))
    const second = await saved(await call('PUT', '/v1/users/u-sam', { ...change, barAdmissions: [{ ...texas, id: storedId, status: 'inactive' }, { ...texas, jurisdiction: 'Oklahoma' }] }))
    expect(second.users.users.find((row) => row.id === 'u-sam')!.employee!.barAdmissions.map((row) => [row.jurisdiction, row.status])).toEqual([
      ['Texas', 'inactive'],
      ['Oklahoma', 'active'],
    ])

    // Turning the attorney flag off clears every admission (kept as inactive rows without details).
    const third = await saved(await call('PUT', '/v1/users/u-sam', { ...change, isAttorney: false }))
    expect(third.users.users.find((row) => row.id === 'u-sam')).toMatchObject({ isAttorney: false, employee: { barAdmissions: [] } })
    expect(one<{ n: number }>(`SELECT COUNT(*) AS n FROM employee_certification WHERE status = 'inactive' AND issuing_state IS NULL`).n).toBe(2)
  })

  it('refuses admissions and a title for a user who is not an employee', async () => {
    run(`INSERT INTO individual (id, first_name, last_name) VALUES ('i-gus', 'Gus', 'Gone')`)
    run(`UPDATE user SET individual_id = 'i-gus' WHERE id = 'u-gone'`)
    const base = { accountStatus: 'deactivated', staffCode: null, roleSetIds: [], primaryRoleSetId: null }
    expect(await errorCode(await call('PUT', '/v1/users/u-gone', { ...base, isAttorney: true, barAdmissions: [texas] }), 422)).toBe('EMPLOYEE_REQUIRED_FOR_BAR_ADMISSIONS')
    expect(await errorCode(await call('PUT', '/v1/users/u-gone', { ...base, jobTitle: 'Clerk' }), 422)).toBe('USER_NOT_EMPLOYEE')
    expect(await errorCode(await call('PUT', '/v1/users/u-gone', { ...base, barAdmissions: [{ ...texas, admittedOn: '11/05/2010' }] }), 422)).toBe('VALIDATION_FAILED')
  })

  it('ends the open sessions of an account that stops being active', async () => {
    run(`INSERT INTO kr_session (id, session_token_hash, user_id, created_at, expires_at) VALUES ('s1', 'h-s1', 'u-sam', '${PAST}', '${FUTURE}')`)
    await saved(await call('PUT', '/v1/users/u-sam', { ...change, accountStatus: 'deactivated' }))
    expect(one<{ revoked_reason: string }>(`SELECT revoked_reason FROM kr_session WHERE id = 's1'`).revoked_reason).toBe('account_deactivated')
  })

  it('lists the sign-in identities and the phone', async () => {
    run(`INSERT INTO user_sso_identity (id, user_id, provider, provider_subject, email, last_login_at) VALUES ('sso1', 'u-sam', 'google', 'g-1', 'sam@example.com', '${PAST}')`)
    run(`INSERT INTO individual_contact_method (id, individual_id, contact_type, value, label, is_primary) VALUES ('m1', 'i-sam', 'phone', '(555) 000-1111', 'Phone', 1)`)
    const res = await call('GET', '/v1/users')
    const data = UsersData.parse(((await res.json()) as { data: unknown }).data)
    expect(data.users.find((row) => row.id === 'u-sam')).toMatchObject({ phone: '(555) 000-1111', ssoIdentities: [{ provider: 'google', email: 'sam@example.com' }] })
  })
})

describe('enrollment and invitations', () => {
  it('enrolls a user as an employee with the Staff role set, once', async () => {
    run(`INSERT INTO user_role_set (id, user_id, role_set_id, is_primary) VALUES ('urs-g', 'u-gone', 'role_attorney', 1)`)
    await saved(await call('POST', '/v1/users/u-gone/employee'))
    expect(one<{ employee_number: string }>(`SELECT employee_number FROM employee WHERE user_id = 'u-gone'`).employee_number).toBe('008')
    const roles = env.sqlite.prepare(`SELECT role_set_id, is_primary FROM user_role_set WHERE user_id = 'u-gone' AND is_active = 1 ORDER BY role_set_id`).all()
    expect(roles).toEqual([
      { role_set_id: 'role_attorney', is_primary: 1 },
      { role_set_id: 'role_staff', is_primary: 0 },
    ])
    expect(await errorCode(await call('POST', '/v1/users/u-gone/employee'), 409)).toBe('USER_ALREADY_EMPLOYEE')
  })

  it('resends, cancels and deletes invitations by their rules', async () => {
    const resent = await saved(await call('POST', '/v1/user-invites/inv-open/resend', { expirationDays: 10 }))
    expect(one<{ status: string }>(`SELECT status FROM user_invite WHERE id = 'inv-open'`).status).toBe('revoked')
    const newId = resent.invitation!.inviteId
    expect(resent.users.invites.find((row) => row.id === newId)?.displayStatus).toBe('pending')
    expect(await errorCode(await call('POST', '/v1/user-invites/inv-done/resend', { expirationDays: 7 }), 409)).toBe('INVITE_ALREADY_ACCEPTED')
    expect(await errorCode(await call('DELETE', `/v1/user-invites/${newId}`), 409)).toBe('INVITE_STILL_PENDING')
    await saved(await call('POST', `/v1/user-invites/${newId}/cancel`))
    expect(await errorCode(await call('POST', `/v1/user-invites/${newId}/cancel`), 409)).toBe('INVITE_NOT_PENDING')
    await saved(await call('DELETE', `/v1/user-invites/${newId}`))
    expect(one<{ n: number }>(`SELECT COUNT(*) AS n FROM user_invite WHERE id = '${newId}'`).n).toBe(0)
    expect(await errorCode(await call('POST', '/v1/user-invites/nope/cancel'), 404)).toBe('INVITE_NOT_FOUND')
  })
})

describe('an invitation goes to the email the account has now (API patch 95)', () => {
  // Google sign-in matches one exact email. A person invited at an alias, whose login email was then corrected.
  beforeEach(() => {
    run(`INSERT INTO individual (id, first_name, last_name) VALUES ('i-bea', 'Bea', 'Waiting')`)
    run(`INSERT INTO user (id, individual_id, email, password_hash, role, role_set_id, is_active, account_status) VALUES ('u-bea', 'i-bea', 'bea@main.example.com', 'x', 'staff', 'role_staff', 0, 'pending')`)
    run(`INSERT INTO employee (id, user_id, employee_number, staff_code, employment_status, login_status) VALUES ('emp-bea', 'u-bea', '009', '009', 'inactive', 'pending')`)
    run(`INSERT INTO user_role_set (id, user_id, role_set_id, is_primary) VALUES ('urs-b', 'u-bea', 'role_staff', 1)`)
  })
  const oldInvite = (status: string) =>
    run(`INSERT INTO user_invite (id, email, role, invited_user_id, invite_token_hash, status, expires_at, created_at) VALUES ('inv-bea', 'bea@alias.example.com', 'staff', 'u-bea', 'h-bea', '${status}', '${FUTURE}', '2026-12-01T00:00:00.000Z')`)
  const openInvites = () => env.sqlite.prepare(`SELECT email FROM user_invite WHERE invited_user_id = 'u-bea' AND status = 'pending'`).all()

  it('resends to the corrected email, not to the address of the earlier invitation', async () => {
    oldInvite('pending')
    const before = UsersData.parse(((await (await call('GET', '/v1/users')).json()) as { data: unknown }).data)
    expect(before.users.find((row) => row.id === 'u-bea')!.inviteId).toBe('inv-bea')
    const resent = await saved(await call('POST', '/v1/user-invites/inv-bea/resend', { expirationDays: 7 }))
    expect(openInvites()).toEqual([{ email: 'bea@main.example.com' }])
    expect(resent.users.invites.find((row) => row.id === resent.invitation!.inviteId)).toMatchObject({ email: 'bea@main.example.com', invitedUserId: 'u-bea' })
  })

  it('resends a cancelled invitation to the corrected email too', async () => {
    oldInvite('revoked')
    await saved(await call('POST', '/v1/user-invites/inv-bea/resend', { expirationDays: 7 }))
    expect(openInvites()).toEqual([{ email: 'bea@main.example.com' }])
  })

  it('invites a waiting account with no invitation again: no second account, person or employee, and the same role sets', async () => {
    const again = await saved(await call('POST', '/v1/users', { firstName: 'Bea', lastName: 'Waiting', email: 'bea@main.example.com', roleSetId: 'role_staff', workerClassification: 'employee', activation: 'invite', inviteExpirationDays: 7 }))
    expect(again.userId).toBe('u-bea')
    expect(openInvites()).toEqual([{ email: 'bea@main.example.com' }])
    expect(one<{ n: number }>(`SELECT COUNT(*) AS n FROM user WHERE email LIKE 'bea@%'`).n).toBe(1)
    expect(one<{ n: number }>(`SELECT COUNT(*) AS n FROM individual WHERE first_name = 'Bea'`).n).toBe(1)
    expect(one<{ n: number; code: string }>(`SELECT COUNT(*) AS n, MAX(staff_code) AS code FROM employee WHERE user_id = 'u-bea'`)).toEqual({ n: 1, code: '009' })
    expect(env.sqlite.prepare(`SELECT role_set_id FROM user_role_set WHERE user_id = 'u-bea' AND is_active = 1`).all()).toEqual([{ role_set_id: 'role_staff' }])
  })

  it('closes an open invitation to the earlier address when the account is invited again', async () => {
    oldInvite('pending')
    await saved(await call('POST', '/v1/users', { firstName: 'Bea', lastName: 'Waiting', email: 'bea@main.example.com', roleSetId: 'role_staff', workerClassification: 'employee', activation: 'invite', inviteExpirationDays: 7 }))
    expect(openInvites()).toEqual([{ email: 'bea@main.example.com' }])
    expect(one<{ status: string }>(`SELECT status FROM user_invite WHERE id = 'inv-bea'`).status).toBe('revoked')
  })
})

describe('user helpers', () => {
  it('stores a role the column allows, keeping super admin', () => {
    const sets = [{ id: 'role_manager', roleKey: 'manager' }, { id: 'role_attorney', roleKey: 'attorney' }] as never
    expect(storedRole(sets, ['role_manager'], 'role_manager')).toBe('staff')
    expect(storedRole(sets, ['role_attorney'], 'role_attorney')).toBe('attorney')
    expect(storedRole(sets, ['role_attorney', 'role_super_admin'], 'role_attorney')).toBe('super_admin')
  })

  it('shows revoked as cancelled and a lapsed pending invitation as expired', () => {
    expect(inviteDisplayStatus({ status: 'revoked', expires_at: FUTURE })).toBe('cancelled')
    expect(inviteDisplayStatus({ status: 'pending', expires_at: PAST })).toBe('expired')
    expect(inviteDisplayStatus({ status: 'pending', expires_at: FUTURE })).toBe('pending')
  })
})
