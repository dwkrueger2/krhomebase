# Outstanding Task List: Web Patch 667

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 5:13pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 667  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch666_12_06.md`
**Same change set:** API patch 112, repository patch 131.

## Completed by this patch

The requester, Dec 6, 2026: "Yes build Stage 2 and 3", the Notes on the contact card, and the type in the editor's header.

- **One new-contact draft and one check** (docs/17 stage 2, section 8). The new file `features/contacts/newContactDraft.ts` holds:
  - `newContactDraftProblem`: the check;
  - `newContactCreateBody`: the one `POST /v1/contacts` body, with every field API patch 111 takes;
  - `newContactWarnings`: the one duplicate question.
  The New contact box's `newContactProblem`, `newContactBody` and `newLeadBody` moved here from `newContactForm.ts` and go through it. Create Lead's new person (`leadCreateBody`) does too, through `leadPersonOf`. What they send is unchanged.
- **The contact editor creates** (docs/17 stage 3). `ContactCreateEditorDialog` draws the editor's form empty:
  - a **Type** row first, Non-client chosen (Non-client, Lead, Business, Client; a client is a Person or a Business), with the Is Client box and the type following each other;
  - the header "New Non-Client", "New Lead", "New Client" or "New Entity - LLC";
  - **Create** asks about likely duplicates (the 2 by 2 grid), then makes one save, the lead in the same save;
  - "Leave without saving?" when closed with work.
  The card takes `title`, `saveLabel` and `typeControl`. `DuplicateGrid` is exported.
- **Development only:** the top bar's Create new lists **Contact (new editor)** under `pnpm dev`, for people who may add contacts (`createChoices`). `pnpm build` leaves it out.
- **The contact card's Notes** (`contact-detail-notes`) are read from the API when the browser's list has none. The list never keeps notes, so the card showed none (`useContactNotes` in `ContactDetailCard`).
- **The editor's header names the type:** "Edit Lead", "Edit Non-Client", "Edit Client" or "Edit Entity - LLC", with "(Client)" for a business client (`contactTypeLabel`; `leadLcid` from API patch 112).
- **Tests:**
  - `newContactDraft.test.ts` (new): the check, the bodies, the lead, the duplicate question, the header, the Is Client box;
  - `contacts.test.tsx`: the header;
  - `timers.test.tsx`: the development-only choice.
- **Guide:** `apps/web/AGENTS.md` 4.28 (the contact editor bullet).

## Checks

- `pnpm check`: see the report of this change set.
- **Checked in the browser** (`pnpm dev`): Create new → Contact (new editor) opens the empty editor with the Type row. The header followed Business, Client (Person and Business) and Lead, and the Is Client box followed Client.
- **Not tried in the browser:** pressing **Create**, and so the duplicate question on screen, because `pnpm dev` writes the live database. The unit tests cover the question.

## Immediate (the requester)

1. Deploy with API patch 112 (API first): `pnpm deploy:hotDelay3`. No migration. Nothing changes for staff except the Notes on the contact card and the editor's header: the create editor is development only.
2. Commit.

## Open

- **Stage 4** (docs/17): Add contact, Create new → Client or contact, Create Lead and Add Lead open `ContactCreateEditorDialog`. Then `ContactCreateDialog` and the person part of `LeadCreateDialog` go. It waits for the requester's word.
- **Create mode does not offer the Default office.** It is set after the contact is made.
- **A Lead's notes in create mode are the contact's notes.** The New contact box and Create Lead keep them as the lead's inquiry. The requester may choose otherwise.
- **Data Import** keeps its own body until stage 7.
- Carried from web patch 666: the Save Changes colour, and stage D7 (Attendance's typed times).
