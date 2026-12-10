# Work in Progress in the WorkStream: Plan

<small>Version 1.2</small><br>
<small>Updated Dec 9, 2026 8:09pm</small>

**Status:** stages W1 to W3 and part of W4 are being built as one stage, B (section 5; repository patch 154, API patch 131, web patch 697), with the requester's answers of Dec 9, 2026. W5 and question 7 wait.

**Earlier status:** proposal for the requester. Nothing built. Written in repository patch 147 at the requester's request (Dec 8, 2026): "Give me a plan for integrating the Work in Progress in to these notes. I am wondering if the maybe the note is just a note but a billing note is WIP. I don't think I have this well planned out."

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

## 5. The requester's answers and stage B (Dec 9, 2026; bug entries B002 and B003)

The requester, Dec 9, 2026: "Lets look from a big picture here and coordinate between the Company Workstream feed and the Clients' own Workstream Feed. There are essentially two ways to create a billing entry (and we need to be able to delete the billing if we don't like it --at least until it is locked to an invoice)."

### 5.1 Answers to section 4

1. **The time entry is the WIP** (the recommendation). A note is never WIP by itself.
2. **The `WIP` type is set by the link** (a). Saving a time entry linked to an entry gives the entry the WIP type; deleting its last linked time entry takes the type away again (only the type KR Homebase added; an entry whose main type is WIP keeps it).
3. **The note is saved first**, and the screen flashes "WS Note Saved".
4. **Several time entries per note are allowed.** The button reads **WIP** for one and **WIP+** for several, and says so in its tip.
5. **The time entry keeps its own wording** when the note changes.
6. **Old entries marked WIP** without a time entry are left alone.
7. **Tasks** come later.

### 5.2 One dialog for a billing entry

- **From Entry Context** (`entry-context-billing-note`): **Create Billing Entry** no longer asks the AI. It opens the billing dialog (`edit-time-and-fee-dialog`) with the note's words in Billing description (`edit-time-fee-description-row`), the note's matter (else the `.0`), the date of the work and the person at their default rate, linked to the note's WSID. An entry still in the composer is saved first ("WS Note Saved").
- **From Time & Fees** (Add billing entry): the same dialog, not linked to a WSID (which is fine).
- **In the dialog:** the microphone and **Tidy** beside the Billing description label, with Tidy's context (Past billing, Notes) beside them. Tidy does the AI work now: it reads the description (and the context chosen) and suggests the description, the hours and the category. A field Tidy changed is marked as the contact editor marks what Read with AI changed: an orange dashed border and blue text, until the person changes it.
- **The dialog shows its WSID** (a code link) when the entry is linked, and **Read only** moves to the header, between the title and Pop out.
- **Delete** stays as it is: an entry can be deleted until it is on a locked invoice.

### 5.3 Where WIP shows

- **On an entry:** a small **WIP** (or **WIP+**) button beside the entry's WSID, in the firm feed and the client's WorkStream, only when the entry has linked time entries. It opens the billing dialog for that time entry (WIP+ lists them first).
- **The WIP filter button:** a brighter yellow, labeled **WIP**. Pressed, it shows a view of its own, not the feed: the billing entries made, newest first, one row per person, client and day ("DWK1 created 10 billing entries for client 090 totaling 3.4 h and $1,190.00"). A row opens the client's Time & Fees. In a client's WorkStream it lists that client only.
- **Billing shows the link:** a linked row in Time & Fees shows its WSID as a code link.

### 5.4 What stage B builds

- **Migration 154:** `time_entry.workstream_activity_id` (nullable, the WorkStream entry; ON DELETE SET NULL) and its index.
- **API:** the time entry bodies take `wsid` (the entry must be the same client's; 422 `VALIDATION_WORKSTREAM_ENTRY_NOT_FOUND`); the billing record carries each entry's `wsid`; a WorkStream entry carries `timeEntries` (id, BCID, hours, amount, status, invoice); `GET /v1/billing/wip` lists the billing entries made, grouped (person, client, day in Central Time). Linking adds the WIP type, the last unlink removes it, each with a `workstream` audit row so other screens refresh.
- **Web:** as 5.2 and 5.3.

### 5.5 Built (repository patch 154, API patch 131, web patch 697; Dec 9, 2026)

Stage B is built as 5.2 to 5.4 describe; migration 154 must be applied before the API is deployed. Not built: tasks from a billing entry (answer 7, later), a link for time entries made before this patch (answer 6), and the hours of a note before its billing entry (W5).
