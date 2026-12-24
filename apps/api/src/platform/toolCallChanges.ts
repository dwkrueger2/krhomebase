// file: apps/api/src/platform/toolCallChanges.ts
/**
 * The log of changes to the API calls open to outside tools (API patch 96; stage 1 of the tool compatibility plan, the
 * requester, Dec 3, 2026: "We do have to force breaking a tool if it becomes non-compliant").
 *
 * Every call open to tools carries a number (`callNumber` in `defineRoute()`). A change a tool built for the old call
 * could get wrong raises the number by one and adds an entry here, the way a migration adds its row to the migration
 * log. A later stage refuses a tool whose list names another number; until then nothing is refused.
 *
 * `pnpm tool-calls` compares the calls with `openapi/tool-calls.json` and refuses to rewrite it while a change is not
 * settled here (`scripts/toolCallShapes.ts` holds the rules). A computer cannot see every unsafe change: **a field
 * whose meaning changed, or a rule made stricter, looks the same.** Raise the number and add the entry by hand.
 *
 * Entries are added at the end. An entry already in `tool-calls.json` is never changed or removed.
 */

export interface ToolCallChange {
  /** The call, for example `POST /v1/leads`. */
  call: string
  /** The call's number after the change. */
  callNumber: number
  /** The day, `YYYY-MM-DD`. */
  date: string
  /** The API patch that made the change. */
  apiPatch: string
  /**
   * `stops-tools`: a tool built for the number before is not safe any more (the number went up by one).
   * `keeps-tools`: the check asked for a decision, and a tool built before is safe (the number stays).
   */
  effect: 'stops-tools' | 'keeps-tools'
  /** What changed, in a sentence a developer understands; for `keeps-tools`, why older tools are safe. */
  what: string
  /** True when the call was removed or closed to tools. Its number is never used again: opened later, it starts one higher. */
  retired?: true
}

/** Every change since the calls were numbered, oldest first. */
export const TOOL_CALL_CHANGES: readonly ToolCallChange[] = [
  {
    call: 'GET /v1/billing/clients/{clientId}',
    callNumber: 1,
    date: '2026-12-22',
    apiPatch: '144',
    effect: 'keeps-tools',
    what: 'timeEntries[].kind may now be "Expense Recovery" (a cost recovered from the client, quantity in hours and unit cost in rate). Its hours, rate and amount mean what they meant (amount = hours x rate), so a tool that totals or lists entries reads it correctly; only KR Homebase makes such entries, and a tool may not send one (stage A6).',
  },
  {
    call: 'GET /v1/billing/time-entry-batches/{batchId}',
    callNumber: 1,
    date: '2026-12-23',
    apiPatch: '146',
    effect: 'keeps-tools',
    what: 'entries[].kind may now be "Expense Recovery" (docs/26 stage A6: a tool may save an expense). A batch holds only the entries its own tool saved, and a tool built before could not save an expense (it was refused), so its batches never hold one; its hours, rate and amount mean what they meant.',
  },
  {
    call: 'GET /v1/billing/clients/{clientId}',
    callNumber: 2,
    date: '2026-12-23',
    apiPatch: '148',
    effect: 'stops-tools',
    what: 'Flat Fee Work (docs/26): a time entry with includedIn is work or a cost covered by that flat fee, saved at amount 0 and never billed; a fee carries includedHours, includedValue and includedExpenses; timeEntries[].kind may be "Expense Recovery" (quantity in hours, unit cost in rate); an invoice may carry includedWorkView and includedWorkOmitted. A tool that totals hours or values, or treats every Time entry as billable time, must leave covered entries out (raised by the requester, Dec 23, 2026, once the bulk billing entry tool was updated).',
  },
  {
    call: 'POST /v1/leads',
    callNumber: 2,
    date: '2026-12-24',
    apiPatch: '154',
    effect: 'stops-tools',
    what: 'Proposal Sent (docs/28): status "proposal" is refused (422 LEAD_PROPOSAL_STATUS). A proposal is sent in KR Homebase, which opens the client account and sets the status.',
  },
  {
    call: 'PATCH /v1/leads/{leadId}',
    callNumber: 2,
    date: '2026-12-24',
    apiPatch: '154',
    effect: 'stops-tools',
    what: 'Proposal Sent (docs/28): status "proposal" is refused (422 LEAD_PROPOSAL_STATUS), and while a proposal is out the status cannot be changed here (409 LEAD_PROPOSAL_OPEN).',
  },
  {
    call: 'POST /v1/leads/{leadId}/conversion',
    callNumber: 2,
    date: '2026-12-24',
    apiPatch: '154',
    effect: 'stops-tools',
    what: 'LeadStream (docs/28): the lead\'s WorkStream entries stay on the lead; the client gets one entry, "Lead L114 converted to a client". movedWorkstreamEntries is always 0. A lead with a proposal out converts only into its proposal\'s account (409 LEAD_PROPOSAL_OPEN).',
  },
  {
    call: 'POST /v1/contacts',
    callNumber: 2,
    date: '2026-12-24',
    apiPatch: '154',
    effect: 'stops-tools',
    what: 'Proposal Sent (docs/28): a new contact\'s lead may not have status "proposal" (422 LEAD_PROPOSAL_STATUS).',
  },
  {
    call: 'PATCH /v1/clients/status',
    callNumber: 2,
    date: '2026-12-24',
    apiPatch: '154',
    effect: 'stops-tools',
    what: 'Proposal Sent (docs/28): an account with a proposal out cannot be made inactive here (409 CLIENT_PROPOSAL_OPEN); it is accepted or declined in KR Homebase.',
  },
]
