# Outstanding Task List: API Patch 136

<small>Version 1.2</small><br>
<small>Updated Dec 11, 2026 3:29am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 136  **Patch date:** 12-11
**Previous list:** `Outstanding Task List_Patch135_12_10.md`
**Same change set:** repository patch 160 and web patch 702.
**Asked for:** the requester, Dec 11, 2026: "If Key is revoked the user gets 1 Week to delete entries in bulk, otherwise they can chose to delete entries in the last 30 days. Or they can delete the entries manually."

## Completed by this patch

- `POST /v1/ai-keys/{keyId}/wipe` reaches only entries made in the last 30 days, and for a revoked or ended key only until 7 days after it stopped; after that 409 `AI_KEY_WIPE_CLOSED`. A `since` later than the window is still honored.
- Every key in `GET /v1/ai-keys` carries `wipeOpen`, `wipeSince` and `wipeClosesAt` (contracts `aiKeyWipeWindow`, `AI_KEY_WIPE_DAYS`, `AI_KEY_WIPE_AFTER_END_DAYS`).
- `GET /v1/ai-keys` answers `suggestedLabel`: the viewer's preferred or first name, "API Key" and one more than the highest number on their own labels, revoked keys too (contracts `suggestedAiKeyLabel`; queries `firstName`, `ownLabels`).
- Test: `aiConnector.test.ts`, the suggested label and the window (40-day-old entry kept, revoked 3 days ago open, 8 days ago closed).
- **Spoken guides** (the requester, Dec 11, 2026: the OpenAI voices, "a table of ... the dialogue package that we're going to have read, and then it's going to be matched up to something in the R2 ... all in one place"): `src/features/narrations/` (`routes.ts`, `rules.ts`, `narrations.test.ts`, 6 tests): `GET /v1/narrations/{narrationId}` (staff: the current version and its recording or null), `GET /v1/narrations/{narrationId}/audio?version=` (staff: the MP3, only for the current version; 404 `NARRATION_NOT_RECORDED`) and `GET /v1/narrations` (super admin: each guide Recorded, Words changed or Not recorded). Reads R2 `DOCUMENTS` (`krhomebase-media-dev`, `narrations/<id>/<version>.mp3|json`); 503 `NARRATIONS_UNAVAILABLE`. Closed to tools; writes nothing.
- `pnpm narrations:record` (`scripts/record-narrations.ts`, the requester runs it): OpenAI `gpt-4o-mini-tts` reads each step with the guide's voice and vibe, `scripts/narrationAudio.ts` joins the MP3s frame by frame and finds each step's start second (test `test/narrationAudio.test.ts`, 3 tests), the files go to `dist/narrations/` and are uploaded with wrangler (`--no-upload` prints the commands). The key file is named by `--key-file` or `KR_OPENAI_TTS_KEY_FILE`; it is never printed.
- `openapi.json` rewritten; `pnpm tool-calls` found nothing changed (the routes are closed to tools).
- `apps/api/AGENTS.md` 2.30.
- **Two billing guides** (the requester, Dec 11, 2026): the routes take the new ids `billing-workflow` and `billing-flat-fees` from the contracts (`NarrationId`); no route changed. `openapi.json` rewritten (the id's list and description).

## Not done

- No migration. Deploy with the web app (web patch 702 reads the new fields).
- No guide is recorded yet. The requester names the OpenAI key file (`KR_OPENAI_TTS_KEY_FILE` in the root `.env`) and runs `pnpm narrations:record`; not tried against OpenAI or R2 from this session.
- The Record button on Spoken guides (recording on the server with the GPT gateway's saved OpenAI key) is a later stage; it needs the GPT Worker.
