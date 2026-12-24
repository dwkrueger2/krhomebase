'use client'
// file: apps/web/features/billing/components/BillingHelp.client.tsx
// Ported from the old app (hb-components/KR-Billing/BillingHelp.client.tsx); only the green dashed layout-check border was
// removed.
//
// Billing plans (the requester, Dec 4, 2026, web patch 652: "I really like the style of the Help tab on billing; make
// sure that help is updated"): a second workflow in the same cards, "Billing a Flat Fee in Parts", with four drawings of
// its own (`PlanEntriesGraphic` to `PlanCollectGraphic`), and definitions of a billing plan, a plan line and a locked
// invoice. Steps 3 and 4 of the first workflow now say an invoice is locked before a payment is posted to it (the
// requester's rule of Nov 16, 2026). The user guide is `docs/help-docs/02_Billing-Plans.md`.
//
// Spoken guides (web patch 702; the requester, Dec 11, 2026: "Lets build audio guides for the billing help. Build the a
// separate audio for the flat fee portions"): each workflow has its own player (`NarrationPlayer`) reading its own
// guide, `billing-workflow` and `billing-flat-fees` (`packages/contracts/src/narrations/billing.ts`, which holds the
// cards' words too, so the card and the voice never drift apart). The step being read is outlined in Signal Orange,
// the others dimmed; a card starts its guide there. Starting one guide pauses the other. Leaving the tab stops both.
//
// Entry types (web patch 720; the requester, Dec 23, 2026): `BillingEntryTypesHelp`, between the two workflows, has a card
// for each entry type in its own color, how to select entries, and Reclassify Selected. The definitions no longer repeat
// Time entry and Fee entry; they gain Billing status.
//
// The entry types read aloud (web patch 721; the requester, Dec 24, 2026: "describe the billing categories. Users need
// that explained"): that section has a guide of its own too, `billing-entry-types`, and a card for the categories. Three
// guides now; starting one pauses the others.

import type { ReactNode } from 'react'
import { BILLING_ENTRY_TYPES_NARRATION, BILLING_FLAT_FEES_NARRATION, BILLING_WORKFLOW_NARRATION } from '@krhomebase/contracts'
import NarrationPlayer, { narrationCardLook, narrationListenProps } from '@/components/narration/NarrationPlayer.client'
import BillingEntryTypesHelp from './BillingEntryTypesHelp'
import { useNarration, type Narration } from '@/components/narration/useNarration.client'

const STYLES = {
  card: 'overflow-hidden rounded border border-[var(--kr-theme-line,#d7dee5)] bg-(--kr-theme-card-surface) shadow-sm',
  shell: 'text-[10pt] leading-tight text-[var(--kr-theme-text,#243142)]',
  stepNumber: 'flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--kr-theme-brand-primary,#21394f)] text-[10pt] font-bold text-white',
  title: 'text-[10pt] font-bold text-[var(--kr-theme-text,#243142)]',
  body: 'text-[9pt] leading-relaxed text-[var(--kr-theme-text-muted,#526172)]',
  definition: 'py-1.5 border-t border-[var(--kr-theme-line,#d7dee5)] text-[9pt] leading-relaxed text-[var(--kr-theme-text-muted,#526172)]',
  definitionsHeader: 'border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#eef3f7)]',
  pageTitle: 'text-[13pt] font-bold text-[var(--kr-theme-text,#243142)]',
  pageIntro: 'mt-1 text-[10pt] text-[var(--kr-theme-text-muted,#526172)]',
  /** A card that starts its guide when pressed. */
  listenable: 'cursor-pointer hover:shadow-md focus-visible:outline-2 focus-visible:outline-(--kr-theme-brand-primary-active)',
} as const

const LAYOUT_STYLES = {
  root: 'p-2 grid gap-3',
  workflowGrid: 'gap-2 grid md:grid-cols-2 xl:grid-cols-5',
  cardHeader: 'p-2 flex items-start gap-2',
  cardBody: 'px-2 pb-2',
  graphic: 'mb-1 flex h-20 items-center justify-center rounded bg-[var(--kr-theme-muted-surface,#f7f9fb)]',
  definitions: 'grid gap-0 md:grid-cols-2',
  definitionItem: 'px-2',
  definitionsHeader: 'px-2 py-1',
  planGrid: 'gap-2 grid md:grid-cols-2 xl:grid-cols-4',
} as const

/**
 * `element`: the step's marker; left out, `billing-workflow-step-<number>` (the billing plan steps name their own).
 * `look`: the reading's outline or dimming (`narrationCardLook`); `onListen`: starts the guide at this step.
 */
interface WorkflowStepProps { children: ReactNode; color: string; description: string; element?: string; look?: string; number: number; onListen?: () => void; reading?: boolean; title: string }

function WorkflowStep({ children, color, description, element, look = '', number, onListen, reading = false, title }: WorkflowStepProps) {
  const listen = narrationListenProps(`step ${number}`, reading, onListen)
  return <article className={`${STYLES.card} ${onListen ? STYLES.listenable : ''} ${look}`} data-kr-element={element ?? `billing-workflow-step-${number}`} {...listen}><div className={`${LAYOUT_STYLES.cardHeader} ${color}`}><span className={STYLES.stepNumber}>{number}</span><h2 className={STYLES.title}>{title}</h2></div><div className={LAYOUT_STYLES.cardBody}><div className={LAYOUT_STYLES.graphic}>{children}</div><p className={STYLES.body}>{description}</p></div></article>
}

/** Each step's header color and drawing, by the guide's step id (the colors and drawings as before the guides). */
const WORKFLOW_LOOK: Record<string, { color: string; drawing: ReactNode }> = {
  enter: { color: 'bg-[#dcecf1]', drawing: <TimeFeeGraphic /> },
  invoice: { color: 'bg-[#fff7cf]', drawing: <InvoiceSelectionGraphic /> },
  send: { color: 'bg-[#e8e2f2]', drawing: <SendInvoiceGraphic /> },
  payment: { color: 'bg-[#e6f1e8]', drawing: <PaymentGraphic /> },
  statement: { color: 'bg-[#f2e9de]', drawing: <StatementGraphic /> },
}
const PLAN_LOOK: Record<string, { color: string; drawing: ReactNode }> = {
  work: { color: 'bg-[#dcecf1]', drawing: <PlanEntriesGraphic /> },
  plan: { color: 'bg-[#fff7cf]', drawing: <PlanLinesGraphic /> },
  part: { color: 'bg-[#e8e2f2]', drawing: <PlanDepositGraphic /> },
  collect: { color: 'bg-[#e6f1e8]', drawing: <PlanCollectGraphic /> },
}

/** Pauses whichever of `guides` is being read, so only one voice is heard. */
function pauseAll(...guides: Narration[]) {
  for (const guide of guides) if (guide.playing) guide.pause()
}

function TimeFeeGraphic() { return <svg aria-label="Time and fee entry illustration" height="82" viewBox="0 0 180 82" width="180"><rect fill="#dcecf1" height="82" rx="8" width="180" /><rect fill="#fff" height="48" rx="4" stroke="#21394f" width="124" x="28" y="17" /><rect fill="#8a715c" height="8" rx="2" width="40" x="38" y="28" /><rect fill="#c4ccd4" height="6" rx="2" width="92" x="38" y="45" /><circle cx="137" cy="28" fill="#e6f1e8" r="12" stroke="#31563a" /><path d="m132 28 4 4 7-8" fill="none" stroke="#31563a" strokeWidth="3" /></svg> }
function InvoiceSelectionGraphic() { return <svg aria-label="Invoice selection illustration" height="82" viewBox="0 0 180 82" width="180"><rect fill="#fff7cf" height="82" rx="8" width="180" /><rect fill="#fff" height="48" rx="4" stroke="#21394f" width="124" x="28" y="17" /><path d="M42 31h8v8h-8zM42 47h8v8h-8z" fill="none" stroke="#21394f" strokeWidth="2" /><path d="M56 35h78M56 51h64" stroke="#8a715c" strokeWidth="4" /><path d="m138 50 8 8 15-18" fill="none" stroke="#31563a" strokeWidth="4" /></svg> }
function SendInvoiceGraphic() { return <svg aria-label="Send invoice illustration" height="82" viewBox="0 0 180 82" width="180"><rect fill="#e8e2f2" height="82" rx="8" width="180" /><rect fill="#fff" height="40" rx="4" stroke="#21394f" width="80" x="20" y="21" /><path d="m25 27 35 23 35-23" fill="none" stroke="#8a715c" strokeWidth="3" /><path d="M112 41h42M143 27l15 14-15 14" fill="none" stroke="#31563a" strokeWidth="5" /></svg> }
function PaymentGraphic() { return <svg aria-label="Receive payment illustration" height="82" viewBox="0 0 180 82" width="180"><rect fill="#e6f1e8" height="82" rx="8" width="180" /><rect fill="#fff" height="34" rx="17" stroke="#31563a" width="86" x="45" y="24" /><path d="M61 41h54" stroke="#31563a" strokeWidth="4" /><path d="m92 15 14 14-14 14" fill="none" stroke="#8a715c" strokeWidth="4" /><circle cx="61" cy="41" fill="#fff7cf" r="8" stroke="#8a715c" strokeWidth="2" /></svg> }
// Billing plan drawings (web patch 652), in the first workflow's colors and strokes.
function PlanEntriesGraphic() { return <svg aria-label="Flat-fee entries illustration" height="82" viewBox="0 0 180 82" width="180"><rect fill="#dcecf1" height="82" rx="8" width="180" /><rect fill="#fff" height="56" rx="4" stroke="#21394f" width="132" x="24" y="13" /><path d="M34 27h58M34 41h58M34 55h58" stroke="#c4ccd4" strokeWidth="5" /><path d="M110 27h36M110 41h36M110 55h36" stroke="#8a715c" strokeWidth="5" /></svg> }
function PlanLinesGraphic() { return <svg aria-label="Billing plan lines illustration" height="82" viewBox="0 0 180 82" width="180"><rect fill="#fff7cf" height="82" rx="8" width="180" /><rect fill="#fff" height="58" rx="4" stroke="#21394f" width="132" x="24" y="12" /><rect fill="#21394f" height="8" rx="2" width="60" x="34" y="19" /><circle cx="40" cy="39" fill="#21394f" r="5" /><circle cx="40" cy="51" fill="#21394f" r="5" /><circle cx="40" cy="63" fill="#21394f" r="5" /><path d="M52 39h64M52 51h52M52 63h58" stroke="#8a715c" strokeWidth="4" /></svg> }
function PlanDepositGraphic() { return <svg aria-label="Bill part of the plan illustration" height="82" viewBox="0 0 180 82" width="180"><rect fill="#e8e2f2" height="82" rx="8" width="180" /><rect fill="#fff" height="22" rx="4" stroke="#21394f" width="136" x="22" y="22" /><rect fill="#8a715c" height="16" rx="2" width="65" x="25" y="25" /><path d="M90 18v30" stroke="#21394f" strokeDasharray="3 3" strokeWidth="2" /><path d="M30 60h52M98 60h52" stroke="#c4ccd4" strokeWidth="5" /><path d="m45 55 6 5-6 5" fill="none" stroke="#31563a" strokeWidth="3" /></svg> }
function PlanCollectGraphic() { return <svg aria-label="Lock the invoice and post the payment illustration" height="82" viewBox="0 0 180 82" width="180"><rect fill="#e6f1e8" height="82" rx="8" width="180" /><rect fill="#fff" height="52" rx="4" stroke="#21394f" width="64" x="26" y="15" /><path d="M36 28h44M36 39h44M36 50h28" stroke="#b8c3cd" strokeWidth="3" /><path d="M110 38v-8a10 10 0 0 1 20 0v8" fill="none" stroke="#21394f" strokeWidth="4" /><rect fill="#8a715c" height="24" rx="3" width="32" x="104" y="38" /><path d="m112 50 5 5 9-10" fill="none" stroke="#fff" strokeWidth="3" /></svg> }
function StatementGraphic() { return <svg aria-label="Statement of account illustration" height="82" viewBox="0 0 180 82" width="180"><rect fill="#f2e9de" height="82" rx="8" width="180" /><rect fill="#fff" height="52" rx="4" stroke="#21394f" width="104" x="38" y="15" /><path d="M48 28h84M48 39h84M48 50h55" stroke="#b8c3cd" strokeWidth="3" /><path d="m126 53 5 5 10-12" fill="none" stroke="#31563a" strokeWidth="3" /></svg> }

/** Production copy of the P33 billing help visual and wording. */
export default function BillingHelp() {
  const workflowSteps = BILLING_WORKFLOW_NARRATION.steps
  const flatFeeSteps = BILLING_FLAT_FEES_NARRATION.steps
  const workflowGuide = useNarration(workflowSteps, 'billing-workflow')
  const flatFeeGuide = useNarration(flatFeeSteps, 'billing-flat-fees')
  const entryTypeGuide = useNarration(BILLING_ENTRY_TYPES_NARRATION.steps, 'billing-entry-types')
  /** Starts `guide` at `step`; undefined while it has no voice, so the card is not a button. */
  const listenAt = (guide: Narration, others: Narration[], step: number) =>
    guide.supported
      ? () => {
          pauseAll(...others)
          guide.jumpTo(step)
        }
      : undefined
  return <section className={`${LAYOUT_STYLES.root} ${STYLES.shell}`} data-kr-id="p33-billing-help" data-kr-component="P33BillingHelp">
    <header><h2 className={STYLES.pageTitle}>How Client Billing Works</h2><p className={STYLES.pageIntro}>Move work from time entry to a paid statement of account in five reviewable steps.</p></header>
    <NarrationPlayer marker="billing-workflow-narration" narration={workflowGuide} steps={workflowSteps} listenLabel="Listen to how billing works" onBeforeStart={() => pauseAll(entryTypeGuide, flatFeeGuide)} />
    <div className={LAYOUT_STYLES.workflowGrid} data-kr-element="billing-workflow-graphics">
      {workflowSteps.map((step, index) => (
        <WorkflowStep color={WORKFLOW_LOOK[step.id]!.color} description={step.body} key={step.id} look={narrationCardLook(workflowGuide, index)} number={index + 1} onListen={listenAt(workflowGuide, [entryTypeGuide, flatFeeGuide], index)} reading={workflowGuide.step === index} title={step.title}>{WORKFLOW_LOOK[step.id]!.drawing}</WorkflowStep>
      ))}
    </div>
    <BillingEntryTypesHelp guide={entryTypeGuide} onBeforeStart={() => pauseAll(workflowGuide, flatFeeGuide)} />
    {/* Billing plans (web patch 652): a flat fee billed in parts, in the same cards as the five steps above. Its own spoken guide (web patch 702). */}
    <header><h2 className={STYLES.pageTitle}>Billing a Flat Fee in Parts: Billing Plans</h2><p className={STYLES.pageIntro}>A deposit first, then the rest as each piece of work is done. Open the Billing Plans tab; its tour flag shows each part.</p></header>
    <NarrationPlayer marker="billing-flat-fees-narration" narration={flatFeeGuide} steps={flatFeeSteps} listenLabel="Listen to flat fees in parts" onBeforeStart={() => pauseAll(workflowGuide, entryTypeGuide)} />
    <div className={LAYOUT_STYLES.planGrid} data-kr-element="billing-plan-workflow-graphics">
      {flatFeeSteps.map((step, index) => (
        <WorkflowStep color={PLAN_LOOK[step.id]!.color} description={step.body} element={`billing-plan-help-step-${index + 1}`} key={step.id} look={narrationCardLook(flatFeeGuide, index)} number={index + 1} onListen={listenAt(flatFeeGuide, [workflowGuide, entryTypeGuide], index)} reading={flatFeeGuide.step === index} title={step.title}>{PLAN_LOOK[step.id]!.drawing}</WorkflowStep>
      ))}
    </div>
    <section className={STYLES.card} data-kr-element="billing-activity-definitions"><header className={`${LAYOUT_STYLES.definitionsHeader} ${STYLES.definitionsHeader}`}><h2 className="text-[11pt] font-bold text-[var(--kr-theme-text,#243142)]">Billing activity definitions</h2></header><div className={LAYOUT_STYLES.definitions}><div className={LAYOUT_STYLES.definitionItem}><p className={STYLES.definition}><strong>Billing status:</strong> Bill Next Invoice is ready to bill, Delay Bill waits, Not Billable is recorded only, and Billed is on an invoice.</p><p className={STYLES.definition}><strong>Invoice:</strong> A client-facing request for payment that groups selected billable entries and can become locked after approval or delivery.</p><p className={STYLES.definition}><strong>Payment:</strong> Money received from the client and posted against an invoice or as an other-account payment.</p><p className={STYLES.definition}><strong>Locked invoice:</strong> A finalized invoice. A payment can be posted only to a locked invoice; a draft can still change.</p><p className={STYLES.definition}><strong>Billing plan:</strong> One engagement on one matter, billed in parts: flat-fee entries listed as lines, billed by one or more invoices.</p></div><div className={LAYOUT_STYLES.definitionItem}><p className={STYLES.definition}><strong>Write-off:</strong> An approved negative adjustment that reduces an invoice or client-account balance without representing a payment.</p><p className={STYLES.definition}><strong>Statement of account:</strong> The Billing Overview history showing invoices, payments, write-offs, trust transfers, and the running balance.</p><p className={STYLES.definition}><strong>Trust request:</strong> A request or expected funding event that changes the trust view’s requested balance but does not post received or dispersed funds.</p><p className={STYLES.definition}><strong>Disbursement:</strong> Trust funds paid to a vendor, the client, or toward an invoice.</p><p className={STYLES.definition}><strong>Plan line:</strong> One flat-fee entry on a plan, with its label, fee, what is billed and what is left. It is never billed past its fee.</p><p className={STYLES.definition}><strong>Plan discount:</strong> Taken as the invoice’s Write Off, never on a plan line. An invoice has one Write Off.</p></div></div></section>
  </section>
}

