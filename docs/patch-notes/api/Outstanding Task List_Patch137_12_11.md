# Outstanding Task List: API Patch 137

<small>Version 1.0</small><br>
<small>Updated Dec 11, 2026 2:18pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 137  **Patch date:** 12-11
**Previous list:** `Outstanding Task List_Patch136_12_11.md`
**Same change set:** repository patch 161 and web patch 703. Needs migration 161 first.
**Asked for:** the requester, Dec 11, 2026: "Let's just go for the plan as building the chips ... Let's just allow URLs to be linked to there, but let's just do a little bit of a soft secure check" (plan `docs/25_AI_Entry_Chips_And_Links_Plan.md`).

## Completed by this patch

- `POST /v1/ai/workstream-entries` takes `links` (at most 5, an address and an optional label), checked by contracts `checkAiLinkAddress`. One refused link refuses the entry: 422 `AI_LINK_NOT_ALLOWED`, naming the link and why; nothing is saved.
- The links are saved with the entry's key row (`ai_connector_entry.links_json`) in the same batch, and every WorkStream read answers them as `aiLinks`, each address checked again.
- `Client 107` and `Matter 107.2` in the note become chips when the record exists (a practice account only for its owner). A note without one stays plain text.
- A saved entry answers `linkCount` and `openUrl`, also for a repeated request key. It and `GET /v1/ai/connector` answer `skillNotice` to an older downloaded skill.
- `krhomebase-ai-connector` describes `links` to Claude and ChatGPT and passes on a downloaded skill's version.
- `openapi.json` and `tool-calls.json` rewritten (`aiLinks`, optional, on a WorkStream entry; no call number changed).
- Tests: `aiConnector.test.ts`, `connector.test.ts`, `aiEntryLinks.test.ts`. `apps/api/AGENTS.md` 2.32.

## Carried over from patch 136

- No spoken guide is recorded by this session; the requester runs `pnpm narrations:record`. The Record button on Spoken guides is a later stage.

## Not done

- Not deployed. Migration 161, then the API and web, then the AI connector.
- Not tried with a real key against the local API: an entry is saved in the live database.
