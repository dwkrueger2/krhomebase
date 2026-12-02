# Outstanding Task List: Web Patch 610

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 5:37pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 610  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch609_12_01.md`
**Same change set:** API patch 73 (the billing note test). Branch `impeccable-11-09`.

## Completed by this patch

- **Firm Settings → Billing Rates → AI billing note → Test** (super admin; `data-kr-element="billing-note-ai-test"`). It opens `BillingNoteTestDialog` (`data-kr-id="billing-note-test-dialog"`):
  - **Model:** the firm default (named), or any model on the GPT Model Gateway. A model KR Homebase cannot call is listed but cannot be chosen.
  - **Choices:** the date of the work, and **Sample past entries** (three made-up entries; one sounds like the sample note).
  - **The note:** starts as the sample note and can be edited; **Sample** puts it back.
  - **Send:** waits with the seconds counted ("Waiting for ... 12s").
  - **The answer:** the suggestion as Entry Context would show it, with Similar warnings; the model and route; tokens and cost; the model's time and the total; the reply exactly as written; and "What was sent" (system and user messages).
  - **A failure:** shows its sentence, the GPT Worker's code and the request id, for example "took more than 90 seconds (BILLING_NOTE_MODEL_UNAVAILABLE · GPT_WORKER_TIMEOUT · request ...)".
- **Entry Context → Suggest billing note:**
  - The seconds count beside the spinner ("Asking... 12s").
  - Each press and its outcome are logged with `L` (code, reason, request id; never the note).
  - A model failure now shows the API's own sentence, which says why, instead of a general one.
- `BillingNoteApiError` carries `detail` (the API's reason code) and `requestId`.
- `apps/web/AGENTS.md` 3.76.

### Checks

- `features/billing-note/billingNote.test.tsx`: the failure line, the seconds and cost text, and that the dialog draws nothing while closed.
- `pnpm check`: see the final report.
- **Not tried in a browser:** the screen needs your sign-in, and Send calls the live model.

## Immediate (the requester)

1. Restart `pnpm dev` (or deploy), then Firm Settings → Billing Rates → AI billing note → **Test**.
2. Press **Send** with the firm default.
3. Read the answer:
   - **It answers:** check the description, the hours (only with guidance in your instructions), the category and the Similar line. "Time" shows how long the model took.
   - **It fails:** the code says why:
     - `GPT_WORKER_TIMEOUT`: the model is too slow; lower its Thinking level on the GPT Model Gateway.
     - `PROVIDER_HTTP_...`: the provider refused the request (key, quota, model id).
4. Try the other model (`E6BW5DA`, the Cloudflare AI Gateway).
5. Then try **Suggest billing note** in Workstream again. The seconds counter shows it is waiting.

## Later

- The items in `Outstanding Task List_Patch609_12_01.md`, "Later".
