# Contact Creation Review: Every Way a Contact Is Made, and One Form

<small>Version 1.3</small><br>
<small>Updated Dec 6, 2026 4:08pm</small>

The requester asked for this review on Dec 6, 2026: "Look through the code and identify all methods for creating a contact. We had this a little all over the place and plan for integration into one form. I think this new data-kr-id="ContactDetailEditDialog" is sufficient but I need a review."

This is a review and a plan. Nothing here is built, and every stage waits for the requester's approval. Versions 1.1 and 1.2 record the requester's answers of Dec 6, 2026 (section 4). Version 1.3 says where each stage stands (section 5) and what saving the phone and address kinds needs (section 6).

## 1. Where every contact is made

Every screen ends in one API function, `createContact` (`apps/api/src/features/contact-edits/rules.ts`). Screens reach it through `POST /v1/contacts`, or through `POST /v1/leads` with `person`. It writes the person or business and its primary email, phone, second phone and website, one address, and the audit row. With `createClient`, the same batch also opens the client account and its `.0` General Matter.

It does not take any of these, which only `PATCH` saves: Social Security number, date of birth, EIN, state of formation, related contacts, point of contact, registered agent, more addresses, or the Default office.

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

| Stage | What | Where |
|---|---|---|
| C1 | **One draft and one check.** A single draft-to-body builder and checker for a new contact, shared by the dialog, the New contact box, Create Lead and Data Import. One duplicate question, the one in `personDuplicates.ts` moved into `features/contacts`. | web |
| C2 | **One create batch.** `POST /v1/contacts` takes the fields `PATCH` takes: Social Security number, date of birth, EIN and the business's compliance fields, related contacts, more addresses, and the office. A lead is made in the same batch (`lead: {...}`), so a person never stays without their lead. `duplicateCheck` stays optional for tools. | API, contracts |
| C3 | **Move the Paste & fill design into `apps/web`** (done in web patch 665, when the Legacy editor was removed) and give it a create mode: the type list first with **Non-client** chosen (Non-client, Lead, Business, Client; decision 2), the duplicate question before Create. Its help tour is already listed in `app/trainerTours.ts` (web patch 665). | web |
| C4 | **Every entry point opens the one form:** Add contact, Create new → Client or contact, Create Lead (type Lead chosen), and a person in the text (the form filled from the reading). `ContactCreateDialog`, and the person part of `LeadCreateDialog`, are removed. | web |
| C5 | **The WorkStream `++` box stays the quick form** (decision 1), built on C1's draft and check. Its paste box already works like the editor's (web patch 664). | web |
| C6 | **Users and sign-in look first** (decision 3). Before making a new person, they look for a contact with the login email and use it, so a staff member is not made twice. The Edit User and Edit Employee tab stays the form for a user's own details. | API, web |
| C7 | **Data Import** sends `duplicateCheck` with the rows the person approved in its review, so the API's check covers it too. | web |

### Questions for the requester

1. **WorkStream `++`:** should New contact open the full form over the WorkStream, or keep its small box (C5)? The small box fits beside the note; the full form shows every field.
2. **Create mode in the full form:** should a new contact start with a choice between a person and a business (one step), or with the type list Non-client, Lead, Business, Client, as the New contact box has?
3. **Users and sign-in (C6):** when the login email matches a contact, should the user be linked to it without asking, or only after the super admin confirms in Add user?

## 4. The requester's answers (Dec 6, 2026)

1. **WorkStream `++` stays the quick form.** "++ should go to quick form. That is important in entry context." Stage C5 keeps the New contact box beside the note. Its paste box was made to work like the editor's in the same change (web patch 664): it keeps its two-line height, becomes **Input received - click to view** once text is pasted, opens a small pop-up with the text, **Clear input** and the X, and has **Read with AI** to its right ("modify the past box to behave in a similar manner as the edit form box. Keep the same height. and put the buttons to the right of it.").
2. **Create mode starts on Non-client.** "Create Mode should show "non-client" first." The one form's create mode opens on the type list with Non-client chosen, the same order and first choice as the New contact box (`NEW_CONTACT_TYPES`).
3. **Users are linked to the one contact: yes.** The requester read the question as being about the **Edit User** button and answered "I say yes I think that form is still functional for this purpose. The Edit Employee Tab uses data-kr-element="contact-identity-details" at the top." So the Edit User and Edit Employee tab stays the form for a user, and it already shows the person's contact details at its top (`ContactIdentityDetails`). Add user and sign-in will look for an existing contact with the login email before making a new person (C6).
   - **Linked at once, with no super admin step** (the requester, Dec 6, 2026: "a contact can have the same email as another user or contact. This needs to be allowed. And we don't need to have a SuperAdmin confrim this."). Two contacts, or a contact and a user, may share an email; nothing refuses that. The rule for Add user and sign-in (C6):
     - exactly one person contact has the login email and is not yet a user: the new user uses that contact;
     - no contact has it, or more than one does, or the one that has it is already another user: a new person is made, as today.

## 5. Where the stages stand (checked Dec 6, 2026, after web patch 665)

The stages are about **making a new contact**. The work done in the same days (the paste reading, phone labels, the people in the text, the duplicate question, the move into `apps/web`) was on the **edit** form, so most of the stages below are not started. Checked in the code:

| Stage | Status | What the code shows |
|---|---|---|
| C1 One draft and one check | **Started** | The duplicate question (`personDuplicates.ts`) is in `features/contacts` since web patch 665. The four create drafts are still separate: `ContactCreateDraft` (Add contact), `LeadCreateDraft` with `leadCreateBody` (Create Lead), `NewContactForm` with `newContactProblem` and `newContactBody` (the New contact box), and Data Import's `contactApiBody`. |
| C2 One create batch | Not started | `POST /v1/contacts` (`ContactCreateBody`) still takes names, email, two phones, website, one address, notes and the client account. It does not take the fax, date of birth, SSN, EIN, the business's compliance fields, related contacts, more addresses, the office or a lead. |
| C3 The editor in `apps/web`, with a create mode | **Half done** | The move is done (web patch 665). The editor cannot make a new contact yet: it opens only a saved one. |
| C4 Every entry point opens the one form | Not started | `ContactCreateDialog` (Add contact; Create new → Client or contact) and `LeadCreateDialog` still have their own forms. |
| C5 WorkStream `++` | **Decided, nothing to build alone** | It stays the quick form (decision 1). The only work left is using C1's shared draft and check when C1 is done. |
| C6 Users and sign-in look first | Not started | `POST /v1/users` still inserts a new person (`apps/api/src/features/users/queries.ts`) without looking for a contact with the login email; Google sign-in still makes a person through the crud Worker. The rule to use is in section 4, decision 3. |
| C7 Data Import sends `duplicateCheck` | Not started | Data Import still checks duplicates only with its own scoring. |

**In plain words:** today a contact can be made from four different forms, each with its own fields and checks. C1 to C7 would make one form and one check for all of them, so every new contact gets the same fields, the same duplicate question and one save. The suggested order is C2 (the API takes everything in one batch), then C1 and C3 (one draft; the editor's create mode), then C4 (Add contact and Create Lead open the editor), then C6 and C7. Each stage waits for the requester's word.

**Accepted as it is** (the requester, Dec 6, 2026): in the editor, pasted text that has not changed a field yet does not count as unsaved work, so closing right after a paste does not ask first ("this is ok behavior").

## 6. Saving the phone and address kinds (checked Dec 6, 2026)

The editor names each phone row (Cell, Office, Home, Fax, Other) and each address, but only the numbers and addresses are saved: on the next open the rows are named by their place again (first Office, second Cell). **An API change is still needed for the kind to stay, and no migration:**

- **Phones.** The contact-method tables already keep a phone's kind in `label`. In the live database (read-only count, Dec 6, 2026) about 70 open phone rows say "Mobile phone", "Home phone" or "Work phone" (from imports), and others say "Phone", "Primary phone" or "Additional phone". The change: the contact read gives `phoneKind` and `phoneSecondaryKind` from the label, and the create and update bodies take them and write the label ("Mobile phone", "Work phone", "Home phone", "Phone") and `can_text` for a cell. The rule that picks the Office and Cell slots (`contactMethodSlots`) is unchanged, since a saved row is marked primary or not.
- **Addresses.** The address links have `address_type_lookup_id`, and `lookup` already holds `address_type` rows: home, mailing, business, billing, registered office. Almost every link has none set today. The change: the read and the update give and take an `addressType` for each address.
- **Not covered:** a contact still holds two phones and a fax in the editor; a fourth number goes under Notes. Holding any number of phones would be a larger change (a list in place of the three slots).
