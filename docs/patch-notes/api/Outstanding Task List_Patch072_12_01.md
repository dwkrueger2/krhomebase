# Outstanding Task List: API Patch 72

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 1:57pm</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 72  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch071_12_01.md`
**Same change set:** repository patch 87 (the GPT Worker and migration GPT005) and web patch 609. No migration on `krhomebase`.

## Completed by this patch

The AI billing note: the requester's plan, approved Dec 1, 2026.

- **`src/features/billing-note/`** (new area; shapes in `packages/contracts/src/billingNote.ts`):
  - `GET /v1/firm/billing-note-ai`, every staff role: the settings and the GPT instructions file.
  - `PUT /v1/firm/billing-note-ai`, super admin: the settings and/or a new instructions file. The earlier file is kept under `history/`, with audit `AI_INSTRUCTIONS`.
  - `POST /v1/workstream/billing-note-suggestion`, every staff role. The model is the person's own, else the firm default.
  - **What it sends:** the built-in frame and the firm's instructions (system); the client and matter, the date of the work, the types and the categories; the client's latest time entries by anyone (Past billing); the WorkStream notes for the months chosen; and the note.
  - **The answer** is read from JSON: description, hours (only when the instructions give guidance), category, and `similarEntries` (a warning).
  - **Records:** one audit row `BILLING_NOTE_SUGGEST` with the choices and counts, never the text.
  - **Hourly limit:** per person (429).
  - **Refusals:**
    - 409: feature off, no model.
    - 404: client.
    - 422: a matter that is not the client's.
    - 502: an unreadable answer, a model failure.
    - 503.
- **`src/platform/aiInstructions.ts`** (new): the only code for the instruction files in R2 (`DOCUMENTS`, `firm-settings/ai-instructions/<name>.md`).
- **The `lookup` row `lk_kr_billing_note_ai`:** on, past entries sent (20), the hourly limit (30). Read field by field.
- **GPT:**
  - `GET /v1/gpt/models` (every staff role): codes and names, never keys or settings.
  - Each connection carries its own `savedSettings` (migration GPT005).
  - `loadConnectionByCode` for features.
- **Preferences:** `aiModelCode` (key `ai`; null means the firm default) and `billingNoteContext` (key `billing-note`).
- **Shared code:** `failure` takes 429.
- **Contracts:**
  - `billingNote.ts`: the shapes, `parseBillingNoteReply` and `TIME_ENTRY_ACTIVITY_CATEGORIES`.
  - `gpt.ts`: `GptModelChoice`, `chooseGptModel`, and `savedSettings` on a connection.
  - `preferences.ts`: the two new preferences.
- `openapi/openapi.json` rewritten. `apps/api/AGENTS.md` 1.72, with a new section, "AI billing note".

### Checks

- `billingNote.test.ts` uses the real GPT Worker, two Gemini models, and a stand-in provider and bucket. It covers:
  - settings per model;
  - the model list;
  - the person's own model;
  - the settings, and the instructions with their history;
  - what is sent, including another person's entry, never another client's, and notes older than the months chosen left out;
  - the audit row and the usage metadata without text;
  - every refusal;
  - the pure rules.
- `gpt.test.ts`: GPT005 in the migration log. `preferences.test.ts`: the two new preferences.
- `pnpm check`: see the final report.
- Not tried against a real model: the provider is a stand-in in the tests.

## Immediate (the requester)

- Deploy after the GPT Worker. Order and commands: `Outstanding Task List_Patch087_12_01.md` (repository).

## Later

- A **Suggest** button inside the billing area's time entry dialog (Billing → Time & Fees). The plan's recommendation, after the sidebar works.
- More instruction files (`AI_INSTRUCTION_NAMES`) for later purposes.
