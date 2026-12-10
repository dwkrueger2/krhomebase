# Outstanding Task List: Web Patch 697

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 8:09pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 697  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch696_12_09.md`
**Same change set:** API patch 131 and repository patch 154. Needs migration 154 (through the API).
**Asked for:** see repository list 154 (B002 and B003).

## Completed by this patch

- **Create Billing Entry** (`BillingNoteSuggestBlock`, rewritten): no AI; a composer's note is saved first (`sendForBilling` in `useWorkstreamComposer`, through `WorkStreamRTE`'s `submitRef`; `forBilling` keeps the composer and its Entry Context on screen) and "WS Note Saved" flashes; then `BillingEntryDialogHost` (new) opens `EditTimeAndFeeDialog` with the note's words and the WSID. The same from the entry dialog and the summary card (`BillingNotePopOut`). `BillingNoteInfoDialog` explains the new flow.
- **The dialog** (`EditTimeAndFeeDialog`): the microphone and Tidy beside Billing description (`BillingDescriptionTools`, new; `tidyBillingEntry.ts`: description, hours and category), with Past billing and Notes beside Tidy; changed fields marked orange dashed with blue text until changed by hand; Similar warnings; "From note <WSID>" in the header; **Read only** badge between the title and Pop out. Time & Fees passes `tidy` (`BillingClientPanel`); a linked row starts its description with a `WS` chip (the WSID in its tip; in the Status column it wrapped "Bill Next Invoice" onto three lines).
- **WIP / WIP+** (`WorkstreamWipButton`, new) in the feed's byline, the client tab's rows and `WorkstreamContextLine`; a save or delete reads the entry again (`workstreamEntryNews.client.ts`, new), and `useCommunicationsFeed` and `ClientWorkstreamTab` put it in place.
- **The WIP view** (`WorkstreamWipView`, new; `withWipView`, `showsWipView` in `workstreamFilters.ts`; `fetchBillingWip`): in the Workstream section and on a client's WorkStream tab (`listView` on `WorkstreamActivityLedger`); a row opens Billing at Time & Fees (`requestBillingTab`, `onBillingTabRequest` in `billingAddress.ts`).
- The type button reads "WIP"; the WIP colors are the probable chip's yellow (`theme.css`).
- The editor tour's types step names WIP; `clientWorkstream.test.tsx` expects "WIP".
- `apps/web/AGENTS.md` 4.55.

## Not done

- See repository list 154.
- No help tour step for the WIP button or the WIP view yet (the requester decides).
