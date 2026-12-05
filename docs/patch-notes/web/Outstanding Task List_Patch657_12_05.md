# Outstanding Task List: Web Patch 657

<small>Version 1.0</small><br>
<small>Updated Dec 5, 2026 12:35am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 657  **Patch date:** 12-05
**Previous list:** `Outstanding Task List_Patch656_12_04.md`
**Same change set:** API patch 105 (needed for the other people in a paste; an older API simply sends none).

## Completed by this patch

- **The contact editor has two designs** (the requester, Dec 4 and Dec 5, 2026). A switch in the title row chooses between them, and this browser remembers the choice.
  - **Paste & fill** (`ContactEditPasteCard`) is the default. Its labels sit beside the fields. Pasted text is read at once, and **Read with AI** sends it only when pressed.
  - A paste **replaces** saved values. A field that was empty turns blue, a field whose value was replaced turns orange, and a guess is dashed. Each changed field has a small revert button, and **Revert all** sits by the paste box. Notes are added under the old ones.
  - **Legacy** (`ContactEditCard`) is the editor as it was. Its phones now follow the draft.
  - A test checks that both designs hold every field.
- **Several people in one paste.** Read with AI can name four more people or businesses. They are stepped through with `‹ 1 of 3 ›` in two places:
  - In the editor, **Create and relate** (or Use) adds the person to Related contacts.
  - In the WorkStream New contact box, every contact created or chosen gets its chip in the note, in order.
  - Each one starts as Non-client.
- **A client's Default office in the editor**, in both designs (`ContactOfficeField`). It shows only for client accounts and only to billing readers. It is saved after the contact through `PATCH /v1/billing/clients/{clientId}/office`.
- **Leaving the editor** with unsaved work asks "Leave without saving?" (Leave, Stay). Pasted text counts as unsaved work, and Log out asks too.
- **Item 5, a new contact becoming a client:**
  - **Add contact** now starts as Contact only.
  - The New contact box's Client choice says that it opens a client account.
  - Tests show that a fresh, pasted or AI-read form, each other person in a paste, and a fresh Add contact draft all send `createClient: false`. The requester confirmed that `+++` already made a non-client.
- **Help tours:**
  - New: the contact editor tour (`contactEditorTour.tsx`, six steps). It is listed in `app/trainerTours.ts` and named in the trainer's brief.
  - The WorkStream New contact tour gains the arrows step. Its version stays 1.

## Immediate (the requester)

1. Deploy with API patch 105 (`pnpm deploy:hotDelay3`). No migration is needed. The Default office needs migration 118, which is already listed for web patch 656.
2. Commit (the commit message text is in this session's report).

## Open

- Not yet checked in the browser with a real paste and real AI reading. `pnpm dev` writes to the live database, and Create and relate creates contacts.
- The new editor's tour cannot be opened from Preferences while the editor is closed, because the editor is not a menu screen. Add an opener if the requester wants one.
- A contact made a client in the same save gets its Default office in Billing, or in the editor the next time it opens.
- Carried from web patch 656:
  - The Invoices tab list shows the due date but not the terms. Add a Terms or Office column only if the requester asks.
  - Not checked in the browser, because migration 118 is not yet applied to the live database.
