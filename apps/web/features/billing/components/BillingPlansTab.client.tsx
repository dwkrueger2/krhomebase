'use client'
// file: apps/web/features/billing/components/BillingPlansTab.client.tsx
/**
 * The Billing Plans tab (the requester's plan, approved Dec 4, 2026; web patch 651): progress billing of flat fees.
 *
 * A client signs one engagement for several pieces of work (Phase I estate plan $4,500, Phase II LLC agreements $1,500,
 * Phase III a new LLC $1,850), pays a deposit, and the rest is billed as each piece is finished. Each piece is one
 * flat-fee entry in Time & Fees; a plan lists them as lines. This tab shows each plan of the client (or of the chosen
 * matter): its status, its totals (fee, billed, not yet billed, paid and still owed on the invoices that bill it) and its
 * lines (fee, billed, left, and each invoice that billed part of it, which opens that invoice).
 *
 *  - **New plan** and **Edit** open `BillingPlanDialog`; **Remove** asks first and is offered only while nothing is
 *    billed (the API refuses it after). **Bill from plan** opens `BillFromPlanDialog`, which makes a draft invoice and
 *    opens it in the Invoices tab.
 *  - Paid is per plan and per invoice, never per line (the requester's decision 4): an invoice may also carry other work.
 *  - A billing reader sees the plans only.
 *
 * Every figure comes from the API (`BillingRecord.billingPlans`); the tab works nothing out but the matter filter.
 */

import type { BillingPlan } from '@krhomebase/contracts'
import { useState } from 'react'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { deleteBillingPlan } from '../api.client'
import { formatAccountingAmount } from '../formatAccountingAmount'
import type { BillingMatter, BillingTimeEntry } from '../types'
import BillFromPlanDialog from './BillFromPlanDialog.client'
import BillingPlanDialog from './BillingPlanDialog.client'
import BillingTabHeader from './BillingTabHeader.client'

const STYLES = {
  card: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  cardHeader: 'border-b border-(--kr-theme-line) bg-(--kr-theme-muted-surface)',
  planTitle: 'text-[11pt] font-semibold text-(color:--kr-theme-text)',
  meta: 'text-[9pt] text-(color:--kr-theme-text-muted)',
  status: 'px-1 rounded-[2px] border text-[8.5pt] font-semibold leading-tight',
  statusDraft: 'border-(--kr-theme-line) text-(color:--kr-theme-text-muted)',
  statusActive: 'border-(--kr-theme-orange) text-(color:--kr-theme-orange)',
  statusCompleted: 'border-emerald-700 text-emerald-700',
  totalLabel: 'text-[8.5pt] uppercase tracking-[0.06em] text-(color:--kr-theme-text-muted)',
  totalValue: 'text-[10pt] font-semibold tabular-nums text-(color:--kr-theme-text)',
  headerCell: 'px-1 py-[1px] border-b border-(--kr-theme-line) bg-(--kr-theme-muted-surface) text-[9pt] font-semibold text-(color:--kr-theme-text)',
  cell: 'px-1 py-[1px] border-b border-(--kr-theme-line) text-[10pt] leading-tight text-(color:--kr-theme-text)',
  amount: 'text-right tabular-nums whitespace-nowrap',
  label: 'font-semibold',
  invoiceLink: 'mr-[3px] px-1 rounded-[2px] border border-(--kr-theme-line) text-[8.5pt] tabular-nums text-(color:--kr-theme-text) hover:bg-(--kr-theme-muted-surface)',
  button: 'px-2 py-[2px] rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[9pt] font-semibold text-(color:--kr-theme-text) disabled:opacity-40',
  primaryButton: 'px-2 py-[2px] rounded-[3px] border border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) text-[9pt] font-semibold text-(color:--kr-theme-text-inverse) disabled:opacity-40',
  empty: 'p-2 text-[10pt] text-(color:--kr-theme-text-muted)',
  notes: 'text-[9pt] italic text-(color:--kr-theme-text-muted)',
} as const

const LAYOUT_STYLES = {
  tab: 'gap-[8px] grid',
  list: 'px-2 pb-2 gap-[8px] grid',
  cardHeader: 'px-2 py-[4px] gap-x-[8px] gap-y-[3px] flex flex-wrap items-center justify-between',
  identity: 'gap-x-[6px] flex min-w-0 flex-wrap items-baseline',
  actions: 'gap-[4px] flex flex-wrap items-center',
  totals: 'px-2 py-[4px] gap-x-[16px] gap-y-[3px] flex flex-wrap',
  total: 'gap-[1px] grid',
  // Line, Fee, Billed, Left, Invoices.
  table: 'grid grid-cols-[minmax(0,1fr)_max-content_max-content_max-content_minmax(0,max-content)]',
  row: 'contents',
  notes: 'px-2 pb-[4px]',
} as const

const STATUS_STYLE: Record<BillingPlan['status'], string> = {
  Draft: STYLES.statusDraft,
  Active: STYLES.statusActive,
  Completed: STYLES.statusCompleted,
}

export interface BillingPlansTabProps {
  clientId: string
  clientNumber: string
  clientDisplayName: string
  plans: readonly BillingPlan[]
  matters: readonly BillingMatter[]
  entries: readonly BillingTimeEntry[]
  canWrite: boolean
  /** Opens an invoice in the Invoices tab's editor. */
  onOpenInvoice: (invoiceId: string) => void
  /** A line for the panel's status message. */
  onStatus: (message: string) => void
}

/** The client's billing plans. */
export default function BillingPlansTab({ clientId, clientNumber, clientDisplayName, plans, matters, entries, canWrite, onOpenInvoice, onStatus }: BillingPlansTabProps) {
  const [matter, setMatter] = useState('ALL')
  const [editing, setEditing] = useState<BillingPlan | 'new' | null>(null)
  const [billing, setBilling] = useState<BillingPlan | null>(null)
  const [removing, setRemoving] = useState<BillingPlan | null>(null)
  const [removeBusy, setRemoveBusy] = useState(false)
  const [removeError, setRemoveError] = useState('')
  const shown = plans.filter((plan) => matter === 'ALL' || plan.matterNumber === matter)
  const chosenMatterId = matters.find((item) => item.matterNumber === matter)?.id

  async function remove(): Promise<void> {
    if (!removing) return
    setRemoveBusy(true)
    setRemoveError('')
    try {
      await deleteBillingPlan(clientId, removing.id)
      onStatus(`Billing plan "${removing.title}" removed; its entries are ordinary flat fees again.`)
      setRemoving(null)
    } catch (caught) {
      setRemoveError(caught instanceof Error ? caught.message : 'The plan could not be removed.')
    } finally {
      setRemoveBusy(false)
    }
  }

  return (
    <section className={LAYOUT_STYLES.tab} data-kr-id="billing-plans-tab">
      <BillingTabHeader
        actions={
          canWrite ? (
            <button className={STYLES.primaryButton} data-kr-action="billing-plan-new" type="button" onClick={() => setEditing('new')}>
              New plan
            </button>
          ) : null
        }
        clientDisplayName={clientDisplayName}
        clientNumber={clientNumber}
        matterNumbers={matters.map((item) => item.matterNumber)}
        selectedMatter={matter}
        onMatterChange={setMatter}
      />
      <div className={LAYOUT_STYLES.list}>
        {shown.length ? (
          shown.map((plan) => (
            <article className={STYLES.card} data-kr-element="billing-plan-card" data-kr-plan-id={plan.id} key={plan.id}>
              {/* Plan header: title, matter, status and the plan's actions. */}
              <header className={`${LAYOUT_STYLES.cardHeader} ${STYLES.cardHeader}`}>
                <div className={LAYOUT_STYLES.identity}>
                  <span className={STYLES.planTitle}>{plan.title}</span>
                  <span className={STYLES.meta}>Matter {plan.matterNumber}</span>
                  <span className={`${STYLES.status} ${STATUS_STYLE[plan.status]}`} data-kr-element="billing-plan-status">
                    {plan.status}
                  </span>
                </div>
                {canWrite ? (
                  <div className={LAYOUT_STYLES.actions}>
                    <button className={STYLES.primaryButton} data-kr-action="billing-plan-bill" disabled={plan.totals.remaining <= 0} title={plan.totals.remaining <= 0 ? 'Every line is fully billed.' : 'Make a draft invoice for part of this plan'} type="button" onClick={() => setBilling(plan)}>
                      Bill from plan
                    </button>
                    <button className={STYLES.button} data-kr-action="billing-plan-edit" type="button" onClick={() => setEditing(plan)}>
                      Edit
                    </button>
                    <button className={STYLES.button} data-kr-action="billing-plan-remove" disabled={plan.locked} title={plan.locked ? 'Part of this plan is billed; void its invoices first to remove it.' : 'Remove this plan (its entries stay)'} type="button" onClick={() => setRemoving(plan)}>
                      Remove
                    </button>
                  </div>
                ) : null}
              </header>
              {/* Plan totals: paid and owed are those of the invoices that bill the plan. */}
              <div className={LAYOUT_STYLES.totals} data-kr-element="billing-plan-totals">
                {(
                  [
                    ['Fee', plan.totals.fee],
                    ['Billed', plan.totals.billed],
                    ['Not yet billed', plan.totals.remaining],
                    ['Paid', plan.totals.paid],
                    ['Owed on its invoices', plan.totals.balanceDue],
                  ] as const
                ).map(([label, value]) => (
                  <div className={LAYOUT_STYLES.total} key={label}>
                    <span className={STYLES.totalLabel}>{label}</span>
                    <span className={STYLES.totalValue}>{formatAccountingAmount(value)}</span>
                  </div>
                ))}
              </div>
              {/* Plan lines: each piece of work, what is billed of it, and by which invoices. */}
              <div className={LAYOUT_STYLES.table} data-kr-element="billing-plan-line-table">
                <span className={STYLES.headerCell}>Line</span>
                <span className={`${STYLES.headerCell} text-center`}>Fee</span>
                <span className={`${STYLES.headerCell} text-center`}>Billed</span>
                <span className={`${STYLES.headerCell} text-center`}>Left</span>
                <span className={STYLES.headerCell}>Invoices</span>
                {plan.lines.map((line) => (
                  <div className={LAYOUT_STYLES.row} data-kr-element="billing-plan-line" key={line.id}>
                    <span className={`${STYLES.cell} truncate`} title={line.description}>
                      <span className={STYLES.label}>{line.label}</span> · {line.description}
                    </span>
                    <span className={`${STYLES.cell} ${STYLES.amount}`}>{formatAccountingAmount(line.fee)}</span>
                    <span className={`${STYLES.cell} ${STYLES.amount}`}>{formatAccountingAmount(line.billed)}</span>
                    <span className={`${STYLES.cell} ${STYLES.amount}`}>{formatAccountingAmount(line.remaining)}</span>
                    <span className={STYLES.cell}>
                      {line.parts.length
                        ? line.parts.map((part) => (
                            <button className={STYLES.invoiceLink} data-kr-action="billing-plan-open-invoice" key={part.invoiceId} title={`Invoice #${part.invoiceNumber}, ${part.dateInvoiced}${part.locked ? '' : ' (draft)'}: ${formatAccountingAmount(part.amount)}`} type="button" onClick={() => onOpenInvoice(part.invoiceId)}>
                              #{part.invoiceNumber} {formatAccountingAmount(part.amount)}
                              {part.locked ? '' : ' draft'}
                            </button>
                          ))
                        : '—'}
                    </span>
                  </div>
                ))}
              </div>
              {plan.notes ? <p className={`${LAYOUT_STYLES.notes} ${STYLES.notes}`}>{plan.notes}</p> : null}
            </article>
          ))
        ) : (
          <p className={STYLES.empty} data-kr-element="billing-plans-empty">
            No billing plans{matter === 'ALL' ? '' : ` on matter ${matter}`}. A plan bills flat-fee work in parts: a deposit first, the rest as each piece is done.
            {canWrite ? ' Enter each piece whole in Time & Fees as a Flat Fee Service, then press New plan.' : ''}
          </p>
        )}
      </div>

      {editing ? (
        <BillingPlanDialog
          clientId={clientId}
          entries={entries}
          initialMatterId={chosenMatterId}
          matters={matters}
          plan={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            onStatus(editing === 'new' ? 'Billing plan saved.' : 'Billing plan changed.')
            setEditing(null)
          }}
        />
      ) : null}
      {billing ? (
        <BillFromPlanDialog
          clientId={clientId}
          plan={billing}
          onClose={() => setBilling(null)}
          onCreated={(invoice) => {
            setBilling(null)
            onStatus(`Draft invoice #${invoice.invoiceNumber} made from "${billing.title}". Review it, add a Write Off if there is a discount, then send it.`)
            onOpenInvoice(invoice.id)
          }}
        />
      ) : null}
      <U6ConfirmationDialog
        busy={removeBusy}
        confirmLabel="Remove plan"
        description={removing ? `"${removing.title}" is removed. Its flat-fee entries stay in Time & Fees, whole and unbilled.` : ''}
        error={removeError}
        open={Boolean(removing)}
        title="Remove billing plan?"
        onCancel={() => {
          setRemoving(null)
          setRemoveError('')
        }}
        onConfirm={() => void remove()}
      />
    </section>
  )
}
