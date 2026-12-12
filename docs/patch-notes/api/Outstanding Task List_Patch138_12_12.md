# Outstanding Task List: API Patch 138

<small>Version 1.0</small><br>
<small>Updated Dec 12, 2026 11:26am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 138  **Patch date:** 12-12
**Previous list:** `Outstanding Task List_Patch137_12_11.md`
**Same change set:** repository patch 162 and web patch 704. Needs migration 162 first.
**Asked for:** the requester, Dec 12, 2026: "go ahead and build the Update skill button and Skill column" (plan `docs/24_AI_Connector_Plan.md`, section 4.8).

## Completed by this patch

- Every allowed connector call saves when, which app (`x-kr-ai-app`, set by the connector Worker) and a downloaded skill's version. `last_used_at` is now any allowed call, not only a saved entry.
- `POST /v1/ai-keys` takes `replaces` (Update skill): a new key in place of one of the person's own. The older key works until the new one is first used, at most 7 days; then it is revoked (audit `REPLACED`) and its AI is told to remove the older copy. Never for another person's key.
- `POST /v1/ai-keys/{keyId}/skill-download` (new) notes the version of the skill the owner downloaded.
- Each key in the list answers `skillDownloaded`, `lastApp`, `lastSkillVersion` and `replacedBy`.
- **Skill 1.1.1** (contracts): the sample entry holds a link; the script prints what each field of a refused entry got wrong; the out-of-date notice names Update skill.
- The connector's setup page names Update skill. `openapi.json` rewritten; `tool-calls.json` checked, no call number changed.
- Tests: `aiConnector.test.ts` (five new), `connector.test.ts`, `aiPersonalSkill.test.ts`, `aiEntryLinks.test.ts`. The built script was run against a local stand-in server with a good and a refused entry.

## Carried over from patch 137

- No spoken guide is recorded by this session; the requester runs `pnpm narrations:record`. The Record button on Spoken guides is a later stage.

## Not done

- Not deployed. Migration 162, then the API and web, then the AI connector.
- Not tried with a real key.
