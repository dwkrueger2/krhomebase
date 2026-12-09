# Outstanding Task List: Web Patch 693

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 1:39pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 693  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch692_12_09.md`
**Same change set:** API patch 127 and repository patch 150. Migration 150 goes first.
**Asked for:** see repository list 150.

## Completed by this patch

- **Hover card code** (`ContactLedger`, `contact-ledger-row-hover-card-content`): a business shows **ECID** with its code, a person **ICID**, each a `KRCodeLink` (`contactCode`, `contactCodeLabel`).
- **Related entities in a person's editor** (`ContactEditRelatedEntities`, `contact-edit-related-entities`, under Related contacts in `contact-related-records`): **Search business** (`IndividualSearch` with `kind="entity"`: by name, ECID or client number; shows the ECID), chips with Pop out and remove. Roles set elsewhere (Point of contact, Registered agent and the rest) are shown with their role and no remove. The draft holds `relatedEntityIds` (`editableRelatedEntityIds`); `draftsMatch` compares it; the PATCH sends it only when it changed; a new person sends it on create (`newContactDraft.ts`); a change refreshes the data store; a refused field is labeled "Related entities".
- **Employee** in the People dialog's Role list (from contracts `CLIENT_MEMBER_ROLES`; no web code change needed beyond the contracts).
- `apps/web/AGENTS.md` 4.51: Related entities and the hover card.

## Not done

- More phones on one contact (repository list 150).
- The contact editor's help tour does not name Related entities yet; ask the requester whether to add a step.

## Checks

- `pnpm check` (result in the answer of Dec 9, 2026). Browser check without saving: the hover card and the editor's Related entities.

## Immediate (the requester)

1. Migration 150 first, then `pnpm deploy:hotDelay3`.
