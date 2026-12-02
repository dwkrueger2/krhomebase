# Outstanding Task List: Web Patch 611

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 9:42am</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 611  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch610_12_01.md`
**Same change set:** API patch 74. Branch `impeccable-11-09`.

## Completed by this patch

- **GPT Model Gateway, readiness result** (`data-kr-element="gpt-readiness-result"`, every editor):
  - `Sent: "..."`: the sentence sent to the model.
  - `Readiness Response: "..."`: the model's reply.
  - A copy button, **Copy JSON response**: KR Homebase's readiness reply as JSON (sent, reply, provider, model, time, tokens, cost). It is not the provider's raw reply, which the Worker does not pass on. Never a key.
- The status line's Copy text carries Sent and Readiness Response too.
- `apps/web/AGENTS.md` 3.77.

### Checks

- `features/gpt/gpt.test.tsx`: the result well, no text returned, and the JSON.
- `pnpm check`: see the final report.
- **Not tried in a browser:** the screen needs your sign-in, and the check calls the live model.

## Immediate (the requester)

1. Restart `pnpm dev` (the API and the web together: the web expects the new `sent` value).
2. GPT Model Gateway → a model → **Check GPT Readiness**; look at the result and press the copy button.
3. Billing Rates → AI billing note → **Test**, with the firm default and then `E6BW5DA`.
4. **Suggest billing note** in Workstream.

## Later

- The items in `Outstanding Task List_Patch609_12_01.md`, "Later".
