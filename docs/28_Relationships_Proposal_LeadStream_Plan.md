# Relationships, Proposal Sent and LeadStream Plan

<small>Version 1.2</small><br>
<small>Updated Dec 24, 2026 8:41pm</small>

**Status:** built, all nine stages in one change set (Dec 24, 2026): repository 2.0.0 patch 183, API 2.0.0 patch 154, web 2.0.0 patch 723, tool kit patch 16, migration 183 (applied Dec 24, 2026). The API and web app are not deployed. **Section 9 says what was built and where it differs from the plan; where it disagrees with sections 1 to 7, section 9 is right.** The requester's answers are in section 8.

## 1. The short version

- **LeadStream first.** When a lead becomes a client, its entries move to the client and nothing records that they came from a lead. No lead has been converted yet, so adding that record now loses no history.
- **LeadStream** is the new name for a lead's WorkStream, on a deep plum background. In a client's WorkStream, entries from their time as a lead keep the plum tint, and a filter shows only those or hides them.
- **Proposal Sent (PS)** is a stage of an ordinary client account, not a new kind of contact. Sending a proposal opens the account, its number and its `.0` matter. Invoices, pay links, statements and trust then work without changing billing.
- **Relationships** get a type, and the type gives the category: Family, Employer, Employee, Advisor or Other. An advisor also has an occupation (CPA, Therapist and so on). The tables already hold types, but no screen lets anyone choose one.
- **Nine stages**, each built, reviewed and deployed alone. Three of them have a migration, which the requester runs.

**The request** (the requester, Dec 24, 2026):

> "In that fork plan some new categories of relationships. We had related contacts off to the side of the client card. Now I want to work in a category that is family. Related contacts can be of a certain type, family, employer, employee, advisor such as CPA, Therapist, (or other service ocupation).
>
> Build into the plan to support another state of contact. We have lead, non client, past client. But I find a need for Proposal Sent (PS). With PS the workstream and billing open up so that we can send invoices.
>
> Build a proposal to change the main fead for Lead's WorkStream to be called "LeadStream" and change the background color of a Lead's LeadStream. But still allow that contact who is a client to have its WorkStream show by filter the LeadStream entries from when they were a Lead."

## 2. The stages

| Stage | What it does | Touches | Deploy alone? |
|---|---|---|---|
| 1 | **Remember LeadStream entries.** An entry that moves from a lead to a client keeps a record of the lead. The lead's page still shows it. | Migration A, API, small web | Yes |
| 2 | **LeadStream name and color.** Lead screens say LeadStream, on plum. | Web, contracts (color settings) | Yes |
| 3 | **LeadStream filter on a client's WorkStream.** Show, only, or hide. | API, web | Yes, after 1 and 2 |
| 4 | **Prepare client accounts for PS.** New accounts are saved as engaged, and the old wrong marks are corrected. Nothing changes on screen. | API, then migration B | Yes |
| 5 | **Send Proposal.** Opens the account and billing, and shows Proposal Sent everywhere a client's state shows. | API, web | Yes, after 1 and 4 |
| 6 | **Accept, decline, follow up.** | API, web | Yes, after 5 |
| 7 | **Relationship types.** The full list, the occupations, and correct labels for the types already saved. | Migration C, API | Yes |
| 8 | **Relationships on the card.** Grouped boxes, and a type picker in the contact editor. | Web | Yes, after 7 |
| 9 | **Sort the old links.** A list of links still saved only as "Related contact", to type one by one. | API, web | Yes, after 8 |

**Why this order.** Stage 1 is the only one where waiting costs something: each lead converted before it loses its LeadStream record. PS follows because it moves entries with the same code, so it needs stage 1. Relationships depend on nothing here; stages 7 to 9 can go first, or run beside the others, if they matter more.

## 3. What exists today

Counts are from the live database, read-only, on Dec 24, 2026.

### 3.1 Relationships

- **Person to person:** `individual_relationship`, 38 current rows. One row serves both people: `a_to_b_relationship_lookup_id` is what A's card calls B, and `b_to_a_relationship_lookup_id` is what B's card calls A. 33 say Related contact, 3 Spouse, 2 Grandparent/Grandchild.
- **Person to business:** `entity_contact`, 19 current rows, one role each: 16 Related contact, 2 Point of contact (`principal`), 1 Executor.
- **People on a client account:** `client_member` (primary, spouse, co-client, trustee and so on). This says who the *account* belongs to. It is separate and stays as it is.
- **Business to business:** no table.
- **Types already in `lookup`:** spouse, former spouse, parent, child, grandparent, grandchild, sibling, guardian, ward, emergency contact, related contact. There is no employer, employee, advisor or occupation.
- **Nobody can choose a type.** The editor sends only lists of ids (`packages/contracts/src/contactEdits.ts`), and the API saves every new link as Related contact (`apps/api/src/features/contact-edits/rules.ts`, `individualRelationshipStatements`, `personEntityStatements`, `entityContactStatements`).
- **Two faults to fix on the way:**
  1. Labels are typed into the code (`apps/api/src/features/contacts/rules.ts`, `RELATIONSHIP_LABELS` and `ENTITY_ROLE_LABELS`). Grandparent, grandchild, executor, administrator and trustee are missing, so those saved links show as "Related contact".
  2. Removing a link and adding it back resets its type (`contact-edits/queries.ts`, `restoreRelationship`).
- **Where links show:** Related Contacts on the card (`ContactIdentityDetails.client.tsx`), Related Entities (`ContactRelatedEntities.client.tsx`), the editor (`ContactEditParts.client.tsx`, `ContactEditRelatedEntities.client.tsx`), Entry Context (`workstreamEntryContext.ts`), and the contact answers outside tools read. Search and printed documents do not show them.

### 3.2 Lead, client and past client

- **A lead** is a row in `lead`, always for a person, never a business. Statuses: New, Contacted, Qualified, **Proposal**, Won, Lost, Archived. All 116 leads are New, and none has been converted, so the Proposal status has never been used. It is only a word: it opens nothing.
- **A client** is a row in `client`. The card decides the state in one place (`ContactIdentityDetails.client.tsx`, `currentClientState`): group account, else inactive is Past Client, else has an account is Client, else Non-Client. Search, the contact type label and the billing list each repeat the test.
- **`client.prospect_status` exists** (`prospect`, `proposed`, `memo_sent`, `engagement_sent`, `intake_complete`, `engaged`), and no screen reads it. Its values are wrong today: ordinary new accounts are saved as `proposed` (`contact-edits/rules.ts`, `createContact`), so **169 of 185 accounts say "proposed" though they are real clients**. Stage 4 corrects this before anything relies on it.
- **Billing needs only an account and a matter.** `apps/api/src/features/billing/rules.ts` checks that the client exists (`requireClient`) and that the matter is theirs (`requireClientMatter`). It does not look at the client's status. The web's billing list does: it leaves out inactive accounts (`billingClients.ts`).

### 3.3 The lead's WorkStream

- An entry belongs to a client or a lead, never both (`workstream_activity`, a CHECK). There are 182 client entries, and 13 lead entries on 5 leads.
- **At conversion, entries are moved, not copied or linked** (`apps/api/src/features/leads/queries.ts`, `convert`): the client is written and the lead is cleared. The audit log keeps only the conversion.
- The lead's tab is the same panel the firm feed uses (`CommunicationsPanel.client.tsx`). A client's tab is `ClientWorkstreamTab.client.tsx`.
- **The WorkStream background is dark in both the light and dark themes**, so LeadStream needs one set of colors, not two.
- 2 leads belong to someone who already has their own client account, so "a client who is a lead again" is a real case now.

## 4. LeadStream (stages 1 to 3)

### 4.1 The record

- **New column** `workstream_activity.origin_lead_id`: empty for ordinary entries, and the lead's id once an entry leaves that lead for a client.
- **Set** at conversion, at Send Proposal, and when a person moves one entry from a lead to a client. **Cleared** if the entry later moves to a different client.
- **Several leads:** each entry names its own lead, so two past leads stay apart (L012, L047).
- **The lead's page** shows entries still on the lead plus those that came from it. Today that page goes empty after conversion.
- **No backfill:** nothing has been converted.

### 4.2 The name

| Becomes LeadStream | Stays WorkStream |
|---|---|
| The tab on a lead's page (`LeadDetailWorkspace.client.tsx`) | The menu, the firm feed and its page title |
| The Leads button in the firm feed's filter row | A client's tab, including a PS client's |
| Convert dialog and its result sentence (`LeadConvertDialog.client.tsx`, `leadRows.ts`) | WSID codes, addresses, routes (`/v1/workstream`), tables and permissions |
| The note box on a lead (`LeadNotesFeed.client.tsx`) | User Settings → WorkStream, the drafts list, the help dialog |
| The "no client account" text on a contact (`ContactDetailWorkspace.client.tsx`) | The AI connector and its skill, which write to clients only |

### 4.3 The color

> **Since web patch 724 (Dec 24, 2026) the default is dark teal**, the requester's choice; the values are in `docs/30_LeadStream_Contacts_Screens_Plan.md`, section 3.2. The rest of this section still holds.

Plum, because pink already means "lead" on the lead chips and the pressed Leads button.

| New color setting | Value | Lowest contrast of any text or type color on it |
|---|---|---|
| `--kr-theme-leadstream-surface` | `#33182a` | 6.1 to 1 (quiet text); body text 13.4 |
| `--kr-theme-leadstream-surface-elevated` (note bubbles) | `#42233a` | 5.2 to 1 (quiet text); body text 11.4 |
| `--kr-theme-leadstream-line` | `#6b4560` | A border, not text |

- Checked against all entry type line colors, the lead and contact chips and the probable chip's text. All are above 4.5 to 1, the usual minimum for small text. Today's background is `#0f1011`.
- One wrapper on the lead's panel points the WorkStream surface settings at these, so entries, filters and the composer follow without separate styling. A lead's entry dialog gets the same wrapper.
- The settings go in `styles/theme.css` and `packages/contracts/src/themes.ts` (WorkStream Colors), so each person can change them like the others.
- In the firm feed and in a client's WorkStream, only the LeadStream entries are plum; the page around them stays as it is.

### 4.4 The filter on a client's WorkStream

- **More filters → LeadStream entries:** Show (the start), Only, or Hide. With more than one lead, Only lists each code.
- A LeadStream entry has the plum tint and a small "LeadStream L012" label that opens the lead.
- **A client who is a lead again:** new entries stay on the open lead. Only also brings in the entries of that person's open leads, marked "open lead". They are left out of the ordinary view, so a new inquiry does not mix with client work.
- The list is filtered in the browser today, 100 entries at a time. Only must therefore ask the API, or older LeadStream entries would be missed.

## 5. Proposal Sent (stages 4 to 6)

### 5.1 Three ways to build it

| Choice | What it means | Verdict |
|---|---|---|
| **A stage of the client account** | Sending a proposal opens a normal account marked Proposal Sent. The lead stays open beside it. | **Recommended.** Billing already works for any account. |
| Lead status only | Bill the lead directly, with no account. | No. Invoices, payments, pay links, statements and trust all hang on a client account. |
| A third value of `client.status` | `active`, `inactive`, `proposal`. | No. It rebuilds the main client table, and every test for "active" would need changing. |

### 5.2 How it works

- **The existing Proposal lead status becomes "Proposal Sent"** and stops being a plain choice in the status list. Choosing it opens the Send Proposal dialog. The API, Data Import and outside tools may no longer set it by itself, so a lead can never say PS without an account.
- **Send Proposal** (from the lead's page, or a non-client person's card) does this in one save:
  1. Opens the account with the next client number and its `.0` General Matter, or uses the person's own past account.
  2. Marks the account `proposed` with the date sent.
  3. Marks the lead Proposal Sent and links it to the account. A person without an open lead gets one.
  4. Moves the lead's entries and tasks to the `.0`, each keeping its lead (stage 1).
  5. Offers a follow-up task, ticked, due in 14 days.
- **New columns:** `client.proposal_sent_at`, `client.proposal_declined_at` and `lead.proposal_client_id`. `lead.converted_client_id` is still filled only when the lead is Won, so everything that reads "converted" today stays right.
- **An existing client offered new work** keeps the state Client; only the lead says Proposal Sent, because their billing is already open.

| What an invoice needs | On a PS account |
|---|---|
| Client account and number | Opened by Send Proposal; the ordinary next number |
| Matter | `.0` at once; a named matter can be added as for any client |
| Invoice number | The firm's next number, as today |
| Bill to | The matter's usual payer, else the client, as today |
| Pay links, statements, receipts, trust | Work as for any client; no billing change |

### 5.3 What people see

- **The card's pill, search, the contact type label, the Leads list and the billing client list** say **Proposal Sent** instead of Client. One shared function decides the state, replacing the repeated tests in section 3.2.
- **WorkStream, Tasks, Projects & Matters and Billing open** for the contact. Its stream is named **WorkStream**, on the normal background, with the earlier LeadStream entries tinted.
- **The lead's page** keeps its LeadStream to read, and links to the client's WorkStream for new entries.
- **Outside tools and the AI connector** see an ordinary active client, plus a new field naming the stage.

### 5.4 What happens next

| Event | Result |
|---|---|
| **Accepted** | The Convert dialog becomes **Accept Proposal**. No number is asked for, since the account exists. The account becomes engaged and the lead Won. Invoices stay where they are. Converting a lead without a proposal still works as today. |
| **Declined, nothing owed** | The lead is Lost. The account closes and reads **Proposal Declined**, never Past Client. Its number stays used. |
| **Declined, money open** | The dialog lists unpaid invoices, unbilled time, unapplied payments and any trust balance. Choose **Void the unpaid invoices** or **Keep collecting**. The account stays in the billing list until all are at zero, and cannot close while it holds trust money. |
| **Goes quiet** | Nothing changes by itself. The Leads list shows "Proposal Sent, 23 days", and the follow-up task comes due. |
| **Comes back later** | Send Proposal again uses the same account and number, with a new date. |

- **Who may do it:** the people who can convert a lead today (super admin, admin, attorney, paralegal, staff and employee roles, with permission to create contacts).
- **Figures:** a PS invoice is real money and counts in receivables and revenue. The reports planned in `docs/27_Financial_Reports_Plan.md` get a Proposal Sent filter.
- **Practice accounts** are never PS. The API refuses it, so practice figures stay apart.
- **An existing gap to know about:** making any client inactive today does not check for a balance, and an inactive client leaves the billing list. PS avoids this with the decline dialog; ordinary Past Clients still have it.

## 6. Relationships (stages 7 to 9)

### 6.1 Types and categories

The category always follows from the type, so the two cannot disagree. Each type names its opposite, so one choice labels both cards.

| Category | Types (this card shows ↔ the other card shows) |
|---|---|
| **Family** | Spouse ↔ Spouse; Domestic partner ↔ same; Former spouse ↔ same; Parent ↔ Child; Stepparent ↔ Stepchild; Grandparent ↔ Grandchild; Sibling ↔ Sibling; Aunt or uncle ↔ Niece or nephew; Cousin ↔ Cousin; Parent-in-law ↔ Child-in-law; Sibling-in-law ↔ same; Other family ↔ same |
| **Employer / Employee** | Employer ↔ Employee |
| **Advisor** | Advisor, with an occupation ↔ Advises (listed under Other) |
| **Other** | Guardian ↔ Ward; Emergency contact; Related contact |

- **Occupations:** CPA, Bookkeeper, Financial advisor, Insurance agent, Banker, Attorney, Real estate agent, Therapist, Doctor, Caregiver, Clergy, and Other with a typed name. Shown as "Advisor · CPA".
- **The occupation is saved on the link**, because the same person may be one client's CPA and another's trustee.
- **Two people may have more than one link** (a brother who is also the employer). The card lists him once, with both labels.

### 6.2 People and businesses

- **Employee of a business:** the business's card lists the person under Employees; the person's card lists the business under Employer.
- **Advisor to a business:** a person linked to the business as Advisor, with an occupation.
- **A firm that advises a person** (a CPA firm): the same table, with the role "Advised by". The person's card shows the firm under Advisors.
- Point of contact, registered agent, executor, administrator and trustee stay as business roles.
- **Business to business** needs a new table and is not in this plan (decision 12).

### 6.3 Where it lives

- **One list in `packages/contracts`** holds each type's label, category, opposite and whether it fits people, businesses or both. API and web both read it. The `lookup` rows stay, because the tables point at them, and a test holds the two lists together. An unknown type shows its `lookup` label, never "Related contact".
- **Migration C** adds the new `lookup` rows, the occupation list, and two columns on each link table: `occupation_lookup_id` and `occupation_other`. The new rows are documented in `docs/Schema_9.0/table_lookup.html`.
- **The API** takes a typed list (id, type, occupation) beside today's id lists, so outside tools that send ids keep working.

### 6.4 On screen

- **The card** groups Related Contacts under Family, Employer, Employees, Advisors and Other. Empty groups are not drawn. People and businesses share these groups, and Related Entities keeps only business roles.
- **The editor** has a type picker on each related contact, written from the open card's side: "Jane is this person's **Parent**". The other card changes with it. The form follows the Unsaved Changes Standard.
- **Entry Context and the hover card** show the exact type, for example "Advisor · CPA".
- **Therapist, Doctor and Caregiver** can reveal something about a client's health. Outside tools receive only "Advisor" for those three.
- **Print:** no change; no printed document lists related contacts.

### 6.5 Links already saved

Nothing is changed by guessing. Typed links keep their type and begin to show it. The 33 person links and 16 business links saved as Related contact appear under Other. Stage 9 lists them on one screen with a type picker, so a person can sort them in one sitting.

## 7. Building it

### 7.1 Migrations

Each is a file in `docs/Schema_9.0/migrations`, named for its repository patch. Each opens with its own `kr_schema_migration` row and comes with a read-only check to run after it (`AGENTS_06`). `pnpm deploy:check-tools` runs before each. **The requester runs them; no session does.**

| Migration | Contents | When to run |
|---|---|---|
| **A** (stage 1) | Adds `workstream_activity.origin_lead_id` and an index. | Before the stage 1 API |
| **B** (stage 4) | Sets every `proposed` account to `engaged` (169 now); adds the three proposal columns. | **After** the stage 4 API, or accounts made in between would be marked `proposed` again. Before stage 5 |
| **C** (stage 7) | Adds types, occupations and the occupation columns. | Before the stage 7 API |

All add columns or rows; none rebuilds a table.

### 7.2 Checks for each stage

`pnpm check` passes in every stage. Beyond that:

| Stage | Checks |
|---|---|
| 1 | Tests: a conversion marks every moved entry; one moved by hand is marked; a move to another client clears it; two leads stay apart; the lead's page still lists its entries. |
| 2 | Search the web app for lead screens still saying WorkStream. Look at both themes, a pop-out and a phone width. Contrast test on the new settings. |
| 3 | Show, Only and Hide with no lead, one, two, and an open lead; a client with more than 100 entries. |
| 4 | A new account is saved as `engaged`. After migration B, no account is `proposed`. |
| 5 | On a test contact: send a proposal, write an entry, draft an invoice. Nothing is sent or charged. Practice accounts refused; a failed save leaves no half-made account; a tool cannot set the status alone. |
| 6 | Accept; decline with nothing owed, with an unpaid invoice, with a part payment and with trust money; send again after a decline. |
| 7 | Every type has an opposite and a `lookup` row; the grandparent and executor links show their real labels; removing and adding back keeps the type. |
| 8 | Each type saved from both sides; a business and a person; two links between the same people; leaving with unsaved changes asks. |
| 9 | The list's count matches the database, and reaches zero as links are sorted. |

`pnpm dev` writes to the live database, so stage 5 and 6 clicking is done on a contact the requester chooses, and only after they agree.

### 7.3 Also updated with the stages

`apps/web/AGENTS.md`, `apps/web/DESIGN.md` (LeadStream colors), Schema 9.0 pages, `openapi.json` and `tool-calls.json`, the sandbox's sample leads and contacts, and the merge and release tools (`contact-maintenance/queries.ts`), which must know the new columns.

## 8. The requester's answers (Dec 24, 2026)

| No. | Question | Answer |
|---|---|---|
| 1 | Which goes first? | LeadStream, then Proposal Sent, then relationships. Build all of it. |
| 2 | LeadStream background? | Plum as the default. It must be in User Settings, so it can be changed. |
| 3 | LeadStream entries in a client's WorkStream? | Hidden until the filter is on, a simple on and off button, and in a different color. **Shown** by default for a lead and during Proposal Sent. |
| 4 | Entries written during Proposal Sent? | WorkStream entries. |
| 5 | Client number? | The next number, kept if declined. |
| 6 | Who may send a proposal? | Anyone who can convert a lead. |
| 7 | Trust money on a Proposal Sent account? | Yes. |
| 8 | A declined proposal's invoices? | The proposal's own invoice is voided automatically. Unpaid invoices for work are **never** voided automatically; a person must act on them. |
| 9 | When is a proposal quiet? | A follow-up task after 14 days. |
| 10 | A business? | Yes, from its card. |
| 11 | Occupations for outside tools? | Show them, Therapist, Doctor and Caregiver included. |
| 12 | Business to business? | Include it now. |

**Changed from the plan:** a lead's entries are not moved to the client. In the requester's words: "make a work stream entry that says lead number 114 ... converted to a client. And that'll be the very first entry ... And then they can click on that and see all the other stuff. That way we are not copying all that junk that was done through the marketing efforts over into the work stream."

**Version:** 2.0.0 for the repository, the API and the web app (the requester, Dec 24, 2026: "These are major changes").

## 9. What was built

### 9.1 LeadStream (replaces sections 4.1 and 4.4)

- **Lead numbers do not change.** L114 stays L114, before and after conversion.
- **Entries stay on the lead**, also after conversion. There is no `origin_lead_id` and no migration for it.
- **The client's first entry** says "Lead L114 converted to a client" and links to the lead. Only the lead's **open tasks** follow the client; finished ones stay with the lead.
- **LeadStream button** in a client's filter row: one press shows or hides the entries of that person's leads, with their count. Each has the plum background and a "LeadStream L114" label that opens the lead. It starts off for a client and on during Proposal Sent. It replaces the Show, Only and Hide choice.
- **Colors:** the three `--kr-theme-leadstream-*` settings, in User Settings under WorkStream Colors.

### 9.2 Proposal Sent (replaces the differing parts of section 5)

- **What says so** is `client.proposal_sent_at` together with `prospect_status = 'proposed'`, never the status alone. The 169 accounts wrongly marked `proposed` are therefore harmless, and **migration B was not needed**.
- **Send proposal** opens the account, writes its first WorkStream entry and makes the follow-up task. **It sends no email.** It is on a lead's page and on the card of a person or business who is not a client.
- **An active client** offered new work stays Client; only their new lead says Proposal Sent. They need a lead first.
- **Accept proposal** and **Decline proposal** take the place of Convert while a proposal is out.
- **A proposal's own invoice** means: made since the proposal was sent, unpaid, with no payment on it, and only flat fees with no recorded work under them. Declining voids those and their pay links, for anyone who may decline. The dialog lists them first; if the list has changed since, the decline is refused.
- **Everything else stays.** With anything else open on it, the account stays open until a person settles it. Otherwise it closes and reads Proposal Declined.
- **Practice accounts** are refused.
- **Routes:** `/v1/proposals`, closed to outside tools (`apps/api/src/features/proposals`).

### 9.3 Relationships (replaces the differing parts of section 6)

- **One Relationships box in the editor**, for people and businesses, replaces Related contacts and Related entities.
- **Business to business:** the new table `entity_relationship`. The types that fit a business are in `packages/contracts/src/relationships.ts`.
- **One contact may have several types** (a sister who is also the CPA).
- **Sort relationships**, under the list in Clients & Contacts, lists the links still saved only as Related contact, with a type picker on each.
- **Older id lists still work** for outside tools, and never reset a type already chosen.

### 9.4 Migration and outside tools

- **One migration, 183,** replaces A, B and C. It only adds columns, one table and `lookup` rows. It was applied before the API, as it must be: without it the Lead List and other contact reads fail with "no such column".
- **Five calls became number 2**, because a lead's entries no longer move or because Proposal Sent refuses some changes: `POST /v1/leads`, `PATCH /v1/leads/{leadId}`, `POST /v1/leads/{leadId}/conversion`, `POST /v1/contacts` and `PATCH /v1/clients/status`. `pnpm deploy:check-tools` found no tool in use that would stop.

### 9.5 Checked, and not checked

- Types and tests of every package. The pieces were looked at with sample people at `/test/leadstream` (development only).
- **Not checked:** the signed-in screens with real records.
- **Known gap, unchanged:** making an ordinary client inactive does not check for an open balance.
