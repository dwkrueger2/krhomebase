# GPT Models Worker

<small>Version 2.4</small><br>
<small>Updated Dec 10, 2026 9:31pm</small>

> **Copied from the old repository on Nov 4, 2026; transport changed on Nov 12, 2026** (the requester's decision "service binding, simplify", Settings plan stage 7). The Cloudflare name in this repository is `krhomebase-gpt-models-worker`. It was **deployed by the requester on Nov 14, 2026** (version `e4fa8c9a-35b6-435b-8b16-60e7739de93a`, with its three secrets), and the API's `GPT_WORKER` binding is on. It has no address of its own and no health address to call: only the API reaches it, so its check is the GPT Model Gateway page (`GET /v1/gpt/gateway`). Its database is `krhomebase_gpt_usage_dev` (`07ead470-24b3-4ad4-b5e6-6f2a90cc8d24`), the old Worker's database, chosen by the requester on Nov 14, 2026: it already holds the `gemini-3.7-flash` connection (state configured) and its key, which the old Worker sealed in its RSA form (checked read-only that day).

The `gpt-models-worker` is the controlled provider, credential and usage boundary for the KR Homebase GPT Model Gateway (Firm Settings → GPT Model Gateway, super admin only). It is the only code that holds provider keys for use and the only code that reads or writes the GPT usage database (`docs/Schema_GPT_Usage_1.1`).

## Data flow

1. KR Homebase signs the person in; the API route (`apps/api/src/features/gpt/`) allows only a super admin.
2. The API sends a plain JSON command to this Worker through the service binding `GPT_WORKER` (`apps/api/src/platform/gptWorkerClient.ts`), with the header `Authorization: Bearer <shared secret>`.
3. The Worker compares the bearer value with its secret `GPT_WORKER_SHARED_SECRET` in constant time, then checks the command's shape and limits.
4. For a credential save, the key value arrives once in the command. The Worker seals it with AES-256-GCM under `GPT_CREDENTIAL_ENCRYPTION_KEY` (the row's provider, model and credential name are bound as additional data) and stores the sealed form in `gpt_llm_credential`. The key is never returned and never logged.
5. For a readiness check, the Worker opens the selected key only in memory, calls OpenAI, Gemini or the Cloudflare AI Gateway, and returns the reply, token counts and cost.
6. The Worker writes token and cost usage to `gpt_usage`, approved application settings to `gpt_approved_application`, and model connections to `gpt_model_connection`.
7. The reply is plain JSON: `{ ok: true, requestId, action, data }`, or `{ ok: false, error }` with a stable code.

## AI Gateway, Workers AI and GENERATE (Dec 1, 2026, repository patch 82)

The requester's AI Gateway step (plan B, approved Nov 30 and Dec 1, 2026). Details are in the file comment of `gpt-models-worker.ts`.

- **One gateway connection, three routes.** A connection of type Cloudflare AI Gateway is routed by its model and key:

  | Stored `api-key` | Model | Route |
  |---|---|---|
  | Yes | any | The gateway's OpenAI-compatible address: `GPT_CLOUDFLARE_GATEWAY_URL`, else `https://gateway.ai.cloudflare.com/v1/<Config 1>/<Config 2>/compat/chat/completions` (Config 1 the Cloudflare account id, Config 2 the gateway id). `cf-aig-authorization` from a stored `gateway-auth-token`, as before. |
  | No | `@cf/...` (Workers AI) | The `AI` binding; through the gateway in Config 2 when one is set, else directly. No key at all. |
  | No | `openai/...`, `workers-ai/@cf/...` and other gateway models | The `AI` binding through the gateway in Config 2 (required), which uses the keys stored in the gateway (only the `default` key alias on this path) or Cloudflare's Unified Billing. |

  The connection type stays `cloudflare-ai-gateway` because `gpt_model_connection.connection_type` allows only its five values; a new type would mean rebuilding the table.
- **OpenAI models through the binding (repository patch 83).** Checked against Cloudflare's model page for `openai/gpt-6.2-sol` (Dec 1, 2026). A third-party model (`openai/...`, `anthropic/...`) is sent `messages`, `max_completion_tokens` (the output limit) and `reasoning_effort` (the saved Thinking level; Minimal is sent as `low`), without Temperature and Top P. Its reply comes back in OpenAI's Responses shape (`output_text`, or `output[].content[]` parts of type `output_text`; usage `input_tokens`, `output_tokens`, `input_tokens_details.cached_tokens`), which the Worker reads as well as the Chat Completions shape. A Workers AI model (`@cf/...` or `workers-ai/@cf/...`) keeps `max_tokens`, `temperature` and `top_p`.
- **Extraction models are not chat models.** `@cf/cloudflare/clairic` takes `state` and `fields` and answers typed values, not text; it cannot be called with `messages`, so the readiness check and `GENERATE` cannot use it. Supporting it needs a command of its own.
- **`cf-aig-metadata`.** Every gateway call carries flat values for the gateway's logs: `purpose`, `module`, `requestId`, then the caller's own (at most 10 in all; text, numbers or true/false).
- **`GENERATE`.** The command application features use (through `apps/api/src/platform/gptGenerate.ts`). Only the purposes in `GPT_GENERATE_PURPOSES` (now `billing-note-suggestion`, since repository patch 99 `contact-text-reading`, and since repository patch 144 `workstream-note-cleanup`; the contracts keep the same list). It takes chat messages (at most 20; 60,000 characters each; 200,000 in all; one from the person at least), uses the approved settings saved for that model on the GPT Model Gateway page, else the defaults (the caller may lower the output limit), and writes a usage row whose `request_kind` is the purpose.
- **Usage metadata for review.** `gpt_usage.latency_ms` and `gpt_usage.request_metadata` (JSON: purpose, route, gateway id, the caller's values; never prompt, note or reply text), added by migration GPT002 (`docs/Schema_GPT_Usage_1.1/migrations/Migration_GPT002_12_01_usage_metadata.sql`, applied Dec 1, 2026). The GPT usage database's migrations are numbered and logged in its own `kr_schema_migration` (GPT003; `AGENTS_06`, "The migration log"). Until it is applied the Worker writes the row without them and logs `metadata_columns_missing`.
- **`GET /health-check`** (no secret; nothing secret in the answer) answers `{ ok, status: 'ok', version, worker, schema, meta }`, with `meta` in the pay Worker's shape: the repository track from the root `package.json` (read when Wrangler bundles the Worker) and the deployment from the `CF_VERSION_METADATA` binding. The IT Overview reads it through the API's `GPT_WORKER` binding. `GET /health` is kept.
- **New bindings:** `AI` (Workers AI) and `CF_VERSION_METADATA`. No new secret.

- **`REMOVE_CREDENTIAL`** (repository patch 85, the requester, Dec 1, 2026): removes one saved key of a model (provider, model and credential name; the API's `DELETE /v1/gpt/credentials`). A Cloudflare AI Gateway connection with no saved key uses the Workers AI binding again. It answers `removed: true` or `false`.

- **Connection codes and the firm default** (repository patch 86, migration GPT004): every connection answers `gptCode` (seven capital letters and digits, like a WSID; new connections get one from `generateGptCode`) and `isDefault`. `SET_DEFAULT_CONNECTION` makes a connection the firm default, clearing the earlier one in the same batch, or clears it (`isDefault: false`); it answers the connection and `previousDefaultCode`. **Apply migration GPT004 before deploying this Worker:** every connection read names the two columns.
- **How each request ended** (repository patch 158, migration GPT006; plan `docs/23_GPT_Failure_Tracking_Plan.md`; the requester, Dec 10, 2026: "the GPT worker could receive and record an error response"): `GENERATE` takes `expect` (the JSON Schema the caller expects back), `deadlineMs` and `retry`. It asks the provider for structured output where it can (a provider that refuses it is asked once more without), reads the finish reason, and judges the reply: `success`, `cut_off`, `empty`, `not_json`, `schema_mismatch`, `provider_error` or `timeout` (`GPT_OUTCOMES`, kept equal to the contracts' by hand). An unusable reply is asked again once while half the deadline is left, a cut-off one with its output limit doubled (at most 16,384). One usage row is written for the request (tokens summed; `status` is the outcome; `outcome_detail` holds the tries and the mismatches), also for a provider error. A failed request's reply (20,000 characters), the messages sent (60,000), the schema and the mismatches are kept in `gpt_failed_reply` for 7 days, never more than 500 rows; older and extra rows are deleted on each write. Three model-less commands: `REPORT_OUTCOME` (the API's own refusal of a reply the Worker passed), `REPORT_OUTCOMES` (the report per model, 1 to 7 days, and the newest 100 failures) and `READ_FAILED_REPLY`. The kept text is client data; the Worker never logs it. **Apply GPT006 before deploying this Worker:** the report reads its column and table (the usage insert and the kept reply fall back while they are missing, the report does not).
- **No shared settings row** (repository patch 89, the requester, Dec 2, 2026): `gpt_approved_application` is no longer read or written; each model has only its own settings. The table and its one old row stay in the database, unused.
- **Settings per model** (repository patch 87, migration GPT005; the requester's billing note plan, Dec 1, 2026): `SAVE_SETTINGS` also writes the settings onto the connection's own row (`gpt_model_connection.settings_json`), and every connection read answers `savedSettings`. `GENERATE` uses the connection's own settings first, then the application's one saved row when it was saved for that model, then the defaults. Before GPT005 is applied the Worker reads and writes the application row only (a missing column is caught), so the Worker and the migration may go in either order.
- **Failure detail** (repository patch 88, the requester, Dec 2, 2026): a refused request answers the provider's own words in `detail`, beside the fixed code (one line, 300 characters, keys and tokens removed). The API shows it only to a super admin. Provider messages from before this version are in the Worker's log only.
- **Third `GENERATE` caller** (repository patch 144, the requester, Dec 8, 2026): Tidy with AI (`POST /v1/workstream/note-cleanup`, API patch 122), purpose `workstream-note-cleanup`, module `krhomebase/workstream/note-cleanup`; metadata is the model's code, the number of characters and of tokens (chips and links) in the note. Deploy this Worker before that API.
- **Second `GENERATE` caller** (repository patch 99, the requester, Dec 2, 2026): Read with AI (`POST /v1/contacts/read-text`, API patch 87), purpose `contact-text-reading`, module `krhomebase/contacts/read-text`; metadata is the model's code and the number of characters. Deploy this Worker before that API.
- **First `GENERATE` caller:** the API's AI billing note (`POST /v1/workstream/billing-note-suggestion`, API patch 72), purpose `billing-note-suggestion`, module `krhomebase/workstream/billing-note`, with the client and matter numbers, the context choices and the counts sent as metadata (never the text).

### Putting it live (the requester runs these; Claude does not)

1. **The migration** (the GPT usage database, not `krhomebase`; it may go before or after the Worker):

   ```powershell
   $Repo = "D:\Repos\krhomebase"
   Set-Location $Repo
   pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --file docs/Schema_GPT_Usage_1.1/migrations/Migration_GPT002_12_01_usage_metadata.sql
   ```

2. **The Worker** (its secrets are already set):

   ```powershell
   $Repo = "D:\Repos\krhomebase"
   Set-Location $Repo
   pnpm.cmd exec wrangler deploy --config workers/gpt-workers/gpt-models-worker.jsonc
   ```

3. **A gateway** in the Cloudflare dashboard (AI → AI Gateway → Create), for example named `krhomebase`. Optional settings there: logging, caching, rate limits, and provider keys (BYOK, under the `default` alias) for outside models without a key in KR Homebase.
4. **A connection** on Firm Settings → GPT Model Gateway: Add connection, type Cloudflare AI Gateway, model `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (or another Workers AI model); in the editor leave the key empty, set **Gateway ID** to the gateway's name, Save Settings, then Check GPT Readiness. Enter the rates from Cloudflare's Workers AI price list so the usage report shows costs.

## What changed on Nov 12, 2026

| Before | Now |
|---|---|
| Public `workers.dev` address, called over HTTPS at `KR_GPT_WORKER_URL` | No public address (`workers_dev` and `preview_urls` off). Only `krhomebase-api` calls it, through the service binding `GPT_WORKER`. |
| RS256 request JWT + RSA-OAEP/AES-GCM sealed command; signed and sealed reply | Shared secret as a bearer token, compared in constant time; plain JSON both ways. |
| Secrets `GPT_WORKER_PRIVATE_KEY`, `GPT_SERVER_PUBLIC_KEY`; vars `GPT_SERVER_KEY_ID`, `GPT_WORKER_KEY_ID` | Secrets `GPT_WORKER_SHARED_SECRET`, `GPT_CREDENTIAL_ENCRYPTION_KEY`; optional `GPT_LEGACY_WORKER_PRIVATE_KEY`. |
| Provider keys sealed by the API for the Worker's RSA public key | Provider keys sealed by the Worker with AES-256-GCM (`{"alg":"A256GCM","v":1,...}` in `gpt_llm_credential."key"`). |
| Saving a connection by a row id that no longer exists added a new row | It answers `MODEL_CONNECTION_NOT_FOUND`. |
| Free error text could reach the reply | Only stable codes; other messages are logged by the Worker and answered with a fixed code. |

The report's credential list gained `keyFormat`: `current` (sealed by this Worker), `legacy` (the old RSA form) or `plain`.

### Rows saved by the old Worker

A key saved by the old Worker is sealed for the old Worker's RSA public key. The new Worker can still read it only when the optional secret `GPT_LEGACY_WORKER_PRIVATE_KEY` holds the matching old private key (PKCS#8 PEM). Without it, using such a row answers `CREDENTIAL_LEGACY_KEY_UNAVAILABLE`; save the key again on the GPT Model Gateway page and it is stored in the new form. If the requester points this Worker at a new, empty database, there are no old rows and the legacy secret is not needed.

## Secrets and settings

| Name | Where | What |
|---|---|---|
| `GPT_WORKER_SHARED_SECRET` | this Worker (secret) | Random text, at least 32 characters. The same value as the API secret `KR_GPT_WORKER_SECRET`. |
| `KR_GPT_WORKER_SECRET` | `krhomebase-api` (secret) | The same value as above. |
| `GPT_CREDENTIAL_ENCRYPTION_KEY` | this Worker (secret) | Base64 of 32 random bytes. Losing it makes every saved provider key unreadable (save them again). Changing it does the same. |
| `GPT_LEGACY_WORKER_PRIVATE_KEY` | this Worker (secret, optional) | The old Worker's RSA private key, only to read rows saved by the old Worker. |
| `GPT_USAGE_DB` | `gpt-models-worker.jsonc` | D1 binding to `krhomebase_gpt_usage_dev` (shared with the old Worker while the old app runs). |
| `GPT_GEMINI_PROJECT_ID`, `GPT_GEMINI_ENDPOINT`, `GPT_OPENAI_ENDPOINT`, `GPT_CLOUDFLARE_GATEWAY_URL` | `vars` | Unchanged. |

For Gemini Direct, set Config1 on the `api-key` credential to the Google Cloud project used for the Generative Language API request, or use the optional `GPT_GEMINI_PROJECT_ID` Worker variable. Cloudflare AI Gateway requires a full OpenAI-compatible chat-completions URL in `GPT_CLOUDFLARE_GATEWAY_URL`; its optional gateway authorization token can be stored as a second credential with the type `gateway-auth-token`.

## Putting it live (the requester runs these; Claude does not)

Run from the repository root in PowerShell, in this order (revised Nov 14, 2026). The commands print no secret. The secret files live in the git-ignored `private\dev-private-keys` folder, beside the other key files, so `scripts\Write-DevVars.ps1` can also give the shared secret to the API on this computer.

A Worker that does not exist yet cannot receive secrets with `wrangler secret put`, and this Worker's configuration lists two required secrets, so wrangler refuses a first deploy without them. The first deploy therefore carries its secrets in a file (`--secrets-file`, JSON, which also holds the multi-line legacy key). Later secret changes can use `wrangler secret put`.

1. **The database** is chosen: `krhomebase_gpt_usage_dev` (both ids set in `gpt-models-worker.jsonc`). Its tables exist, so no schema file is applied.

2. **Make the two random values** (32 random bytes each, base64), once:

   ```powershell
   $Repo = "D:\Repos\krhomebase"
   $Keys = Join-Path $Repo "private\dev-private-keys"
   Set-Location $Repo
   foreach ($Name in "gpt-worker-shared-secret.txt", "gpt-credential-encryption-key.txt") {
     $Path = Join-Path $Keys $Name
     if (Test-Path $Path) { Write-Host "$Name already exists; kept." ; continue }
     $Bytes = New-Object byte[] 32
     [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($Bytes)
     [Convert]::ToBase64String($Bytes) | Set-Content -NoNewline -Encoding ascii $Path
     Write-Host "$Name written."
   }
   ```

   Keep `gpt-credential-encryption-key.txt` safe: losing or changing it makes every key the Worker saved unreadable.

3. **Write the first-deploy secrets file** (JSON, in the private folder). It includes the old Worker's private key, so the Gemini key it saved keeps working; leave that line out to paste the Gemini key again on the page instead.

   ```powershell
   $Repo    = "D:\Repos\krhomebase"
   $Keys    = Join-Path $Repo "private\dev-private-keys"
   $OldKey  = "D:\Repos\krueger-richard-website\private\dev-private-keys\gpt-worker-key1.pem"
   $Secrets = Join-Path $Keys "gpt-worker-first-deploy-secrets.json"
   Set-Location $Repo
   # The Worker reads only a PKCS#8 key ("BEGIN PRIVATE KEY"); the check prints no key text.
   if (-not (Get-Content $OldKey -Raw).TrimStart().StartsWith("-----BEGIN PRIVATE KEY-----")) { throw "gpt-worker-key1.pem is not PKCS#8; convert a copy: openssl pkcs8 -topk8 -nocrypt -in old.pem -out new.pem" }
   [ordered]@{
     GPT_WORKER_SHARED_SECRET       = (Get-Content (Join-Path $Keys "gpt-worker-shared-secret.txt") -Raw).Trim()
     GPT_CREDENTIAL_ENCRYPTION_KEY  = (Get-Content (Join-Path $Keys "gpt-credential-encryption-key.txt") -Raw).Trim()
     GPT_LEGACY_WORKER_PRIVATE_KEY  = (Get-Content $OldKey -Raw).Trim()
   } | ConvertTo-Json | Set-Content -Encoding ascii $Secrets
   Write-Host "Secrets file written (values not shown)."
   ```

4. **Deploy the Worker with its secrets,** then delete the secrets file (the two `.txt` files stay):

   ```powershell
   $Repo    = "D:\Repos\krhomebase"
   $Config  = "workers/gpt-workers/gpt-models-worker.jsonc"
   $Secrets = Join-Path $Repo "private\dev-private-keys\gpt-worker-first-deploy-secrets.json"
   Set-Location $Repo
   pnpm.cmd exec wrangler deploy --config $Config --secrets-file $Secrets
   pnpm.cmd exec wrangler secret list --config $Config
   Remove-Item $Secrets
   ```

   `secret list` must name the three secrets (names only).

5. **Local runs (`pnpm dev`):** run `scripts\Write-DevVars.ps1` again; it now adds `KR_GPT_WORKER_SECRET` to `apps/api/.dev.vars` from `gpt-worker-shared-secret.txt`. Claude switches on the `GPT_WORKER` block in `apps/api/kr-api-wrangler.jsonc` (`remote: true`, so `pnpm dev:api` calls the deployed Worker). Restart `pnpm dev`.

6. **At the next API deploy** (`docs/11_Deployment_PromptStart.md`): give the deployed API the same shared secret, then deploy the API and the web app.

   ```powershell
   $Repo   = "D:\Repos\krhomebase"
   $Secret = Join-Path $Repo "private\dev-private-keys\gpt-worker-shared-secret.txt"
   Set-Location $Repo
   (Get-Content $Secret -Raw).Trim() | pnpm.cmd exec wrangler secret put KR_GPT_WORKER_SECRET --config apps/api/kr-api-wrangler.jsonc
   ```

Until the Worker is deployed and the API has the binding and the secret, the page says "GPT Model Gateway cannot be reached right now".
