# Outstanding Task List: API Patch 143

<small>Version 1.0</small><br>
<small>Updated Dec 22, 2026 9:09am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 143  **Patch date:** 12-22
**Previous list:** `Outstanding Task List_Patch142_12_21.md`
**Same change set:** web patch 711.
**Asked for:** the requester, Dec 22, 2026: "develop a script for the audio file to read the tour" (the time and fee entry dialog's tour).

## Completed by this patch

- The narration routes take the new spoken guide `billing-time-entry` (contracts `NARRATION_IDS`); `openapi.json` rewritten. Closed to tools; `pnpm tool-calls` unchanged (64 calls).

## Not done

- Not deployed. Until `pnpm narrations:record` is run, Spoken guides lists the guide as missing.
