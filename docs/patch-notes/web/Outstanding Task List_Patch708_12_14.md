# Outstanding Task List: Web Patch 708

<small>Version 1.0</small><br>
<small>Updated Dec 14, 2026 9:12am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 708  **Patch date:** 12-14
**Previous list:** `Outstanding Task List_Patch707_12_13.md`
**Same change set:** repository patch 166 (migration 166) and API patch 140.
**Asked for:** the requester, Dec 14, 2026: "change it so that everyone's practice accounts is visible to each other. But 304 was supposed to be available for everyone to see. I didn't mean for that to be Marcus's MER1's account. Lets make a new practice account for Marcus." (plan `docs/19_Practice_Accounts_Plan.md`, section 8)

## Completed by this patch

- A practice account with no owner (Santa Clause, client 304): the contact card says "Practice account for everyone" (it would have said "Practice account of no staff member"), and the Billing band starts "For everyone to use."
- Tests: `practiceAccounts.test.tsx`.

## Not done

- Not deployed. Not seen on the screen: client 304 has no owner only after migration 166.
- **To do, later (the requester): audio guidance in the tours.** `docs/15_Trainer_Help_Tours_Plan.md`, section 11, with the questions to settle first.
- Not seen on the screen: the dot going away after a tour is played (it saves to the person's account; tested in code), the dot in Preferences, and Entry Context's new billing step.
- Not tried from patch 706: saving, replying, reassigning or sending from a client's new WorkStream layout.
- **To check** (from patch 705): no download was recorded for "Dan API Key_3", made after patch 704 went live.
- Drive and Docs have no icon of their own (`note` stands in); plan docs/25 stage 6.
- Remove `apps/test/ai-entry-links` and its door once the requester has checked the real screen.
- The other `U6ConfirmationDialog` uses keep the shared marker until their screens are next worked on.
- Open question from Dec 11, 2026: should a recorded spoken guide always start in its recorded voice, even when the browser has a saved browser voice (`useNarration.client.ts`)?
