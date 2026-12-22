# Outstanding Task List: Web Patch 711

<small>Version 1.0</small><br>
<small>Updated Dec 22, 2026 9:09am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 711  **Patch date:** 12-22
**Previous list:** `Outstanding Task List_Patch710_12_21.md`
**Same change set:** API patch 143 (the new spoken guide id only).
**Asked for:** the requester, Dec 22, 2026: the time and fee entry dialog's Fee list "is not intuitive": label it "Assigned FFS" with an info mark, span two columns, move the Client matter list into the header, and "build a tour for this page and develop a script for the audio file to read the tour."

## Completed by this patch

- `EditTimeAndFeeDialog`: Flat Fee Work's fee list is **Assigned FFS** (`edit-time-fee-included-in`), across the second and third columns, with an info mark (`edit-time-fee-included-in-info`, tip `ASSIGNED_FFS_HELP`, the requester's words lightly edited).
- The **Client matter** list (`edit-time-fee-client-matter`) and its label left the first row; the list is in the header (`edit-time-fee-header`), on the "Matter-based billing" row at the right, under Pop out. "Matter-based billing", the BCID and the note link stay together on the left. Its label is now `aria-label` and the tip.
- Help tour `billing-time-entry`, "Entering time and fees" (`features/billing/trainer/timeEntryTour.tsx`, 7 steps; the Assigned FFS step only for Flat Fee Work); its flag sits before Pop out; listed in `app/trainerTours.ts` and the trainer's Impeccable brief. The footer has the marker `edit-time-fee-footer`.
- Spoken script `billing-time-entry` (contracts `narrations/billing.ts`, the same step ids), listed in Firm IT → Spoken guides.

## Not done

- Not checked in the browser: the in-app browser was not signed in. Check the header row, the two-column Assigned FFS and the tour on the local server.
- The tour does not play the recording: spoken guidance for tours is stage 8 of `docs/15_Trainer_Help_Tours_Plan.md`. Recording it is `pnpm narrations:record` (the requester).
- Not deployed.
