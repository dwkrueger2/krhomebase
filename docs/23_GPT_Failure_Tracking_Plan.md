# GPT Failure Tracking Plan

<small>Version 1.0</small><br>
<small>Updated Dec 10, 2026 9:31pm</small>

Repository patch 158, API patch 134, web patch 700, GPT migration GPT006. Built; not yet deployed.

## 1. What was asked

The requester, Dec 10, 2026, after Tidy with AI answered "The AI model did not answer in the expected form. Try again, or choose another model.": "Are we tracking this error or have a way of reviewing the error so that we are not wasting GPT requests?"

Before this work the cost of every request was kept (the GPT usage row), but a failure was recorded as a success, counted toward the hourly limit, and its reply was thrown away. Nothing told the person why the model failed, and nobody could look at what it wrote. The failure came mostly from Gemini Flash.

## 2. The requester's decisions (Dec 10, 2026)

1. **The GPT Worker does the logging**, apart from the rest of the code: "Maybe the GPT worker could receive and record an error response?"
2. **The schema check is in the Worker.** A request names the reply it expects (a JSON Schema, for example the shape Tidy expects back); the Worker sends it out and measures whether the reply matches: cut off by the output limit, no text, not JSON, the wrong form.
3. **Keep failed replies for 7 days**, with what was sent, "not overloading the database, but keep the data long enough that developers can be warned".
4. **Retry once** automatically.
5. **Failures do not count toward the hourly limits.** The defaults become 300 an hour for Tidy with AI, Read with AI and the AI billing note; the most a super admin may set is 1,000. Bulk billing (`standalone-sdk-tools/bulk-billing-entry`) does not call the billing note route, so 300 is enough.
6. **Super admins only** see the report and the kept replies, not Internal Developers.
7. **Color tools** show how a reply does not match, not a sentence saying it does not.
8. **The Worker generates the report.** A **Report** button on each model editor (`data-kr-element="gpt-model-editor"`) opens that model's report, and the report is its own page in Firm Settings, **GPT Performance Reports**, not on the Reports tab ("more of a diagnostic issue").
9. **A Tidy test page:** yes.
10. **Firm Settings is regrouped** like User Settings: few top tabs, a left nav. **Firm**: Firm Profile, Employee Policies, Billing Rates, Employee Documents, Users (Edit User after it). **Firm IT** (super admin): GPT Model Gateway, GPT Performance Reports, Stripe Payment Configuration, IT Overview, and Data Import last.

## 3. What was built

### 3.1 GPT Worker (`workers/gpt-workers/gpt-models-worker.ts`) and GPT006

- Every `GENERATE` names its expected reply (`expect`; the API sends the purpose's schema from contracts `GPT_EXPECTED_REPLIES`, or none). The Worker asks the provider for structured output where it can, reads the finish reason, and judges the reply: `success`, `cut_off`, `empty`, `not_json`, `schema_mismatch`, `provider_error`, `timeout` (contracts `GPT_OUTCOMES`). Only a missing required field, or a wrong type on a required path, makes a reply unusable; other mismatches are warnings.
- **Retry once:** a provider that refuses structured output is asked again without it; an unusable reply is asked again once, with a cut-off reply's output limit doubled (at most 16,384), and only while half the deadline is left. Tokens are summed over the tries and one usage row is written, with the tries in `outcome_detail`.
- **Kept replies:** a failure's reply (20,000 characters at most), the messages sent (60,000), the schema and the mismatches go to `gpt_failed_reply`, deleted after 7 days, and never more than 500 rows.
- **The API's own refusals:** a reply the Worker found usable but KR Homebase's checks refused (Tidy lost a token, made up a number) is reported back with `REPORT_OUTCOME`, so the report shows it as `refused`.
- **The report:** `REPORT_OUTCOMES` (per model, 1 to 7 days) and `READ_FAILED_REPLY`.
- **Migration GPT006** (`docs/Schema_GPT_Usage_1.1/migrations/Migration_GPT006_12_10_request_outcomes.sql`): `gpt_usage.outcome_detail`, the index on status and time, and the table `gpt_failed_reply`.

### 3.2 API (patch 134)

- `generateGptText` sends the expected reply and the deadline and answers the outcome, the tries, the finish reason and the mismatches. A failed request's audit row is marked `failed` and is left out of the hourly counts.
- The three limits default to 300, at most 1,000.
- `GET /v1/gpt/outcomes` (days, optional `gptCode`) and `GET /v1/gpt/outcomes/{requestId}`, super admin.
- `POST /v1/firm/note-cleanup/test`, super admin: the Tidy test, no retry, not counted.
- The person sees a plain sentence for each failure (contracts `gptUnusableReplyMessage`: cut off, no text, wrong form).

### 3.3 Web (patch 700)

- Firm Settings: two top tabs, **Firm** and **Firm IT**, each with a left nav (`SettingsSectionNav`; `FIRM_SETTINGS_GROUPS`). The address still names the page (`?firmSettingsSection=`), so every old link opens its page.
- **GPT Performance Reports** (`GptPerformancePage`): the models (requests, failures and share, each outcome as a colored count, tokens and dollars spent on failures, the last failure), the newest failures with their tries, and **View** for a kept reply (`GptFailedReplyView`): the reply printed again with each mismatched line red (could not be used) or amber (warning) and the problem at its end, the missing fields listed, a cut-off reply marked where it stopped, the advice for the outcome, and the messages sent and the schema, folded.
- **Tidy test** (`GptTidyTestCard`): a made-up sample note, any model or the firm default, Send, and the answer with the same colored reply.
- **Report** on both model editors (`GptReportButton`), with the model's 7-day failure count, opening the report on that model.
- An IT card for GPT Performance Reports on the Settings page.
- The three hourly limit fields allow up to 1,000.

## 4. Deploy order

1. Migration GPT006 on `krhomebase_gpt_usage_dev`.
2. The GPT Worker.
3. API 134 and web 700 together (`pnpm deploy:hotDelay3`).

A settings row that holds an explicit older limit keeps it: the new default applies only where none was saved. Checked read-only on Dec 10, 2026: none of the three rows (`lk_kr_note_cleanup`, `lk_kr_contact_reading`, `lk_kr_billing_note_ai`) exists in the live database, so 300 applies with no update.

## 5. Not done

- Gemini's thinking tokens are reported in the tries but not priced in the cost (the saved rates have no thinking rate).
- The report is not seen in the browser yet: the running dev server held an old copy of the contracts, and the browser pane was not signed in.
- No help tour for GPT Performance Reports (the requester decides).
