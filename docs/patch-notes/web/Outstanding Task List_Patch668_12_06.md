# Outstanding Task List: Web Patch 668

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 5:27pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 668  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch667_12_06.md`
**Same change set:** repository patch 132. No API patch and no migration.

## Completed by this patch

The requester, Dec 6, 2026: "Start stage 4", and that Create new (`data-kr-action="create-new"`) still opened the older box (`ContactCreateDialog`) when the editor (`ContactDetailEditDialog`) in create mode was expected.

- **docs/17 stage 4: every create button opens the contact editor** (`ContactCreateEditorDialog`):
  - Contacts → **Add contact** and the top bar's **Create new → Client or contact**: Non-client chosen;
  - **Create new → Lead** and Leads → **Add Lead**: Lead chosen (`initialType`).
  After Create, a contact opens on its card; a lead opens in Leads (top bar) or is selected in the list (Leads).
- **A person who already exists:** each card in the duplicate question has **Use this person** (a Lead: Create Lead for that person, which opens a lead they already have) or **Open** (the contact). `DuplicateGrid` takes `onUse` and `useLabel`.
- **Removed:** `ContactCreateDialog.client.tsx` and the development-only Create new choice **Contact (new editor)**. `LeadCreateDialog` is opened only with a person chosen.
- **Tests:** `contacts.test.tsx` (Add contact starts as Non-client, now through `newContactDraft`); `timers.test.tsx` back to the four choices.
- **Guide:** `apps/web/AGENTS.md` 4.29 (the contact editor bullet and the top bar bullet).

## Checks

- `pnpm check`: see the report of this change set.
- **Checked in the browser** (`pnpm dev`): Create new → Client or contact (Non-client), Create new → Lead ("New Lead", Lead chosen), Contacts → Add contact (Non-client) and Leads → Add Lead (Lead) each open `ContactDetailEditDialog` in create mode; the old dialog is gone; Escape closes a form with nothing typed.
- **Not tried in the browser:** pressing **Create** or **Use this person**, because `pnpm dev` writes the live database.

## Immediate (the requester)

1. Deploy (web only; API patch 112 first if it is not yet live): `pnpm deploy:hotDelay3`. No migration.
2. Commit.

## Open

- **Create Lead's new-person form** (`LeadCreateDialog`: name fields, its duplicate list, "Use this person", and `leadCreateBody`'s new-person part with its test) is unused and waits to be removed.
- **The people found in pasted text** (the editor's Create and relate) keep their own quick save; opening the editor for them is the rest of stage 4's text.
- **A new Lead's notes** are the person's notes, not the lead's inquiry words; the Default office is set after the contact is made (both carried from web patch 667).
- Carried: Data Import's own body (stage 7), the Save Changes colour, stage D7 (Attendance's typed times).
