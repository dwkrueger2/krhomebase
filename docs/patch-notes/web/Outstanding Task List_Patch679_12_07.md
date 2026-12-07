# Outstanding Task List: Web Patch 679

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 11:34am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 679  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch678_12_07.md`
**Same change set:** API patch 120 (needed first: the conversion's `clientId` and `matterId`, and a new lead after a closed one). Stage A of the Leads and WorkStream plan (the requester, Dec 7, 2026: "Approve, start A"). No migration.

## Completed by this patch

- **A lead for a person already saved** (the requester: "a Lead can't be created from an existing person. This should be permitted."):
  - The create editor's Lead type has **Or find a person already saved** on its Type row (`ExistingPersonPicker`, rules in `features/contacts/existingPersonSearch.ts`): name words, email, phone digits, ICID or client number, six at most, clients included, businesses and inactive contacts left out; Up, Down, Enter, Escape. Choosing one asks "Leave without saving?" when the form holds work, then hands the person to the caller.
  - Leads → Add Lead, Create new → Lead and Contacts → Add contact (Lead type) open Create Lead for that person; Leads opens their open lead instead when they have one.
  - An open contact's Detail tab has **Create Lead** for a person, for people who may create contacts (`contact-detail-create-lead`); the lead opens in Leads.
- **A client may be a lead:** the Leads screen, Create new and the editor no longer refuse a client. A client's lead is listed ("Contacted · Client 502"). **Convert** for a client opens no account: `LeadConvertDialog` reads the client's matters and asks which takes the lead's entries (the `.0` first, another matter, or **New matter** with a title, made first with `createMatter`), confirm **Mark won**; the sentence after says "Lead L007 is won for client 502 (502.2)".
- **One open lead per person, and closing a lead:** the Individuals list carries each person's open lead, else their newest (`leadForPerson`). A person whose lead is closed is asked about a new lead, naming the earlier one ("Their earlier lead L004 is Lost; a new lead gets its own code."). Saving a lead as Lost or Archived asks **Close L007?** with an optional reason (`lead-closing-reason`), saved as a WorkStream Notes entry on the lead ("Closed as Lost: ..."); a note that fails is said and the status stands.
- Tests: `leads.test.tsx` (a client's lead listed, `leadForPerson`, the status label, the sentences, `leadConfirmQuestion`, `closingReasonNote`, the client's conversion dialog) and `existingPersonSearch.test.ts`.
- `apps/web/AGENTS.md` 4.38 (Leads).

## Checks

- `pnpm check` passed: web 1069 tests, API 1729, and every other package. (The Type row's label was then set to the top of its row, a class change only.)
- Browser (`pnpm dev`; nothing saved): Leads → Add Lead shows **Or find a person already saved** on the Type row; "Sarah" lists six people, "Sarah Hasley" lists Sarah Hasley Harold; choosing her opened her open lead L111 ("already has open lead L111") instead of a second lead. Her contact's Detail tab shows **Create Lead** (26px), which opens Create Lead for her; cancelled. No console errors.
- Not checked in the browser: the closing reason question (pressing Save Lead could write the live lead), converting a client's lead, and a new lead after a closed one. The API tests cover the last two.

## Immediate (the requester)

1. Commit with API patch 120.
2. Deploy: `pnpm deploy:hotDelay3` (API first). No migration.
3. On krhomebase.com: Leads → Add Lead → type "Sarah" in **Or find a person already saved** → choose Sarah Hasley Harold → Create Lead.

## Open

- Help tours: the contact editor's tour (`contactEditorTour`) does not name the Lead search yet; Leads has no tour. Ask the requester whether either should.
- Stage B (the composer saves to a lead), C (lead and non-client chip colors), E (Entry Context below the note on the client tab), D (one shared composer).
- From list 678 and 676: the change feed for WorkStream, Tasks and Notes, the Account people and Help tab tours, and a Joint account choice in the create editor.
