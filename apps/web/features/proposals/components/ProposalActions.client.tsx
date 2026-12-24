'use client'
// file: apps/web/features/proposals/components/ProposalActions.client.tsx
/**
 * The proposal buttons of a lead or a contact card, with their dialogs (docs/28, section 5; web patch 723; the
 * requester, Dec 24, 2026: "With PS the workstream and billing open up so that we can send invoices").
 *
 *  - **Send proposal** opens the client account with the next client number (or the number typed), so WorkStream,
 *    invoices, pay links and trust work, and makes a follow-up task (14 days ahead unless changed or left blank).
 *  - **Accept proposal** makes the account an ordinary client and the lead Won.
 *  - **Decline proposal** first reads what it will do and shows it: the proposal's own unpaid invoices are voided;
 *    invoices for recorded work, and any other open money, are listed and left for a person to act on. The account
 *    closes only when nothing is open.
 *
 * The caller gives the target (`leadProposalTarget`, `contactProposalTarget`) and draws the buttons in its own row.
 * Nothing is emailed here: the invoice is sent from Billing as usual.
 */

import { useState } from 'react'
import { PROPOSAL_FOLLOW_UP_DAYS, type ProposalCheckData, type ProposalData } from '@krhomebase/contracts'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import KRDatePicker from '@/components/ui/date-time/KRDatePicker.client'
import { addDays, firmToday } from '@/components/ui/date-time/dateTimeRules'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { acceptProposal, checkProposal, declineProposal, sendProposal } from '../api.client'
import { acceptedMessage, declinedMessage, openMoneyLines, proposalMoney, sentMessage, type ProposalTarget } from '../proposalWords'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  label: 'text-[11px] font-bold text-(color:--kr-theme-text)',
  input: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] leading-tight text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active)',
  hint: 'text-[11px] text-(color:--kr-theme-text-muted)',
  heading: 'text-[11px] font-extrabold text-(color:--kr-theme-text)',
  list: 'text-[12px] leading-tight text-(color:--kr-theme-text)',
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
  field: 'mt-[6px] gap-[3px] grid grid-cols-[96px_minmax(0,1fr)] items-center',
  input: 'px-[6px] py-[2px] min-h-[24px] w-full',
  number: 'max-w-[120px]',
  hint: 'm-0 col-start-2',
  loading: 'mt-[8px]',
  section: 'mt-[8px] gap-[2px] grid',
  text: 'm-0',
  list: 'm-0 pl-[16px]',
  reason: 'mt-[8px] px-[6px] py-[2px] min-h-[48px] w-full resize-y',
} as const

export interface ProposalActionsProps {
  target: ProposalTarget
  /** The buttons' look: the row they sit in owns it. */
  buttonClassName: string
  /** Called after a save with the sentence to show and what was saved. */
  onSaved: (message: string, data: ProposalData) => void
}

type OpenDialog = 'send' | 'accept' | 'decline' | null

/** Draws Send proposal, or Accept and Decline while one is out, and the dialog each opens. */
export default function ProposalActions({ buttonClassName, onSaved, target }: ProposalActionsProps) {
  const [open, setOpen] = useState<OpenDialog>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [clientNumber, setClientNumber] = useState('')
  const [accountName, setAccountName] = useState('')
  const [followUp, setFollowUp] = useState('')
  const [reason, setReason] = useState('')
  const [check, setCheck] = useState<ProposalCheckData | null>(null)

  /** Reads what a decline would do, for the dialog and again when the invoices changed meanwhile. */
  function readCheck(clientId: string): Promise<void> {
    setCheck(null)
    return checkProposal(clientId)
      .then(setCheck)
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'The account could not be read.'))
  }

  function start(dialog: Exclude<OpenDialog, null>): void {
    setError('')
    setClientNumber('')
    setAccountName(target.name)
    setFollowUp(addDays(firmToday(), PROPOSAL_FOLLOW_UP_DAYS))
    setReason('')
    setOpen(dialog)
    if (dialog === 'decline' && target.clientId) void readCheck(target.clientId)
  }

  async function run(save: () => Promise<{ message: string; data: ProposalData }>): Promise<void> {
    setBusy(true)
    setError('')
    try {
      const { data, message } = await save()
      setOpen(null)
      onSaved(message, data)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The proposal was not saved.')
      if (open === 'decline' && (caught as { code?: string }).code === 'PROPOSAL_CHANGED' && target.clientId) await readCheck(target.clientId)
    } finally {
      setBusy(false)
    }
  }

  const send = () =>
    run(async () => {
      const data = await sendProposal({
        ...(target.leadId ? { leadId: target.leadId } : { kind: target.contact!.kind, contactId: target.contact!.id }),
        ...(target.clientId ? {} : { ...(clientNumber.trim() ? { clientNumber: clientNumber.trim() } : {}), ...(accountName.trim() ? { displayName: accountName.trim() } : {}) }),
        followUpDueDate: followUp || null,
      })
      return { data, message: sentMessage(target.name, data) }
    })
  const accept = () =>
    run(async () => {
      const data = await acceptProposal(target.clientId!)
      return { data, message: acceptedMessage(target.name, data) }
    })
  const decline = () => {
    // Nothing is declined before the list of what it does was read; after a failed read, the button reads again.
    if (!check) {
      if (error && target.clientId) {
        setError('')
        void readCheck(target.clientId)
      }
      return
    }
    void run(async () => {
      const data = await declineProposal(target.clientId!, { voidInvoiceIds: check.voids.map((invoice) => invoice.id), ...(reason.trim() ? { reason: reason.trim() } : {}) })
      return { data, message: declinedMessage(target.name, data) }
    })
  }

  const account = target.clientNumber ? `account ${target.clientNumber}` : 'the account'
  const stays = check ? openMoneyLines(check) : []

  return (
    <>
      {target.sent && target.clientId ? (
        <>
          <button className={buttonClassName} data-kr-action="proposal-accept" type="button" onClick={() => start('accept')}>Accept proposal</button>
          <button className={buttonClassName} data-kr-action="proposal-decline" type="button" onClick={() => start('decline')}>Decline proposal</button>
        </>
      ) : (
        <button className={buttonClassName} data-kr-action="proposal-send" title="Open a client account for them, so WorkStream and billing work while the proposal is out" type="button" onClick={() => start('send')}>Send proposal</button>
      )}

      {/* Send proposal: the account's number and name (a new account only), then the follow-up date */}
      <U6ConfirmationDialog
        busy={busy}
        busyLabel="Opening the account..."
        confirmLabel="Mark proposal sent"
        description={target.clientId ? `This marks ${target.name} as Proposal Sent on ${account}, with WorkStream and billing. It sends no email.` : `This opens a client account for ${target.name}, so WorkStream and billing work while the proposal is out. It sends no email.`}
        error={error}
        krId="ProposalSend"
        open={open === 'send'}
        title={`Send a proposal to ${target.name}`}
        onCancel={() => setOpen(null)}
        onConfirm={() => void send()}
      >
        {target.clientId ? null : (
          <>
            <label className={LAYOUT_STYLES.field} data-kr-element="proposal-client-number-row">
              <span className={STYLES.label}>Client number</span>
              <input className={`${LAYOUT_STYLES.input} ${LAYOUT_STYLES.number} ${STYLES.input}`} disabled={busy} inputMode="numeric" maxLength={12} placeholder="Next free" value={clientNumber} onChange={(event) => setClientNumber(event.target.value)} />
            </label>
            <label className={LAYOUT_STYLES.field} data-kr-element="proposal-account-name-row">
              <span className={STYLES.label}>Account name</span>
              <input className={`${LAYOUT_STYLES.input} ${STYLES.input}`} disabled={busy} maxLength={300} value={accountName} onChange={(event) => setAccountName(event.target.value)} />
            </label>
          </>
        )}
        <div className={LAYOUT_STYLES.field} data-kr-element="proposal-follow-up-row">
          <span className={STYLES.label}>Follow up on</span>
          <KRDatePicker aria-label="Follow up on" disabled={busy} value={followUp} onChange={setFollowUp} />
          <span className={`${LAYOUT_STYLES.hint} ${STYLES.hint}`}>Makes a task for you. Clear it for no task.</span>
        </div>
      </U6ConfirmationDialog>

      <U6ConfirmationDialog
        busy={busy}
        busyLabel="Saving..."
        confirmLabel="Accept proposal"
        description={`${target.name} becomes an ordinary client on ${account}. The lead, when there is one, is marked Won.`}
        error={error}
        krId="ProposalAccept"
        open={open === 'accept'}
        title={`Did ${target.name} accept?`}
        onCancel={() => setOpen(null)}
        onConfirm={() => void accept()}
      />

      {/* Decline proposal: what is voided, what stays for a person, then the reason */}
      <U6ConfirmationDialog
        busy={busy}
        busyLabel="Saving..."
        confirmLabel="Decline proposal"
        description={`The lead, when there is one, is marked Lost. ${target.clientNumber ? `Number ${target.clientNumber} stays theirs.` : ''}`}
        error={error}
        krId="ProposalDecline"
        open={open === 'decline'}
        title={`Did ${target.name} decline?`}
        onCancel={() => setOpen(null)}
        onConfirm={decline}
      >
        {check ? (
          <>
            <div className={LAYOUT_STYLES.section} data-kr-element="proposal-decline-voids">
              <p className={`${LAYOUT_STYLES.text} ${STYLES.heading}`}>{check.voids.length ? 'These proposal invoices are voided' : 'No invoice is voided'}</p>
              {check.voids.length ? (
                <ul className={`${LAYOUT_STYLES.list} ${STYLES.list}`}>
                  {check.voids.map((invoice) => <li key={invoice.id}>Invoice {invoice.invoiceNumber ?? invoice.id}, {proposalMoney(invoice.balance)}</li>)}
                </ul>
              ) : null}
            </div>
            {stays.length ? (
              <div className={LAYOUT_STYLES.section} data-kr-element="proposal-decline-keeps">
                <p className={`${LAYOUT_STYLES.text} ${STYLES.heading}`}>These stay, for you to settle in Billing</p>
                <ul className={`${LAYOUT_STYLES.list} ${STYLES.list}`}>{stays.map((line) => <li key={line}>{line}</li>)}</ul>
              </div>
            ) : null}
            <p className={`${LAYOUT_STYLES.section} ${STYLES.hint}`}>{check.closes ? `Account ${check.clientNumber} is then closed.` : stays.length ? `Account ${check.clientNumber} stays open until that is settled.` : `Account ${check.clientNumber} is not changed.`}</p>
            <textarea aria-label="Reason (optional)" className={`${LAYOUT_STYLES.reason} ${STYLES.input}`} data-kr-element="proposal-decline-reason" disabled={busy} maxLength={1000} placeholder="Reason (optional), saved in the WorkStream" value={reason} onChange={(event) => setReason(event.target.value)} />
          </>
        ) : error ? null : (
          <div className={LAYOUT_STYLES.loading}><RainbowBusySpinner busy label="Reading the account..." size={14} /></div>
        )}
      </U6ConfirmationDialog>
    </>
  )
}
