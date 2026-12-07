# Outstanding Task List: Web Patch 673

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 12:39am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 673  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch672_12_06.md`
**Same change set:** API patch 116, repository patch 137. Needs migration 137 and API patch 116.

## Completed by this patch

- **Account people** (`ClientAccountPeopleDialog`, rules in `clientAccountDraft.ts`):
  - Opened from **People** beside a client's Client pill, and from the pencil on a membership pill.
  - A members table with Role, Primary (joint accounts), Receives bills, Signs and remove, plus an **Add person** search.
  - **Make joint account** turns a person's account into a joint account. The person becomes Primary and the name is suggested ("Pat Sample and Kim Sample").
  - Save Changes is Signal Orange, shown only while the draft differs. Leaving asks "Leave without saving?"; Log out asks too.
  - A deceased person cannot be marked to receive bills.
- **Both numbers.**
  - The contact card shows a pill for each other account ("Executor 091", "Spouse 291", as a code link).
  - The Contacts list's Client Num reads "120 / 291", and searching 291 finds the members too.
- **Date of death.** The contact editor has a **Died** row (Date of death). The card shows "Deceased MM/DD/YYYY".
- **Send.** Suggestions name the member's role ("Jennifer Yeang (Spouse)"). The To field still starts with the primary suggestions, now only those who receive bills (API patch 116).
- **Bill to.** The dialog has a **Heading** row (Bill to or Guarantor). The draft keeps it, and a guarantor's send suggestion says "(guarantor)".
- **Help tab** on an open contact (`ContactAccountsHelp`): the "Shared Client accounts" section of the help document.
- **Tests:**
  - `clientAccountDraft.test.ts`;
  - `billTo.test.tsx` (the Guarantor heading).
- **Guide:** `apps/web/AGENTS.md` 4.34.

## Immediate (the requester)

1. Deploy with API patch 116 (after migration 137): `pnpm deploy:hotDelay3`.
2. Open Brian Yeang. Check:
   - the Spouse pill on Jennifer;
   - People on 291;
   - Send Invoice's To field for invoice 12.
3. Commit.

## Open

- **No "Joint account" choice in the create editor yet.** Make the first person a Client, then use People → Make joint account. The Type list is shared with the WorkStream New contact box, so adding a choice there is a stage of its own. `createJointAccount` (`POST /v1/clients/joint`) is ready for it.
- **Help tours:** People and the Help tab have no tour. Ask the requester whether they get one (web AGENTS, "Help tours", rule 1).
- Not checked in the browser: the dialog and the pills were type checked and unit tested only (the local API writes the live database).
