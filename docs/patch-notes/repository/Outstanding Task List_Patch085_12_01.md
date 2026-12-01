# Outstanding Task List: Repository Patch 85

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 8:48am</small>

**Track:** Repository (root `package.json`)
**Version:** 1.2.0  **Patch:** 85  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch084_12_01.md`
**Same change set:** API patch 70 and web patch 606. Branch `impeccable-11-09`.

## Completed by this patch

The requester (Dec 1, 2026): "add Remove Saved Key functionality". Asking for it approved the change to `workers/gpt-workers`.

- **`workers/gpt-workers/gpt-models-worker.ts`:** a new command, `REMOVE_CREDENTIAL` (`removeLlmCredential`).
  - It deletes the `gpt_llm_credential` row of the command's provider, model and credential name, and answers `removed`.
  - It is checked like `SAVE_CREDENTIAL`, but without a key.
  - A Cloudflare AI Gateway connection with no saved key uses the Workers AI binding again.
- **`workers/gpt-workers/README.md` 1.7:** the command.

### Checks

- The API's `gpt.test.ts` runs the Worker's code for the new command (API patch 70).
- `pnpm check`: see the final report.

## Immediate (the requester)

1. Commit with API patch 70 and web patch 606.
2. Deploy the GPT Worker, then the API and web:

   ```powershell
   $Repo = "D:\Repos\krhomebase"
   Set-Location $Repo
   pnpm.cmd exec wrangler deploy --config workers/gpt-workers/gpt-models-worker.jsonc
   ```

   ```powershell
   $Repo = "D:\Repos\krhomebase"
   Set-Location $Repo
   pnpm.cmd deploy:hot
   ```
