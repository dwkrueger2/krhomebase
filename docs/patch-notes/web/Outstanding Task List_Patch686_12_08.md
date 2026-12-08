# Outstanding Task List: Web Patch 686

<small>Version 1.0</small><br>
<small>Updated Dec 8, 2026 1:11pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 686  **Patch date:** 12-08
**Previous list:** `Outstanding Task List_Patch685_12_08.md`
**Same change set:** repository patch 145 (the V3b and V3d plan). No API change, no migration.
**Asked for:** the requester, Dec 8, 2026: "Small Fix data-kr-id="edit-time-and-fee-dialog" have the Billing status default to "Bill Next Invoice" not Delay Bill"

## Completed by this patch

- `EditTimeAndFeeDialog`: a new time or fee entry's Billing status starts as **Bill Next Invoice** instead of Delay Bill. A saved entry keeps its own status. Every way a new entry is made uses this default: + Add on Time & Fees, the top bar's Make Time Entry, and Create Billing Entry from the AI billing note.

## Checks

- `pnpm check` passed.
- Not opened in the browser. The change is one starting value, and saving an entry under `pnpm dev` writes the live database.

## Immediate (the requester)

1. Commit with repository patch 145.
2. Deploy with the next web deploy (`pnpm deploy:hotDelay3`). No migration.

## Open

- Carried from list 685: V3b chips for mentions and V3c Test (now planned in `docs/20_Voice_Notes_Plan.md`, V3b and V3d); the editor tour does not name the wand; V2, V4 and V5; the editor tour's version; Entry Context layout polish on the client tab; the feed tour's version; Leads has no tour; the contact editor's tour does not name the Lead search.
