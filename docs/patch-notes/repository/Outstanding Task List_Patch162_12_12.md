# Outstanding Task List: Repository Patch 162

<small>Version 1.0</small><br>
<small>Updated Dec 12, 2026 11:26am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 162  **Patch date:** 12-12
**Previous list:** `Outstanding Task List_Patch161_12_11.md`
**Same change set:** API patch 138 and web patch 704.
**Asked for:** the requester, Dec 12, 2026: "go ahead and build the Update skill button and Skill column", after a discussion of showing a key twice, downloading the skill again and tracking use.

## Completed by this patch

- **Migration 162** (`docs/Schema_9.0/migrations/Migration_Patch162_12_12_ai_key_skill_use.sql`): `ai_connector_key.skill_downloaded`, `last_app`, `last_skill_version` and `replaced_by_key_id`, NULL on existing rows, and one index. `pnpm deploy:check-tools`: safe, no tool would stop.
- `docs/24` section 4.8 (the decisions and the design) and stage 6a; `docs/25` section 9, item 6 built, skill 1.1.1.
- `docs/04`, root `AGENTS.md` and `apps/ai-connector/AGENTS.md`: the AI connector is live (they still said not deployed).

## Removed from the previous list

- Migration 161 not applied, and the deploy of patches 161, 137 and 703: applied and deployed by the requester, Dec 11, 2026 (the AI connector's health route answers API patch 137).

## Not done

- **Migration 162 is not applied.** Until it is, the API of patch 138, and so `pnpm dev`, cannot read AI keys or take an AI's calls (503 `AI_CONNECTOR_UNAVAILABLE`); everything else works, and the live API is not affected.
- Deploy after the migration: the API and web, then the AI connector (`pnpm deploy:ai-connector`).
- Regenerate the Schema 9.0 pages (migrations 161 and 162).
- Not built from docs/25: the look-up calls (decision 9), `go=task`, sign-in returning to the address, the skill's change list and fingerprint test, changing an entry's links by hand.
- Found while planning, separate from docs/25: `cleanNoteHtml` keeps `file:` links in every note.
