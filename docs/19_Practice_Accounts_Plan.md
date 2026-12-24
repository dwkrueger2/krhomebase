# Practice Accounts ("Santa Claus"): Plan

<small>Version 1.5</small><br>
<small>Updated Dec 14, 2026 9:12am</small>

**Status:** stages 1 to 6 built (repository patch 155, API patch 132, web patch 698, migration 155), except Reset practice account and the parts listed in section 8 as not done. Section 1.1 adds the requester's words of Dec 9, 2026; section 7.1 holds the answers; section 8 says what was built.

## 1. What the requester asked (Dec 7, 2026)

> "We really need to have a Santa Claus, a practice account for users, myself included. ... it'd be nice if there's a way ... to create a practice user like this so that it would be flagged to be omitted from reports, so we can have it send emails out, but like on the billing, instead of actually going and changing the email on this user, when a person's going to send the billing out, maybe there could be a notice ... you are working on a practice account. Do you want it to send it out to the default email, or ... be copied on that."

In short: a client account that staff (and the requester) can use to try every screen, send real emails and walk through billing and payment, without it counting as firm business and without any chance of an email or a charge reaching a real client.

### 1.1 What the requester added (Dec 9, 2026)

> "I would like the test account to be for Santa Claus. And I have the client 304 for Santa Claus already picked, already made. With the idea that people would know that it's fictional. ... have the ability to create a practice client that can live in the database, can do all the things, post to workstream and do all these things, but we always know that it's a practice client and it's automatically excluded from like financial reports. We can go through the billing modules, but it only allows presentation to the sandbox. ... when we send an invoice out ... there's a little pop-up, and instead of sending it to the Santa Claus email ... the user can request a copy to be sent to their email instead, things like that. But it has to be pretty prominent, and I want to just make sure that users really can't screw up things by using the Santa Claus account."

What this adds to section 1, and where the plan now answers it:

| The requester's point | What it means for the plan |
|---|---|
| **Client 304 is the practice account.** Santa Claus is already made (spelled "Santa Clause" in the database; active, proposed prospect status, no email). | Stage 1 marks client 304; no new client is needed for the first use. A fictional name is part of the safety: nobody mistakes Santa for a real person. |
| **"Can do all the things", WorkStream included.** | Nothing is blocked for a practice account: WorkStream entries, tasks, notes, time entries, invoices, plans, documents and emails all work as for a real client (section 6). Only where it can leave the firm (emails, money) or count as firm business (reports) is it different. |
| **"Automatically excluded from financial reports."** | The filter is in SQL on a column (4.1), on by default on every cross-client financial read (4.6), so a new report leaves practice accounts out without anyone remembering to. |
| **"Only allows presentation to the sandbox."** | Pay links, QR codes, card payments and refunds are always Stripe sandbox for a practice account, on `pnpm dev` and on krhomebase.com; the API refuses live (4.5). |
| **A pop-up when an invoice is sent, with a copy to the user's own email.** | The Email dialog of a practice account opens with the notice and the recipient choice; "Send to me" (the signed-in person's own sign-in email) is the default (4.3). |
| **"It has to be pretty prominent."** | The notice is a full-width band in Signal Orange at the top of the dialog, not small print, and the send button names the recipient ("Send practice invoice to me"). The Practice pill and the Billing band (4.2) make the account obvious on every screen that shows it. |
| **"Users really can't screw up things."** | Every guard is in the API, not only the screen (section 4.8): recipients limited to staff addresses, sandbox only, the mark cannot be cleared from an account with history, and a tool cannot change the mark. A person who skips or misreads the notice still cannot reach a client or a live card. |

## 2. What exists today

- **Client 304, "Santa Clause"** (spelled with an e; `cli_ad7b9638-5983-46e9-ba33-2bbdcb903b13`, person `ind_90aa7768-...`). An ordinary active individual client with **no email**. It is a contact and client, not a KR Homebase user (sign-in) account.
- **Nothing marks an account as practice.** The `client` table (Schema 9.0) has no such column; no screen, report or rule tells Santa apart from a real client.
- **Stripe environment is chosen by the server, not the client.** `payLinkEnvironment` (`apps/api/src/features/pay-links/rules.ts`) and `billingStripeEnvironment` (`card-payments/rules.ts`) give **sandbox under `pnpm dev`** and **live on krhomebase.com**. A practice account on the deployed app would therefore get live pay links: a trainee could pay real money.
- **Sandbox links are refused next to a live one** (`PAY_LINK_LIVE_LINK_OPEN`, Nov 16, 2026): when a client holds an open live email link, an email sent from `pnpm dev` goes out with no pay link and no QR code. The requester met this on Dec 7, 2026: invoice #19 to client 306 arrived with "Pay online: our office (call to pay by card)" and no QR, because 306 holds the live link ECZ6NQN sent from krhomebase.com on Dec 5. A practice account that is always sandbox never has a live link, so this cannot happen there.
- **Receipts already say when money was not real:** a `stripe_sandbox` payment's receipt carries "TEST RECEIPT — Stripe sandbox payment. No money was charged." (`packages/documents/src/receiptEmail.ts`). The same idea can mark practice documents.
- **Invoice numbers are firm-wide:** a new invoice takes the highest all-digit number plus one (`billing/rules.ts`). Practice invoices made today use real numbers (#19 to #21 on Dec 7 were test invoices) and leave gaps once voided.
- **Reports:** there are no client money reports yet (A/R, revenue, aging); Reports today is payroll. "Omitted from reports" is therefore mostly a rule for every report and list built from now on, plus the few cross-client lists that exist.

## 3. The proposal in one paragraph

Add one mark, **Practice account**, to a client account (a super admin sets it). Everything that account does is real inside KR Homebase (invoices, plans, WorkStream, emails, pay links), but: its money always runs in the **Stripe sandbox**, even on krhomebase.com; its emails go **only to staff addresses**, and the Email dialog says so and lets the sender choose "send to me", "send to the practice address" and "copy me"; its documents carry a **"Practice account — not a real bill"** line; and every report, total and firm-wide list **leaves it out** (or shows it only behind a switch). Each staff member can have their own practice client, so practice never collides.

## 4. The rules

### 4.1 The mark

- New column `client.is_practice INTEGER NOT NULL DEFAULT 0` (`CHECK (is_practice IN (0,1))`), migration in `docs/Schema_9.0/migrations` (AGENTS_06; the file opens with its own `kr_schema_migration` row). A column, not a `lookup` list, so every query can filter in SQL and a new report cannot forget it by accident.
- Optional `client.practice_owner_user_id` (the staff member it belongs to; their sign-in email is the default "send to me"). Leave it out if the requester prefers one shared Santa (decision 2).
- Set and cleared only by a super admin: `PATCH /v1/clients/{clientId}/practice` (or a field on the existing client status route). Clearing it on an account with history is refused (an account that practised stays practice; make a new client for real work).
- The contact read gives `isPractice` with `clientId`, so every screen can show it.

### 4.2 How it looks

- A **Practice** pill (red-orange outline, the same size as the Deceased pill) beside the client number everywhere a client appears: contact card, Billing header, Open Billing list, search results, WorkStream owner chip, task owner.
- The Billing screen of a practice account has a thin band under the tabs: "Practice account. Emails go only to staff; payments use the Stripe sandbox (card 4242 4242 4242 4242)."
- `KRCodeLink` for its client number shows the pill too.

### 4.3 Email: the notice the requester asked for

When any email is sent for a practice account (invoice, statement, receipt, refund notice, WorkStream email):

1. The dialog opens with a notice: **"You are working on a practice account. Nothing here is sent to a client."** It is prominent (the requester, Dec 9, 2026): a full-width Signal Orange band at the top of the dialog, and the send button names who receives it ("Send practice invoice to me").
2. A choice replaces the usual To suggestions:
   - **Send to me** (the signed-in person's email; the default),
   - **Send to the practice address** (the practice contact's own email, if it has one; for Santa, an address the firm controls, decision 3),
   - **Copy me** (tick box, on when the practice address is chosen).
3. **The API enforces it, not only the dialog:** for a practice account, every To and Cc address must be a staff user's sign-in email or the practice contact's own email. Anything else is refused with 422 `PRACTICE_RECIPIENT_NOT_ALLOWED` before anything is built, stored or sent. A typed real client address can never get through.
4. The subject gets a prefix: `[PRACTICE] Invoice #P12 from Krueger & Richard [KR 304.0]`.

### 4.4 Documents

- Invoice, statement, receipt and refund PDFs and emails of a practice account carry one line at the top, in the style of the sandbox receipt notice: **"Practice account — not a real bill. No money is owed."** Everything else is drawn exactly as a client would see it (that is the point of practising).
- Invoice numbers: **`P` + number** (`P1`, `P2`, ...), a sequence of their own, so real invoice numbers have no gaps (decision 4). The existing "highest all-digit number" rule already skips them.

### 4.5 Money

- A practice account's pay links, card payments and refunds always use the **sandbox**, on `pnpm dev` and on krhomebase.com (`payLinkEnvironment` and `billingStripeEnvironment` take the client: practice → sandbox, else today's rule). Requires the sandbox Stripe keys saved in Settings on the deployed app (they are, for the sandbox tests; to be checked).
- Live is refused for a practice account (`PRACTICE_LIVE_NOT_ALLOWED`), also for a super admin's environment choice on localhost.
- Check, cash and wire payments may still be posted by hand (practice for the bookkeeping screens); they count nowhere (4.6).
- Trust: allowed, sandbox only, never in trust totals.

### 4.6 Left out of reports and firm-wide figures

Every cross-client read takes `WHERE client.is_practice = 0` unless a person turns on **Show practice accounts**:

- Firm figures on the Dashboard (when they exist), A/R, aging, revenue, collections, statements runs, and every report built later (a test checks each report query names the filter).
- The Billing client search and Open Billing list show practice accounts only to their owner and super admins, with the pill (decision 5).
- The WorkStream firm feed and the Tasks list hide practice entries by default (a filter shows them).
- The AI billing note's past entries and duplicate check never read a practice account.
- Leads: none (a practice account is a client).
- The change feed, audit log and IT Overview are unchanged: practice writes are still real writes and are audited.

### 4.7 Making a practice account

- **Create new → Practice account** (super admin, and later any staff member for their own one, decision 6): makes the person, the client account with its `.0` matter, marks it, sets the owner, and gives it a sample flat fee and a billing plan so there is something to bill on day one (optional).
- Names: Santa Claus for the requester; others pick their own (Rudolph, Frosty ...). Client numbers from a reserved block, for example 900 to 999, so they never take a real client's next number (decision 7).
- **Reset practice account** (owner or super admin): voids every invoice and payment of the account and removes its time entries and plans, so the next person starts clean. Allowed only on a practice account.

### 4.8 Guards a user cannot get around (the requester, Dec 9, 2026)

"Users really can't screw up things by using the Santa Claus account." Each guard is enforced by the API, so a stale screen, an outside tool or a mistaken click cannot pass it:

1. **Recipients:** every To and Cc of a practice account's email is a staff user's sign-in email (or the practice contact's own address, decision 3), else 422 `PRACTICE_RECIPIENT_NOT_ALLOWED` (4.3).
2. **Money:** sandbox only; live refused with `PRACTICE_LIVE_NOT_ALLOWED` (4.5).
3. **The mark stays:** only a super admin sets or clears it, and clearing it on an account that already has invoices, payments or time entries is refused (`PRACTICE_HAS_HISTORY`), so a practice invoice can never become a real one.
4. **Outside tools** cannot set or clear the mark; what they may read or write of a practice account follows the usual tool checks (decision 9).
5. **Reports:** the practice filter is on by default and in SQL (4.6).

## 5. Stages

| Stage | What it does | Tracks |
|---|---|---|
| 1 | The mark: migration (`is_practice`, `practice_owner_user_id`), the super admin route, `isPractice` on the contact and billing reads, the Practice pill and the Billing band. Mark client 304. | repo, API, web |
| 2 | Money: sandbox always for a practice account (pay links, card payments, refunds), live refused. | API, web |
| 3 | Email: the recipient rule in the API (`PRACTICE_RECIPIENT_NOT_ALLOWED`), the dialog notice and choices, the `[PRACTICE]` subject, the document line. | API, web, documents |
| 4 | Reports and lists: the filter on every cross-client read, Show practice accounts, the feed and task filters, the AI note exclusion, a test that fails when a report forgets it. | API, web |
| 5 | Making and resetting: Create new → Practice account, the reserved number block, P-numbered invoices, Reset practice account. | API, web |
| 6 | Training: a help document "Your practice account" and a help tour; ties into `docs/18_Training_Certification_Plan.md` (a module's exercise can be done on the trainee's practice account). | repo, web |

Stages 1 to 3 together are the smallest useful set: the requester can test billing end to end on Santa from krhomebase.com with sandbox QR codes and emails only to staff.

## 6. What it does not do

- It does not block any screen or action: WorkStream entries, tasks, notes, documents, time entries, invoices and plans work on a practice account as on a real one (the requester, Dec 9, 2026: "can do all the things, post to workstream").
- It does not hide the account from the database, the audit log or a super admin.
- It does not fake an email: emails are really sent, only to staff.
- It does not change client 306 (the requester's real account), which keeps live links.

## 7. Decisions for the requester

1. **Column or settings list** for the mark? Proposed: a column (4.1).
2. **One shared Santa, or one practice account per staff member?** Proposed: one each, with an owner.
3. **Santa's email:** none (only "Send to me"), or a firm address such as `santa@krueger-richard.com` (an alias or group that reaches the requester)?
4. **Practice invoice numbers:** `P1, P2...` (no gaps in real numbers), or keep firm numbers and accept gaps?
5. **Who sees practice accounts** in Billing search and lists: owner and super admins only, or everyone with a pill?
6. **Who may create one:** super admin only, or each staff member for themselves?
7. **Reserved client numbers** 900 to 999 for practice accounts, or the next free number?
8. **The document line** "Practice account — not a real bill": on, or leave documents exactly as clients see them?
9. **Outside tools and a practice account** (added Dec 9, 2026): treat it as any other client (recommended; a tool developer can practise on Santa too), or hide practice accounts from tools?

### 7.1 The requester's answers (Dec 9, 2026)

| # | Decision | Answer |
|---|---|---|
| 1 | The mark | A column on `client` (`is_practice`), with `practice_owner_user_id`. |
| 2 | How many | **One practice account for each user**, named for the reindeer. The migration makes one for every current user; Add user suggests one for a new user. Each user's practice account is shown on their Employee card. Names: reindeer first name, the user's own first name as the middle name, last name Clause ("Dasher Davis Clause"). Marcus (MER1) gets Santa Clause (client 304, kept; **changed Dec 14, 2026**: 304 is for everyone and Marcus has Cupid Marcus Clause, 908, section 8), Brynn (BJR1) Missus Clause, the requester (DWK1) Rudolph Clause; DWK2 and DWK3 get one too, so the requester can see how a lower-level account behaves. The others: Davis (DLM1) Dasher, Inger (IAR1) Prancer, Autumn (006) Comet, DWK2 Dancer, DWK3 Vixen. |
| 3 | Practice email | None: practice emails go only to staff sign-in emails, "Send to me" by default. |
| 4 | Invoice numbers | `P1`, `P2`, ... a sequence of their own. |
| 5 | Who sees | Everyone, with the pill (others' practice accounts are needed for training). In the WorkStream firm feed, practice entries show only when turned on in **More Filters**; a practice client's own WorkStream tells the user so, and the help tour says it too. **Changed Dec 13, 2026 (the requester):** on a practice client's own WorkStream tab the filter starts turned on, so its entries show. |
| 6 | Who marks | Super admin only. |
| 7 | Client numbers | Reserved **901 to 999** for new practice accounts (Santa keeps 304); the next real client number ignores practice accounts. |
| 8 | Document line | On. |
| 9 | Outside tools | Like any client; tools never set or clear the mark, and the email and sandbox rules apply to them too. |
| — | Colour | **Candy-cane stripes of holiday green and candy-cane red**, bright, on the Billing tabs, the user screens and WorkStream entries of a practice account. |

Stages 4 to 6 are approved by these answers (the More Filters switch and the WorkStream notice are stage 4, Add user's suggestion and the reserved numbers stage 5, the tour stage 6). **Reset practice account** (4.7) was not asked for and waits.

## 8. What was built (Dec 9, 2026)

Repository patch 155, API patch 132, web patch 698, migration 155 (`docs/Schema_9.0/migrations/Migration_Patch155_12_09_practice_accounts.sql`). The help document is `docs/help-docs/03_Practice-Accounts.md`.

- **The mark (stage 1):** `client.is_practice` and `client.practice_owner_user_id` (one practice account per user). The migration marks Santa Clause (304, Marcus) and makes 901 to 907 for the other current users. `PUT /v1/clients/{clientId}/practice` (super admin) sets or clears the mark; either is refused while the account has invoices, payments, register rows or time entries (409 `PRACTICE_HAS_HISTORY`). Contacts carry `clientIsPractice`, the billing record `isPractice`. The striped Practice pill (`components/ui/PracticeMark.client.tsx`, theme tokens `--kr-theme-practice-green`, `-red`, `-text`) shows beside the client number on the contact card, in the Billing header (every tab) and on WorkStream entries; Billing shows the striped band above its tabs.
- **Money (stage 2):** card payments, pay links, printed and emailed QR codes and receipts use the Stripe sandbox for a practice account on every server; live is refused (`PRACTICE_LIVE_NOT_ALLOWED`).
- **Email (stage 3):** every send (WorkStream email, invoice, statement, receipt, refund notice, re-send) of a practice account goes only to staff sign-in emails (422 `PRACTICE_RECIPIENT_NOT_ALLOWED`, checked before anything is stored or a pay link issued). The dialogs show the striped notice, offer only staff, start with the signed-in person (`isViewer`) and name the recipient on the button ("Send to me"). The subject starts `[PRACTICE]`; the email, its text and the PDF start with the document line (`@krhomebase/documents/practice`).
- **Lists and figures (stage 4):** the firm feed leaves practice entries out unless More filters, **Practice accounts**, is on (`practice=true`); a practice client's WorkStream tab hid its entries until then and said so in its band; since web patch 706 (the requester, Dec 13, 2026) the filter starts turned on there, so its entries show. The firm-wide WIP view and the next real client number leave practice accounts out.
- **Making one (stage 5):** `POST /v1/users/{userId}/practice-account` (super admin) makes the person, the client account (next free number 901 to 999, 409 `PRACTICE_NUMBERS_FULL`), its `.0` matter and the owner, named "Reindeer First Clause". The user card (Edit Employee, Edit User) shows the account or **Make practice account**; Add user offers it after a user is made. Invoices are numbered P1, P2, ... (`VALIDATION_INVOICE_NUMBER_PRACTICE` for a typed firm number).
- **Training (stage 6):** the help document, and a **Practice accounts** step in the Workstream feed tour (its version unchanged, so people who saw the tour are not shown it again).

**Where each person finds theirs (API patch 133, web patch 699; the requester, Dec 10, 2026: "Where does the employee see their related practice client that's been assigned to them?"):** the contact list carries `clientPracticeOwnerUserId`, and the contact card's left column ends, at its bottom, with `ContactPracticeAccount`: on a staff member's contact their practice account (pill, number link, name) or "None yet"; on a practice account's contact "Practice account of" its owner. So each person sees theirs on User Settings → Employee File. The Billing band names the owner ("Belongs to DWK1 - ...").

**Santa Clause is for everyone, and AI keys find every practice account (repository patch 166, API patch 140, web patch 708, migration 166; the requester, Dec 14, 2026):** "change it so that everyone's practice accounts is visible to each other. But 304 was supposed to be available for everyone to see. I didn't mean for that to be Marcus's MER1's account. Lets make a new practice account for Marcus."

- Client 304 stays a practice account with no owner. The contact card says "Practice account for everyone", and the Billing band "For everyone to use."
- Marcus (MER1) has client 908, Cupid Marcus Clause, with matter 908.0.
- A staff member's AI key finds every practice account and saves entries to it (before, only its own person's). A practice account is marked `practice: true` and listed after the real clients, unless its number was asked for.

**Not done:** Reset practice account (4.7, not asked for); a practice switch in the Tasks list; a test that fails when a new cross-client report forgets the practice filter (stage 4); the Schema 9.0 pages are regenerated after the migration is applied.
