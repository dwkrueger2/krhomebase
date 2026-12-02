# Outstanding Task List: Repository Patch 91

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 12:04pm</small>

**Track:** Repository (`package.json`)
**Version:** 1.2.0  **Patch:** 91  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch090_12_02.md`
**Same change set:** web patch 616. Branch `impeccable-11-09`. Documents only.

## Completed by this patch

- **`docs/04_Deployed_Architecture.md` 3.5:** matches what is live on Dec 2, 2026 (checked read-only). The IT Overview, the tool sandbox and the GPT Worker's new bindings moved out of "not yet deployed".

## Immediate (the requester)

- **Apply migration 080** (`docs/Schema_8.0/migrations/Migration_Patch080_11_23_tool_sandbox_only.sql`). It is not on the live database, and the live API needs it to save an outside tool.

## Later

- FB-0028 stage 2: `docs/14_Future_Low_Probability_Bugs.md`, item 1.
- After the old Gemini key is removed, the GPT Worker's code and optional secret for the old key form (`GPT_LEGACY_WORKER_PRIVATE_KEY`) are unused.
