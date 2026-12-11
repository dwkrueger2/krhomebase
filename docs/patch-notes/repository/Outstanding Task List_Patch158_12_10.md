# Outstanding Task List: Repository Patch 158

<small>Version 1.0</small><br>
<small>Updated Dec 10, 2026 9:31pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 158  **Patch date:** 12-10
**Previous list:** `Outstanding Task List_Patch157_12_10.md`
**Same change set:** API patch 134 and web patch 700, GPT migration GPT006 (the GPT usage database, not `krhomebase`).
**Asked for:** the requester, Dec 10, 2026: "I got the error 'The AI model did not answer in the expected form.' Are we tracking this error ... so that we are not wasting GPT requests?", then the plan (GPT Worker checks the reply against an expected schema, retries once, keeps failed replies with what was sent for 7 days, writes the report; failures not counted toward the hourly limits, now 300; super admins only; color tools for the mismatch; Report button on the model editor; GPT Performance Reports in Firm Settings; a Tidy test; Firm Settings regrouped into Firm and Firm IT), and "Go ahead and do it as discussed and planned." Plan: `docs/23_GPT_Failure_Tracking_Plan.md`.

## Completed by this patch

- GPT Worker (`workers/gpt-workers/gpt-models-worker.ts`): `expect`, `deadlineMs` and `retry` on `GENERATE`; structured output per provider with the finish reason; the outcome (`success`, `cut_off`, `empty`, `not_json`, `schema_mismatch`, `provider_error`, `timeout`) and the schema check; one retry (a cut-off reply with its output limit doubled, at most 16,384); one usage row with `outcome_detail`, also for a provider error; failed replies with the messages sent kept 7 days in `gpt_failed_reply` (at most 500 rows); `REPORT_OUTCOME`, `REPORT_OUTCOMES`, `READ_FAILED_REPLY`. Type checked against the API's settings; tested through `apps/api/src/features/gpt/gpt.test.ts`.
- Migration GPT006 (`docs/Schema_GPT_Usage_1.1/migrations/Migration_GPT006_12_10_request_outcomes.sql`), opening with its own `kr_schema_migration` row.
- Contracts: `packages/contracts/src/gptOutcomes.ts` (outcomes, their words and advice, the three expected replies, the report shapes, the Tidy test shapes, `gptUnusableReplyMessage`); the three hourly limits default 300, at most 1,000; `NOTE_CLEANUP_TEST_SAMPLE_NOTE`.
- `docs/23_GPT_Failure_Tracking_Plan.md` (new); root `AGENTS.md` 2.77 (its index line); `workers/gpt-workers/README.md` 2.4; `docs/Schema_GPT_Usage_1.1/README.md` 1.5 and `index.html` (GPT006).
- Root `package.json` patch 158. API patch 134 and web patch 700 (their lists).

## Not done

- Checked read-only on Dec 10, 2026: none of the three settings rows (`lk_kr_note_cleanup`, `lk_kr_contact_reading`, `lk_kr_billing_note_ai`) exists in the live `krhomebase`, so the new default of 300 applies with no update.

- Not seen in the browser. The running dev server (started before these edits) served an old copy of `packages/contracts/src/gptOutcomes.ts` (three imports missing; a fresh Vite transform of the same file keeps them), its API port 8788 was not listening, and the browser pane was not signed in. Restart `pnpm dev` (`pnpm stop:ports:all` first) and open Firm Settings → Firm IT.
- The GPT usage table pages and `Schema_GPT_Usage_1.1.sql` do not show GPT006's column and table yet (nor GPT002's, as before).
- Gemini's thinking tokens are reported per try but not priced in the cost.
- No help tour for GPT Performance Reports or the new Firm Settings nav (the requester decides).
- Carried from list 157: the practice account line not seen in the browser.
- Carried from list 156: `signoutAll:hot`, `warn`, `finish` and `cancel` not run yet; the banner says "Server Maintenance"; a hidden tab leaves only at its next call.
- Carried from list 155: Reset practice account; a practice switch in the Tasks list; a test for the practice filter in new reports; Schema 9.0 pages after migration 155; migration 155 and the deploy of API 132 and web 698 if not done yet.

## Immediate (the requester)

1. Migration 155 first, if not applied yet (list 155).
2. Migration GPT006 on `krhomebase_gpt_usage_dev`, then deploy the GPT Worker.
3. Deploy API 134 and web 700 together: `pnpm deploy:hotDelay3`.
