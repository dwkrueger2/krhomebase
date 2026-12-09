# Work in Progress in the WorkStream: Plan

<small>Version 1.0</small><br>
<small>Updated Dec 8, 2026 6:09pm</small>

**Status:** proposal for the requester. Nothing built. Written in repository patch 147 at the requester's request (Dec 8, 2026): "Give me a plan for integrating the Work in Progress in to these notes. I am wondering if the maybe the note is just a note but a billing note is WIP. I don't think I have this well planned out."

## 1. What exists today

- **The note.** A WorkStream entry (`workstream_activity`) records what happened: who, when, the client and matter, the types (Phone Call, Email, Note, Task, Received, Sent, **WIP**) and the note. One of its types is `WIP` (contracts `WORKSTREAM_SUBGROUPS`). Choosing it changes nothing else: it is a label and a filter.
- **The billing note.** In Entry Context, **Suggest billing note** asks the AI for a description, hours and a category from the note (web patch 609). **Create Billing Entry** opens the Billing time entry dialog filled in. Its Billing status starts as Bill Next Invoice (web patch 686), and Save makes a time entry (`time_entry`) on the matter.
- **No link between them.** The time entry does not know which note it came from, and the note does not show that it was billed. Nothing stops a second time entry from the same note. A note marked WIP need not have any time entry, and a note with a time entry need not be marked WIP.
- **The time entry's own states** (contracts `BillingStatus`): Delay Bill, Bill Next Invoice, Billed (on an invoice), Not Billable.

## 2. The proposal in one line

**The note stays a note. Its time entry is the WIP.** Work in progress is billable work done and not yet invoiced: a time entry whose status is Delay Bill or Bill Next Invoice. The billing note is how a note becomes WIP, and the two are linked so each shows the other.

Why this split:

- A note records what happened, and some notes are never billed (internal, non-billable, a lead's call). A time entry is money: hours, rate, matter, status and an invoice. Folding them into one record would put billing rules into every note.
- Billing already has the WIP states and the invoice path (Add Open Time & Fees, invoices, plans). Nothing new is needed there except the link back to the note.
- The `WIP` type then means something a person can see: "this note has billable time."

## 3. Stages

### W1: link a time entry to its note (migration, contracts, API)

- A nullable column on `time_entry` for the WorkStream entry's id (a migration; named when written, following AGENTS_06).
- The create and update time entry bodies take it (`workstreamActivityId`, optional). The API checks that the entry belongs to the same client and that matter is on that client.
- The time entry carries its WSID back in the billing record (`BillingTimeEntry.wsid`, nullable).
- The WorkStream entry reply lists its time entries (id, hours, amount, status, invoice number), as it lists its tasks.

### W2: Create Billing Entry makes the link (web)

- Entry Context's Create Billing Entry sends the note's WSID. For an entry still being written, it waits until the entry is saved (see question 3).
- After the save, the entry shows a **WIP** line under it, built like `EntryTasks`: "WIP 0.4 h · $120 · Bill Next Invoice", or "Billed on invoice 1042". The line opens the time entry dialog.
- An entry with a linked time entry gets the `WIP` type by itself, and loses it when the last linked entry is removed (see question 2).

### W3: Billing shows where a time entry came from (web)

- Time & Fees and the invoice editor show the WSID as a code link (`KRCodeLink`, kind `workstream`) on a linked row.
- Add Open Time & Fees is unchanged: a linked entry is still billed the usual way.

### W4: WIP on screens and reports (web, API)

- The client's WorkStream tab: a **WIP** filter (entries with unbilled time) and a total of unbilled hours and amount.
- The firm feed's More filters: **Not yet billed** (entries marked WIP whose time is not yet on an invoice).
- A WIP report under Reports: unbilled time by client and matter, oldest first, with each row's note.

### W5: the note's hours before the billing note (optional)

- The composer gets a small **Time** field (hours, or a timer from the top bar). Send then saves the note and its time entry together, with the description written by the AI or typed.

## 4. Questions for the requester

1. **Is the time entry the WIP?** The proposal says yes: a note is never WIP by itself. The alternative is a note marked WIP holding hours of its own until someone bills it. That would make two places for the same hours.
2. **The `WIP` type button.** (a) It is set by KR Homebase from the link (recommended), so nobody chooses it. (b) Choosing it opens the billing note, and Send waits for the time entry. (c) Remove the type and show the WIP line only.
3. **An entry still being written.** Should Create Billing Entry first save the note (so it has a WSID), or wait until the person presses Send?
4. **Several time entries for one note** (two people on one call, or two matters): allowed, or one only?
5. **When the note changes after billing:** the time entry keeps its own description (recommended), or is offered the new wording?
6. **Old entries marked WIP** without a time entry: leave them, or list them once for someone to bill or unmark? (A read-only count can be taken first.)
7. **Tasks:** a task has a billing value and status of its own (`billingValue`). Should finishing a billable task offer a time entry the same way, linked to the task's entry?
