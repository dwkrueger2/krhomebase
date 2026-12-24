// file: apps/web/features/billing/components/BillingEntryTypesHelp.tsx
// The billing Help tab's guide to the entry types (web patch 720; the requester, Dec 23, 2026: "We need to describe the
// different billing entry types and preferably show the cards different colors and how they are used").
//
// One card for each choice in the entry dialog's Entry type list, its header in that type's banner color
// (`entryTypeBanners.ts`, the map the dialog uses, so the card and the dialog always match). Each card answers the same
// three questions. Below them: how to select entries in Time & Fees, and what Reclassify Selected does.
// `BillingHelp` draws this between the two workflows. A change to an entry type's rules changes its card here.

import { ENTRY_TYPE_BANNERS, type EntryTypeChoice } from '../entryTypeBanners'

const STYLES = {
  card: 'overflow-hidden rounded border border-[var(--kr-theme-line,#d7dee5)] bg-(--kr-theme-card-surface) shadow-sm',
  title: 'text-[10pt] font-bold text-[var(--kr-theme-text,#243142)]',
  tag: 'text-[9pt] font-semibold text-[var(--kr-theme-text,#243142)]',
  term: 'font-semibold text-[var(--kr-theme-text,#243142)]',
  body: 'text-[9pt] leading-snug text-[var(--kr-theme-text-muted,#526172)]',
  plainHeader: 'border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#eef3f7)]',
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
  facts: 'px-2 py-1 gap-x-2 gap-y-[3px] grid grid-cols-[64px_minmax(0,1fr)]',
  howFacts: 'px-2 py-1 gap-x-2 gap-y-[3px] grid grid-cols-[130px_minmax(0,1fr)]',
} as const

/** `tag`: the money in a few words, at the right of the card's header. */
interface EntryTypeHelp { type: EntryTypeChoice; tag: string; use: string; enter: string; client: string }

const ENTRY_TYPES: readonly EntryTypeHelp[] = [
  { type: 'Time', tag: 'Hours × rate', use: 'Work billed by the hour.', enter: 'Hours and a rate.', client: 'The hours, the rate and the amount.' },
  { type: 'No Charge', tag: '$0.00', use: 'A courtesy on a matter that pays by the hour, such as a short call.', enter: 'The real hours. The rate is kept as the value of the work.', client: 'The hours and "No charge", when the entry is on an invoice. Never the rate.' },
  { type: 'Pro Bono', tag: '$0.00', use: 'Work given free as pro bono. The same as No Charge, saved apart so pro bono hours can be totaled.', enter: 'The real hours. The rate is kept as the value of the work.', client: 'The hours and "Pro bono", when the entry is on an invoice. Never the rate.' },
  { type: 'Flat Fee Service', tag: 'One set amount', use: 'The fee itself: one price for a whole service, such as an estate plan.', enter: 'The amount. No hours or rate.', client: 'The description and the amount.' },
  { type: 'Flat Fee Work', tag: '$0.00, covered by its fee', use: 'Time spent on a flat fee service, so the firm can see what the fee took.', enter: 'The hours and the flat fee it belongs to, on the same matter. + Work on the fee\u2019s row starts one.', client: 'Nothing, total hours or work detail under the fee, as chosen for the matter or the invoice. Never the rate.' },
  { type: 'Expense Recovery', tag: 'Quantity × unit cost', use: 'A cost the client repays, such as a filing fee. A cost the flat fee pays for is marked Covered by FFS and is $0.00.', enter: 'A quantity and a unit cost.', client: 'The cost and its amount. A covered cost is not billed.' },
]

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

/** The entry type cards, then selecting entries and Reclassify Selected. */
export default function BillingEntryTypesHelp() {
  return (
    <>
      <header>
        <h2 className={STYLES.pageTitle}>Billing Entry Types</h2>
        <p className={`${LAYOUT_STYLES.pageIntro} ${STYLES.pageIntro}`}>Choose the type in Time & Fees when you add or edit an entry. The top of the entry window has the same color as the card.</p>
      </header>
      {/* Entry type cards: one for each choice of the Entry type list, in its banner color. */}
      <div className={LAYOUT_STYLES.typeGrid} data-kr-element="billing-help-entry-types">
        {ENTRY_TYPES.map((item) => (
          <article className={STYLES.card} data-kr-element={`billing-help-type-${item.type.toLowerCase().replaceAll(' ', '-')}`} key={item.type}>
            <div className={`${LAYOUT_STYLES.bannerHeader} ${ENTRY_TYPE_BANNERS[item.type]}`}><h3 className={STYLES.title}>{item.type}</h3><span className={STYLES.tag}>{item.tag}</span></div>
            <Facts facts={[['Use it for', item.use], ['Enter', item.enter], ['Client sees', item.client]]} layout={LAYOUT_STYLES.facts} />
          </article>
        ))}
      </div>
      {/* Working with entries: selecting rows, and Reclassify Selected. */}
      <div className={LAYOUT_STYLES.howGrid}>
        <article className={STYLES.card} data-kr-element="billing-help-selecting"><div className={`${LAYOUT_STYLES.plainHeader} ${STYLES.plainHeader}`}><h3 className={STYLES.title}>Selecting entries in Time & Fees</h3></div><Facts facts={SELECTING} layout={LAYOUT_STYLES.howFacts} /></article>
        <article className={STYLES.card} data-kr-element="billing-help-reclassify"><div className={`${LAYOUT_STYLES.plainHeader} ${STYLES.plainHeader}`}><h3 className={STYLES.title}>Reclassify Selected</h3></div><Facts facts={RECLASSIFYING} layout={LAYOUT_STYLES.howFacts} /></article>
      </div>
    </>
  )
}
