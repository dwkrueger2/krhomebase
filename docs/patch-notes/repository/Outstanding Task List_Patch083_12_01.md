# Outstanding Task List: Repository Patch 83

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 1:03am</small>

**Track:** Repository (root `package.json`)
**Version:** 1.2.0  **Patch:** 83  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch082_12_01.md`
**Same change set:** API patch 68 (its tests). Branch `impeccable-11-09`.

## Completed by this patch

- **OpenAI models through the Workers AI binding follow Cloudflare's model page** (`openai/gpt-6.2-sol`, read Dec 1, 2026), in `workers/gpt-workers/gpt-models-worker.ts`:
  - **The request:** a third-party model (`openai/...`, `anthropic/...`) is sent `messages`, `max_completion_tokens` and `reasoning_effort` (the saved Thinking level; Minimal goes as `low`). Temperature and Top P are left out, because OpenAI's reasoning models refuse values other than their own.
    - Before this patch it was sent `max_tokens`, `temperature` and `top_p`.
    - Workers AI models are unchanged.
  - **The reply:** the Responses shape the page shows is read: `output_text`, or the `output_text` parts of `output[]`.
    - Usage is read from `input_tokens`, `output_tokens` and `input_tokens_details.cached_tokens`.
    - Before this patch the text came back empty and the tokens as 0.
- `workers/gpt-workers/README.md` 1.5: the above, and why the extraction model Clairic (`@cf/cloudflare/clairic`) cannot use the readiness check or `GENERATE` (it takes `state` and `fields`, not `messages`).

### Checks

- `gpt.test.ts` has two new tests (API patch 68).
- `wrangler deploy --dry-run` and a `tsc` check of the Worker are clean.
- `pnpm check` result: see the final report.

## Immediate (the requester)

1. Commit with API patch 68.
2. Deploy the GPT Worker:

   ```powershell
   $Repo = "D:\Repos\krhomebase"
   Set-Location $Repo
   pnpm.cmd exec wrangler deploy --config workers/gpt-workers/gpt-models-worker.jsonc
   ```

   Patch 82's migration and steps still apply if not done yet (`Outstanding Task List_Patch082_12_01.md`).
3. Set up the gateway and the connections (the setup guide in the chat of Dec 1, 2026).

## Later

- Clairic needs an extraction command of its own (`state` plus typed `fields`), if the firm wants typed values from notes, for example the time spent or the tasks named (FB-0021).
