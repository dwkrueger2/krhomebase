# Outstanding Task List: Web Patch 670

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 6:39pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 670  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch669_12_06.md`
**Same change set:** API patch 114, repository patch 134. No migration.

## Completed by this patch

The requester, Dec 6, 2026: the address kind should start as "Home" for individuals and "Office" for entities, with no "Kind"; "Continue with the next stage".

- **docs/17 stage 5, the quick box asks the same question.** `NewContactBox` is drawn by the WorkStream New contact box (`++`) and by the editor's people in the text. Its **Create** asks the editor's duplicate question first: "Create contact ...?", the 2 by 2 grid, Oops - Don't Create, Yes - This is a new Person, and **Use this one** on each card.
  - The rule is `quickBoxQuestion` in `newContactDraft.ts` (`quickBoxName` gives the name).
  - The box keeps its lists while typing. The button no longer says "Create anyway".
  - The refusal sentence now says "or press Create again".
- **The address kind:**
  - the Kind list has no empty "Kind" choice;
  - an address that never said its kind shows Home for a person and Office for a business (`shownAddressType`); "Business" is named "Office";
  - a new contact's addresses are saved with the kind shown.
- **Tests:** `newContactDraft.test.ts` (the kind, the question); `workstreamContactTag.test.tsx` (no "Create anyway").
- **Guide:** `apps/web/AGENTS.md` 4.31.

## Checks

- `pnpm check`: see the report of this change set.
- **Checked in the browser** (`pnpm dev`), with nothing saved: a new person's address showed Home and a business's showed Office, and the list offered Home, Mailing, Billing, Office and Registered office.
- **Not tried in the browser:** the WorkStream box's question (the note editor held a restored draft of yours), and the editor's people in the text (they need Read with AI). The unit tests cover the rule.

## Immediate (the requester)

1. Deploy with API patch 114 (API first): `pnpm deploy:hotDelay3`. No migration.
2. Commit.

## Open

- **A saved address that never said its kind** shows Home or Office, but keeps no kind until one is picked and saved. The requester may want it saved on the next Save.
- **The people found in pasted text** stay in the editor's people column (now with the same question); opening the full editor for each is not built.
- **The editor's Notes label** still reads Notes for a Lead, though they go on the lead.
- Next in docs/17: stage 6 (Add user and Google sign-in use the contact that has the email), stage 7 (Data Import uses the API's duplicate check).
- Carried: the Default office is set after the contact is made; the Save Changes colour; stage D7 (Attendance's typed times).
