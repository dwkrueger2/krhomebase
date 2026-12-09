# Outstanding Task List: Repository Patch 150

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 1:39pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 150  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch149_12_09.md`
**Same change set:** API patch 127 and web patch 693. Migration 150 goes first.
**Asked for (the requester, Dec 9, 2026):** a solid way to relate a business to a person ("Goal is to provide a link to related entity. Not reinvent the relationship."), an Employee entry in an account's People list ("the data-kr-element="client-account-member-row" should have an Employee Entry"), and a business's ECID in the contact list's hover card in place of "ICID: —".

## Completed by this patch

- **Migration 150** (`docs/Schema_9.0/migrations/Migration_Patch150_12_09_member_role_employee.sql`): `client_member` rebuilt so `member_role` also allows `employee`; every row kept (179 on Dec 9, 2026 1:40pm); its own `kr_schema_migration` row first; check and verify queries in its header. The test database applies it with `fullSchema` until Schema 9.0 is regenerated.
- `docs/Schema_9.0/table_client_member.html`: a note that migration 150 widened the CHECK.
- Contracts: `CLIENT_MEMBER_ROLES` adds `employee` (label Employee); `ContactCreateBody` and `ContactUpdateBody` take `relatedEntityIds` (a person's businesses linked as Related contact).

## Not done

- Schema 9.0 pages are not regenerated yet (after migration 150 is applied).
- **More than two phones and a fax** on one contact: the API holds three fixed phone slots (`phone`, `phoneSecondary`, `fax`); the limit is by design since web patch 662. More phones need a list in the API like `otherAddresses`. Not built; offered as a follow-up.
- **The Hampton records:** the business was imported as a person (B2NHM4A) beside its real business record (D4DAQ1D). The link from Von Hampton to D4DAQ1D, and retiring B2NHM4A, are data steps for the requester (see the answer of Dec 9, 2026). No client data is written here.

## Checks

- `pnpm check`: see web list 693.

## Immediate (the requester)

1. Apply migration 150 (its header), then `pnpm deploy:hotDelay3`.
2. Regenerate the Schema 9.0 pages.
