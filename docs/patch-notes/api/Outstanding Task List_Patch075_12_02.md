# Outstanding Task List: API Patch 75

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 10:24am</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 75  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch074_12_02.md`
**Same change set:** repository patch 88 and web patch 612. Branch `impeccable-11-09`. No migration.

## Why

Check GPT Readiness on the Cloudflare AI Gateway connection answered `PROVIDER_AI_BINDING_FAILED`.

Read-only checks: the one good check (Dec 1, 2026) used `openai/gpt-6.2-sol`. The change log shows that id saved three times, but the connection still holds `gpt-6.2-sol`. `SAVE_SETTINGS` never wrote a changed model id. Not yet confirmed with a live call.

## Completed by this patch

- `PUT /v1/gpt/settings` writes a changed model id onto its connection (`saveChangedModel`). Its GPT code and default stay; it goes back to Unconfigured until a readiness check succeeds.
- `src/features/gpt/diagnosis.ts`: a failed readiness check or billing note test answers `details.diagnosis` (setup, provider, code or unclear; what to do; the provider's words). Super admin only.
- A billing note suggestion answers `modelMs`.
- `openapi/openapi.json` rewritten. `apps/api/AGENTS.md` 1.75.

### Checks

- `gpt.test.ts`, `billingNote.test.ts`: the diagnosis, no key in it, none in a suggestion, the model id kept.
- `pnpm check` fails on one test not changed here: `payLinks.test.ts` line 371 (a fixed date; see Immediate).

## Immediate (the requester)

- Decide the pay-link test fix. The test's invoice is due Dec 1, 2026. A link lasts 30 days from the due date, or from today once that date has passed, so from Dec 2 the answer changes every day and the fixed "December 31, 2026" fails. Only the test needs changing.
- Enter `openai/gpt-6.2-sol` on connection `E6BW5DA` again, Save Settings, then Check GPT Readiness.

## Later

- A pay link ends at 23:59 UTC, which is 5:59pm in Dallas in winter (6:59pm in summer) on the day it names. Found while reading; not changed.
- The GPT usage report could show each request's time (`gpt_usage.latency_ms` is already stored).
- The items in `Outstanding Task List_Patch074_12_02.md`, "Later".
