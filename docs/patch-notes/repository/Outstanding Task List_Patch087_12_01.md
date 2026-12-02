# Outstanding Task List: Repository Patch 87

<small>Version 1.2</small><br>
<small>Updated Dec 1, 2026 5:04pm</small>

**Track:** Repository (root `package.json`)
**Version:** 1.2.0  **Patch:** 87  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch086_12_01.md`
**Same change set:** API patch 72 and web patch 609 (the AI billing note). Branch `impeccable-11-09`.

## Completed by this patch

The requester approved the billing note plan on Dec 1, 2026, with these choices:
- past billing by anyone;
- hours only when the GPT instructions give guidance;
- every staff role;
- a thin sidebar, with Create Billing Entry opening the billing dialog filled in;
- users under `@@`;
- FB-0028 stage 2 moved to the future list.

Approving the plan covered the GPT Worker change it named.

- **Migration GPT005** (`docs/Schema_GPT_Usage_1.1/migrations/Migration_GPT005_12_01_connection_settings.sql`): `gpt_model_connection.settings_json`.
  - Each model keeps its own approved settings. Before this, saving the second model's settings replaced the first's, and a request on the first used the defaults: rates 0, so the cost read $0.
  - It copies the settings saved last onto their model.
  - It opens with its own `kr_schema_migration` row, so a second run fails (tested in `gpt.test.ts`).
- **`workers/gpt-workers/gpt-models-worker.ts`:**
  - `SAVE_SETTINGS` writes the settings onto the connection too.
  - Every connection read answers `savedSettings`.
  - `GENERATE` uses the connection's own settings first, then the application row (when it was saved for that model), then the defaults.
  - A missing column before GPT005 is caught, so the Worker and the migration may go in either order.
- **`docs/ai-instructions/billing-note.md`** (new folder and file, proposed 1.1; the requester, Dec 1, 2026): the source copy of the GPT instructions uploaded on Billing Rates.
  - It covers active voice and the firm's voice, one task per entry, and hours only from time the note states (rounded up to 0.1).
  - Clerical work is told apart from legal work: category Administration, no hours.
  - It also covers the category mapping, document names by practice area, similar entries, and examples.
  - 1.1 (the requester, Dec 1, 2026): no review notes (the model answers only the frame's fields), and the sources moved out, because the whole file is sent with every request. About 10,600 characters, down from 14,200.
- **`docs/ai-instructions/billing-note-basis.md`** (new, never uploaded): the upload steps, the size, the decisions, what was kept and left out of the other attorney's skill files, and the sources (tagged unverified).
- **`docs/14_Future_Low_Probability_Bugs.md`** (new): item 1 is FB-0028 stage 2, releasing a client account that has history. The root `AGENTS.md` (2.41) names it.
- **Docs:**
  - `workers/gpt-workers/README.md` 1.9.
  - `docs/Schema_GPT_Usage_1.1/README.md` 1.3 and `index.html` (GPT005).
  - `docs/Schema_8.0/table_lookup.html`: the row `lk_kr_billing_note_ai`.

### Checks

- The Worker's code runs in the API tests: `gpt.test.ts`, and the new `billing-note/billingNote.test.ts`, which uses the real Worker with two models.
- `pnpm check`: see the API and web lists.
- Read-only, live `krhomebase`: Tim Dove's contact has no client account, and no client 308 exists. FB-0028 stage 1 is in effect.

## Immediate (the requester), in this order

Commit with API patch 72 and web patch 609. Migration GPT004 (repository patch 86) must already be applied. Then:

1. **Migration GPT005** (the GPT usage database; before or after the Worker):

   ```powershell
   $Repo = "D:\Repos\krhomebase"
   Set-Location $Repo
   pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --file docs/Schema_GPT_Usage_1.1/migrations/Migration_GPT005_12_01_connection_settings.sql
   ```

2. **The GPT Worker:**

   ```powershell
   $Repo = "D:\Repos\krhomebase"
   Set-Location $Repo
   pnpm.cmd exec wrangler deploy --config workers/gpt-workers/gpt-models-worker.jsonc
   ```

3. **The API and the web app:** `pnpm.cmd deploy:hot`, or `pnpm.cmd deploy:hotDelay3` while others are working.
4. **Review `docs/ai-instructions/billing-note.md`,** then upload it on Firm Settings → Billing Rates → AI billing note (Upload .md).
5. **The GPT Model Gateway:** open each model and press Save Settings once, so each keeps its own rates and system instruction. Check that the firm default (shield) is set.
6. Continue with the checks in `Outstanding Task List_Patch609_12_01.md` (web).

## Later

- FB-0028 stage 2: `docs/14_Future_Low_Probability_Bugs.md`, item 1.
- Retire `gpt_approved_application.settings_json` once every model has its own settings (the Worker and the page still read it as a fallback).
