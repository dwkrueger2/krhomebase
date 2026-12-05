'use client'
// file: apps/web/features/billing/components/BillingPlanDialog.client.tsx
/**
 * New billing plan, or a change to one (the requester's plan, approved Dec 4, 2026; web patch 651).
 *
 * A plan is one engagement on one matter: its title, staff notes (never printed) and its lines, each a flat-fee entry of
 * that matter with a label ("Phase I - Exhibit A") in the order a deposit fills them. The entries themselves are made
 * first in Time & Fees, whole (Phase I $4,500); the plan only bills them in parts.
 *
 *  - The entries offered are `planEntryChoices`: flat fee, an amount, on no invoice and on no other plan.
 *  - Once part of the plan is billed (`plan.locked`) the matter and the entries can no longer change; the title, notes,
 *    labels and order still can. The API refuses anything else, too.
 *  - Unsaved Changes Standard: Save Changes in Signal Orange only while the draft differs (its place kept), and Cancel or
 *    Escape ask "Leave without saving?" (Leave, Stay) then. The form reports to the page so Log out asks too.
 *
 * Drawn above the Billing tab and the record panel (z 890; it was 950 until web patch 652) and under the help tour
 * (z 900) and the shared confirmation dialog (z 1000), so the tour and its questions show on top.
 *
 * Help tour (web patch 652; the requester, Dec 4, 2026): `billing-plan-form` (`features/billing/trainer/
 * billingPlanFormTour.tsx`) greys only this window; its tour flag sits beside the title. It does not open by itself
 * while the form holds changes.
 *
 * **Divide** (web patch 654; the requester, Dec 4, 2026): how Bill from plan divides an amount, kept on the plan (The
 * invoice as a whole, the default for a new plan; Each phase in order; Each phase in proportion). It may change at
 * any time; Bill from plan starts with it and may choose another for one invoice.
 *
 * Web patch 655 (the requester, Dec 4, 2026):
 *  - A label still as written by KR Homebase ("Phase 2") follows its place when lines move or one is taken off, so the
 *    new first line reads "Phase 1". A label the person typed is never changed (`renumberDefaultLabels`).
 *  - Add, the move and remove buttons, Cancel and Save Changes change on hover, so they read as buttons.
 */

import { BILLING_PLAN_ALLOTMENT_LABELS, BillingPlanAllotment, type BillingPlan } from '@krhomebase/contracts'
import { useEffect, useMemo, useState } from 'react'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { createBillingPlan, updateBillingPlan } from '../api.client'
import { BILLING_PLAN_FORM_TOUR_ID } from '../trainer/billingPlanFormTour'
import { useBillingTour } from '../useBillingTour.client'
import { defaultPhaseLabel, emptyPlanDraft, moveDraftLine, planDraftChanged, planDraftOf, planDraftProblem, planEntryChoices, removeDraftLine, type PlanDraft } from '../billingPlanDraft'
import { formatAccountingAmount } from '../formatAccountingAmount'
import type { BillingMatter, BillingTimeEntry } from '../types'

const STYLES = {
  backdrop: 'bg-(--kr-theme-brand-secondary)/40',
  dialog: 'rounded-[4px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) shadow-[0_18px_50px_rgba(16,42,58,0.22)]',
  title: 'text-[13pt] font-semibold text-(color:--kr-theme-text)',
  label: 'text-[9pt] font-semibold text-(color:--kr-theme-text-muted)',
  field: 'px-1 py-[2px] w-full rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[9pt] text-(color:--kr-theme-text) disabled:opacity-60',
  notes: 'px-1 py-[2px] w-full rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[9pt] leading-tight text-(color:--kr-theme-text)',
  muted: 'text-[9pt] leading-tight text-(color:--kr-theme-text-muted)',
  sectionTitle: 'text-[10pt] font-semibold text-(color:--kr-theme-text)',
  headerCell: 'px-1 py-[1px] border-b border-(--kr-theme-line) bg-(--kr-theme-muted-surface) text-[9pt] font-semibold text-(color:--kr-theme-text)',
  cell: 'px-1 py-[1px] border-b border-(--kr-theme-line) text-[9pt] leading-tight text-(color:--kr-theme-text)',
  amount: 'text-right tabular-nums whitespace-nowrap',
  // Hover shows a button can be pressed (DESIGN.md, Components, Buttons, "Hover"; the requester, Dec 4, 2026).
  iconButton:
    'p-[2px] inline-flex items-center rounded-[2px] border border-(--kr-theme-line) text-[9pt] leading-none text-(color:--kr-theme-text) cursor-pointer transition-colors duration-100 enabled:hover:border-(--kr-theme-accent) enabled:hover:bg-(--kr-theme-muted-surface) disabled:cursor-not-allowed disabled:opacity-35',
  addButton:
    'px-1 rounded-[2px] border border-(--kr-theme-button-primary-background) text-[9pt] font-semibold text-(color:--kr-theme-button-primary-background) cursor-pointer transition-colors duration-100 enabled:hover:bg-(--kr-theme-button-primary-background) enabled:hover:text-(color:--kr-theme-text-inverse) disabled:cursor-not-allowed disabled:opacity-35',
  problem: 'text-[9pt] font-semibold text-(color:--kr-theme-danger)',
  error: 'px-1 py-[2px] border border-red-300 bg-red-50 text-[9pt] text-red-800',
  cancelButton:
    'px-2 py-1 rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[10pt] font-semibold text-(color:--kr-theme-text) cursor-pointer transition-colors duration-100 enabled:hover:border-(--kr-theme-button-primary-background) enabled:hover:bg-(--kr-theme-muted-surface) disabled:cursor-not-allowed disabled:opacity-50',
  // Unsaved Changes Standard: the brightest button on the form while it holds changes; hover brightens it and lifts it a hair.
  saveButton:
    'px-2 py-1 rounded-[3px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[10pt] font-semibold text-white cursor-pointer transition-[filter,box-shadow] duration-100 enabled:hover:brightness-110 enabled:hover:shadow-[0_1px_4px_rgba(16,42,58,0.35)] disabled:cursor-not-allowed disabled:opacity-50',
} as const

const LAYOUT_STYLES = {
  backdrop: 'p-[10px] fixed inset-0 z-[890] flex items-center justify-center',
  dialog: 'p-[8px] gap-[6px] w-full max-w-[720px] max-h-[calc(100vh-20px)] grid overflow-y-auto',
  titleRow: 'gap-[6px] flex items-center justify-between',
  fields: 'gap-x-[6px] gap-y-[3px] grid grid-cols-[max-content_minmax(0,1fr)] items-center',
  table: 'grid grid-cols-[max-content_minmax(120px,0.8fr)_minmax(0,1.2fr)_max-content_max-content]',
  choiceTable: 'grid grid-cols-[max-content_max-content_minmax(0,1fr)_max-content]',
  row: 'contents',
  order: 'gap-[2px] flex',
  actions: 'gap-[6px] flex items-center justify-end',
  footer: 'gap-[6px] flex items-center justify-between',
} as const

export interface BillingPlanDialogProps {
  clientId: string
  matters: readonly BillingMatter[]
  entries: readonly BillingTimeEntry[]
  /** The plan to change; left out for a new plan. */
  plan?: BillingPlan
  /** The matter a new plan starts on (the tab's chosen matter). */
  initialMatterId?: string
  onClose: () => void
  /** After a save: the plan's id. */
  onSaved: (planId: string) => void
}

/** The plan form. */
export default function BillingPlanDialog({ clientId, matters, entries, plan, initialMatterId, onClose, onSaved }: BillingPlanDialogProps) {
  const saved = useMemo(() => (plan ? planDraftOf(plan) : emptyPlanDraft(initialMatterId ?? matters.find((matter) => !matter.matterNumber.endsWith('.0'))?.id ?? matters[0]?.id ?? '')), [plan, initialMatterId, matters])
  const [draft, setDraft] = useState<PlanDraft>(saved)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [askLeave, setAskLeave] = useState(false)
  const locked = Boolean(plan?.locked)
  const dirty = planDraftChanged(draft, saved)
  const problem = planDraftProblem(draft)
  useReportUnsavedChanges('billing-plan-dialog', dirty)
  const [tourHost, setTourHost] = useState<HTMLElement | null>(null)
  const tour = useBillingTour(BILLING_PLAN_FORM_TOUR_ID, tourHost, true, !dirty)

  const byId = useMemo(() => new Map(entries.map((entry) => [entry.id, entry])), [entries])
  const choices = useMemo(() => planEntryChoices(entries, draft.matterId, plan?.id ?? null).filter((entry) => !draft.lines.some((line) => line.timeEntryId === entry.id)), [entries, draft.matterId, draft.lines, plan?.id])
  const fee = draft.lines.reduce((sum, line) => sum + (byId.get(line.timeEntryId)?.amount ?? 0), 0)

  function leave(): void {
    if (dirty && !busy) setAskLeave(true)
    else onClose()
  }
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) leave()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function update(change: Partial<PlanDraft>): void {
    setDraft((current) => ({ ...current, ...change }))
  }
  function addLine(entry: BillingTimeEntry): void {
    update({ lines: [...draft.lines, { timeEntryId: entry.id, label: defaultPhaseLabel(draft.lines.length + 1) }] })
  }

  async function save(): Promise<void> {
    if (problem || busy) return
    setBusy(true)
    setError('')
    const body = {
      matterId: draft.matterId,
      title: draft.title.trim(),
      notes: draft.notes.trim(),
      allotment: draft.allotment,
      lines: draft.lines.map((line) => ({ timeEntryId: line.timeEntryId, label: line.label.trim() })),
    }
    try {
      const result = plan ? await updateBillingPlan(clientId, plan.id, body) : await createBillingPlan(clientId, body)
      onSaved(result.id)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The plan could not be saved.')
      setBusy(false)
    }
  }

  return (
    <div className={`${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`} data-kr-element="billing-plan-dialog-backdrop">
      <section aria-labelledby="billing-plan-dialog-title" aria-modal="true" className={`${LAYOUT_STYLES.dialog} ${STYLES.dialog}`} data-kr-id="billing-plan-dialog" ref={setTourHost} role="dialog">
        <div className={LAYOUT_STYLES.titleRow}>
          <h2 className={STYLES.title} id="billing-plan-dialog-title">
            {plan ? `Billing plan: ${plan.title}` : 'New billing plan'}
          </h2>
          {tour.button}
        </div>
        {/* Plan facts: matter (fixed once billed), title, staff notes. */}
        <div className={LAYOUT_STYLES.fields} data-kr-element="billing-plan-fields">
          <label className={STYLES.label} htmlFor="billing-plan-matter">Matter</label>
          <select className={STYLES.field} disabled={locked || busy} id="billing-plan-matter" title={locked ? 'Part of this plan is billed: its matter can no longer change.' : undefined} value={draft.matterId} onChange={(event) => update({ matterId: event.target.value, lines: [] })}>
            {matters.map((matter) => (
              <option key={matter.id} value={matter.id}>
                {matter.matterNumber} · {matter.title}
              </option>
            ))}
          </select>
          <label className={STYLES.label} htmlFor="billing-plan-title">Title</label>
          <input className={STYLES.field} disabled={busy} id="billing-plan-title" maxLength={200} placeholder="Estate plan and LLC work" value={draft.title} onChange={(event) => update({ title: event.target.value })} />
          <label className={STYLES.label} htmlFor="billing-plan-allotment">Divide</label>
          <select
            className={STYLES.field}
            data-kr-element="billing-plan-allotment"
            disabled={busy}
            id="billing-plan-allotment"
            title="How Bill from plan divides an amount. The invoice as a whole bills toward the plan, not toward any phase."
            value={draft.allotment}
            onChange={(event) => update({ allotment: BillingPlanAllotment.parse(event.target.value) })}
          >
            {BillingPlanAllotment.options.map((id) => (
              <option key={id} value={id}>
                {BILLING_PLAN_ALLOTMENT_LABELS[id]}
              </option>
            ))}
          </select>
          <label className={STYLES.label} htmlFor="billing-plan-notes">Notes</label>
          <textarea className={STYLES.notes} disabled={busy} id="billing-plan-notes" maxLength={4000} placeholder="Engagement terms, the agreed deposit (staff only; never printed)" rows={2} value={draft.notes} onChange={(event) => update({ notes: event.target.value })} />
        </div>

        {/* Plan lines: the flat-fee entries in the order a deposit fills them. */}
        <h3 className={STYLES.sectionTitle}>Lines · fee {formatAccountingAmount(fee)}</h3>
        {draft.lines.length ? (
          <div className={LAYOUT_STYLES.table} data-kr-element="billing-plan-lines">
            <span className={STYLES.headerCell}>Order</span>
            <span className={STYLES.headerCell}>Label</span>
            <span className={STYLES.headerCell}>Entry</span>
            <span className={`${STYLES.headerCell} text-center`}>Fee</span>
            <span className={STYLES.headerCell}>
              <span className="sr-only">Remove</span>
            </span>
            {draft.lines.map((line, index) => {
              const entry = byId.get(line.timeEntryId)
              return (
                <div className={LAYOUT_STYLES.row} data-kr-element="billing-plan-line-row" key={line.timeEntryId}>
                  <span className={`${STYLES.cell} ${LAYOUT_STYLES.order}`}>
                    <button aria-label="Move up" className={STYLES.iconButton} disabled={busy || index === 0} type="button" onClick={() => update({ lines: moveDraftLine(draft.lines, index, -1) })}>
                      <KRHomebaseIcon className="size-[10px] rotate-180" name="chevron" />
                    </button>
                    <button aria-label="Move down" className={STYLES.iconButton} disabled={busy || index === draft.lines.length - 1} type="button" onClick={() => update({ lines: moveDraftLine(draft.lines, index, 1) })}>
                      <KRHomebaseIcon className="size-[10px]" name="chevron" />
                    </button>
                  </span>
                  <span className={STYLES.cell}>
                    <input aria-label={`Label of line ${index + 1}`} className={STYLES.field} disabled={busy} maxLength={120} value={line.label} onChange={(event) => update({ lines: draft.lines.map((item, at) => (at === index ? { ...item, label: event.target.value } : item)) })} />
                  </span>
                  <span className={`${STYLES.cell} truncate`} title={entry?.description}>
                    {entry ? `${entry.date} · ${entry.description}` : line.timeEntryId}
                  </span>
                  <span className={`${STYLES.cell} ${STYLES.amount}`}>{formatAccountingAmount(entry?.amount ?? 0)}</span>
                  <span className={STYLES.cell}>
                    <button aria-label="Take this entry off the plan" className={STYLES.iconButton} disabled={busy || locked} title={locked ? 'Part of this plan is billed: lines can no longer be removed.' : 'Take this entry off the plan'} type="button" onClick={() => update({ lines: removeDraftLine(draft.lines, index) })}>
                      <KRHomebaseIcon className="size-[10px]" name="close" />
                    </button>
                  </span>
                </div>
              )
            })}
          </div>
        ) : (
          <p className={STYLES.muted}>No lines yet. Add the flat-fee entries of this engagement below.</p>
        )}

        {/* Entries that may be added: flat fee on this matter, on no invoice and no other plan. */}
        {locked ? null : (
          <>
            <h3 className={STYLES.sectionTitle}>Flat-fee entries on this matter</h3>
            {choices.length ? (
              <div className={LAYOUT_STYLES.choiceTable} data-kr-element="billing-plan-entry-choices">
                {choices.map((entry) => (
                  <div className={LAYOUT_STYLES.row} key={entry.id}>
                    <span className={STYLES.cell}>
                      <button className={STYLES.addButton} disabled={busy} type="button" onClick={() => addLine(entry)}>
                        Add
                      </button>
                    </span>
                    <span className={STYLES.cell}>{entry.date}</span>
                    <span className={`${STYLES.cell} truncate`} title={entry.description}>
                      {entry.description}
                    </span>
                    <span className={`${STYLES.cell} ${STYLES.amount}`}>{formatAccountingAmount(entry.amount)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className={STYLES.muted} data-kr-element="billing-plan-no-choices">None left. Enter each piece of work whole in Time &amp; Fees as a Flat Fee Service on this matter (Phase I $4,500), then add it here.</p>
            )}
          </>
        )}

        {error ? <p className={STYLES.error} role="alert">{error}</p> : null}
        <footer className={LAYOUT_STYLES.footer} data-kr-element="billing-plan-dialog-footer">
          <span className={problem && dirty ? STYLES.problem : STYLES.muted}>{busy ? <RainbowBusySpinner busy hideWhenIdle={false} label="Saving the plan" size={16} /> : dirty ? (problem ?? 'Ready to save.') : locked ? 'Part of this plan is billed: entries and matter are fixed.' : ''}</span>
          <div className={LAYOUT_STYLES.actions}>
            <button className={STYLES.cancelButton} disabled={busy} type="button" onClick={leave}>
              Cancel
            </button>
            {/* Save Changes keeps its place; it shows only while the plan differs from what was saved. */}
            <button className={`${STYLES.saveButton} ${dirty ? '' : 'invisible'}`} data-kr-action="billing-plan-save" disabled={busy || Boolean(problem)} type="button" onClick={() => void save()}>
              Save Changes
            </button>
          </div>
        </footer>
        {tour.overlay}
      </section>
      <U6ConfirmationDialog cancelLabel="Stay" confirmLabel="Leave" description="This plan has changes that are not saved." open={askLeave} title="Leave without saving?" onCancel={() => setAskLeave(false)} onConfirm={onClose} />
    </div>
  )
}
