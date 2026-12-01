# Outstanding Task List: Repository Patch 82

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 12:41am</small>

**Track:** Repository (root `package.json`)
**Version:** 1.2.0  **Patch:** 82  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch081_11_25.md`
**Same change set:** API patch 67 and web patch 602. Branch `impeccable-11-09`.

## Completed by this patch

The AI Gateway step (plan B, the requester, Nov 30 and Dec 1, 2026). The requester approved changing `workers/gpt-workers` ("Yes start the AI Gateway step").

- **`workers/gpt-workers/gpt-models-worker.ts`:**
  - **One gateway connection, three routes:** a stored key goes to the gateway address (Config 1 account id, Config 2 gateway id). With no key, a Workers AI model (`@cf/...`) goes through the new `AI` binding, through the gateway when one is named. With no key, a gateway model (`openai/...`) goes through the binding and the gateway's stored keys.
  - The connection type stays `cloudflare-ai-gateway`, because the table's CHECK allows only its five types.
  - Every gateway call carries `cf-aig-metadata`.
  - **`GENERATE`:** allowed purposes only. It takes chat messages, uses the approved settings saved for the model, and writes a usage row whose kind is the purpose.
  - **Usage metadata:** `latency_ms` and `request_metadata` (purpose, route, gateway id, the caller's values; never text). Until the migration is applied, the row is written without them.
  - **`GET /health-check`:** the repository version (from the root `package.json`) and the deployment.
- `gpt-models-worker.jsonc`: the `AI` and `CF_VERSION_METADATA` bindings (both environments). Checked with `wrangler deploy --dry-run`.
- **Migration** `docs/Schema_GPT_Usage_1.1/_source/Migration_20261201_usage_metadata.sql` (the GPT usage database). The schema README (1.0) lists it.
- **Docs:**
  - `workers/gpt-workers/README.md` 1.4: the routes, the commands and the go-live steps.
  - `docs/04_Deployed_Architecture.md` 3.3: the bindings, section 7, and section 8 (the GPT Worker now has the health route).

### Checks

- `pnpm check` passes. The GPT Worker is not type checked by `pnpm check`. It was checked on its own with `tsc` (no errors), and `gpt.test.ts` runs its code.
- The real Workers AI binding and a real gateway were not called: the tests use a stand-in. Cloudflare's documentation was read on Dec 1, 2026 for the address, headers and binding options. It says the `/compat` address is deprecated for new single-model work but keeps working, and the binding route does not use it.

## Immediate (the requester)

Commit with API patch 67 and web patch 602, then, in this order:

1. **The migration** (the GPT usage database; it may also go after the Worker):

   ```powershell
   $Repo = "D:\Repos\krhomebase"
   Set-Location $Repo
   pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --file docs/Schema_GPT_Usage_1.1/_source/Migration_20261201_usage_metadata.sql
   ```

2. **The GPT Worker:**

   ```powershell
   $Repo = "D:\Repos\krhomebase"
   Set-Location $Repo
   pnpm.cmd exec wrangler deploy --config workers/gpt-workers/gpt-models-worker.jsonc
   ```

3. **The API and the web app:** `pnpm.cmd deploy:hot`.
4. **Create a gateway** in the Cloudflare dashboard (AI → AI Gateway), for example `krhomebase`.
5. **Add a connection** on Firm Settings → GPT Model Gateway: type Cloudflare AI Gateway, model `@cf/meta/llama-3.3-70b-instruct-fp8-fast`. Leave the key empty, set Gateway ID to `krhomebase`, then Save Settings and Check GPT Readiness.
6. **Check:** IT Overview, where the GPT Worker row shows 1.2.0 p82.

## Later

- The billing note step: the first `GENERATE` caller and the GPT instruction files in R2.
- Bring `docs/Schema_GPT_Usage_1.1` table pages and SQL up to the two new columns (a 1.2 of that schema documentation).
