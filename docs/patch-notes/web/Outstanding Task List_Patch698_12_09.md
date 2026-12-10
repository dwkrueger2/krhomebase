# Outstanding Task List: Web Patch 698

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 9:48pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 698  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch697_12_09.md`
**Same change set:** API patch 132 and repository patch 155. Needs migration 155 (through the API).
**Asked for:** see repository list 155 (practice accounts).

## Completed by this patch

- `components/ui/PracticeMark.client.tsx` (new): `PracticePill`, `PracticeBand`, `PRACTICE_STRIPES` (candy-cane stripes); `styles/theme.css` Practice Colors (`--kr-theme-practice-green`, `-red`, `-text`), with their purposes in `components/themes/themeTokenPurposes.ts`.
- Contact card: the pill beside the client number; the contact list keeps `clientIsPractice` (an older cache is reloaded once).
- Billing: the band above the tabs and the pill in the header on every tab (`BillingPracticeContext`).
- WorkStream: **Practice accounts** in More filters (`practice`, sent as `practice=true`); practice entries hidden while it is off, also on the practice client's own tab, whose band says how to see them; the pill on feed entries; a **Practice accounts** step in the Workstream feed tour (version unchanged).
- Send dialogs (`SendEmailDialog` `practice`, passed by the invoice, statement, receipt, refund notice and WorkStream email dialogs): the band, staff only, the signed-in person filled in, other addresses refused before sending, "Send to me".
- Users: `UserPracticeAccount` (new) on the user card (the account, or **Make practice account** after asking), and offered by Add user after a user is made; `createPracticeAccount` in `api.client.ts`.
- Tests: `SendEmailDialogPractice.test.tsx`, `workstreamPractice.test.ts`, `practiceAccount.test.tsx` (new).
- `apps/web/AGENTS.md` 4.56.

## Not done

- See repository list 155.
- Carried from list 697: no help tour step for the WIP button or the WIP view yet (the requester decides).
- The feed tour's version was not raised, so people who saw it will not be shown the new step unless the requester raises it.
