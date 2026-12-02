# Outstanding Task List: API Patch 73

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 5:37pm</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 73  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch072_12_01.md`
**Same change set:** web patch 610 (the billing note test). Branch `impeccable-11-09`. No migration. Nothing new in the GPT Worker.

## Why

The requester (Dec 1, 2026): after the GPT instructions were uploaded, "Suggest billing note" did not appear to respond.

Read-only checks on the live databases:

- The firm default model (Gemini, `3LXI43O`) is configured.
- The instructions upload is recorded (`AI_INSTRUCTIONS`, 5:20pm).
- There is no `BILLING_NOTE_SUGGEST` audit row.
- The GPT usage database has no GENERATE row. The Worker writes one only after a model answers.

So no request had come back from the model. The likely causes, both fixed here:

- The API waited only 30 seconds for the GPT Worker. A thinking model with the ~10,600-character instructions can take longer.
- The output limit was 1,024 tokens. A thinking model counts its thinking against that limit, which can leave no room for the answer.

The test below shows exactly where a request stops.

## Completed by this patch

- **`POST /v1/firm/billing-note-ai/test`** (super admin; `billing-note/routes.ts`, `testBillingNote` in `rules.ts`):
  - **What it sends:** an editable sample note to a chosen model (or the firm default), with the firm's instructions. If asked, it adds three made-up past entries (client `999`; contracts `BILLING_NOTE_TEST_SAMPLE_NOTE`, `BILLING_NOTE_TEST_PAST_ENTRIES`). No client's records are read.
  - **What it answers:** the reply as written, read as a suggestion where possible (`suggestion: null` when it cannot be read, not a refusal), the messages sent, tokens, cost, and the model's and the API's times.
  - **Records:** one audit row, `BILLING_NOTE_TEST` (resource `firm_details`, target the GPT code). It does not count toward the hourly limit.
  - **Refusals:** 409 `BILLING_NOTE_NO_MODEL`, 502 `BILLING_NOTE_MODEL_FAILED`, 503.
- **Both model calls** (Suggest and the test):
  - Allow 4,096 output tokens (`BILLING_NOTE_MAX_OUTPUT_TOKENS`) and wait 90 seconds (`BILLING_NOTE_TIMEOUT_MS`).
  - An empty reply is named as such.
  - A model failure's message and `details` carry the GPT Worker's code (`reason`, for example `GPT_WORKER_TIMEOUT`, or `workerError`).
- **Contracts** (`billingNote.ts`): `BillingNoteTestBody`, `BillingNoteTestData` and the sample note and entries.
- `openapi/openapi.json` rewritten. `apps/api/AGENTS.md` 1.73.

### Checks

- `billingNote.test.ts` covers:
  - the test on the firm default and on a chosen model;
  - the sample entries, with no client's records sent;
  - 4,096 tokens sent to the provider;
  - an unreadable reply answered as written;
  - the audit row, and the hourly limit not counted;
  - the refusals, and the Worker's code in a failure.
- `pnpm check`: see the final report.
- Not tried against the real model: run the test on Billing Rates after the deploy (web list).

## Immediate (the requester)

- Commit with web patch 610 (and the uncommitted patch 72 / 609 / repository 87 work before it).
- Deploy as in `docs/patch-notes/repository/Outstanding Task List_Patch087_12_01.md` (the GPT Worker is already deployed; migration GPT005 is applied). Locally, `pnpm dev` picks the change up on restart.

## Later

- If a model is still slow, lower its **Thinking level** on the GPT Model Gateway, or choose a faster model as your own (User Settings → Preferences → AI model).
