# Outstanding Task List: API Patch 134

<small>Version 1.0</small><br>
<small>Updated Dec 10, 2026 9:31pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 134  **Patch date:** 12-10
**Previous list:** `Outstanding Task List_Patch133_12_10.md`
**Same change set:** repository patch 158 (the GPT Worker, migration GPT006) and web patch 700.
**Asked for:** see repository list 158; plan `docs/23_GPT_Failure_Tracking_Plan.md`.

## Completed by this patch

- `platform/gptWorkerClient.ts`: the new commands and fields. `platform/gptGenerate.ts`: `expect` (the purpose's expected reply by default; `null` for none), `retry`, the deadline (the client's wait less 2 seconds, at least 5), and `outcome`, `attempts`, `finishReason` and `mismatches` in the result; `reportGptRefusal` (never throws).
- Tidy with AI, Read with AI and the AI billing note: the reply is read before the audit row; a failed request's row is marked `failed` and left out of the hourly counts; a reply the Worker passed but the feature refused is reported in the background (`waitUntil`); the person sees `gptUnusableReplyMessage` (cut off, no text, wrong form). Limits default 300, at most 1,000.
- `POST /v1/firm/note-cleanup/test` (super admin): the Tidy test, no retry, audit `NOTE_CLEANUP_TEST`, not counted.
- `GET /v1/gpt/outcomes` and `GET /v1/gpt/outcomes/{requestId}` (super admin, closed to tools, write nothing).
- Tests: `gpt.test.ts` (seven new: structured success, the cut-off retry, a kept mismatch, no retry and a structured-output refusal, a provider error's row, the refusal report and the report routes with 403, pruning), `noteCleanup.test.ts`, `billingNote.test.ts`, `contactReading.test.ts`. The whole API suite: 1,848 passed.
- `pnpm openapi` and `pnpm tool-calls` run; no route open to tools changed (call numbers unchanged; the `tool-calls.json` change is API patch 133's).
- `apps/api/AGENTS.md` 2.28.

## Not done

- See repository list 158.
