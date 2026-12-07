# Contact Creation Review: Every Way a Contact Is Made, and One Form

<small>Version 1.10</small><br>
<small>Updated Dec 6, 2026 7:05pm</small>

The requester asked for this review on Dec 6, 2026: "Look through the code and identify all methods for creating a contact. We had this a little all over the place and plan for integration into one form. I think this new data-kr-id="ContactDetailEditDialog" is sufficient but I need a review."

This is a review and a plan. Every stage waits for the requester's approval. Versions 1.1 and 1.2 record the requester's answers of Dec 6, 2026 (section 4). Version 1.3 said where each stage stands (section 5) and what saving the phone and address kinds needs (section 6). Version 1.4 names the stages by what they do in place of the codes C1 to C7 (the requester: "try to me more descriptive in when describing stages rather than saying C1"), records that the editor is to be the one create form (section 4, answer 4), and records that the phone and address kinds are saved (section 6, built in API patch 110 and web patch 666). Version 1.5 records stage 1 as built (section 7, API patch 111).

## 1. Where every contact is made

Every screen ends in one API function, `createContact` (`apps/api/src/features/contact-edits/rules.ts`). Screens reach it through `POST /v1/contacts`, or through `POST /v1/leads` with `person`. It writes the person or business and its primary email, phone, second phone and website, one address, and the audit row. With `createClient`, the same batch also opens the client account and its `.0` General Matter.

Until API patch 111 it did not take any of these, which only `PATCH` saved: Social Security number, date of birth, EIN, state of formation, related contacts, point of contact, registered agent, more addresses, or the Default office. Since API patch 111 it takes them all, and a lead (stage 1, section 7); the screens below do not send them yet.

| # | Where a person starts it | Component | Route | What it collects | Duplicate check | Client or lead at once |
|---|---|---|---|---|---|---|
| 1 | Contacts → **Add contact**; top bar **Create new → Client or contact** | `features/contacts/components/ContactCreateDialog.client.tsx` | `POST /v1/contacts` | Person or business: name, preferred name, kind of business, email, one phone, notes. No address, second phone or website. | Browser (`findDuplicatesOf`) and API (`duplicateCheck`) | Client: yes. Lead: no. |
| 2 | WorkStream note `++` / `+++` → **New contact** (Entry Context or a pop-out) | `NewContactBox`, `WorkstreamNewContact`, `useNewContactSave`, `newContactForm.ts`, `newContactSteps.ts` | `POST /v1/contacts`, or `POST /v1/leads` for a lead | Non-client, Lead, Business or Client: names, kind of business, email, two phones, website, full address, notes. Paste reading and Read with AI. | Browser (`findPossibleDuplicates`) and API | Both |
| 3 | Leads → **Add Lead**; top bar **Create new → Lead** | `features/leads/components/LeadCreateDialog.client.tsx` | `POST /v1/leads` with `person` | People only: name, preferred name, email, one phone, notes (saved as the inquiry). No address. | Browser and API | Lead: yes. Client: no. |
| 4 | Firm Settings → Data Import (super admin) | `features/data-import/` (`DataImportPanel`, `contactImportValidation.ts`) | `POST /v1/contacts`, `POST /v1/leads` | Names, legal name, kind of business, email, one phone, notes. No address. | Its own scoring (email 0.98, phone 0.82). It sends no `duplicateCheck`, so the API does not refuse. | Lead: yes |
| 5 | Contact editor → the people found in the text → **Create and relate** (the only editor since web patch 665; was the `pnpm dev` test design) | `features/contacts/components/ContactEditPasteForm.client.tsx` | Same as row 2, then the related contact is saved by `PATCH` with Save Changes | Same as row 2 | Row 2's checks, plus the "Create contact ...?" question (`personDuplicates.ts`) | Both |
| 6 | Firm Settings → Users → **Add user** | `features/users` `CreateUserCard` → `POST /v1/users` | Its own SQL (`apps/api/src/features/users/queries.ts`) | First name, last name, login email, phone | **None.** It always makes a new person and cannot use a contact that already exists. | No |

These make a contact with no screen:

- **Google sign-in of a new user** (`apps/api/src/features/auth/signIn.ts`). It makes a person through the crud Worker, with no duplicate check. It also does this for an existing user who has no person.
- **Saving the firm profile** (`apps/api/src/features/firm/queries.ts`). It creates or updates the firm's own business (`ent_krueger_richard_firm`).
- **Outside tools.** `POST /v1/contacts` and `POST /v1/leads` are open to tools (`contacts:write` and `leads:write`, frame calls only). No tool is required to send `duplicateCheck`.

Checked, and these do **not** make a contact:

- Lead conversion
- The Legacy editor's "Search individual" (it picks people who already exist)
- Bill to
- Employee enrollment
- Matter edits
- Merge and copy-and-inactivate

### What is repeated today

- **Five drafts with their own checks:**
  - `ContactCreateDraft`
  - `LeadCreateDraft` with `leadCreateBody`
  - `NewContactForm` with `newContactProblem` and `newContactBody` (the only one that checks the state and website)
  - Data Import's `contactApiBody`
  - The editor's draft, checked against the `ContactUpdateBody` contract
- **Fields differ by path:**
  - Rows 1, 3 and 4 never send an address, second phone or website.
  - Add contact lists `estate` first and has no "Not sure"; the New contact box uses `BUSINESS_KINDS` with "Not sure".
  - Add contact has a preferred name; the New contact box does not.
- **Two duplicate models:** rows 1 to 3 and 5 share one check, Data Import has its own, and Users and sign-in have none. So a staff member who is already a contact gets a second person row.
- **A lead with a new person is two batches.** The person is saved first. If the lead number cannot be given (`LEAD_LCID_EXHAUSTED`), the person stays without a lead.

## 2. Is `ContactDetailEditDialog` enough?

**Yes, as the one full form, with four additions.** `ContactEditDialog` (marker `data-kr-id="ContactDetailEditDialog"`), with the Paste & fill design, already has most of what the create paths need:

- every field of a person or a business, more than one address, and the client account with its office;
- related contacts;
- paste reading, Read with AI and the people in the text;
- the Unsaved Changes Standard.

What it does not have yet:

1. **A create mode.** Today it opens a saved contact and saves with `PATCH`. A new contact needs a draft with no id, a kind chosen first (person or business), and a save that creates.
2. **The type choice from the New contact box:** Non-client, Lead, Business or Client. Lead goes to another route.
3. **The duplicate question before a create.** The test design has it for the people in the text (`personDuplicates.ts`, "Create contact ...?"). The same question belongs before any create, and the API's `duplicateCheck` should be sent every time.
4. **A create that takes everything at once.** `POST /v1/contacts` takes less than `PATCH`. Either the dialog creates and then patches (two saves: a refusal on the second leaves half a contact), or the create route takes the same fields as `PATCH`. The second is cleaner and keeps one batch.

**One limit (met in web patch 665):** the Paste & fill design was in `apps/test`. It moved into `apps/web` (`features/contacts`) and replaced the Legacy editor, so it can now replace Add contact too.

## 3. Proposed stages (for approval)

Each stage is named by what it does, in the order suggested. Earlier versions of this document called them C1 to C7; the old code is in brackets once, so earlier messages can be matched.

1. **The API saves a whole new contact in one save** (was C2; API and contracts). `POST /v1/contacts` takes every field `PATCH` takes: the fax, Social Security number, date of birth, EIN and a business's compliance fields, related contacts, more addresses, the Default office (the phone and address kinds already, API patch 110). It can also make the lead in the same save (`lead: {...}`), so a person is never left without their lead. `duplicateCheck` stays optional, for outside tools.
2. **One new-contact draft and one duplicate check** (was C1; web). One builder turns a new contact's draft into the request and checks it, shared by the editor, the WorkStream New contact box, Create Lead and Data Import. One duplicate question for all of them: the one in `personDuplicates.ts`.
3. **The contact editor can create** (was C3; web). The editor (`ContactEditDialog`, the form designed as the edit form) opens empty for a new contact: the type list first with **Non-client** chosen (Non-client, Lead, Business, Client; answer 2), every field of the edit form, the duplicate question before **Create**, and one save through stage 1. Its move into `apps/web` is done (web patch 665).
4. **Add contact, Create new and Create Lead open the editor** (was C4; web). Contacts → **Add contact**, the top bar's **Create new → Client or contact** and **Create new → Lead**, and Leads → **Add Lead** (Lead chosen) open the editor in create mode, as does a person found in pasted text. `ContactCreateDialog` and the person part of `LeadCreateDialog` are removed.
5. **The WorkStream quick box shares the draft** (was C5; web). The `++` New contact box stays the small form beside the note (answer 1) and uses stage 2's draft and check. Its paste box already works like the editor's (web patch 664).
6. **Add user and Google sign-in use the contact that has the email** (was C6; API and web). Before making a new person they look for a contact with the login email and use it, by the rule in answer 3, so a staff member is not made twice. The Edit User and Edit Employee tab stays the form for a user's own details.
7. **Data Import uses the API's duplicate check** (was C7; web). It sends `duplicateCheck` with the rows the person approved in its review, so the API checks its contacts too.

### Questions for the requester (answered in section 4)

1. **WorkStream `++`:** should New contact open the full form over the WorkStream, or keep its small box (stage 5)? The small box fits beside the note; the full form shows every field.
2. **Create mode in the full form:** should a new contact start with a choice between a person and a business (one step), or with the type list Non-client, Lead, Business, Client, as the New contact box has?
3. **Users and sign-in (stage 6):** when the login email matches a contact, should the user be linked to it without asking, or only after the super admin confirms in Add user?

## 4. The requester's answers (Dec 6, 2026)

1. **WorkStream `++` stays the quick form.** "++ should go to quick form. That is important in entry context." Stage 5 keeps the New contact box beside the note. Its paste box was made to work like the editor's in the same change (web patch 664): it keeps its two-line height, becomes **Input received - click to view** once text is pasted, opens a small pop-up with the text, **Clear input** and the X, and has **Read with AI** to its right ("modify the past box to behave in a similar manner as the edit form box. Keep the same height. and put the buttons to the right of it.").
2. **Create mode starts on Non-client.** "Create Mode should show "non-client" first." The one form's create mode opens on the type list with Non-client chosen, the same order and first choice as the New contact box (`NEW_CONTACT_TYPES`).
3. **Users are linked to the one contact: yes.** The requester read the question as being about the **Edit User** button and answered "I say yes I think that form is still functional for this purpose. The Edit Employee Tab uses data-kr-element="contact-identity-details" at the top." So the Edit User and Edit Employee tab stays the form for a user, and it already shows the person's contact details at its top (`ContactIdentityDetails`). Add user and sign-in will look for an existing contact with the login email before making a new person (stage 6).
   - **Linked at once, with no super admin step** (the requester, Dec 6, 2026: "a contact can have the same email as another user or contact. This needs to be allowed. And we don't need to have a SuperAdmin confrim this."). Two contacts, or a contact and a user, may share an email; nothing refuses that. The rule for Add user and sign-in (stage 6):
     - exactly one person contact has the login email and is not yet a user: the new user uses that contact;
     - no contact has it, or more than one does, or the one that has it is already another user: a new person is made, as today.
   - **Changed before stage 6 was built** (the requester, Dec 6, 2026, after the risks were explained: "Follow the recommendation "show the matches and let the person choose""). A shared email could link a new user to the wrong person, so **Add user shows the contacts that may be this person and the super admin chooses** (still no separate super admin confirmation step). **Google sign-in**, with nobody to ask, links only when the email **and** the name match exactly one person contact who is not a user. Section 13.
4. **The create form and the edit form are one form** (the requester, Dec 6, 2026: "I thought that was understood that create and edit form was essentially identical. For example I was surprised to see that when we Click the Add Client Button on data-kr-action="create-new" we are using the old create client. I expected to have the new form we designed as edit client to work for creating the client. Am I right in saying that we need to take this client editor and make a uniform create Contact, Lead, or Entity dialogs?"). **Yes.** Today **Create new → Client or contact** (`data-kr-action="create-new"`, `CreateNewMenu`) and Contacts → Add contact still open the older `ContactCreateDialog`, and Create Lead its own `LeadCreateDialog`, because the editor can only open a saved contact. Stages 1, 3 and 4 make the editor the one form for a new person, business (entity), client or lead; stage 1 comes first because the create route takes fewer fields than the editor holds.

## 5. Where the stages stand (checked Dec 6, 2026, after API patch 115 and web patch 671)

The stages are about **making a new contact**. The work done in the same days (the paste reading, phone labels, the people in the text, the duplicate question, the move into `apps/web`, the saved kinds) was on the **edit** form, so most of the stages below are not started. Checked in the code:

| Stage | Status | What the code shows |
|---|---|---|
| 1. The API saves a whole new contact in one save | **Done** (API patch 111) | `POST /v1/contacts` takes every field the edit card saves and, for a person, `lead`, in one batch; `POST /v1/leads` with `person` saves the person and the lead in one batch too. Section 7. No screen sends the new fields yet (stages 3 and 4). |
| 2. One new-contact draft and one duplicate check | **Done** (web patch 667) | `newContactDraft.ts`: one draft, one check, one `POST /v1/contacts` body and one duplicate question, used by the editor's create mode, the New contact box and Create Lead's new person. Data Import keeps its own body until stage 7; Add contact's `ContactCreateDialog` went in stage 4. Section 8. |
| 3. The contact editor can create | **Done** (web patch 667) | `ContactCreateEditorDialog` draws the editor's form empty, with the type list first, the duplicate question and one save. Since stage 4 (web patch 668) it is behind the buttons. Section 8. |
| 4. Add contact, Create new and Create Lead open the editor | **Done** (web patch 668) | Contacts → Add contact, Create new → Client or contact and Lead, and Leads → Add Lead open `ContactCreateEditorDialog`; `ContactCreateDialog` is deleted. Create Lead opens only for a person who already exists. Create Lead's new-person form is removed (web patch 669). Not yet: the people found in pasted text still use Create and relate. Sections 10 and 11. |
| 5. The WorkStream quick box shares the draft | **Done** (web patch 670) | It stays the quick form (answer 1). Its body and check have gone through stage 2's draft since web patch 667; its **Create** now asks the editor's duplicate question (`quickBoxQuestion`), as the people in the text do. Section 12. |
| 6. Add user and Google sign-in use the contact that has the email | **Done** (API patch 115, web patch 671) | Add user shows the contacts that may be this person and uses the one chosen (`individualId`); Google sign-in uses a saved person only when the email and the name fit exactly one who is not a user. Section 13. |
| 7. Data Import uses the API's duplicate check | Not started | Data Import still checks duplicates only with its own scoring. |

**In plain words:** today a contact can be made from four different forms, each with its own fields and checks. The stages make the editor the one form and give every path one check, so every new contact gets the same fields, the same duplicate question and one save. The suggested order is the numbering: the API first (stage 1), then the shared draft and the editor's create mode (stages 2 and 3), then the buttons that open it (stage 4), then the quick box, users and Data Import (stages 5 to 7). Each stage waits for the requester's word.

**Accepted as it is** (the requester, Dec 6, 2026): in the editor, pasted text that has not changed a field yet does not count as unsaved work, so closing right after a paste does not ask first ("this is ok behavior").

## 6. Saving the phone and address kinds (built Dec 6, 2026: API patch 110, web patch 666)

The requester, Dec 6, 2026: "Yes build the phone and address kind API." No migration: the columns and the `lookup` rows already existed.

- **Phones.** A phone's kind is its contact method's `label`, as imported rows already had it: Office is saved as "Work phone", Cell as "Mobile phone", Home as "Home phone", Other as "Other phone". The contact read gives `phoneKind` and `phoneSecondaryKind`, read from the label (Mobile or Cell, Work, Office, Business or Direct, Home, Other); a label that does not say ("Phone", "Primary phone", "Additional phone") reads as no kind, and the editor shows Office for the first number and Cell for the second, as before. `POST` and `PATCH /v1/contacts` take the two kinds; `PATCH` changes a row's label only when the kind sent differs from what the label already says, so an imported "Mobile" stays as it is. The editor sends a kind only when it was changed. `can_text` is unchanged (every phone row already allows text).
- **Addresses.** An address's kind is its link's `address_type_lookup_id`, from the `lookup` rows of category `address_type`: home, mailing, billing, business, registered office. The read gives `addressType` on the primary address and on each further address; the create and update take it. The editor has a **Kind** list in each address's heading, shown while the address is folded too.
- **One change in what shows where:** a second phone saved with a kind no longer carries the "Additional phone" label. A contact whose only phone is such a number (the first number taken off) now shows it as the first phone, with its kind, instead of the second. Nothing is lost; the number moves up a row.
- **Not covered:** a contact still holds two phones and a fax in the editor; a fourth number goes under Notes. Holding any number of phones would be a larger change (a list in place of the three slots).
- **Tests:** `apps/api/src/features/contact-edits/contact-edits.test.ts` (save, relabel, keep, read back, create) and `apps/web/features/contacts/contacts.test.tsx` (draft, change check, what is sent).

## 7. The API saves a whole new contact in one save (built Dec 6, 2026: API patch 111)

The requester, Dec 6, 2026: "Yes, start stage 1". No migration: every column already existed. No screen changed.

- **Every field of the edit card.** `POST /v1/contacts` (`ContactCreateBody`) now also takes the fax; a person's title, date of birth and Social Security number; a business's partnership type, management structure, EIN, state and date of formation, entity status, Secretary of State file number, state taxpayer number, XT number, registered agent name, BOI status and BOI confirmation number; a business's point of contact and registered agent (people); related contacts; more addresses (`otherAddresses`, up to five, each with its kind); and, with `createClient`, the client's **Default office** (`officeId`). The values are checked and stored by the edit card's own rules (the same lists of choices, the last four digits of the SSN and EIN, the related-contact rows that show on both people's lists). The audit row never carries the SSN or the date of birth.
- **More addresses on a new contact** are new addresses only: an entry with an id is refused (`VALIDATION_ADDRESS_NOT_FOUND`). With no first address, the first of the others becomes the primary one.
- **The Default office** must be one of the firm profile's offices (`VALIDATION_OFFICE_UNKNOWN`), and is refused without `createClient`, since it is kept on the client account (`VALIDATION_OFFICE_NEEDS_CLIENT`).
- **The lead in the same save.** `lead` (source, status, urgency, summary, source detail, practice area; every field optional) makes the new person a lead in the same batch, with the next LCID; the reply gives `leadId` and `lcid`. A business cannot be a lead (`VALIDATION_LEAD_NEEDS_PERSON`). `POST /v1/leads` with `person` now saves the person and the lead in one batch as well: before, a refused lead could leave the person saved without it. An outside tool that sends `lead` needs `leads:write` as well as `contacts:write` (403 `TOOL_FORBIDDEN`), as `POST /v1/leads` does.
- **All or nothing.** A refused part (a chosen person who does not exist, an office, an address id) saves nothing, and a taken LCID or ICID is tried again, up to eight times.
- `duplicateCheck` stays optional, for outside tools.
- **Tests:** `apps/api/src/features/contact-edits/contact-edits.test.ts` (a whole person, a whole business, more addresses without a first one, the office, the lead, the refusals saving nothing), `apps/api/src/features/leads/leads.test.ts` (a person and their lead together or not at all) and `apps/api/src/features/tools/tools.test.ts` (the `leads:write` check).

## 8. One new-contact draft, and the editor creates (built Dec 6, 2026: web patch 667)

The requester, Dec 6, 2026: "Yes build Stage 2 and 3." No migration; the API change of the same day is only the lead in the one-contact read (section 9).

- **One draft (stage 2).** `apps/web/features/contacts/newContactDraft.ts` holds, for every way of making a contact:
  - `newContactDraftProblem`: what must be put right first (the names the API requires, the email, the phones and fax, the website, each state);
  - `newContactCreateBody`: the one `POST /v1/contacts` body, with every field stage 1 takes (fax, title, date of birth, SSN, a business's compliance fields, point of contact and registered agent, related contacts, more addresses with their kinds, the phone kinds, the client number and office, the lead);
  - `newContactWarnings`: the one duplicate question (`personDuplicates.ts`: the same email or phone first, then a name more than 80% alike, four at most), with the contacts the API named when it refused a save.
  The New contact box now builds its body through it (`draftFromNewContactForm`, `newContactBody`, `newLeadBody`), and so does Create Lead for a new person (`leadPersonOf`). What they send is unchanged.
- **The editor creates (stage 3).** `ContactCreateEditorDialog` draws the editor's own form (`ContactEditPasteForm` and `ContactEditPasteCard`: the paste, Read with AI, the people in the text, every field) for a contact not yet saved:
  - the **Type** row comes first, with **Non-client** chosen (Non-client, Lead, Business, Client; a client is a person or a business); the **Is Client** box and the type follow each other;
  - the header names the type: New Non-Client, New Lead, New Client, New Entity - LLC;
  - **Create** checks the draft, asks about likely duplicates ("Create ...?", the 2 by 2 grid, **Oops - Don't Create** or **Yes - Create**), then makes one save; a Lead is made in the same save (stage 1);
  - leaving with unsaved work asks "Leave without saving?".
  It is a dialog of its own around the same form, not a mode of `ContactEditDialog`: that dialog is about a saved contact (its load, revision, login email, client account and office), and was already past the length the guide allows.
- **Not yet:**
  - **No screen opens it in the deployed app.** Under `pnpm dev` the top bar's Create new lists **Contact (new editor)** (development only) to try it; stage 4 puts it behind Add contact, Create new and Create Lead.
  - **The Default office** is not offered while the contact is new; it is set after, in the editor or in Billing.
  - **Notes** are the contact's notes for every type, also a Lead (the New contact box and Create Lead keep a lead's notes as its inquiry).
  - It was opened and its types checked in the browser; **Create was not pressed** there, because `pnpm dev` writes the live database.
- **Tests:** `apps/web/features/contacts/newContactDraft.test.ts` (the check, the bodies, the lead, the duplicate question, the header and the Is Client box) and `apps/web/features/timers/timers.test.tsx` (the development-only choice).

## 9. Notes on the contact card, and the type in the editor's header (web patch 667, API patch 112)

The requester, Dec 6, 2026: the contact's Notes (`contact-detail-body`) did not show what was saved in the editor, and the editor's header (`ContactEditPasteCard-Dialog-header`) should say what kind of contact it is.

- **Notes.** The browser's contact list never keeps notes (they stay off the computer, as the SSN and date of birth do), so the card showed none. It now reads the contact when it has no notes and its details were not loaded (`useContactNotes` in `ContactDetailCard`), once for each saved version.
- **The header** reads "Edit Lead", "Edit Non-Client", "Edit Client" or "Edit Entity - LLC" (with "(Client)" for a business that is a client), following the Is Client box as it is changed (`contactTypeLabel`).
- **The lead in the one-contact read (API patch 112, no migration):** `GET /v1/contacts/{contactId}` gives `leadLcid`, the LCID of the person's open lead (not converted), so the editor knows a lead. The list gives none, to keep it light.

## 10. Add contact, Create new and Create Lead open the editor (built Dec 6, 2026: web patch 668)

The requester, Dec 6, 2026: "Start stage 4", and that **Create new** (`data-kr-action="create-new"`) still opened the older, very different box (`ContactCreateDialog`) when the editor (`ContactDetailEditDialog`) in create mode was expected. Stage 2 had changed only how the request is built and checked, not the forms; this stage changes the buttons. No API change and no migration.

- **Every button opens the editor** (`ContactCreateEditorDialog`, `data-kr-id="ContactDetailEditDialog"`, `data-kr-element="contact-create-editor"`):
  - Contacts → **Add contact**, and the top bar's **Create new → Client or contact**: Non-client chosen;
  - **Create new → Lead**, and Leads → **Add Lead**: Lead chosen.
  After Create, a contact opens on its card; a lead opens in Leads (the top bar) or is selected in the list (Leads).
- **A person who already exists.** In the duplicate question each card has a button: **Use this person** for a Lead (it opens Create Lead for that person, which opens the lead they already have), **Open** otherwise (it opens the contact). A client or a business is opened, not made a lead.
- **Removed:** `ContactCreateDialog` (Add contact's own form) and the development-only choice **Contact (new editor)**. `LeadCreateDialog` is now opened only with a person chosen.
- **What changed for staff:**
  - every field of the editor when making a contact (the paste, Read with AI, addresses, the fax, a business's fields);
  - a new Lead's notes are the person's notes, not the lead's inquiry words (section 8);
  - the Default office is set after the contact is made.
- **Not yet:**
  - **The people found in pasted text** (the editor's Create and relate) keep their own quick save; opening the editor for them is left for later.
  - **Create Lead's new-person form** (`LeadCreateDialog`: the name fields, its duplicate list and "Use this person") is no longer opened but is still in the file; removing it, with `leadCreateBody`'s new-person part and its test, is a cleanup for later.
  - **Create was not pressed** in the browser, because `pnpm dev` writes the live database. The four buttons were opened and checked there.

## 11. Create Lead for an existing person only, a lead's notes, and the client number (built Dec 6, 2026: API patch 113, web patch 669)

The requester, Dec 6, 2026: "Remove Create Lead's unused new-person form"; a lead has notes of its own (its WorkStream notes), so copying a new lead's notes onto the person "would be a problem", and a cross-reference "See Lead [Lead ID]" with a link would be better; and New Client → Is Client → Number did not fill in the next number or check it, as the older form did. No migration.

- **Create Lead** (`LeadCreateDialog`) makes a lead only for a person already in KR Homebase (the editor's **Use this person**). Its new-person fields, its duplicate lists, "Use this person", "Someone else" and Open existing are removed; with no person it draws nothing. A person who already has a lead gets that lead (the API's `created: false`).
- **A new Lead's notes go on the lead.** In the editor, the notes of a new Lead are the lead's inquiry words, as the New contact box and the older Create Lead kept them. This reverses the choice in section 8.
- **"See Lead L012" on the person (API patch 113).** When a person is made with their lead, by any path (the editor, the New contact box, `POST /v1/leads` with `person`, an outside tool), the API writes `See Lead <LCID>` at the end of the person's notes, after any notes sent. The contact card draws it as a link that opens the lead (`codeTextParts` reads `Lead L012`; `KRCodeText` in `ContactDetailCard`). A lead made later for a person already here adds no line.
- **The client number in create mode.** Choosing Client fills in the next free number ("310 is available"). A changed number is checked as it is typed: "200 is assigned to …", or not a whole number. Either stops **Create**. The rule is now shared with the editor (`useClientNumberCheck`, moved out of `ContactEditDialog`).
- **Checked in the browser:** the number filled in and its check (available, assigned). Create was not pressed.

## 12. The quick box asks the same question; a later lead points to itself; the address kind (built Dec 6, 2026: API patch 114, web patch 670)

The requester, Dec 6, 2026: "Continue with the next stage"; a lead made later for a person already saved should add "See Lead" too ("Yes"); and the address kind (`contact-edit-address-type`) should not start as "Kind", but as "Home" for individuals and "Office" for entities. No migration.

- **Stage 5, the quick box shares the draft.**
  - The WorkStream New contact box (`++`) and the editor's people in the text both draw `NewContactBox`. Their body and check already went through stage 2's draft (web patch 667).
  - Their **Create** now asks the one question when there are likely duplicates: "Create contact Dee Newton?", the 2 by 2 grid, **Oops - Don't Create**, **Yes - This is a new Person**, and **Use this one** on each card. The rule is `quickBoxQuestion` in `newContactDraft.ts`.
  - The box keeps its lists while typing ("Already in KR Homebase?", "Similar names", each with Use). Its button no longer says "Create anyway".
- **The people found in pasted text** (the rest of stage 4) stay in the editor's people column, which is the quick box beside the form. They share the draft, the check and the question; opening the full editor over the editor for each one is not built.
- **"See Lead L012" for a later lead (API patch 114).** `POST /v1/leads` with `individualId`, for a person already saved who has no lead, adds `See Lead <LCID>` at the end of their notes in the same batch. A person who already has a lead gets that lead back and no line.
- **The address kind (web patch 670).** The Kind list has no empty choice. An address that never said its kind shows **Home** for a person and **Office** for a business (`shownAddressType`). Office is the `business` kind, now named Office in the list. A new contact's addresses are saved with the kind shown. A saved address that never said one is not changed unless the kind is picked.
- **Checked in the browser:** a new person's address showed Home and a business's showed Office, with no "Kind" choice. The WorkStream box was not tried there: its note editor held a restored draft. Its question is covered by the unit tests.

## 13. Add user and Google sign-in use a contact already saved (built Dec 6, 2026: API patch 115, web patch 671)

The requester, Dec 6, 2026: "Follow the recommendation "show the matches and let the person choose" Then build stage 6". No migration.

**Why.** A user is a person: `user.individual_id` points to an `individual`, which is a contact. Add user always made a new person, so someone already in the contacts (a lead, a client's relative, a person added by hand) became a second person once they got an account.

- **Add user (web patch 671).** Create user first looks in the browser's contact list (`userContactMatches` in `features/users/userContactMatches.ts`): people only, without an account (`linkedUserId`), with the same email or phone or a similar name, through the one check (`findDuplicatesOf`, `quickBoxQuestion`).
  - With matches it asks **"Add user Katie Feldman?"** with the cards of the "Create contact ...?" question. Each card has **Use this contact**; the dialog has **Make a new contact** and **Cancel**.
  - Then "Create User?" as before; with a contact chosen it says so ("using the contact Katie Feldman (its saved name is kept)"), and after the save the card says "Uses the contact ...".
  - With no matches it works as before.
- **The API (API patch 115).** `POST /v1/users` takes `individualId`, the contact chosen, for a new account:
  - the contact keeps its saved name (what was typed in Add user is used only for a new person);
  - the login email is added as a contact method only when the contact lacks it (not primary when the contact has another email), and the phone only when the contact has none;
  - "Became a KR Homebase user (login a@firm.com) on Dec 6, 2026." is added at the end of the contact's notes, in the same batch; the audit row names the contact;
  - refused: a contact that is not there or was merged away (422 `USER_PERSON_NOT_FOUND`), one that already has an account (409 `USER_PERSON_ALREADY_USER`), and, when an inactive account is invited again, another person than that account's (422 `USER_PERSON_MISMATCH`).
- **Google sign-in (API patch 115).** When sign-in must make a person (the first user, or an account without one), it first looks for a saved person (`personForSignIn` in `auth/queries.ts`, rule `signInPersonMatch` in `auth/rules.ts`): the same first and last name as Google gives, an open email equal to the sign-in email, and no account. Exactly one: it is used and gets the line "Became a KR Homebase user (Google sign-in a@firm.com) on ...". None or more than one: a new person, as before.
  - Sign-in reads people through the crud Worker, which searches people by name but not contact methods by email, so it looks the name up and reads each one's emails. The name must be the same letters and case there (the database's `=`).
  - The crud Worker cannot read `contact_resolution`, so sign-in does not see that a person was merged away. Add user does (the API checks it).
- **Tests.** API `users.test.ts` (the contact used, the email and phone rules, the note, every refusal), `auth.test.ts` (`signInPersonMatch`, the note), `authFlow.test.ts` (one person fits; a closed email and two that fit make a new person). Web `users.test.tsx` (`userContactMatches`, `createBody` with the contact).
- **Checked in the browser** (`pnpm dev`, nothing saved): typing a contact's name in Add user and pressing Create user showed "Add user Katie Feldman?" with that contact's card; Use this contact led to "Create User?" naming it; Cancel and Discard closed it.
- **Not changed.** A user made before this stage keeps its person. The non-user contact found earlier with the same email as a user's login is still a second person; merging it is a separate decision. The merge tool does not move an account from one person to another.

