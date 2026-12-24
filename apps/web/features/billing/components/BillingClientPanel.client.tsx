'use client'
// file: apps/web/features/billing/components/BillingClientPanel.client.tsx
/**
 * The screen of one open Billing client (`billing:<clientId>`, plan stage 2), in the workspace or a pop-out.
 * `app/page.tsx` hands it to the frame as the open-item screen for Billing; the frame tells it which client through
 * `useOpenItem()`. Port of the tab host in the old `KR-Billing/BillingPanel.client.tsx`.
 *
 *  - Menu Style One with the old six tabs: Billing Overview, Time & Fees, Invoices, Payments, Trust, Help.
 *  - The record comes from the session cache (`api.client.ts`): a client opened before shows at once; every write
 *    reloads it, and `useBillingProjection` redraws every tab from the server's copy.
 *  - A link in one tab can open another (an Overview row opens its invoice or payment; an entry's invoice link opens
 *    the Invoices tab with that invoice in the editor).
 *  - The menu label is refreshed from the record (`[501] Pat Sample`).
 *  - What the person may do comes from the record's `viewer` (the API's role lists): writing needs a billing write
 *    role; unlock, detach, void and payment void need a super admin.
 *
 * Writes go one route per action (plan difference 1). Not here yet: print and email (stage 5), Stripe (stage 6).
 * Billing part 7c (Nov 16, 2026): the Invoices and Payments tabs get the client id (`billing.client.id`) for the
 * invoice and receipt email dialogs, and posting a payment answers its id so the receipt can be emailed.
 * Billing part 7d (Nov 16, 2026): once the record has loaded, the client's online pay links load once per opening
 * (`refreshPayLinks`): a billing writer posts the paid links waiting first (the old Billing read did this as a side
 * effect; each is checked with Stripe and its receipt emailed), a reader only lists them. The Payments tab shows them.
 * Billing part 7e (Nov 16, 2026): a payment void passes the refund choice and answers the API's reply (the refund), and
 * a card payment's post carries its Stripe PaymentIntent (the Payments tab charges the card first).
 * Billing part 7f (Nov 16, 2026, `docs/API/Billing_Audit.md` section 5): the write buttons follow `viewer.canWrite`
 * (item 5): a billing reader gets Time & Fees and invoices read only, no New Invoice, lock, Send or Trust buttons, and no
 * statement or receipt email. A client the API does not know (`VALIDATION_CLIENT_NOT_FOUND`) shows the old "No billing
 * records are available for <name>." (old `BillingPanel:389-393`) instead of an error; the name comes from the data
 * store's billing client list.
 * Dec 3, 2026 (web patch 639): an address may open this client at one tab (`billingAddress.ts`).
 * Tax line (the requester, Nov 16, 2026): an invoice save sends the editor's `taxAmount` when the editor gives one;
 * left out, the API keeps the saved tax.
 * Billing plans (the requester, Dec 4, 2026; web patch 651): a seventh tab, Billing Plans (`BillingPlansTab`), after
 * Invoices; an invoice save sends the editor's plan parts (`planParts`, line and amount) when the invoice has any, and
 * the Invoices tab gets the plans for the printed progress table.
 * Plan invoices and office state (web patch 654, API patch 103): the save also sends the editor's amounts toward a
 * plan as a whole (`planAmounts`) and the invoice's own office ("Preferred Invoice State", `officeId`; null follows the
 * client's), each only when the editor gives it.
 */

import type { PaymentVoidData } from '@krhomebase/contracts'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useOpenItem, useShellNavigation } from '@/components/shell/shellNavigation'
import ClientOfficeSelect from './ClientOfficeSelect.client'
import { BillingClientLinkContext, BillingPracticeContext } from './BillingTabHeader.client'
import { PracticeBand } from '@/components/ui/PracticeMark.client'
import { writeShellHistory } from '@/components/shell/shellHistory'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import KRCloseCardButton from '@/components/ui/KRCloseCardButton.client'
import MenuStyleOne, { type MenuStyleOneProps } from '@/components/ui/MenuStyleOne.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { L } from '@/lib/KRUtilities'
import {
  BillingApiError,
  createInvoice,
  createPayment,
  createTimeEntry,
  createTrustEntry,
  createTrustRequest,
  deleteTimeEntry,
  loadBilling,
  peekBilling,
  refreshPayLinks,
  runInvoiceAction,
  updateInvoice,
  updateLedgerEntry,
  updateTimeEntry,
  moveUnderFee,
  removeFromFee,
  useBillingProjection,
  usePayLinks,
  voidPayment as voidPaymentCall,
  type InvoiceRecordAction,
} from '../api.client'
import { BILLING_TAB_PARAM, billingTabFromAddress, forgetRequestedBillingTab, onBillingTabRequest, requestedBillingTab } from '../billingAddress'
import { noChargeReasonOf } from '../noCharge'
import type { RemoveFromFeeChoice } from '../flatFeeWork'
import { formatAccountingAmount } from '../formatAccountingAmount'
import { billingMenuLabel } from '../openBillingClient'
import type { BillingInvoice, BillingPayment, BillingRecord, BillingTimeEntry, ClientAccountingLedgerEntry } from '../types'
import BillingHelp from './BillingHelp.client'
import BillingPlansTab from './BillingPlansTab.client'
import BillingOverview from './BillingOverview.client'
import InvoicesTab from './InvoicesTab.client'
import PaymentsTab, { type PostPaymentInput } from './PaymentsTab.client'
import TimeAndFeesLedger from './TimeAndFeesLedger.client'
import TrustTab from './TrustTab.client'

const STYLES = {
  // minmax(0,1fr): a wide tab (e.g. the 820px Invoices table) scrolls inside itself instead of widening the panel.
  shell: 'p-3 gap-2 grid grid-cols-[minmax(0,1fr)] text-[var(--kr-theme-text,#243142)]',
  message: 'relative p-3 border border-[var(--kr-theme-line,#d7dee5)] bg-(--kr-theme-card-surface) text-[10pt] text-[var(--kr-theme-text-muted,#526172)]',
  error: 'relative p-3 pr-9 border border-red-300 bg-red-50 text-[10pt] text-red-800',
} as const

/** Old date words → the API's `MM/DD/YYYY` (the editors type dates like `3/5/2026`). */
function apiDate(value: string | undefined | null): string | undefined {
  const raw = value?.trim()
  if (!raw) return undefined
  const match = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (match) return `${match[1]!.padStart(2, '0')}/${match[2]!.padStart(2, '0')}/${match[3]}`
  return /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.slice(0, 10) : raw
}

/** The shown error for a failed load: the API's sentence, or a general one. */
function loadErrorText(caught: unknown): string {
  return caught instanceof BillingApiError ? caught.message : 'Billing data could not be loaded.'
}

/** Part 7f: the API has no billing client with this id; the panel shows "No billing records are available" instead of an error. */
export function isNoBillingRecords(caught: unknown): boolean {
  return caught instanceof BillingApiError && caught.code === 'VALIDATION_CLIENT_NOT_FOUND'
}

/** Part 7f: the old empty message (old `BillingPanel:389-393`), with the client's name when the data store knows it. */
export function noBillingRecordsText(displayName: string | null | undefined): string {
  return `No billing records are available for ${displayName?.trim() || 'this client'}.`
}

/**
 * "Belongs to DWK1 - Daniel Krueger. " for a practice account's band (web patch 699; API patch 133), read from the
 * record's staff list; "For everyone to use. " with no owner (Santa Clause, client 304; web patch 708); empty when the
 * owner is not on the list.
 */
export function practiceOwnerWords(billing: Pick<BillingRecord, 'client' | 'staffOptions'>): string {
  const ownerId = billing.client.practiceOwnerUserId ?? null
  if (!ownerId) return 'For everyone to use. '
  const owner = billing.staffOptions.find((option) => option.id === ownerId)
  return owner ? `Belongs to ${owner.label}. ` : ''
}

export default function BillingClientPanel() {
  const scope = useOpenItem()
  const navigation = useShellNavigation()
  const clientId = scope?.itemId ?? null
  /** The open client's name from the shared billing client list (for the "No billing records" line). */
  const dataStore = useOptionalDataStore()
  const storeClient = dataStore?.billingClients.find((client) => client.id === clientId) ?? null
  /**
   * B005 (web patch 696): the contact the Billing header's client name opens. A joint account's people share the
   * client id; the one named as the account is preferred, else the first in the list.
   */
  const clientContact = useMemo(() => {
    if (!clientId || !dataStore) return null
    const members = dataStore.contacts.filter((contact) => contact.clientId === clientId)
    return members.find((contact) => contact.displayName === storeClient?.displayName) ?? members[0] ?? null
  }, [clientId, dataStore, storeClient?.displayName])
  const openClientContact = useMemo(
    () => (clientContact ? () => navigation.openItem('contacts', clientContact.id, `${clientContact.clientNumber ? `[${clientContact.clientNumber}] ` : ''}${clientContact.displayName}`) : null),
    [clientContact, navigation],
  )
  const [billing, setBilling] = useState<BillingRecord | null>(() => (clientId ? (peekBilling(clientId) ?? null) : null))
  const [loading, setLoading] = useState(() => Boolean(clientId) && !peekBilling(clientId ?? ''))
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const liveBilling = useBillingProjection(clientId)
  /** Controlled tab so a link in another tab can switch here. */
  const [activeTab, setActiveTab] = useState(() => (typeof window === 'undefined' ? null : billingTabFromAddress(window.location.search, clientId)) ?? requestedBillingTab(clientId) ?? 'billing-overview')
  // A tab asked for inside the page (web patch 697, the WorkStream's WIP view): used once, now or when it comes later.
  useEffect(() => {
    if (!clientId) return
    const waiting = requestedBillingTab(clientId)
    if (waiting) {
      setActiveTab(waiting)
      forgetRequestedBillingTab(clientId)
    }
    return onBillingTabRequest((requestedFor, tab) => {
      if (requestedFor !== clientId) return
      setActiveTab(tab)
      forgetRequestedBillingTab(clientId)
    })
  }, [clientId])
  // A tab named in the address (billingAddress.ts) is used once, then taken out, so it never applies to another client.
  useEffect(() => {
    const url = new URL(window.location.href)
    if (!url.searchParams.has(BILLING_TAB_PARAM)) return
    url.searchParams.delete(BILLING_TAB_PARAM)
    writeShellHistory('replace', url)
  }, [])
  /** Invoice the Invoices tab should open in its editor once it renders (cleared by the tab). */
  const [openInvoiceId, setOpenInvoiceId] = useState<string | null>(null)
  /** Payment to show after the Overview row switches to Payments. */
  const [openPaymentId, setOpenPaymentId] = useState<string | null>(null)

  useEffect(() => {
    if (liveBilling) {
      setBilling(liveBilling)
      setLoading(false)
    }
  }, [liveBilling])

  /** Loads the record. The cached copy shows at once; the loading line appears only when nothing is cached. */
  const refresh = useCallback(async (id: string): Promise<void> => {
    const cached = peekBilling(id)
    if (cached) {
      setBilling(cached)
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      setBilling(await loadBilling(id))
    } catch (caught) {
      // Part 7f: an unknown client is "no billing records" (shown below), not a failure.
      if (!isNoBillingRecords(caught)) setError(loadErrorText(caught))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    setError('')
    setStatus('')
    if (!clientId) {
      setBilling(null)
      setLoading(false)
      return
    }
    if (!peekBilling(clientId)) setBilling(null)
    void refresh(clientId)
  }, [clientId, refresh])

  // Keep the menu label in step with the record.
  const label = billing ? billingMenuLabel({ clientNumber: billing.client.clientNumber, displayName: billing.client.displayName }) : null
  useEffect(() => {
    if (label) scope?.setLabel(label)
  }, [label, scope])

  const matterNumbers = useMemo(() => billing?.matters.map((matter) => matter.matterNumber) ?? [], [billing])
  // Titles by number, so the time entry dialog's matter lists read "107.1 · Estate plan" (the requester, Nov 16, 2026).
  const matterTitles = useMemo(() => Object.fromEntries((billing?.matters ?? []).map((matter) => [matter.matterNumber, matter.title])), [billing])
  // Bill to (Dec 2, 2026): each matter's usual payer, for a new invoice on it.
  const matterBillTo = useMemo(() => Object.fromEntries((billing?.matters ?? []).map((matter) => [matter.matterNumber, matter.billTo])), [billing])
  // Flat Fee Work (docs/26 stage A2): each matter's choice of what the client sees of it, for the print and the editor.
  const matterIncludedWork = useMemo(() => Object.fromEntries((billing?.matters ?? []).map((matter) => [matter.matterNumber, matter.includedWorkView])), [billing])
  // FB-0008: the firm's rate classes and the signed-in person, for a new time entry's staff and rate.
  const billingRates = useMemo(() => ({ classes: billing?.rateClasses ?? [], viewerUserId: billing?.viewer.userId }), [billing])
  const matterIdForNumber = useCallback((matterNumber: string, fallback = '') => billing?.matters.find((matter) => matter.matterNumber === matterNumber)?.id ?? fallback, [billing])
  const canWrite = Boolean(billing?.viewer.canWrite)
  const canAdminister = Boolean(billing?.viewer.canAdminister)
  const payLinks = usePayLinks(clientId)
  /** The client whose pay links this opening already loaded (once per opening, not on every record reload). */
  const payLinksLoadedFor = useRef<string | null>(null)

  // Part 7d: post the paid pay links waiting (a writer) or list them (a reader), once the record says who may write.
  const recordLoaded = Boolean(billing && billing.client.id === clientId)
  useEffect(() => {
    if (!clientId || !recordLoaded || payLinksLoadedFor.current === clientId) return
    payLinksLoadedFor.current = clientId
    refreshPayLinks(clientId, { post: canWrite })
      .then((result) => {
        const posted = result.posted ? `${result.posted} online payment${result.posted === 1 ? '' : 's'} posted from pay links.` : ''
        const failed = result.failed ? `${result.failed} paid pay link${result.failed === 1 ? '' : 's'} could not be posted; see Payments → Open Invoices.` : ''
        if (posted || failed) setStatus([posted, failed].filter(Boolean).join(' '))
      })
      .catch((caught: unknown) => L(`[KR_BILLING_PANEL:pay-links] load failed clientId=${clientId} error=${caught instanceof Error ? caught.message : String(caught)}`))
  }, [canWrite, clientId, recordLoaded])

  async function saveTimeEntry(entry: BillingTimeEntry): Promise<void> {
    if (!billing || !clientId) return
    const body = {
      matterId: matterIdForNumber(entry.matterNumber, entry.matterId),
      date: apiDate(entry.date) ?? entry.date,
      description: entry.description,
      activityCategory: entry.activityCategory,
      kind: entry.kind,
      hours: entry.hours,
      rate: entry.rate,
      amount: entry.amount,
      billingStatus: entry.billingStatus,
      ...(entry.staffId ? { staffId: entry.staffId } : {}),
      internalTimeTracked: Boolean(entry.internalTimeTracked),
      // Web patch 709 (docs/26 stage A1): a Time entry's fee (Flat Fee Work), or null for ordinary time; a flat fee sends
      // none. Web patch 715 (stage A5): an expense's fee too (a covered expense), or null when it is billed.
      ...(entry.kind !== 'Flat Fee Service' ? { includedIn: entry.includedIn || null } : {}),
      // Web patch 719: No Charge or Pro Bono, or null, so an edit that makes the time ordinary again takes the reason off.
      noChargeReason: noChargeReasonOf(entry),
    }
    if (billing.timeEntries.some((current) => current.id === entry.id)) await updateTimeEntry(clientId, entry.id, body)
    else await createTimeEntry(clientId, body)
    setStatus('Time and fee entry saved.')
  }
  /** Web patch 714 (docs/26 stage A3): Reclassify Selected includes entries in a flat fee; the API refuses the whole move with a sentence, which the dialog shows. */
  async function moveEntriesUnderFee(feeId: string, entryIds: string[]): Promise<void> {
    if (!clientId) return
    const result = await moveUnderFee(clientId, { feeId, entryIds })
    setStatus(`${result.moved} ${result.moved === 1 ? 'entry' : 'entries'} moved under the fee as Flat Fee Work${result.rateFilled ? `; ${result.rateFilled} given the standard rate as its value` : ''}.`)
  }
  /** Web patch 720: Reclassify Selected takes Flat Fee Work out of its fee. */
  async function removeEntriesFromFee(change: RemoveFromFeeChoice, entryIds: string[]): Promise<void> {
    if (!clientId) return
    const result = await removeFromFee(clientId, { ...change, entryIds })
    setStatus(`${result.removed} ${result.removed === 1 ? 'entry' : 'entries'} removed from the flat fee, now ${change.as}${result.amount ? ` (${formatAccountingAmount(result.amount)}, ${change.billingStatus})` : ''}.`)
  }
  async function removeTimeEntry(id: string): Promise<void> {
    if (!clientId) return
    await deleteTimeEntry(clientId, id)
    setStatus('Unbilled time and fee entry deleted.')
  }
  async function saveInvoice(invoice: BillingInvoice): Promise<void> {
    if (!billing || !clientId) return
    const dueDate = apiDate(invoice.dueDate)
    const body = {
      matterId: matterIdForNumber(invoice.matterNumber, invoice.matterId),
      ...(invoice.invoiceNumber ? { invoiceNumber: invoice.invoiceNumber } : {}),
      invoiceDate: apiDate(invoice.dateInvoiced) ?? invoice.dateInvoiced,
      ...(dueDate ? { dueDate } : {}),
      writeOff: invoice.writeOff,
      entryIds: invoice.entryIds,
      // Tax line: sent only when the editor gives it (zero or more).
      ...(typeof invoice.taxAmount === 'number' ? { taxAmount: Math.max(0, invoice.taxAmount) } : {}),
      // Bill to: sent only when the record or the editor gives it (null: the client).
      ...(invoice.billTo !== undefined ? { billTo: invoice.billTo } : {}),
      // Billing plans: the parts the editor holds (empty removes them); left out, the API keeps the saved parts.
      ...(invoice.planParts ? { planParts: invoice.planParts.map((part) => ({ planLineId: part.planLineId, amount: part.amount })) } : {}),
      // Plan invoices (web patch 654): amounts toward a plan as a whole, as the parts above.
      ...(invoice.planAmounts ? { planAmounts: invoice.planAmounts.map((item) => ({ planId: item.planId, amount: item.amount })) } : {}),
      // Office state (web patch 654): the invoice's own office; null follows the client's.
      ...(invoice.officeId !== undefined ? { officeId: invoice.officeId } : {}),
      // Flat Fee Work (docs/26 stage A2): the invoice's own choice of what the client sees; null follows the matter.
      ...(invoice.includedWorkView !== undefined ? { includedWorkView: invoice.includedWorkView } : {}),
      // Stage A7 (web patch 716): the work this invoice leaves out; left out, the API keeps the saved list.
      ...(invoice.includedWorkOmitted !== undefined ? { includedWorkOmitted: invoice.includedWorkOmitted } : {}),
    }
    if (billing.invoices.some((current) => current.id === invoice.id)) await updateInvoice(clientId, invoice.id, body)
    else {
      const created = await createInvoice(clientId, body)
      setStatus(`Invoice #${created.invoiceNumber} saved.`)
      return
    }
    setStatus('Invoice saved.')
  }
  /** Lock (any billing role) or unlock (super admin). */
  async function toggleInvoiceLock(invoice: BillingInvoice, lock: boolean): Promise<void> {
    if (!clientId) return
    await runInvoiceAction(clientId, invoice.id, lock ? 'lock' : 'unlock')
    setStatus(`Invoice #${invoice.invoiceNumber} ${lock ? 'locked' : 'unlocked'}.`)
  }
  /** Super-admin record actions: void the invoice (entries return to billable) or detach its payments. */
  async function invoiceAction(invoice: BillingInvoice, action: InvoiceRecordAction, reason?: string): Promise<void> {
    if (!clientId) return
    await runInvoiceAction(clientId, invoice.id, action, reason)
    setStatus(
      action === 'void'
        ? `Invoice #${invoice.invoiceNumber} voided; its entries are billable again.`
        : action === 'detachPayments'
          ? `Payments detached from invoice #${invoice.invoiceNumber}.`
          : `Invoice #${invoice.invoiceNumber} ${action}ed.`,
    )
  }
  /** Posts a payment and answers its id (the Payments tab emails the receipt with it). */
  async function postPayment(input: PostPaymentInput): Promise<string | void> {
    if (!clientId) return
    const created = await createPayment(clientId, input)
    setStatus('Payment posted.')
    return created.id
  }
  /** Super Admin: voids a payment; a Stripe card payment is refunded first when `refund` is true (part 7e). */
  async function voidPayment(payment: BillingPayment, reason: string, refund: boolean): Promise<PaymentVoidData | null> {
    if (!clientId) return null
    const result = await voidPaymentCall(clientId, payment.id, reason, refund)
    setStatus(`Payment ${payment.paymentNumber} voided${result.refund ? ' and refunded through Stripe' : ''}.`)
    return result
  }
  async function createTrust(input: { action: 'request' | 'deposit' | 'disbursement'; amount: number; matterNumber: string; note: string; requestNumber: string }): Promise<void> {
    if (!clientId) return
    const matterId = matterIdForNumber(input.matterNumber)
    const note = input.note.trim() ? { note: input.note.trim() } : {}
    if (input.action === 'request') await createTrustRequest(clientId, { matterId, amount: input.amount, ...note })
    else await createTrustEntry(clientId, { matterId, action: input.action, amount: input.amount, ...(input.requestNumber.trim() ? { requestNumber: input.requestNumber.trim() } : {}), ...note })
    setStatus('Trust activity saved.')
  }
  async function saveLedgerEntry(entry: ClientAccountingLedgerEntry): Promise<void> {
    if (!clientId) return
    await updateLedgerEntry(clientId, entry.id, {
      matterId: matterIdForNumber(entry.matterNumber ?? '', entry.matterId),
      date: apiDate(entry.date) ?? entry.date,
      description: entry.description,
      amount: entry.charges ?? entry.payments ?? Math.abs(entry.writeOff ?? 0),
    })
    setStatus('Accounting ledger entry saved.')
  }

  const close = (): void => {
    if (clientId) navigation.closeItem('billing', clientId)
  }

  const menuProps: MenuStyleOneProps | undefined = billing
    ? {
        ariaLabel: 'Billing tab menu',
        idPrefix: `billing-tabs-${billing.client.id.replace(/[^a-zA-Z0-9_-]/g, '-')}`,
        menuKrId: 'client-account-billing-menu',
        activeItemId: activeTab,
        onActiveItemChange: setActiveTab,
        items: [
          {
            id: 'billing-overview',
            label: 'Billing Overview',
            card: (
              <BillingOverview
                clientNumber={billing.client.clientNumber}
                clientDisplayName={billing.client.displayName}
                entries={billing.ledgerEntries}
                matterNumbers={matterNumbers}
                onOpenInvoice={(invoiceId) => {
                  setOpenInvoiceId(invoiceId)
                  setActiveTab('invoices')
                }}
                onOpenPayment={(paymentId) => {
                  setOpenPaymentId(paymentId)
                  setActiveTab('payments')
                }}
                onSave={canWrite ? saveLedgerEntry : undefined}
                canSendStatement={canWrite}
                officeRow={billing.offices?.length ? <ClientOfficeSelect canWrite={canWrite} client={billing.client} clientId={billing.client.id} offices={billing.offices} /> : null}
                statementSource={{ clientId: billing.client.id, matters: billing.matters, invoices: billing.invoices, trustEntries: billing.trustEntries, officeId: billing.client.defaultOfficeId ?? null }}
              />
            ),
          },
          {
            id: 'time-fees',
            label: 'Time & Fees',
            card: (
              <TimeAndFeesLedger
                entries={billing.timeEntries}
                clientNumber={billing.client.clientNumber}
                clientDisplayName={billing.client.displayName}
                matterNumbers={matterNumbers}
                matterTitles={matterTitles}
                staffOptions={billing.staffOptions}
                billingRates={billingRates}
                invoices={billing.invoices}
                onOpenInvoice={(invoiceId) => {
                  setOpenInvoiceId(invoiceId)
                  setActiveTab('invoices')
                }}
                onSave={saveTimeEntry}
                onDelete={removeTimeEntry}
                onIncludeInFee={moveEntriesUnderFee}
                onRemoveFromFee={removeEntriesFromFee}
                canWrite={canWrite}
                tidy={clientId ? { clientId, matterIdOf: (matterNumber) => matterIdForNumber(matterNumber) || null } : undefined}
              />
            ),
          },
          {
            id: 'invoices',
            label: 'Invoices',
            card: (
              <InvoicesTab
                clientId={billing.client.id}
                clientNumber={billing.client.clientNumber}
                clientDisplayName={billing.client.displayName}
                invoices={billing.invoices}
                payments={billing.payments}
                entries={billing.timeEntries}
                matterNumbers={matterNumbers}
                matterTitles={matterTitles}
                matterBillTo={matterBillTo}
                matterIncludedWork={matterIncludedWork}
                staffOptions={billing.staffOptions}
                billingRates={billingRates}
                onSave={saveInvoice}
                onSaveEntry={saveTimeEntry}
                canUnlock={canAdminister}
                canWrite={canWrite}
                onToggleLock={canWrite ? toggleInvoiceLock : undefined}
                onInvoiceAction={canWrite ? invoiceAction : undefined}
                openInvoiceId={openInvoiceId}
                onOpenInvoiceConsumed={() => setOpenInvoiceId(null)}
                onOpenPayment={(paymentId) => {
                  setOpenPaymentId(paymentId)
                  setActiveTab('payments')
                }}
                billingPlans={billing.billingPlans}
                clientOfficeId={billing.client.defaultOfficeId ?? null}
                offices={billing.offices}
              />
            ),
          },
          {
            id: 'billing-plans',
            label: 'Billing Plans',
            card: (
              <BillingPlansTab
                canWrite={canWrite}
                clientDisplayName={billing.client.displayName}
                clientId={billing.client.id}
                clientNumber={billing.client.clientNumber}
                entries={billing.timeEntries}
                matters={billing.matters}
                plans={billing.billingPlans ?? []}
                onOpenInvoice={(invoiceId) => {
                  setOpenInvoiceId(invoiceId)
                  setActiveTab('invoices')
                }}
                onOpenPayments={() => setActiveTab('payments')}
                onStatus={setStatus}
              />
            ),
          },
          {
            id: 'payments',
            label: 'Payments',
            card: (
              <PaymentsTab
                canPost={canWrite}
                canVoidPayments={canAdminister}
                clientId={billing.client.id}
                clientNumber={billing.client.clientNumber}
                clientDisplayName={billing.client.displayName}
                invoices={billing.invoices}
                payments={billing.payments}
                matterNumbers={matterNumbers}
                onPost={postPayment}
                onVoidPayment={voidPayment}
                openPaymentId={openPaymentId}
                onOpenPaymentConsumed={() => setOpenPaymentId(null)}
                receiptSource={billing}
                payLinks={payLinks}
              />
            ),
          },
          {
            id: 'trust',
            label: 'Trust',
            card: (
              <TrustTab
                clientNumber={billing.client.clientNumber}
                clientDisplayName={billing.client.displayName}
                entries={billing.trustEntries}
                matterNumbers={matterNumbers}
                onCreate={canWrite ? createTrust : undefined}
              />
            ),
          },
          { id: 'help', label: 'Help', card: <BillingHelp /> },
        ],
      }
    : undefined

  return (
    <section className={STYLES.shell} aria-label="Billing" data-kr-id="BillingClientPanel">
      {error ? (
        <p className={STYLES.error} role="alert">
          {clientId ? <KRCloseCardButton ariaLabel="Close this client" onClick={close} /> : null}
          Billing could not load: {error}
        </p>
      ) : null}
      {status ? (
        <p className={STYLES.message} data-kr-element="billing-status" role="status">
          {status}
        </p>
      ) : null}
      {loading ? (
        <div className={STYLES.message} data-kr-element="billing-panel-loading" role="status">
          <RainbowBusySpinner busy hideWhenIdle={false} label="Fetching Client Billing Details" size={18} />
        </div>
      ) : null}
      {!loading && billing && menuProps ? (
        <BillingClientLinkContext.Provider value={openClientContact}>
          <BillingPracticeContext.Provider value={billing.client.isPractice === true}>
            {/* Practice accounts (docs/19, 4.3; web patch 698): the band above the tabs, on every tab; web patch 699 names its owner. */}
            {billing.client.isPractice ? (
              <PracticeBand element="billing-practice-band">
                {practiceOwnerWords(billing)}Emails go only to staff. Card payments use the Stripe sandbox (choose a test card). Left out of the firm&apos;s reports.
              </PracticeBand>
            ) : null}
            <MenuStyleOne key={billing.client.id} props={menuProps} />
          </BillingPracticeContext.Provider>
        </BillingClientLinkContext.Provider>
      ) : null}
      {!clientId ? <p className={STYLES.message}>No client is open.</p> : null}
      {/* No billing records (old BillingPanel:389-393): the load ended with no record and no error. */}
      {clientId && !loading && !error && !billing ? (
        <p className={STYLES.message} data-kr-element="billing-no-records">
          {noBillingRecordsText(storeClient?.displayName)}
        </p>
      ) : null}
    </section>
  )
}
