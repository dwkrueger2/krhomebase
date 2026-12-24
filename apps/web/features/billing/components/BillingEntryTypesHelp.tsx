// file: apps/web/features/billing/components/BillingEntryTypesHelp.tsx
// The billing Help tab's guide to the entry types (web patch 720; the requester, Dec 23, 2026: "We need to describe the
// different billing entry types and preferably show the cards different colors and how they are used").
//
// One card for each choice in the entry dialog's Entry type list, its header in that type's banner color
// (`entryTypeBanners.ts`, the map the dialog uses, so the card and the dialog always match). Each card answers the same
// three questions. Below them: how to select entries in Time & Fees, and what Reclassify Selected does.
// `BillingHelp` draws this between the two workflows. A change to an entry type's rules changes its card here.
//
// Read aloud, with the categories (web patch 721; the requester, Dec 24, 2026: "describe the billing categories. Users
// need that explained"): the section has a spoken guide of its own, contracts `billing-entry-types`, which also holds each
// card's title and "Use it for" line, so the card and the voice change together. `BillingHelp` owns the guide, because it
// pauses the other guides. The Categories card explains the entry dialog's Activity category and Expense category lists;
// the words follow the firm's billing note instructions (`docs/ai-instructions/00 billing-note.md`, section 5).

import { BILLING_ENTRY_TYPES_NARRATION, TIME_ENTRY_ACTIVITY_CATEGORIES } from '@krhomebase/contracts'
import NarrationPlayer, { narrationCardLook, narrationListenProps } from '@/components/narration/NarrationPlayer.client'
import type { Narration } from '@/components/narration/useNarration.client'
import { ENTRY_TYPE_BANNERS, type EntryTypeChoice } from '../entryTypeBanners'
import { EXPENSE_CATEGORIES } from '../timeEntryChoices'

const STYLES = {
  card: 'overflow-hidden rounded border border-[var(--kr-theme-line,#d7dee5)] bg-(--kr-theme-card-surface) shadow-sm',
  title: 'text-[10pt] font-bold text-[var(--kr-theme-text,#243142)]',
  tag: 'text-[9pt] font-semibold text-[var(--kr-theme-text,#243142)]',
  term: 'font-semibold text-[var(--kr-theme-text,#243142)]',
  body: 'text-[9pt] leading-snug text-[var(--kr-theme-text-muted,#526172)]',
  plainHeader: 'border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#eef3f7)]',
  /** A card that starts the guide when pressed (as the workflow cards of `BillingHelp`). */
  listenable: 'cursor-pointer hover:shadow-md focus-visible:outline-2 focus-visible:outline-(--kr-theme-brand-primary-active)',
  subhead: 'text-[9pt] font-bold text-[var(--kr-theme-text,#243142)]',
  pageTitle: 'text-[13pt] font-bold text-[var(--kr-theme-text,#243142)]',
  pageIntro: 'text-[10pt] text-[var(--kr-theme-text-muted,#526172)]',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

const LAYOUT_STYLES = {
  pageIntro: 'mt-1',
  typeGrid: 'gap-2 grid md:grid-cols-2 xl:grid-cols-3',
  howGrid: 'gap-2 grid md:grid-cols-2',
  // Left padding comes from the banner (`ENTRY_TYPE_BANNERS`), which has a colored left bar.
  bannerHeader: 'py-1 pr-2 gap-2 flex items-baseline justify-between',
  plainHeader: 'px-2 py-1',
  cardIntro: 'px-2 pt-1',
  categoryGrid: 'grid md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]',
  subhead: 'px-2 pt-1',
  facts: 'px-2 py-1 gap-x-2 gap-y-[3px] grid grid-cols-[64px_minmax(0,1fr)]',
  howFacts: 'px-2 py-1 gap-x-2 gap-y-[3px] grid grid-cols-[130px_minmax(0,1fr)]',
} as const

/**
 * `step`: the guide's step with this card's "Use it for" line and its spoken words. `tag`: the money in a few words, at
 * the right of the card's header.
 */
interface EntryTypeHelp { type: EntryTypeChoice; step: string; tag: string; enter: string; client: string }

export const ENTRY_TYPES: readonly EntryTypeHelp[] = [
  { type: 'Time', step: 'time', tag: 'Hours × rate', enter: 'Hours and a rate.', client: 'The hours, the rate and the amount.' },
  { type: 'No Charge', step: 'no-charge', tag: '$0.00', enter: 'The real hours. The rate is kept as the value of the work.', client: 'The hours and "No charge", when the entry is on an invoice. Never the rate.' },
  { type: 'Pro Bono', step: 'pro-bono', tag: '$0.00', enter: 'The real hours. The rate is kept as the value of the work.', client: 'The hours and "Pro bono", when the entry is on an invoice. Never the rate.' },
  { type: 'Flat Fee Service', step: 'flat-fee-service', tag: 'One set amount', enter: 'The amount. No hours or rate.', client: 'The description and the amount.' },
  { type: 'Flat Fee Work', step: 'flat-fee-work', tag: '$0.00, covered by its fee', enter: 'The hours and the flat fee it belongs to, on the same matter. + Work on the fee\u2019s row starts one.', client: 'Nothing, total hours or work detail under the fee, as chosen for the matter or the invoice. Never the rate.' },
  { type: 'Expense Recovery', step: 'expense-recovery', tag: 'Quantity × unit cost', enter: 'A quantity and a unit cost.', client: 'The cost and its amount. A covered cost is not billed.' },
]

/** What each activity category is for. A category added to the list needs its line here (the type fails until then). */
const ACTIVITY_MEANINGS: Record<(typeof TIME_ENTRY_ACTIVITY_CATEGORIES)[number], string> = {
  'EP Work': 'Estate planning work.',
  Review: 'Reading and analyzing documents, records, letters and the law. Legal research is included.',
  Drafting: 'Preparing or revising legal documents, letters, pleadings and memos.',
  'Client communication': 'Calls, meetings, emails and letters with the client, or with someone acting for the client.',
  Accounting: 'Financial work for the matter: inventories, accountings, asset schedules and Medicaid calculations.',
  Administration: 'Clerical work, such as scheduling, copying and mailing, and the firm’s own internal time.',
  General: 'Legal work that fits none of these: official filings, court appearances, and calls or meetings with third parties.',
}

/** What each expense category is for. */
const EXPENSE_MEANINGS: Record<(typeof EXPENSE_CATEGORIES)[number], string> = {
  'Filing fees': 'Court, recording and agency fees.',
  Postage: 'Mailing costs.',
  Printing: 'Printing and copying costs.',
  'Travel recovery': 'Travel costs the client repays.',
}

const SELECTING: readonly (readonly [string, string])[] = [
  ['Double-click', 'Opens the entry. Enter does the same.'],
  ['Click', 'Selects that entry only.'],
  ['Ctrl+click', 'Adds one entry, or takes it out.'],
  ['Shift+click', 'Selects every entry from the last one clicked. Ctrl+Shift+click adds them to the selection.'],
  ['Click and drag', 'Selects the entries you cross.'],
  ['Ctrl+A, Escape', 'Selects every entry shown, or none.'],
]

const RECLASSIFYING: readonly (readonly [string, string])[] = [
  ['When it shows', 'The client has a flat fee, and time that could go in or out of one. Select entries to turn it on.'],
  ['Include in a flat fee', 'Time, No Charge or Pro Bono becomes Flat Fee Work at $0.00, under a fee on the same matter.'],
  ['Remove from flat fee', 'Flat Fee Work becomes Time, No Charge or Pro Bono. As Time it is billable again: the amount is shown and you choose the billing status.'],
  ['What cannot change', 'Invoiced entries, entries on a billing plan, entries with no hours and entries on another matter. They are listed with the reason.'],
]

function Facts({ facts, layout }: { facts: readonly (readonly [string, string])[]; layout: string }) {
  return <dl className={`${layout} ${STYLES.body}`}>{facts.map(([term, words]) => <div className="contents" key={term}><dt className={STYLES.term}>{term}</dt><dd>{words}</dd></div>)}</dl>
}

export interface BillingEntryTypesHelpProps {
  /** The `billing-entry-types` guide, owned by `BillingHelp`. */
  guide: Narration
  /** Pauses the tab's other guides before this one is read. */
  onBeforeStart: () => void
}

/** The player, the entry type cards and the Categories card, then selecting entries and Reclassify Selected. */
export default function BillingEntryTypesHelp({ guide, onBeforeStart }: BillingEntryTypesHelpProps) {
  const steps = BILLING_ENTRY_TYPES_NARRATION.steps
  /** A card's look and press, by its step in the guide: lit while it is read, and a press reads from it. */
  const spoken = (step: string, name: string) => {
    const index = steps.findIndex((item) => item.id === step)
    const onListen = guide.supported
      ? () => {
          onBeforeStart()
          guide.jumpTo(index)
        }
      : undefined
    return { className: `${STYLES.card} ${onListen ? STYLES.listenable : ''} ${narrationCardLook(guide, index)}`, ...narrationListenProps(name, guide.step === index, onListen) }
  }
  const bodyOf = (step: string) => steps.find((item) => item.id === step)!.body
  return (
    <>
      <header>
        <h2 className={STYLES.pageTitle}>Billing Entry Types and Categories</h2>
        <p className={`${LAYOUT_STYLES.pageIntro} ${STYLES.pageIntro}`}>Choose the type in Time & Fees when you add or edit an entry. The top of the entry window has the same color as the card.</p>
      </header>
      {/* Player: reads the six entry types, then the categories. */}
      <NarrationPlayer listenLabel="Listen to the entry types" marker="billing-entry-types-narration" narration={guide} onBeforeStart={onBeforeStart} steps={steps} />
      {/* Entry type cards: one for each choice of the Entry type list, in its banner color. */}
      <div className={LAYOUT_STYLES.typeGrid} data-kr-element="billing-help-entry-types">
        {ENTRY_TYPES.map((item) => (
          <article {...spoken(item.step, item.type)} data-kr-element={`billing-help-type-${item.type.toLowerCase().replaceAll(' ', '-')}`} key={item.type}>
            <div className={`${LAYOUT_STYLES.bannerHeader} ${ENTRY_TYPE_BANNERS[item.type]}`}><h3 className={STYLES.title}>{item.type}</h3><span className={STYLES.tag}>{item.tag}</span></div>
            <Facts facts={[['Use it for', bodyOf(item.step)], ['Enter', item.enter], ['Client sees', item.client]]} layout={LAYOUT_STYLES.facts} />
          </article>
        ))}
      </div>
      {/* Categories: what each choice of the Activity category and Expense category lists is for. */}
      <article {...spoken('categories', 'the categories')} data-kr-element="billing-help-categories">
        <div className={`${LAYOUT_STYLES.plainHeader} ${STYLES.plainHeader}`}><h3 className={STYLES.title}>Categories</h3></div>
        <p className={`${LAYOUT_STYLES.cardIntro} ${STYLES.body}`}>{bodyOf('categories')} Choose Type your own when none fits. The entry type says how it is billed.</p>
        <div className={LAYOUT_STYLES.categoryGrid}>
          <section data-kr-element="billing-help-activity-categories"><h4 className={`${LAYOUT_STYLES.subhead} ${STYLES.subhead}`}>Activity category, for time and fees</h4><Facts facts={TIME_ENTRY_ACTIVITY_CATEGORIES.map((item) => [item, ACTIVITY_MEANINGS[item]] as const)} layout={LAYOUT_STYLES.howFacts} /></section>
          <section data-kr-element="billing-help-expense-categories"><h4 className={`${LAYOUT_STYLES.subhead} ${STYLES.subhead}`}>Expense category, for Expense Recovery</h4><Facts facts={EXPENSE_CATEGORIES.map((item) => [item, EXPENSE_MEANINGS[item]] as const)} layout={LAYOUT_STYLES.howFacts} /></section>
        </div>
      </article>
      {/* Working with entries: selecting rows, and Reclassify Selected. */}
      <div className={LAYOUT_STYLES.howGrid}>
        <article className={STYLES.card} data-kr-element="billing-help-selecting"><div className={`${LAYOUT_STYLES.plainHeader} ${STYLES.plainHeader}`}><h3 className={STYLES.title}>Selecting entries in Time & Fees</h3></div><Facts facts={SELECTING} layout={LAYOUT_STYLES.howFacts} /></article>
        <article className={STYLES.card} data-kr-element="billing-help-reclassify"><div className={`${LAYOUT_STYLES.plainHeader} ${STYLES.plainHeader}`}><h3 className={STYLES.title}>Reclassify Selected</h3></div><Facts facts={RECLASSIFYING} layout={LAYOUT_STYLES.howFacts} /></article>
      </div>
    </>
  )
}
