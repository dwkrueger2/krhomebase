# Outstanding Task List: Repository Patch 144

<small>Version 1.0</small><br>
<small>Updated Dec 8, 2026 10:52am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 144  **Patch date:** 12-08
**Previous list:** `Outstanding Task List_Patch143_12_07.md`
**Same change set:** API patch 122 and web patch 685 (voice notes stage V3, Tidy with AI). No migration.

## Completed by this patch

- **GPT Worker** (`workers/gpt-workers/gpt-models-worker.ts`): the purpose `workstream-note-cleanup` added to its list. `workers/gpt-workers/README.md` 2.3: the third `GENERATE` caller.
- **Contracts:** `noteCleanup.ts` (new; settings, request, reply, tokens and the shared check `noteCleanupProblem`) with its test; the purpose in `GPT_GENERATE_PURPOSES`.
- `docs/20_Voice_Notes_Plan.md` 1.2: stage V3 marked built, with the button, what is sent, the checks and the preview; decision 3 quotes the requester; question 8.2 now names Auto AI as stage V4.
- Root `AGENTS.md` 2.69: the plan's line says V1 and V3 are built.

## Checks

- `pnpm check` passed. `workers/gpt-workers` is not type checked by `pnpm check`; its change is one word in a list.

## Immediate (the requester)

1. Commit with API patch 122 and web patch 685.
2. Deploy in this order: the GPT Worker, then API and web.

   ```powershell
   $Repo = "D:\Repos\krhomebase"
   Set-Location $Repo
   pnpm.cmd exec wrangler deploy --config workers/gpt-workers/gpt-models-worker.jsonc
   ```

   ```powershell
   $Repo = "D:\Repos\krhomebase"
   Set-Location $Repo
   pnpm deploy:hotDelay3
   ```

## Open

- Voice notes V2, V3b, V3c, V4 and V5 (`docs/20_Voice_Notes_Plan.md`, section 8).
- Carried from patch 143: training plan questions 5 and 6; Module 1's tests need stage 2; Data Import still checks duplicates its own way.
