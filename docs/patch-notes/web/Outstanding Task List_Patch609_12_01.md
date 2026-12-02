# Outstanding Task List: Web Patch 609

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 1:57pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 609  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch608_12_01.md`
**Same change set:** API patch 72 and repository patch 87 (the AI billing note). Branch `impeccable-11-09`.

## Completed by this patch

- **Entry Context: the Billing note block** (`features/billing-note/components/BillingNoteSuggestBlock.client.tsx`), shown while a client is chosen:
  - **Choices:** Past billing and Notes (None, 1, 3, 6 months, All). Your last choice is kept as a preference.
  - **The model** that will answer: yours, or the firm default.
  - **Suggest billing note**, then the editable description, hours and category, and "Similar: the entry on <date> ... Please review." These never stop you.
  - **Copy.**
  - **Create Billing Entry** opens the billing area's own time entry dialog, filled in:
    - the composer's matter, else the `.0`;
    - the date of the work;
    - the description, category and hours;
    - you, at your default rate.
  - The dialog opens with Save Changes showing; nothing is saved until you press it. A billing reader is told to copy instead.
- **`EditTimeAndFeeDialog` `prefill`:** a new entry's best-guess values; the form opens dirty.
- **Firm Settings → Billing Rates → AI billing note** (`BillingNoteAiCard`):
  - **Settings:** On, Past entries sent, Limit an hour. A super admin changes them; Save Changes is Signal Orange.
  - **GPT instructions:** Show (drawn as Markdown), Download .md, and Upload .md for a super admin, after "Replace the GPT instructions?".
- **User Settings → Preferences → AI model** (`AiModelPreferencesCard`): your model or the firm default. It says which model is used now, and falls back to the firm default when your model is gone.
- **GPT Model Gateway:** each model shows its own saved settings (`savedSettingsFor`). Setting the default keeps them.
- **`@@` lists users too:** a user chip opens Tasks and never sets the entry's client. The new code kind is `user` ("Following a code" table). The composer prompt reads "@@ client or user".
- The activity categories now come from the contracts (`TIME_ENTRY_ACTIVITY_CATEGORIES`).
- `apps/web/AGENTS.md` 3.75.

### Checks

- New tests:
  - `features/billing-note/billingNote.test.tsx`: the date of the work, the matter a new entry goes on, the instructions line, the AI model hint.
  - `timeEntryChoices.test.tsx`: a prefilled dialog.
  - `workstreamTags.test.tsx`: users under `@@`.
- `pnpm check`: see the final report.
- **Not tried in a browser.** The screens need your sign-in, and Suggest calls the live GPT Worker; a saved entry is a real time entry.

## Immediate (the requester), after the deploy in `Outstanding Task List_Patch087_12_01.md`

1. **Firm Settings → Billing Rates → AI billing note:**
   1. Upload `billing-note.md`. Say there:
      - the firm's description style;
      - when and how to estimate hours (without guidance the model suggests none);
      - what counts as a duplicate.
   2. Check that Show draws it.
2. **User Settings → Preferences → AI model:** check the list and the "Used now" line.
3. **Workstream:**
   1. Choose a client, write a note, and press **Suggest billing note** (try Past billing on and Notes 3 months).
   2. Check the description, hours and category, and any Similar line.
   3. Press **Create Billing Entry**. The dialog opens filled in; Save Changes saves the entry on that client's Time & Fees.
4. **`@@`:** type a staff name or staff code. A user is listed, and the chip opens Tasks.

## Later

- **Tasks:** open on the tagged user's tasks (a user filter on Tasks; the requester, Dec 1, 2026: "Tasks will have to be modified but that is later").
- A Suggest button inside the billing area's time entry dialog.
- The billing note in the client tab's WorkStream and the entry dialog (Entry Context is in the Workstream section only).
