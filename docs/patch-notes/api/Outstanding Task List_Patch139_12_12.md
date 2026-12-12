# Outstanding Task List: API Patch 139

<small>Version 1.0</small><br>
<small>Updated Dec 12, 2026 12:08pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 139  **Patch date:** 12-12
**Previous list:** `Outstanding Task List_Patch138_12_12.md`
**Same change set:** repository patch 163 and web patch 705. No migration.
**Asked for:** the requester, Dec 12, 2026: "lets fix the tip", "Show Revoked keys" (not ticked at first), the skill telling "which key it's using", "a way of deleting unused Keys that have no entries" and "I don't want duplicate keys names" (plan `docs/24_AI_Connector_Plan.md`, section 4.9).

## Completed by this patch

- `POST /v1/ai-keys` refuses a label the person already has (409 `AI_KEY_LABEL_TAKEN`), whatever its capitals and spaces, revoked and ended keys counted, and checks again in the insert, so two presses at once make one key. Update skill keeps the older key's label.
- `DELETE /v1/ai-keys/{keyId}?permanent=true` deletes a key with no entries (409 `AI_KEY_HAS_ENTRIES` otherwise), with an audit row; the answer says `deleted`.
- **Skill 1.2.0** (contracts): the script prints `KRHomebase-WorkStream Skill 1.2.0 - Key: "<label>"` before every answer and refusal, and the instructions say to start the answer with it, also for Claude Code and ChatGPT. The out-of-date notice names the key.
- `openapi.json` rewritten; `tool-calls.json` checked, no call number changed.
- Tests: `aiConnector.test.ts` (five new), `aiPersonalSkill.test.ts`, `aiEntryLinks.test.ts`. The built script was run against a local stand-in server with a good and a refused entry.

## Carried over from patch 138

- No spoken guide is recorded by this session; the requester runs `pnpm narrations:record`. The Record button on Spoken guides is a later stage.

## Not done

- Not deployed. Not tried with a real key.
- A skill downloaded before this one is 1.1.1 or older and does not name its key until it is updated with Update skill.
