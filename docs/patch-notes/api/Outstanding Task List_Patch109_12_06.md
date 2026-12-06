# Outstanding Task List: API Patch 109

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 1:51pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 109  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch108_12_06.md`
**Same change set:** web patch 663, repository patch 125.

## Completed by this patch

- **Read with AI reads the fax and what each phone is.** The requester, Dec 6, 2026: "doesn't seem to pick up Fax numbers. Often people will have number and list 'c' or "cell" or "o" or "ofc" or "office" ; or "f", "fax", "fx"".
  - The contract `ContactReadingFields` gains three optional fields:
    - `fax`;
    - `phoneKind` and `phoneSecondaryKind`: office, cell, home or other (`CONTACT_READING_PHONE_KINDS`).
  - The built-in instructions (`rules.ts`):
    - say which labels mean which kind;
    - put an office number first and a cell second;
    - ask for the fax in its own field. A fax is still never a phone.
  - The check (`grounding.ts`):
    - a fax must be in the text, as a phone must;
    - a fax also given as a phone stays a phone;
    - a kind is kept only with its number and only when it is one KR Homebase knows;
    - when the second phone moves up to first place, its kind moves with it.
- `openapi.json` rewritten. `tool-calls.json` is unchanged: the reading routes are closed to tools.
- Test (`contactReading.test.ts`) covers:
  - the fax and the kinds;
  - an unknown kind dropped;
  - a fax not in the text dropped;
  - a fax given as a phone;
  - the second phone moving up with its kind.
- Guide: `apps/api/AGENTS.md` 2.4 (Read with AI).

## Immediate (the requester)

1. Deploy with web patch 663: `pnpm deploy:hotDelay3`. No migration.
   - The new fields are optional, so an older web app ignores them.
   - The GPT Worker is unchanged.
2. Commit.

## Open

- **The kind of each phone is still not saved** (carried from patch 108). The editor shows it, and the reading now gives it, but the contact holds an Office number, a Cell number and a Fax. A fourth number goes under Notes in the test design.
- `docs/17_Contact_Creation_Review.md`, stage C2: make `POST /v1/contacts` take what `PATCH` takes, with a lead in the same batch. This waits for the requester's approval.
- Carried from patch 108: see that list.
