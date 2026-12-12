# Outstanding Task List: Repository Patch 163

<small>Version 1.0</small><br>
<small>Updated Dec 12, 2026 12:08pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 163  **Patch date:** 12-12
**Previous list:** `Outstanding Task List_Patch162_12_12.md`
**Same change set:** API patch 139 and web patch 705. No migration.
**Asked for:** the requester, Dec 12, 2026: "lets fix the tip", "Show Revoked keys" (not ticked at first), the skill telling "which key it's using", "a way of deleting unused Keys that have no entries" and "I don't want duplicate keys names" (plan `docs/24_AI_Connector_Plan.md`, section 4.9).

## Completed by this patch

- `docs/24` section 4.9 and stage 6b; `docs/25` section 9 (skill 1.2.0); root `AGENTS.md`.

## Removed from the previous list

- Migration 162 not applied, and the deploy of patches 162, 138 and 704: applied and deployed by the requester, Dec 12, 2026 (the AI connector's health route answers API patch 138).

## Not done

- Not deployed: the API and web, then the AI connector (`pnpm deploy:ai-connector`), which serves the new skill words to Claude Code and ChatGPT.
- Regenerate the Schema 9.0 pages (migrations 161 and 162).
- Not built from docs/25: the look-up calls (decision 9), `go=task`, sign-in returning to the address, the skill's change list and fingerprint test, changing an entry's links by hand.
- Found while planning, separate from docs/25: `cleanNoteHtml` keeps `file:` links in every note.
