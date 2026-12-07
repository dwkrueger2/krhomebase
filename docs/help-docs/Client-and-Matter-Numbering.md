# Client and Matter Numbering

<small>Version 1.2.0</small><br>
<small>Updated Dec 7, 2026 12:36am</small>

Copied on Nov 13, 2026 from the old repository (`docs/help-docs/Client-and-Matter-Numbering.md`, updated Sep 14, 2026), at the requester's direction: this is the numbering pattern KR Homebase follows. The rules are unchanged. Only the "Developer specification" describes the old app's plumbing: in this repository the API (`apps/api`) writes the database itself, in one batch with its audit rows, instead of sending `create_general_matter` and `generate_matter_number` controls to the crud Worker. Where this repository does each step:

- Client create with its `.0` General Matter and primary Client party: `POST /v1/contacts` (`apps/api/src/features/contact-edits/`).
- Account people (joint accounts, an estate's Executor, who receives bills): `GET` and `PUT /v1/clients/{clientId}/account`, `POST /v1/clients/joint` (`apps/api/src/features/client-accounts/`; Dec 7, 2026, repository patch 137). "Shared Client accounts" below was rewritten into four cases then.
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

Who the Client is decides the account. There are four cases. In each, the account keeps one Client Number and one billing relationship; the people connected to it are **account people** (Client Members), each with a role. Open them from the contact card: **People** beside the Client pill, or the pencil on a pill such as "Spouse 291".

### 1. A joint account (a married couple)

Both people are Clients of one account, for example Client `291`, "Brian Yeang and Jennifer Yeang".

- If one of them already has an account, open **People** on their card and press **Make joint account**. They become the **Primary** person; add the other as **Spouse** (or **Co-client**). The number, the matters and the billing stay.
- Exactly one person is **Primary**: the person named first, the main contact for the account.
- Tick **Receives bills** for everyone who should get invoices and statements. Send starts with only those people's primary emails; anyone else can still be added by hand.
- Tick **Signs** for everyone who signs the engagement letter.
- Each person's card then shows both numbers: their own (if they have one) and the joint account's, such as "Spouse 291".

### 2. Someone else pays: Bill to or Guarantor

When a person who is not the Client pays a bill, the Client stays the Client and the payer is named on the matter or the invoice with **Bill to** (Change, beside the Bill to row). The payer does not become a Client.

- **Heading** chooses what the bill calls them: **Bill to** (the default) or **Guarantor**.
- Use **Guarantor** only when the person is actually guaranteeing the obligation. Guarantor is not a word for a spouse, a co-client or a family member.

### 3. An estate or a trust is the Client

The estate or the trust is the Client, as a business-type contact ("Estate of Goldie Fay Yates, Deceased"). The person who acts for it is an account person in that capacity:

- An estate: **Executor** (named in a will) or **Administrator** (appointed by the court without one). A trust: **Trustee**.
- Mark that person **Primary**, **Receives bills** and **Signs**. The firm represents them in that capacity ("Clint Edward Yates, Independent Executor of the Estate of Goldie Fay Yates, Deceased").
- Beneficiaries and heirs are **not** Clients of the estate account and are not added as account people. Record them as related contacts if needed.
- Record the person who died: open their contact, enter the **Date of death** (Died row). Their card shows "Deceased" and they are never offered as a bill recipient.

### 4. One person

A person's own account, such as Client `120`. Nobody else is listed. Use **People** only if someone else should receive the bills (for example an **Agent** under a power of attorney, or a **Guardian**).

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
