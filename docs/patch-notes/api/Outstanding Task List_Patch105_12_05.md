# Outstanding Task List: API Patch 105

<small>Version 1.0</small><br>
<small>Updated Dec 5, 2026 12:35am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 105  **Patch date:** 12-05
**Previous list:** `Outstanding Task List_Patch104_12_04.md`
**Same change set:** web patch 657.

## Completed by this patch

- **Read with AI names the other people in the text** (the requester, Dec 4, 2026: "Often we have 2 clients or contact information in the pasted info"; limit it to five contacts in all).
  - The answer of `POST /v1/contacts/read-text` (and the super admin's test) may hold `others`: up to four more people or businesses, each with its relation words ("wife").
  - Each one is checked against the text as the main contact is (`grounding.ts`). A nameless one is left out, and so is a repeat.
  - The contract is `ContactReadingOther` in `packages/contracts/src/contactReading.ts`, an optional field, so an older web app ignores it. The instructions in `rules.ts` ask for the others.
- `openapi.json` was rewritten. The route is closed to outside tools, so the tool calls did not change.
- New test: "reads up to four other contacts, each checked against the text, without repeats or nameless ones".

## Immediate (the requester)

1. Deploy with web patch 657 (`pnpm deploy:hotDelay3`). No migration is needed for this patch. Migration 118 is still needed for API patches 103 and 104.
2. Commit.

## Open

- Carried from API patch 104: none.
