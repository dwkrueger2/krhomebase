# Client and Matter Numbering

<small>Version 1.3.1</small><br>
<small>Updated Dec 24, 2026 11:28am</small>

Copied on Nov 13, 2026 from the old repository (there named `docs/help-docs/Client-and-Matter-Numbering.md`, updated Sep 14, 2026), at the requester's direction: this is the numbering pattern KR Homebase follows. The rules are unchanged. Only the "Developer specification" describes the old app's plumbing: in this repository the API (`apps/api`) writes the database itself, in one batch with its audit rows, instead of sending `create_general_matter` and `generate_matter_number` controls to the crud Worker. Where this repository does each step:

- Client create with its `.0` General Matter and primary Client party: `POST /v1/contacts` (`apps/api/src/features/contact-edits/`).
- Account people (joint accounts, an estate's Executor, who receives bills): `GET` and `PUT /v1/clients/{clientId}/account`, `POST /v1/clients/joint` (`apps/api/src/features/client-accounts/`; Dec 7, 2026, repository patch 137). "Shared Client accounts" below was rewritten into four cases then, and on Dec 7, 2026 (repository patch 138) given the screen and button for every step.
- Matter create, change, delete check and delete: `/v1/clients/{clientId}/matters` and `/v1/matters/{matterId}` (`apps/api/src/features/matters/`), from the Contact Detail "Projects & Matters" tab.

## What the numbers mean

KR Homebase uses two related numbers:

- A **Client Number** identifies the Client account. It is a positive numeric value displayed with at least three digits. For example, Client 66 is shown as `066`, Client 120 is shown as `120`, and Client 1025 is shown as `1025`.
- A **Matter Number** identifies a specific body of work for that Client. It combines the Client Number with a Matter sequence: `[Client Number].[Matter Number]`.

The Client Number is the readable business number. It is not the database UUID. The UUID remains an internal technical identifier used by the application and database relationships.

## Matter number examples

| Client | Matter | Meaning |
| --- | --- | --- |
| `120` | `120.0` | Client General Matters |
| `120` | `120.1` | First specific Matter |
| `120` | `120.2` | Second specific Matter |
| `066` | `066.0` | General work for Client 066 |
| `1025` | `1025.1` | First specific Matter for Client 1025 |
| `11024` | `11024.1` | First specific Matter for Client 11024 |

There is no four-digit ceiling. The three-digit minimum is a display convention for smaller Client Numbers, not a maximum. Numbers such as `1025` and `11024` are valid.

## The Client General Matter (`.0`)

When a Client account is created, KR Homebase automatically creates one General Matter. Its number always ends in `.0` and its title is **Client General Matters**.

Use the General Matter for work that belongs to the Client but has not been assigned to a specific project, engagement, filing, dispute, or other Matter. This provides a safe home for general correspondence, administrative work, and other billable or non-billable activity that should remain associated with the Client.

The General Matter is not an unowned Matter and it is not a replacement for creating a specific Matter when the work has a distinct scope. Every Matter still belongs to the Client, including the General Matter.

## Specific Matters (`.1` and higher)

Specific Matters are numbered in sequence beginning with `.1`. The application assigns the next available sequence for that Client. Users should not invent or manually type a Matter Number.

For example, after Client `120` is created, the normal sequence is:

1. `120.0` — Client General Matters
2. `120.1` — first specific Matter
3. `120.2` — second specific Matter

Matter Numbers are unique across the database. A Matter cannot be created without a Client, and the Client’s number must match the prefix of the Matter Number.

## Shared Client accounts

Who the Client is decides the account. There are four cases, below. In each, the account keeps one Client Number and one billing relationship. The people connected to it are its **account people** (Client Members), each with a role, and they are managed in one window, **Account people**.

### Where the Account people window is

1. In the left menu, open **Contacts** and open the client's contact (or search for it in the top bar).
2. On the contact's **Detail** tab, the card at the top shows the contact's name and, under it, a row of small pills: the Client pill (such as "Client 291").
3. Press **People** at the end of that row. The **Account people** window opens.
4. A person who belongs to someone else's account has a pill such as "Executor 091" or "Spouse 291" in the same row; its pencil opens that account's **Account people** window.
5. The same **People** button is in the contact editor (the pencil on the card), at the end of the **Is Client** row, while Is Client is ticked.
6. For a new client account (Is Client just ticked, or Contacts → **Add contact** with Client chosen) the window says "saved with the contact": choose the people, press **Keep Changes**, and they are saved right after the contact and its account, by the editor's own Save or Create.

A person without an account of their own shows as the Client of an account only where their role is **Primary**, **Spouse** or **Co-client** (an active account first, then Primary, Spouse, Co-client, then the lowest number). Any other role (Executor, Trustee, Agent and the others) shows only as a pill, so Clint Yates, Executor of the estate's `091`, is not shown as Client `091`.

The window has one row for each person on the account, with these columns:

- **Role**: a list (Primary, Spouse, Executor and the others under "Roles" below).
- **Primary**: a round button, on joint accounts only. Choose exactly one person.
- **Receives bills**: a tick box. Ticked people's primary emails are filled in when an invoice or a statement is sent (Billing, the Send button). Anyone else can still be typed in by hand there.
- **Signs**: a tick box for each person who signs the engagement letter.
- The **x** at the end of a row takes the person off the account (the record that they were on it is kept).

Under the rows, **Add person** searches the contacts by name, email or number; choose one to add a row. **Make joint account** (a person's own account only) turns it into a joint account. Nothing is saved until you press the orange **Save Changes** at the bottom; **Close** with unsaved changes asks "Leave without saving?".

### 1. A joint account (a married couple)

Both people are Clients of one account, for example Client `291`, "Brian Yeang and Jennifer Yeang".

1. Open the **Account people** window of the person who already has the account (Contacts, their contact, **People**).
2. Press **Make joint account**. That person becomes the **Primary** row, and the **Account name** box at the top suggests a name such as "Brian Yeang and Jennifer Yeang".
3. In **Add person**, find the other person and choose them. In their row set **Role** to **Spouse** (or **Co-client**).
4. Tick **Receives bills** and **Signs** in each row that needs them, then press **Save Changes**.

The number, the matters and the billing stay as they were. Each person's card then shows both numbers: their own, if they have one, and the joint account's, such as "Spouse 291". In the Contacts list the Client Num column shows both too ("120 / 291").

### 2. Someone else pays: Bill to or Guarantor

When a person who is not the Client pays a bill, the Client stays the Client, and the payer is named with **Bill to**. The payer does not become a Client and is not added in **Account people**.

- **For every bill of one matter:** the contact's **Projects & Matters** tab, choose the matter, **Edit**, then **Change** on the **Bill to** row.
- **For one invoice:** **Billing**, the client, the **Invoices** tab, open the invoice, then **Change** on its **Bill to** row.
- In the **Bill to** window, **Heading** chooses what the bill calls the payer: **Bill to** (the default) or **Guarantor**. Use **Guarantor** only when the person is actually guaranteeing the obligation. Guarantor is not a word for a spouse, a co-client or a family member.

### 3. An estate or a trust is the Client

The estate or the trust is the Client, as a business-type contact, for example Client `091`, "Estate of Goldie Fay Yates, Deceased". The person who acts for it is an account person in that capacity, so two contacts show the same number: the estate (its Client Num is `091`) and the Executor (their card shows the pill "Executor 091"). That is intended; only the estate's own contact is client `091`.

1. Make the estate a contact of its own (Create new, Client or contact, a business) and a Client.
2. On the estate's contact press **People**, and in **Add person** choose the person who acts for it.
3. Set their **Role**: **Executor** (named in a will), **Administrator** (appointed by the court without a will) or, for a trust, **Trustee**.
4. Tick **Receives bills** and **Signs** in their row, then **Save Changes**. The firm represents them in that capacity ("Clint Edward Yates, Independent Executor of the Estate of Goldie Fay Yates, Deceased").
5. Record the person who died on their own contact: the pencil (**Edit contact**) beside their name, then the **Died** row, then **Save Changes**. Their card shows "Deceased" and they are never offered as a bill recipient.

Beneficiaries and heirs are **not** Clients of the estate account and are not added in **Account people**. Record them as related contacts of the person who died if needed. A person who has died keeps their own account (Goldie Yates's `098`, her own planning), separate from the estate's.

### 4. One person

A person's own account, such as Client `120`. Nobody else is listed in **Account people**. Open it (Contacts, the contact, **People**) only when someone else should receive the bills, for example an **Agent** under a power of attorney or a **Guardian**: add them, choose the role, tick **Receives bills**, and **Save Changes**.

### Roles

Primary, Spouse, Co-client, Executor, Administrator, Trustee, Guardian, Agent, Authorized contact, Billing contact, Member and Other. A Member does not automatically become a Matter owner merely because they are connected to the Client account.

## Billing and invoicing

Billing is organized by Matter. Time, expenses, ledger entries, and invoices should identify the Matter that received the work.

Examples:

- Work that is general Client work is recorded against `120.0`.
- Work for the first specific engagement is recorded against `120.1`.
- Work for another engagement is recorded against `120.2`.

Invoices are issued for a Matter and billed to that Matter’s owning Client. If a Client has several Matters, each Matter can be invoiced separately, or the firm’s later billing workflow can assemble a Client-level view from the Matter invoices. The owning Client is still the source of the Client Number and the billing relationship.

## Creating and finding records

1. Create or locate the Client account first.
2. Confirm the Client Number shown on the Client account.
3. Create the Matter under that Client.
4. Let KR Homebase assign the Matter Number.
5. Record work and billing against the assigned Matter Number.

When importing Matters, keep a source system’s old Matter Number as source evidence when useful for duplicate review, but do not send it as the new KR Homebase Matter Number. The import must identify an existing `clientId`; an individual or entity party by itself is not sufficient to own a Matter.

## Developer specification

### Canonical invariants

1. `client.client_number` is a positive decimal string. Its canonical representation is the decimal value padded to a minimum width of three characters. Leading zeroes beyond the minimum are normalized, so `00066` becomes `066`.
2. There is no maximum Client Number length. `066`, `120`, `1025`, and `11024` are valid examples.
3. Every newly created Client must create exactly one General Matter with sequence `0` and a primary `matter_party` row pointing to that Client.
4. Every newly created Matter must have a Client owner.
5. A generated specific Matter Number has the form `^([0-9]+)\.([1-9][0-9]*)$` and its numeric prefix must equal the owning Client’s canonical Client Number.
6. The reserved General Matter form is `[Client Number].0`.
7. The `matter_party` table remains the canonical Client-to-Matter relationship. The `client_id` create control is not persisted as a column on `matter`.
8. A primary Client party is created for each new Matter. Supplemental individual, entity, or other parties may be added through `matter_party`.
9. A billing invoice’s `billed_to_client_id` must match the Matter’s primary Client party.
10. A group Client has no direct `individual_id` or `entity_id`; its members are represented by `client_member`, with exactly one active primary member enforced by the API creation path.

### API behavior

- Client create accepts an optional numeric `clientNumber`. If omitted, the API selects the next available positive numeric value and normalizes it to the minimum width of three.
- Client create sends the Worker control `create_general_matter: true`. The Worker atomically creates the Client, `.0` Matter, and primary Client party.
- Group Client create accepts `members[]`. It requires exactly one primary member and each member must identify exactly one individual or entity.
- Matter create accepts `clientId`/`client_id` either at the top level or as a Client party. The endpoint generates the Matter Number and does not honor a caller-supplied number as the new canonical number.
- Matter create sends `client_id` and `generate_matter_number: true` as transient Worker controls. The Worker reads the Client Number, allocates the next available positive sequence, and creates the Matter plus primary Client party atomically.
- Matter import validation requires at least one existing `clientId`. Individual/entity contacts can be supplemental parties, but cannot replace the Client owner.

### Worker and database specification

The generic CRUD Worker remains the persistence boundary. It validates the transient controls, strips them before ordinary table inserts, and uses D1 batch execution for Client-with-General-Matter and Matter-with-primary-party creation.

The database already contains the required `client`, `matter`, `matter_party`, and `client_member` structures. The migration accompanying this change adds an ownership lookup index for the billing and Matter validation paths. Existing legacy Matter rows are not renumbered automatically; they should be reviewed and migrated through a separately approved data migration if they need to conform to the new pattern.

### Compatibility and migration notes

- Existing Client Numbers with nonnumeric legacy values are not silently rewritten by this change. They must be reviewed before they can own newly generated Matters.
- Existing Matter Numbers are preserved for read and duplicate-review purposes. New Matter creation follows the composite pattern.
- Existing Clients created before this change may not have a General Matter. A backfill should create missing `.0` Matters only after duplicate and ownership review.
- Matter Number is an assigned identifier and should be read-only in editing interfaces.
