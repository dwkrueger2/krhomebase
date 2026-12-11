// file: packages/contracts/src/narrations/billing.ts
/**
 * The two spoken guides of the billing Help tab (web patch 702; the requester, Dec 11, 2026: "Lets build audio guides
 * for the billing help. Build the a separate audio for the flat fee portions"):
 *
 * - `billing-workflow`, "How client billing works": the five steps from a time entry to a paid statement.
 * - `billing-flat-fees`, "Billing a flat fee in parts": the four steps of a billing plan, recorded on its own.
 *
 * `body` is each card's text on the Help tab, word for word as before these guides (`BillingHelp.client.tsx` draws the
 * cards from here); `say` is what the voice reads. Numbers are written as they should be spoken. Changing any spoken
 * word, the voice or the vibe gives a guide a new version, so its recording no longer matches until
 * `pnpm narrations:record` is run again (this folder's `README.md`). The card text may change without that.
 */

import type { NarrationScript } from '../narrations.ts'

/** The voice and vibe both billing guides share, so they sound like one helper. */
const BILLING_VOICE = {
  model: 'gpt-4o-mini-tts',
  voice: 'coral',
  vibe: 'Warm, friendly and unhurried, like an experienced colleague walking a new team member through the billing screens. Clear and plain, not salesy. Short natural pauses between steps.',
} as const

export const BILLING_WORKFLOW_NARRATION: NarrationScript = {
  id: 'billing-workflow',
  title: 'How client billing works',
  usedIn: 'Billing → a client → Help',
  ...BILLING_VOICE,
  steps: [
    {
      id: 'enter',
      title: 'Enter Time & Fees',
      body: 'Record billable time or a flat-fee service against the correct Client 120 matter.',
      say:
        "Here is how client billing works, from the first time entry to a paid statement. Step one: enter time and fees. In the Time and Fees tab, record billable time, or a flat-fee service, against the client's correct matter. " +
        'Every entry needs a date, a description and an activity category.',
    },
    {
      id: 'invoice',
      title: 'Build an Invoice',
      body: 'Review unbilled entries, select the work to include, and create an invoice.',
      say:
        'Step two: build an invoice. On the Invoices tab, press New Invoice. Add Open Time and Fees lists the work not billed yet. ' +
        'Tick the entries to include, review the draft, and save it. One invoice bills one matter.',
    },
    {
      id: 'send',
      title: 'Send Invoice',
      body: 'Confirm and lock the invoice, then send it to the client through the approved delivery channel.',
      say:
        'Step three: send the invoice. Check it once more, then lock it. A locked invoice is final, and only a locked invoice can take a payment. ' +
        'Then email it to the client from KR Homebase, or print it. The email carries a pay online link, so the client can pay by card.',
    },
    {
      id: 'payment',
      title: 'Receive Payment',
      body: 'Post the received payment to a locked invoice, choose its payment type, and record any approved write-off. A check, cash or wire takes the posting date you choose; Stripe dates a card or ACH payment.',
      say:
        'Step four: receive the payment. On the Payments tab, press Post Payment, choose the locked invoice, and the type of payment. ' +
        'A check, cash or wire is posted on the date you choose. A card payment through Stripe is dated by Stripe. If part of the bill is forgiven, record the approved write-off.',
    },
    {
      id: 'statement',
      title: 'Review Statement',
      body: 'Review the client’s posted activity, payments, write-offs, and ending balance.',
      say:
        "Step five: review the statement. The Billing Overview shows the client's statement of account: every invoice, payment and write-off, with the running balance. " +
        'Choose a matter to see its balance alone, and print or email the statement when the client needs it. That is the whole cycle.',
    },
  ],
}

export const BILLING_FLAT_FEES_NARRATION: NarrationScript = {
  id: 'billing-flat-fees',
  title: 'Billing a flat fee in parts',
  usedIn: 'Billing → a client → Help (Billing Plans)',
  ...BILLING_VOICE,
  steps: [
    {
      id: 'work',
      title: 'Enter the Work',
      body: 'Record each piece of work whole in Time & Fees as a Flat Fee Service on the engagement matter, for example Phase I $4,500.',
      say:
        'Some work is billed as a flat fee in parts: a deposit first, then the rest as each piece of the work is done. KR Homebase does this with a billing plan. ' +
        'Step one: enter the work. In Time and Fees, record each piece of the work whole, as a Flat Fee Service on the engagement matter. For example, Phase one, four thousand five hundred dollars.',
    },
    {
      id: 'plan',
      title: 'Make the Plan',
      body: 'On Billing Plans press New plan, choose the matter, add those entries as lines, and label them as they should print.',
      say:
        "Step two: make the plan. Open the Billing Plans tab and press New plan. Choose the matter, add those flat-fee entries as the plan's lines, and label each line the way it should print on the invoice. " +
        "Once any part is billed, the plan's lines stay as they are.",
    },
    {
      id: 'part',
      title: 'Bill a Part',
      body: 'Press Bill from plan. A deposit by percent or amount goes toward the plan as a whole (or, if chosen, each phase in order or in proportion); later invoices may bill by line. Each makes a draft invoice.',
      say:
        'Step three: bill a part. Press Bill from plan, and bill a deposit by percent or by amount, toward the plan as a whole. Or, if the plan is set that way, toward each phase in order, or in proportion. ' +
        'Later invoices can bill by line. Each one makes a draft invoice, and a line is never billed past its fee.',
    },
    {
      id: 'collect',
      title: 'Lock and Collect',
      body: 'Review the draft, take any discount as its Write Off, lock it and send it. Then post the payment. Each plan shows its next step.',
      say:
        "Step four: lock and collect. Review the draft invoice. If there is a discount, take it as the invoice's Write Off, never on a plan line. " +
        'Then lock the invoice, send it, and post the payment when it comes in. Each plan shows its next step, with the button that does it.',
    },
  ],
}
