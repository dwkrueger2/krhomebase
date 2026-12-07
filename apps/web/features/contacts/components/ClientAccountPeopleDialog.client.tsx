'use client'
// file: apps/web/features/contacts/components/ClientAccountPeopleDialog.client.tsx
/**
 * Account people (web patch 673; API patch 116, repository patch 137; the requester's plan, approved Dec 7, 2026):
 * who belongs to a client account besides its own contact, what each is to it, who receives the bills and who signs
 * the engagement letter. Opened from the contact card's People button (a client) and from a membership pill.
 *
 * - A joint account (a married couple): every person is a row and exactly one is Primary.
 * - An estate or a trust: the estate is the client; its Executor, Administrator or Trustee is a row (named "in
 *   capacity"); beneficiaries are not clients and are not added here.
 * - A person's account becomes a joint account with **Make joint account**: the person becomes the Primary row and the
 *   name is suggested ("Brian Yeang and Jennifer Yeang"); the number, the matters and the billing stay.
 *
 * The rules are in `clientAccountDraft.ts` (pure); the list's sentences are the contracts' `clientMembersProblems`,
 * shared with the API. Nothing is saved until **Save Changes** (Signal Orange, place kept, shown only while the
 * draft differs). Leaving with changes asks "Leave without saving?" (Leave, Stay); Log out asks too
 * (`useReportUnsavedChanges`). Saves go to the live database, also under `pnpm dev`.
 *
 * **Before the account exists (web patch 676; the requester, Dec 7, 2026: "the People Button for the Create/Edit
 * dialogs"):** the contact editor opens this dialog with `pending` (a contact being made a client, in create mode or
 * by ticking Is Client): nothing is read or saved here; **Keep Changes** hands the rows back (`onKeep`), and the editor
 * saves them once the account is made. Make joint account and the account name wait until the account exists.
 *
 * Styling decision: a portal dialog with component-local `STYLES` and `LAYOUT_STYLES` maps (AGENTS_05), the same
 * look as `BillToDialog`; dense rows per the Density Contract; no CSS file.
 */

import { CLIENT_MEMBER_ROLE_LABELS, CLIENT_MEMBER_ROLES, type ClientAccountData, type ClientMemberRole } from '@krhomebase/contracts'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { rankContacts } from '../applicationSearchRank'
import { accountBody, accountDraftChanged, accountDraftOf, accountDraftProblems, draftAccountType, jointName, startJoint, withMember, withPrimary, type AccountDraft, type AccountMemberDraft } from '../clientAccountDraft'
import { ContactApiError, fetchClientAccount, saveClientAccount } from '../contactEdits.client'
import { useOptionalDataStore } from '../DataStoreProvider.client'
import type { KRContactRecord } from '../types'

const NO_CONTACTS: readonly KRContactRecord[] = []

/** Letters typed before the contact list is searched. */
const MIN_SEARCH = 2

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  backdrop: 'bg-[rgba(15,23,42,0.42)]',
  dialog: 'rounded-[4px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) shadow-[0_18px_50px_rgba(27,35,48,0.28)]',
  header: 'border-b border-(--kr-theme-line) bg-(--kr-theme-muted-surface)',
  footer: 'border-t border-(--kr-theme-line)',
  title: 'm-0 text-[14px] font-[850] leading-[1.2] text-(color:--kr-theme-text)',
  subtitle: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  label: 'text-[12px] font-[700] text-(color:--kr-theme-text)',
  field:
    'min-h-[24px] px-[6px] py-[2px] w-full min-w-0 rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12.5px] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-accent)',
  table: 'w-full border-collapse text-[12.5px] leading-tight text-(color:--kr-theme-text)',
  headCell: 'border-b border-(--kr-theme-line) text-center text-[11px] font-[800] uppercase tracking-[0.04em] text-(color:--kr-theme-text-muted)',
  cell: 'border-b border-(--kr-theme-line)',
  name: 'font-[700]',
  code: 'text-[10.5px] text-(color:--kr-theme-text-muted)',
  deceased: 'text-[10.5px] font-[700] text-(color:--kr-theme-text-muted)',
  select: 'min-h-[22px] px-[2px] py-0 w-full rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] text-(color:--kr-theme-text)',
  iconButton: 'cursor-pointer rounded-[2px] border-0 bg-transparent text-(color:--kr-theme-text-muted) hover:text-(color:--kr-theme-danger)',
  list: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) shadow-[0_6px_18px_rgba(16,42,58,0.18)]',
  option: 'px-[6px] py-[2px] w-full cursor-pointer border-0 bg-transparent text-left text-[12px] leading-tight text-(color:--kr-theme-text) hover:bg-(--kr-theme-table-row-hover)',
  optionDetail: 'text-[10.5px] text-(color:--kr-theme-text-muted)',
  none: 'px-[6px] py-[2px] text-[11px] text-(color:--kr-theme-text-muted)',
  hint: 'm-0 text-[11px] leading-[1.3] text-(color:--kr-theme-text-muted)',
  problem: 'm-0 text-[12px] font-[600] text-(color:--kr-theme-danger)',
  // The brightest button, shown only while something changed (Unsaved Changes Standard).
  saveButton: 'min-h-[24px] px-[10px] py-[2px] cursor-pointer rounded-[3px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[11px] font-[800] text-white disabled:cursor-not-allowed disabled:opacity-60',
  secondaryButton: 'min-h-[24px] px-[8px] py-[2px] cursor-pointer rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[11px] font-[700] text-(color:--kr-theme-text)',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  // Above the contact editor and the record panel (880); under U6ConfirmationDialog opened from it.
  backdrop: 'p-[10px] pt-[10vh] fixed inset-0 z-[1100] grid items-start justify-center overflow-y-auto',
  dialog: 'relative w-[680px] max-w-[calc(100vw-20px)]',
  header: 'px-[10px] py-[6px] gap-[8px] flex items-start justify-between',
  body: 'p-[10px] gap-[6px] grid',
  fieldRow: 'gap-x-[3px] grid grid-cols-[80px_minmax(0,1fr)] items-center',
  headCell: 'px-[4px] py-[2px]',
  cell: 'px-[4px] py-[1px] align-middle',
  centerCell: 'px-[4px] py-[1px] text-center align-middle',
  nameCell: 'gap-x-[4px] flex flex-wrap items-baseline',
  control: 'relative min-w-0',
  list: 'mt-[2px] py-[2px] absolute top-full right-0 left-0 z-10 grid max-h-[180px] overflow-y-auto',
  option: 'gap-[4px] flex items-baseline',
  footer: 'px-[10px] py-[6px] gap-[6px] flex items-center justify-end',
  leftActions: 'mr-auto gap-[6px] flex items-center',
  icon: 'size-[14px]',
  spinner: 'p-[10px] flex justify-center',
} as const

/** Props for {@link ClientAccountPeopleDialog}. */
export interface ClientAccountPeopleDialogProps {
  /** The client account (`client.id`); left out with `pending`. */
  clientId?: string
  /** An account not saved yet (`pendingAccount`): nothing is read or saved; Keep Changes calls `onKeep`. */
  pending?: ClientAccountData
  /** With `pending`: the rows chosen (the editor saves them after the account is made). */
  onKeep?: (members: AccountMemberDraft[]) => void
  /** Read only: the table shows, nothing changes. */
  readOnly?: boolean
  onClose: () => void
  /** After a save, with the account as saved (the caller refreshes the contact list). */
  onSaved?: (account: ClientAccountData) => void
}

/** Renders the Account people dialog for one client account. */
export default function ClientAccountPeopleDialog({ clientId = '', pending, onKeep, readOnly = false, onClose, onSaved }: ClientAccountPeopleDialogProps) {
  const store = useOptionalDataStore()
  const contacts = store?.contacts ?? NO_CONTACTS
  const [account, setAccount] = useState<ClientAccountData | null>(null)
  const [draft, setDraft] = useState<AccountDraft | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [query, setQuery] = useState('')
  const [listOpen, setListOpen] = useState(false)

  useEffect(() => {
    // An account not saved yet is shown as given; nothing is read.
    if (pending) {
      setAccount(pending)
      setDraft(accountDraftOf(pending))
      return undefined
    }
    let live = true
    fetchClientAccount(clientId)
      .then((read) => {
        if (!live) return
        setAccount(read)
        setDraft(accountDraftOf(read))
      })
      .catch((error: unknown) => live && setLoadError(error instanceof Error ? error.message : 'The account could not be read.'))
    return () => {
      live = false
    }
    // `pending` is read once, when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId])

  const dirty = Boolean(account && draft && accountDraftChanged(account, draft))
  const problems = account && draft ? accountDraftProblems(account, draft) : []
  const accountType = account && draft ? draftAccountType(account, draft) : 'individual'
  const matches = useMemo(() => (listOpen && query.trim().length >= MIN_SEARCH ? rankContacts(query, contacts).slice(0, 8) : []), [contacts, listOpen, query])
  useReportUnsavedChanges('client-account-people', dirty)

  // Escape leaves (and asks first when something changed); a press another handler used is skipped.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (leaving) setLeaving(false)
      else if (dirty) setLeaving(true)
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dirty, leaving, onClose])

  if (typeof document === 'undefined') return null

  function change(next: AccountDraft): void {
    setDraft(next)
    setSaveError(null)
  }
  function changeMember(contactId: string, patch: Partial<AccountMemberDraft>): void {
    if (!draft) return
    change({ ...draft, members: draft.members.map((member) => (member.contactId === contactId ? { ...member, ...patch } : member)) })
  }
  function add(contact: KRContactRecord): void {
    if (!draft || !account) return
    if (accountType !== 'group' && contact.id === account.ownerId) return
    const next = withMember(draft, contact, accountType)
    // A joint account's name follows its people until it is typed by hand.
    const named = draft.makeJoint && draft.displayName === jointName(draft.members) ? { ...next, displayName: jointName(next.members) } : next
    change(named)
    setQuery('')
    setListOpen(false)
  }
  function makeJoint(): void {
    if (!draft || !account) return
    const owner = contacts.find((contact) => contact.id === account.ownerId)
    change(startJoint(account, draft, { code: owner?.icid ?? null, dateOfDeath: owner?.dateOfDeath ?? null }))
  }
  function leave(): void {
    if (dirty) setLeaving(true)
    else onClose()
  }
  async function save(): Promise<void> {
    if (!account || !draft || problems.length || saving) return
    if (pending) {
      onKeep?.(draft.members)
      onClose()
      return
    }
    setSaving(true)
    setSaveError(null)
    try {
      const saved = await saveClientAccount(account.id, accountBody(account, draft))
      setAccount(saved)
      setDraft(accountDraftOf(saved))
      void store?.refresh()
      onSaved?.(saved)
    } catch (error) {
      setSaveError(error instanceof ContactApiError || error instanceof Error ? error.message : 'The account could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  const typeWords = draft?.makeJoint ? 'Joint account (when saved)' : account?.typeLabel ?? ''
  const dialog = (
    <div aria-labelledby="client-account-people-title" aria-modal="true" className={`${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`} data-kr-id="client-account-people-dialog" data-kr-theme-scope="krhomebase" role="dialog">
      <section className={`${LAYOUT_STYLES.dialog} ${STYLES.dialog}`}>
        {/* Header: the account, its number and its kind. */}
        <header className={`${LAYOUT_STYLES.header} ${STYLES.header}`}>
          <div>
            <h2 className={STYLES.title} id="client-account-people-title">Account people</h2>
            <p className={STYLES.subtitle}>{pending ? `New client account · ${account?.displayName ?? ''} · ${typeWords} · saved with the contact` : account ? `Client ${account.clientNumber} · ${account.displayName} · ${typeWords}` : 'Reading the account...'}</p>
          </div>
          <button aria-label="Close Account people" className={STYLES.secondaryButton} data-kr-action="client-account-people-close" type="button" onClick={leave}>Close</button>
        </header>
        {!account || !draft ? (
          <div className={LAYOUT_STYLES.spinner}>
            {loadError ? <p className={STYLES.problem} role="alert">{loadError}</p> : <RainbowBusySpinner busy hideWhenIdle={false} label="Reading the account..." size={16} />}
          </div>
        ) : (
          <div className={LAYOUT_STYLES.body}>
            {/* Name row: a joint account's name ("Brian Yeang and Jennifer Yeang"); an estate "Estate of ..., Deceased". */}
            {accountType !== 'individual' && !pending ? (
              <div className={LAYOUT_STYLES.fieldRow} data-kr-element="client-account-name-row">
                <label className={STYLES.label} htmlFor="client-account-name">Account name</label>
                <input className={STYLES.field} disabled={readOnly} id="client-account-name" maxLength={200} value={draft.displayName} onChange={(event) => change({ ...draft, displayName: event.target.value })} />
              </div>
            ) : null}
            {/* Members table: one row per person or business; the account's own contact is listed only in a joint account. */}
            <table className={STYLES.table} data-kr-element="client-account-members">
              <thead>
                <tr>
                  <th className={`${LAYOUT_STYLES.headCell} ${STYLES.headCell}`}>Person</th>
                  <th className={`${LAYOUT_STYLES.headCell} ${STYLES.headCell}`}>Role</th>
                  {accountType === 'group' ? <th className={`${LAYOUT_STYLES.headCell} ${STYLES.headCell}`}>Primary</th> : null}
                  <th className={`${LAYOUT_STYLES.headCell} ${STYLES.headCell}`}>Receives bills</th>
                  <th className={`${LAYOUT_STYLES.headCell} ${STYLES.headCell}`}>Signs</th>
                  <th className={`${LAYOUT_STYLES.headCell} ${STYLES.headCell}`}><span className="sr-only">Remove</span></th>
                </tr>
              </thead>
              <tbody>
                {draft.members.length === 0 ? (
                  <tr>
                    <td className={`${LAYOUT_STYLES.cell} ${STYLES.cell} ${STYLES.hint}`} colSpan={6}>{account.ownerName ? `Only ${account.ownerName}, the account's own contact.` : 'Nobody is listed yet.'}</td>
                  </tr>
                ) : null}
                {draft.members.map((member) => (
                  <tr data-kr-element="client-account-member-row" key={member.contactId}>
                    <td className={`${LAYOUT_STYLES.cell} ${STYLES.cell}`}>
                      <span className={LAYOUT_STYLES.nameCell}>
                        <span className={STYLES.name}>{member.name}</span>
                        {member.code ? <span className={STYLES.code}>{member.code}</span> : null}
                        {member.dateOfDeath ? <span className={STYLES.deceased}>Deceased</span> : null}
                      </span>
                    </td>
                    <td className={`${LAYOUT_STYLES.cell} ${STYLES.cell}`}>
                      <select aria-label={`${member.name}'s role`} className={STYLES.select} disabled={readOnly} value={member.role} onChange={(event) => changeMember(member.contactId, { role: event.target.value as ClientMemberRole })}>
                        {CLIENT_MEMBER_ROLES.map((role) => (
                          <option key={role} value={role}>{CLIENT_MEMBER_ROLE_LABELS[role]}</option>
                        ))}
                      </select>
                    </td>
                    {accountType === 'group' ? (
                      <td className={`${LAYOUT_STYLES.centerCell} ${STYLES.cell}`}>
                        <input aria-label={`${member.name} is Primary`} checked={member.isPrimary} disabled={readOnly} name="client-account-primary" type="radio" onChange={() => change(withPrimary(draft, member.contactId))} />
                      </td>
                    ) : null}
                    <td className={`${LAYOUT_STYLES.centerCell} ${STYLES.cell}`}>
                      <input aria-label={`${member.name} receives bills`} checked={member.receivesBills} disabled={readOnly || Boolean(member.dateOfDeath && !member.receivesBills)} type="checkbox" onChange={(event) => changeMember(member.contactId, { receivesBills: event.target.checked })} />
                    </td>
                    <td className={`${LAYOUT_STYLES.centerCell} ${STYLES.cell}`}>
                      <input aria-label={`${member.name} signs the engagement letter`} checked={member.signsEngagement} disabled={readOnly} type="checkbox" onChange={(event) => changeMember(member.contactId, { signsEngagement: event.target.checked })} />
                    </td>
                    <td className={`${LAYOUT_STYLES.centerCell} ${STYLES.cell}`}>
                      {readOnly || (draft.makeJoint && member.contactId === account.ownerId) ? null : (
                        <button aria-label={`Take ${member.name} off the account`} className={STYLES.iconButton} title={`Take ${member.name} off the account (the record of their membership is kept)`} type="button" onClick={() => change({ ...draft, members: draft.members.filter((row) => row.contactId !== member.contactId) })}>
                          <KRHomebaseIcon className={LAYOUT_STYLES.icon} name="close" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {/* Add row: search the contacts the browser holds; nothing is sent while typing. */}
            {readOnly ? null : (
              <div className={LAYOUT_STYLES.fieldRow} data-kr-element="client-account-add-row">
                <label className={STYLES.label} htmlFor="client-account-add">Add person</label>
                <div className={LAYOUT_STYLES.control}>
                  <input
                    aria-autocomplete="list"
                    aria-expanded={listOpen && query.trim().length >= MIN_SEARCH}
                    autoComplete="off"
                    className={STYLES.field}
                    id="client-account-add"
                    placeholder="Search contacts by name, email or number"
                    role="combobox"
                    value={query}
                    onBlur={() => setListOpen(false)}
                    onChange={(event) => {
                      setQuery(event.target.value)
                      setListOpen(true)
                    }}
                    onFocus={() => setListOpen(true)}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape' && listOpen && query) {
                        // Close the list only; the dialog's own Escape waits for the next press.
                        event.preventDefault()
                        setListOpen(false)
                        setQuery('')
                      }
                      if (event.key === 'Enter' && matches[0]) {
                        event.preventDefault()
                        add(matches[0])
                      }
                    }}
                  />
                  {listOpen && query.trim().length >= MIN_SEARCH ? (
                    <div className={`${LAYOUT_STYLES.list} ${STYLES.list}`} data-kr-element="client-account-add-results" role="listbox">
                      {matches.length ? (
                        matches.map((contact) => (
                          <button
                            aria-selected={false}
                            className={`${LAYOUT_STYLES.option} ${STYLES.option}`}
                            key={contact.id}
                            role="option"
                            type="button"
                            onMouseDown={(event) => {
                              event.preventDefault()
                              add(contact)
                            }}
                          >
                            <span>{contact.displayName}</span>
                            <span className={STYLES.optionDetail}>{[contact.clientNumber ? `Client ${contact.clientNumber}` : 'Not a client', contact.email ?? ''].filter(Boolean).join(' · ')}</span>
                          </button>
                        ))
                      ) : (
                        <span className={STYLES.none}>{contacts.length ? 'No contact matches.' : 'The contact list is not loaded yet.'}</span>
                      )}
                    </div>
                  ) : null}
                </div>
              </div>
            )}
            <p className={STYLES.hint}>
              {accountType === 'entity'
                ? 'An estate or trust is the client. List its Executor, Administrator or Trustee here; beneficiaries are not clients and are not added.'
                : accountType === 'group'
                  ? 'Each person is a client on this one account. The Primary person is named first; bills go to everyone ticked.'
                  : 'The account is this person’s. To bill a couple together, make it a joint account.'}
            </p>
            {problems.map((problem) => (
              <p className={STYLES.problem} key={problem} role="alert">{problem}</p>
            ))}
            {saveError ? <p className={STYLES.problem} role="alert">{saveError}</p> : null}
          </div>
        )}
        {/* Actions: Make joint account on the left; Cancel and Save Changes (while changed) on the right. */}
        <footer className={`${LAYOUT_STYLES.footer} ${STYLES.footer}`}>
          <div className={LAYOUT_STYLES.leftActions}>
            {!readOnly && !pending && account?.clientType === 'individual' && draft && !draft.makeJoint ? (
              <button className={STYLES.secondaryButton} data-kr-action="client-account-make-joint" title="Make this person's account a joint account: the number, matters and billing stay" type="button" onClick={makeJoint}>Make joint account</button>
            ) : null}
            {saving ? <RainbowBusySpinner busy label="Saving..." size={14} /> : null}
          </div>
          <button className={STYLES.secondaryButton} data-kr-action="client-account-cancel" type="button" onClick={leave}>{dirty ? 'Cancel' : 'Close'}</button>
          {readOnly ? null : (
            <button className={`${STYLES.saveButton} ${dirty ? '' : 'invisible'}`} data-kr-action="client-account-save" disabled={saving || problems.length > 0} title={pending ? 'Keep these people; they are saved when the contact is saved' : undefined} type="button" onClick={() => void save()}>{pending ? 'Keep Changes' : 'Save Changes'}</button>
          )}
        </footer>
      </section>
      <U6ConfirmationDialog
        cancelLabel="Stay"
        confirmLabel="Leave"
        description="The account's people have changes that are not saved. Leave throws them away."
        onCancel={() => setLeaving(false)}
        onConfirm={onClose}
        open={leaving}
        title="Leave without saving?"
      />
    </div>
  )
  return createPortal(dialog, document.body)
}
