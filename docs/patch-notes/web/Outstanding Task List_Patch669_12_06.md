# Outstanding Task List: Web Patch 669

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 5:50pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 669  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch668_12_06.md`
**Same change set:** API patch 113, repository patch 133. No migration.

## Completed by this patch

The requester, Dec 6, 2026:
- "Remove Create Lead's unused new-person form";
- a lead has notes of its own, so a new lead's notes should not be copied onto the person; "See Lead [Lead ID]" with a link instead;
- New Client → Is Client → Number did not fill in the next number or check it.

The changes:
- **Create Lead** (`LeadCreateDialog`) is only for a person already in KR Homebase. Removed: its new-person fields, its duplicate lists, "Use this person", "Someone else" and Open existing, and the `potentialLeads` and `onSelectExistingLead` props. `leadCreateBody` sends `individualId` and the notes. Create new no longer reads 100 leads for it; it reads one, to learn whether the person may create leads.
- **A new Lead's notes go on the lead** in the contact editor (its inquiry words), as the New contact box keeps them. The person gets "See Lead L012" from the API (API patch 113).
- **The contact card draws "Lead L012" as a link** to the lead (`codeTextParts`; `KRCodeText` in `ContactDetailCard`).
- **The client number in create mode:**
  - choosing Client fills in the next free number;
  - a changed number is checked as it is typed;
  - a number that is taken, or is not a whole number, stops Create.
  The suggestion and check moved from `ContactEditDialog` into `components/useClientNumberCheck.client.ts`, shared by both editors; the edit dialog behaves as before.
- **Tests:**
  - `contacts.test.tsx`: the client-number rule;
  - `recordPanel.test.tsx`: `Lead L012` in text;
  - `leads.test.tsx`: the Create Lead body.
- **Guide:** `apps/web/AGENTS.md` 4.30.

## Checks

- `pnpm check`: see the report of this change set.
- **Checked in the browser** (`pnpm dev`), with nothing saved:
  - New Client filled in 310 with "310 is available";
  - typing 100 and 200 showed "is assigned to" with the client's name;
  - Escape closed the empty form.
- **Not tried in the browser:**
  - pressing Create or Create Lead (`pnpm dev` writes the live database);
  - the "See Lead" link on a real contact, since none exists until a lead is created after the API deploy.

## Immediate (the requester)

1. Deploy with API patch 113 (API first): `pnpm deploy:hotDelay3`. No migration.
2. Commit.

## Open

- **The people found in pasted text** (the editor's Create and relate) keep their own quick save (the rest of docs/17 stage 4).
- **A lead made later for a person already here** adds no "See Lead" line to their notes. The requester may want it.
- **The editor's Notes label** still reads Notes for a Lead, though they go on the lead.
- Carried: the Default office is set after the contact is made; Data Import's own body (stage 7); the Save Changes colour; stage D7 (Attendance's typed times).
