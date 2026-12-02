# Outstanding Task List: Web Patch 612

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 10:24am</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 612  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch611_12_02.md`
**Same change set:** repository patch 88 and API patch 75. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- **Check GPT Readiness:** a failed check shows in the same box as a good one, for every provider: Sent, the kind of problem, what to do, the provider's words, the code and request id, Copy JSON. The billing note test shows the same lines.
- **Create Billing Entry:** the pop-up is drawn into the page body, above the "Filter by activity" bar.
- **Response time:** stays beside Suggest again, "7.4 s (model 6.9 s)".
- **User Settings, AI model:** the code is a small fixed-width chip (`AiModelPicker`).
- **Entry Context:** a 3px bar marks each section (teal for the Billing note, blue for each client), taking no space. An info button explains the billing note and opens Preferences.
- `apps/web/AGENTS.md` 3.78.

### Checks

- `gpt.test.tsx`, `billingNote.test.tsx`; all web tests pass.
- **Not tried in a browser:** the screens need your sign-in.

## Immediate (the requester)

1. Restart `pnpm dev` (API and web together: the web expects the new `modelMs`).
2. Look at Preferences → AI model, Entry Context, Create Billing Entry, and Check GPT Readiness on both models.

## Later

- The items in `Outstanding Task List_Patch609_12_01.md`, "Later".
