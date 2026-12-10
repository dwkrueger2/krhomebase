'use client'
// file: apps/web/features/users/components/UserDetailCard.client.tsx
/**
 * Users and Invites → the selected user (Settings plan, stages 4d and 4d-2). Ported from the old `SelectedInviteCard`
 * and `UserEditCard`: the person's header, the invitation (Resend with its days, Cancel, Delete stale), and the old
 * five tabs (Individual, Security, Roles, Notifications, Danger zone), with one Save user for every tab.
 *
 * Kept: User Status is fixed for your own account and a Super Admin's; Staff Code is up to 4 characters, upper-cased,
 * and required with the Staff role set; the Employment details block with Professional title, Enroll as Employee and
 * Bar Admissions for an attorney; the Roles tab (role sets with the effective Resource · Scope · CRUD grants,
 * "Permissions are additive"); "Clear Bar Admissions?" before a save that turns the attorney flag off; the old
 * sentences. Header: `UserIdentityHeader`; Security, Notifications and Danger zone: `UserAccountTabs`; Bar
 * Admissions: `BarAdmissionsEditor`.
 *
 * Changed from the old card:
 * - Everything saves together in one call (the old screen made two calls that could disagree).
 * - The primary role set is chosen with a radio beside each ticked one (the old card made the first one primary).
 * - The attorney flag is a tick box beside Bar Admissions (the old card took it from the contact editor).
 * - Deleting an invitation, enrolling and deactivating ask in `U6ConfirmationDialog` (the old card used
 *   `window.confirm` to delete, and its Deactivate button did nothing).
 * - The Employee File button waits for Employee Documents (stage 5); the old one opened a page that was a placeholder.
 * - Nov 12, 2026 (the requester, D7): the card is the Firm Settings "Edit Employee" / "Edit User" tab. On top is the
 *   old `IndividualSummaryDetails` card (`personSummary`, from the contacts feature through `app/page.tsx`; its
 *   pencil opens the contact editor), and an employee's documents sit in Employment details (`employeeDocuments`).
 *   Both are elements that read the person's ids from `PersonSlotContext`, which this card provides. Close returns to Users; leaving the tab with changes asks first.
 * - Nov 17, 2026 (FB-0008, the requester, web patch 565): **Default rate** beside User Status, the billing rate class
 *   that fills this person's new time entries (Firm Settings → Billing Rates holds the classes). Saved with Save user.
 * - Dec 3, 2026 (the requester, web patch 644): an account that is waiting (Pending) with no invitation shows **Send
 *   invitation**, so it can never be stuck. An invitation made for an earlier address says so, and Resend names the
 *   address it goes to: always the account's email now.
 *
 * @returns The card (`data-kr-element="selected-user-card"`).
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { billingRateClassLabel, type UserInvite, type UsersData, type UserSavedData } from '@krhomebase/contracts'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import PermissionMatrix, { permissionMatrixRows } from '@/components/tables/PermissionMatrix.client'
import MenuStyleOne, { type MenuStyleOneItem } from '@/components/ui/MenuStyleOne.client'
import SaveButton from '@/components/ui/SaveButton.client'
import { PersonSlotContext } from '@/components/ui/editTarget.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { cancelInvite, deleteInvite, enrollEmployee, inviteExistingUser, resendInvite, updateUser } from '@/features/users/api.client'
import BarAdmissionsEditor from '@/features/users/components/BarAdmissionsEditor.client'
import { UserDangerZoneTab, UserNotificationsTab, UserSecurityTab } from '@/features/users/components/UserAccountTabs.client'
import UserIdentityHeader from '@/features/users/components/UserIdentityHeader.client'
import UserPracticeAccount from '@/features/users/components/UserPracticeAccount.client'
import {
  clearsBarAdmissions,
  draftFromUser,
  effectiveGrants,
  invitationMessage,
  sameUserDraft,
  toggleRoleSet,
  updateBodyFromDraft,
  userDraftProblem,
  type UserDraft,
  type UserListRow,
} from '@/features/users/userRows'

const LAYOUT_STYLES = {
  card: 'p-[6px] gap-[6px] grid',
  section: 'gap-[4px] grid',
  row: 'gap-x-[8px] gap-y-[3px] flex flex-wrap items-center',
  field: 'gap-x-[3px] inline-flex items-center',
  body: 'gap-[8px] grid grid-cols-1 lg:grid-cols-[minmax(240px,320px)_minmax(0,1fr)] items-start',
  roleList: 'max-h-[420px] overflow-y-auto',
  roleRow: 'px-[4px] py-[1px] gap-[4px] grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center',
  employment: 'pt-[4px] gap-[6px] grid',
  topRow: 'gap-[6px] flex flex-wrap items-center justify-between',
  footer: 'gap-[6px] flex flex-wrap items-center justify-end',
} as const

const STYLES = {
  card: 'rounded-[2px] border border-(--kr-theme-brand-primary) bg-(--kr-theme-card-surface)',
  meta: 'text-[11px] text-(color:--kr-theme-text-muted)',
  sectionTitle: 'm-0 text-[11px] font-extrabold uppercase tracking-[.06em] text-(color:--kr-theme-text-muted)',
  inviteBox: 'px-[6px] py-[4px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface)',
  pill: 'px-[4px] py-px rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[11px] font-bold text-(color:--kr-theme-text)',
  label: 'whitespace-nowrap text-[12px] font-[780] text-(color:--kr-theme-text-muted)',
  summary: 'cursor-pointer text-[12px] font-[780] text-(color:--kr-theme-text-muted)',
  field:
    'px-[3px] py-[2px] min-w-0 rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[13px] leading-tight text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active) disabled:cursor-not-allowed disabled:opacity-60',
  days: 'w-[52px]',
  staffCode: 'w-[64px] uppercase',
  jobTitle: 'w-[240px] max-w-full',
  roleList: 'rounded-[2px] border border-(--kr-theme-line)',
  roleRow: 'border-b border-(--kr-theme-line) text-[10pt] leading-tight last:border-b-0 hover:bg-(--kr-theme-table-row-hover)',
  roleKind: 'text-[9pt] text-(color:--kr-theme-text-muted)',
  primary: 'gap-[2px] inline-flex items-center text-[9pt] text-(color:--kr-theme-text-muted)',
  ghostButton:
    'inline-flex min-h-[24px] cursor-pointer items-center rounded-[2px] border border-(--kr-theme-line) bg-transparent px-[8px] py-[2px] text-[12px] font-extrabold text-(color:--kr-theme-text) disabled:cursor-not-allowed disabled:opacity-[0.56] hover:enabled:border-(--kr-theme-brand-primary)',
  dangerButton:
    'inline-flex min-h-[24px] cursor-pointer items-center rounded-[2px] border border-(--kr-theme-danger) bg-transparent px-[8px] py-[2px] text-[12px] font-extrabold text-(color:--kr-theme-danger) disabled:cursor-not-allowed disabled:opacity-[0.56]',
  notice: 'm-0 mr-auto text-[12px] font-semibold text-(color:--kr-theme-orange)',
  status: 'm-0 text-[12px] text-(color:--kr-theme-success)',
  error: 'm-0 text-[12px] font-semibold text-(color:--kr-theme-danger)',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

const STATUS_WORDS: Record<UserInvite['displayStatus'], string> = { pending: 'Pending', accepted: 'Accepted', cancelled: 'Cancelled', expired: 'Expired' }
const formatDate = (value: string) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

type Confirm = 'delete-invite' | 'enroll' | 'clear-admissions' | 'deactivate' | null

export interface UserDetailCardProps {
  row: UserListRow
  data: UsersData
  /** A reply from any change: the page shows the new lists and keeps this row open. */
  onSaved: (reply: UserSavedData, message: string) => void
  onClose: () => void
  /** Tells the page whether the draft has changes (it asks before switching rows). */
  onDirtyChange?: (dirty: boolean) => void
  /** The person's identity card (`IndividualSummaryDetails`); absent: the plain header. Reads `PersonSlotContext`. */
  personSummary?: ReactNode
  /** An employee's documents, inside Employment details. Reads `PersonSlotContext`. */
  employeeDocuments?: ReactNode
}

export default function UserDetailCard({ row, data, onSaved, onClose, onDirtyChange, personSummary, employeeDocuments }: UserDetailCardProps) {
  const { user, invite } = row
  const saved = useMemo(() => (user ? draftFromUser(user) : null), [user])
  const [draft, setDraft] = useState<UserDraft | null>(saved)
  const [tab, setTab] = useState('individual')
  const [days, setDays] = useState('7')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const dirty = Boolean(saved && draft && !sameUserDraft(saved, draft))
  // Web patch 692: a newer saved person (another person's save, read again quietly) replaces a form with no changes;
  // a form holding changes keeps them.
  const lastSaved = useRef(saved)
  useEffect(() => {
    const before = lastSaved.current
    lastSaved.current = saved
    if (!saved || before === saved) return
    setDraft((current) => (!current || !before || sameUserDraft(before, current) ? saved : current))
  }, [saved])
  const isSelf = user?.id === data.viewerUserId
  const isSuperAdmin = Boolean(user && (user.role === 'super_admin' || user.roleSetIds.includes('role_super_admin')))
  const statusLocked = isSelf || isSuperAdmin
  const grants = useMemo(() => effectiveGrants(data.roleSets, draft?.roleSetIds ?? []), [data.roleSets, draft?.roleSetIds])
  const matrixRows = useMemo(() => permissionMatrixRows(grants.permissions, grants.scopedPermissions), [grants])
  const problem = user && draft && dirty ? userDraftProblem(user, draft) : null
  useReportUnsavedChanges(`user-edit-${row.key}`, dirty)
  const personSlot = useMemo(() => ({ individualId: user?.individualId ?? null, employeeId: user?.employee?.id ?? null }), [user])

  function change(next: UserDraft) {
    setDraft(next)
    setStatus(null)
    onDirtyChange?.(Boolean(saved && !sameUserDraft(saved, next)))
  }

  async function run(action: () => Promise<UserSavedData>, words: string | ((reply: UserSavedData) => string)): Promise<void> {
    setBusy(true)
    setError(null)
    try {
      const reply = await action()
      const message = typeof words === 'string' ? words : words(reply)
      setConfirm(null)
      setStatus(message)
      onDirtyChange?.(false)
      onSaved(reply, message)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The change was not saved.')
    } finally {
      setBusy(false)
    }
  }

  /** The result of an invitation, naming the address it really went to (read from the reply, not from this page). */
  function invitedWords(reply: UserSavedData): string {
    const sent = reply.users.invites.find((candidate) => candidate.id === reply.invitation?.inviteId)
    return invitationMessage(sent?.email ?? row.email, Boolean(reply.invitation?.emailSent))
  }

  function save() {
    if (!user || !draft) return
    void run(() => updateUser(user.id, updateBodyFromDraft(user, draft)), 'User changes saved.')
  }

  /** Save user: asks first when the save would clear the bar admissions. */
  function requestSave() {
    if (user && draft && clearsBarAdmissions(user, draft)) setConfirm('clear-admissions')
    else save()
  }

  const resendDays = Number(days)
  const daysOk = Number.isInteger(resendDays) && resendDays >= 1 && resendDays <= 30
  const canSave = Boolean(user && draft && dirty && !busy && !problem)
  const deactivateLockedReason = !user
    ? 'No account.'
    : user.accountStatus === 'deactivated'
      ? 'This account is already deactivated.'
      : statusLocked
        ? 'Super Admin and your own status cannot be changed here.'
        : dirty
          ? 'Save or undo the changes first.'
          : null

  const tabs: MenuStyleOneItem[] =
    user && draft
      ? [
          {
            id: 'individual',
            label: 'Individual',
            card: (
              <section className={LAYOUT_STYLES.section} data-kr-id="individual-bio-component">
                {/* Account identity: Staff Code (employees) and User Status */}
                <div className={LAYOUT_STYLES.row} data-kr-element="user-individual-account-row">
                  {user.employee ? (
                    <label className={LAYOUT_STYLES.field} title="Staff Code is required for users with the Staff role.">
                      <span className={STYLES.label}>Staff Code</span>
                      <input className={`${STYLES.field} ${STYLES.staffCode}`} disabled={busy} maxLength={4} onChange={(event) => change({ ...draft, staffCode: event.target.value.toUpperCase() })} placeholder="e.g. KRU1" value={draft.staffCode} />
                    </label>
                  ) : null}
                  <label className={LAYOUT_STYLES.field} title={statusLocked ? 'Super Admin and your own status cannot be changed here' : 'User account status'}>
                    <span className={STYLES.label}>User Status</span>
                    <select className={STYLES.field} disabled={busy || statusLocked} onChange={(event) => change({ ...draft, accountStatus: event.target.value as UserDraft['accountStatus'] })} value={draft.accountStatus}>
                      <option value="active">Active</option>
                      <option value="pending">Pending</option>
                      <option value="deactivated">Inactive</option>
                    </select>
                  </label>
                  {/* FB-0008: the billing rate class that fills this person's new time entries */}
                  <label className={LAYOUT_STYLES.field} data-kr-element="user-default-rate-class" title="Fills the rate of this person's new time entries. The classes are in Firm Settings → Billing Rates.">
                    <span className={STYLES.label}>Default rate</span>
                    <select className={STYLES.field} disabled={busy} onChange={(event) => change({ ...draft, defaultRateClassId: event.target.value })} value={draft.defaultRateClassId}>
                      <option value="">None</option>
                      {(data.rateClasses ?? [])
                        .filter((item) => item.active || item.id === draft.defaultRateClassId)
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {billingRateClassLabel(item)}
                            {item.active ? '' : ' (off)'}
                          </option>
                        ))}
                    </select>
                  </label>
                  {/* Practice accounts (web patch 698; docs/19, stage 4): the person's own, or the button that makes one */}
                  <UserPracticeAccount data={data} disabled={busy || dirty} disabledReason={dirty ? 'Save or undo the changes first.' : null} user={user} onMade={onSaved} />
                </div>

                {/* Employment details: title, enrollment, attorney flag and bar admissions */}
                <details open>
                  <summary className={STYLES.summary}>Employment details</summary>
                  <div className={LAYOUT_STYLES.employment}>
                    <div className={LAYOUT_STYLES.row}>
                      {user.employee ? (
                        <label className={LAYOUT_STYLES.field}>
                          <span className={STYLES.label}>Professional title</span>
                          <input className={`${STYLES.field} ${STYLES.jobTitle}`} disabled={busy} maxLength={120} onChange={(event) => change({ ...draft, jobTitle: event.target.value })} value={draft.jobTitle} />
                        </label>
                      ) : (
                        <button className={STYLES.ghostButton} data-kr-action="enroll-employee" disabled={busy || dirty} onClick={() => setConfirm('enroll')} title={dirty ? 'Save or undo the changes first.' : undefined} type="button">
                          Enroll as Employee
                        </button>
                      )}
                      {user.individualId ? (
                        <label className={LAYOUT_STYLES.field} title="Attorneys have Bar Admissions.">
                          <input checked={draft.isAttorney} disabled={busy} onChange={(event) => change({ ...draft, isAttorney: event.target.checked })} type="checkbox" />
                          <span className={STYLES.label}>Attorney</span>
                        </label>
                      ) : null}
                    </div>
                    {draft.isAttorney ? (
                      <BarAdmissionsEditor admissions={draft.barAdmissions} disabled={busy} employeeNumber={user.employee?.employeeNumber ?? null} onChange={(barAdmissions) => change({ ...draft, barAdmissions })} />
                    ) : null}
                    {user.employee && employeeDocuments ? employeeDocuments : null}
                  </div>
                </details>
              </section>
            ),
          },
          { id: 'security', label: 'Security', card: <UserSecurityTab user={user} /> },
          {
            id: 'roles',
            label: 'Roles',
            card: (
              <div className={LAYOUT_STYLES.body} data-kr-id="roles-component">
                <div className={LAYOUT_STYLES.section}>
                  <h5 className={STYLES.sectionTitle}>Role sets ({draft.roleSetIds.length})</h5>
                  <div className={`${LAYOUT_STYLES.roleList} ${STYLES.roleList}`} data-kr-element="user-role-sets">
                    {data.roleSets
                      .filter((roleSet) => roleSet.isAssignable || draft.roleSetIds.includes(roleSet.id))
                      .map((roleSet) => {
                        const held = draft.roleSetIds.includes(roleSet.id)
                        return (
                          <div className={`${LAYOUT_STYLES.roleRow} ${STYLES.roleRow}`} key={roleSet.id}>
                            <input aria-label={`Hold ${roleSet.label}`} checked={held} disabled={busy} onChange={() => change(toggleRoleSet(draft, roleSet.id))} type="checkbox" />
                            <span>{roleSet.label}</span>
                            <span className={STYLES.roleKind}>{roleSet.isSystem ? 'Built in' : 'Custom'}</span>
                            <label className={STYLES.primary} title="Primary role set">
                              <input aria-label={`${roleSet.label} is primary`} checked={held && draft.primaryRoleSetId === roleSet.id} disabled={busy || !held} name={`primary-${user.id}`} onChange={() => change({ ...draft, primaryRoleSetId: roleSet.id })} type="radio" />
                              Primary
                            </label>
                          </div>
                        )
                      })}
                  </div>
                </div>
                <PermissionMatrix description="Effective permissions are additive across the ticked role sets." krId="user-effective-permissions" rows={matrixRows} />
              </div>
            ),
          },
          { id: 'notifications', label: 'Notifications', card: <UserNotificationsTab /> },
          { id: 'danger-zone', label: 'Danger zone', card: <UserDangerZoneTab busy={busy} lockedReason={deactivateLockedReason} onDeactivate={() => setConfirm('deactivate')} /> },
        ]
      : []

  return (
    <section aria-label="Selected user" className={`${LAYOUT_STYLES.card} ${STYLES.card}`} data-kr-element="selected-user-card" data-kr-id="user-edit-card-shell" data-kr-record-id={row.key}>
      <PersonSlotContext.Provider value={personSlot}>
      {user?.individualId && personSummary ? (
        <>
          {/* The person's identity card, then the account's status line and Close */}
          {personSummary}
          <div className={LAYOUT_STYLES.topRow} data-kr-element="user-account-status-row">
            <span className={STYLES.meta}>
              {row.email} · {row.status}
              {user.employee?.employeeNumber ? ` · Employee #${user.employee.employeeNumber}` : ''}
            </span>
            <button aria-label="Close" className={STYLES.ghostButton} data-kr-element="selected-user-close-button" onClick={onClose} title="Close and return to Users" type="button">
              Close
            </button>
          </div>
        </>
      ) : (
        <UserIdentityHeader busy={busy} email={row.email} name={row.name} onClose={onClose} status={row.status} user={user} />
      )}

      {/* The invitation, when there is one */}
      {invite ? (
        <div className={`${LAYOUT_STYLES.section} ${STYLES.inviteBox}`} data-kr-element="selected-invite-card">
          <div className={LAYOUT_STYLES.row}>
            <h5 className={STYLES.sectionTitle}>Invitation</h5>
            <span className={STYLES.pill}>{STATUS_WORDS[invite.displayStatus]}</span>
            <span className={STYLES.meta}>
              {invite.roleSetLabel ? `${invite.roleSetLabel} · ` : ''}Expires {formatDate(invite.expiresAt)}
              {invite.sentAt ? ` · Sent ${formatDate(invite.sentAt)}` : ' · Email not sent'}
              {invite.email.toLowerCase() !== row.email.toLowerCase() ? ` · Made for the earlier address ${invite.email}` : ''}
            </span>
          </div>
          <div className={LAYOUT_STYLES.row}>
            <label className={LAYOUT_STYLES.field}>
              <span className={STYLES.label}>Resend expires in</span>
              <input aria-label="Resend expires in days" className={`${STYLES.field} ${STYLES.days}`} disabled={busy} max={30} min={1} onChange={(event) => setDays(event.target.value)} type="number" value={days} />
              <span className={STYLES.meta}>days</span>
            </label>
            <button className={STYLES.ghostButton} data-kr-action="resend-invite" disabled={busy || !daysOk} onClick={() => void run(() => resendInvite(invite.id, resendDays), invitedWords)} title={`Send a new invitation to ${row.email}`} type="button">
              Resend request
            </button>
            {invite.displayStatus === 'pending' ? (
              <button className={STYLES.dangerButton} data-kr-action="cancel-invite" disabled={busy} onClick={() => void run(() => cancelInvite(invite.id), 'Invitation cancelled.')} type="button">
                Cancel invite
              </button>
            ) : (
              <button className={STYLES.dangerButton} data-kr-action="delete-invite" disabled={busy} onClick={() => setConfirm('delete-invite')} type="button">
                Delete stale request
              </button>
            )}
          </div>
        </div>
      ) : null}

      {/* Waiting with no invitation: send one, to the account's email now (web patch 644) */}
      {user && !invite && user.accountStatus === 'pending' ? (
        <div className={`${LAYOUT_STYLES.section} ${STYLES.inviteBox}`} data-kr-element="send-invitation-card">
          <div className={LAYOUT_STYLES.row}>
            <h5 className={STYLES.sectionTitle}>Invitation</h5>
            <span className={STYLES.pill}>None</span>
            <span className={STYLES.meta}>This person cannot sign in yet. {row.email} must be their main Google address.</span>
          </div>
          <div className={LAYOUT_STYLES.row} data-kr-element="send-invitation-row">
            <label className={LAYOUT_STYLES.field}>
              <span className={STYLES.label}>Expires in</span>
              <input aria-label="Invitation expires in days" className={`${STYLES.field} ${STYLES.days}`} disabled={busy} max={30} min={1} onChange={(event) => setDays(event.target.value)} type="number" value={days} />
              <span className={STYLES.meta}>days</span>
            </label>
            <button className={STYLES.ghostButton} data-kr-action="send-invitation" disabled={busy || !daysOk} onClick={() => void run(() => inviteExistingUser(user.id, resendDays), invitedWords)} title={`Send an invitation to ${row.email}`} type="button">
              Send invitation
            </button>
          </div>
        </div>
      ) : null}

      {/* The account's five tabs, then one Save user for all of them */}
      {user && draft ? (
        <>
          <MenuStyleOne props={{ items: tabs, activeItemId: tab, onActiveItemChange: setTab, ariaLabel: 'User account', idPrefix: `user-edit-${user.id}`, menuKrId: 'user-edit-tabs' }} />
          <div className={LAYOUT_STYLES.footer} data-kr-element="user-save-row">
            {dirty ? <p className={STYLES.notice}>{problem ?? 'Changes are not saved yet. Click Save user to apply them.'}</p> : null}
            {dirty && saved ? (
              <button className={STYLES.ghostButton} disabled={busy} onClick={() => change(saved)} type="button">
                Undo changes
              </button>
            ) : null}
            <SaveButton dataKrElement="save-user" disabledText="Save user" onClick={requestSave} state={busy ? 'Saving' : canSave ? 'Can Save' : 'Disabled'} text="Save user" updatingText="Saving..." />
          </div>
        </>
      ) : null}

      {status ? <p className={STYLES.status}>{status}</p> : null}
      {error && !confirm ? <p className={STYLES.error}>{error}</p> : null}

      <U6ConfirmationDialog
        busy={busy}
        busyLabel="Deleting..."
        confirmLabel="Delete stale request"
        description="Delete this stale invitation row? This removes it from the pending-invite view."
        error={confirm === 'delete-invite' && error ? error : ''}
        onCancel={() => setConfirm(null)}
        onConfirm={() => invite && void run(() => deleteInvite(invite.id), 'Stale invitation deleted.')}
        open={confirm === 'delete-invite'}
        title="Delete invitation?"
      />
      <U6ConfirmationDialog
        busy={busy}
        busyLabel="Registering as employee..."
        confirmLabel="Enroll as Employee"
        description="Register this user as an Employee and assign the Staff role while preserving any existing Super Admin access."
        error={confirm === 'enroll' && error ? error : ''}
        onCancel={() => setConfirm(null)}
        onConfirm={() => user && void run(() => enrollEmployee(user.id), 'Employee enrollment saved.')}
        open={confirm === 'enroll'}
        title="Enroll as Employee?"
      />
      <U6ConfirmationDialog
        busy={busy}
        busyLabel="Saving..."
        confirmLabel="Clear and Save"
        description="Turning off IsAttorney will clear the current bar-admission records when you save. Continue?"
        error={confirm === 'clear-admissions' && error ? error : ''}
        onCancel={() => setConfirm(null)}
        onConfirm={save}
        open={confirm === 'clear-admissions'}
        title="Clear Bar Admissions?"
      />
      <U6ConfirmationDialog
        busy={busy}
        busyLabel="Deactivating..."
        confirmLabel="Deactivate"
        description={`Deactivate ${row.name}? They can no longer sign in, and their open sessions end now. The employee record is retained.`}
        error={confirm === 'deactivate' && error ? error : ''}
        onCancel={() => setConfirm(null)}
        onConfirm={() => user && saved && void run(() => updateUser(user.id, updateBodyFromDraft(user, { ...saved, accountStatus: 'deactivated' })), 'User deactivated.')}
        open={confirm === 'deactivate'}
        title="Deactivate user?"
      />
      </PersonSlotContext.Provider>
    </section>
  )
}
