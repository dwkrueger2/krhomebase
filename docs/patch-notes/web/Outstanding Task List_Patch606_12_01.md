# Outstanding Task List: Web Patch 606

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 8:48am</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 606  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch605_12_01.md`
**Same change set:** API patch 70 and repository patch 85 (Remove Saved Key). Branch `impeccable-11-09`.

## Completed by this patch

The requester asked (Dec 1, 2026):
- INFO with no icon, the word only, dark orange with white text;
- Save Settings only when the form changed, greyed again when a value is set back;
- a Discard Changes button;
- choosing another model with changes asks to save or discard, and does not switch until answered;
- Remove Saved Key.

### INFO button

- No icon, the word "INFO" only.
- White on dark orange: Signal Orange mixed with 22% black, Signal Orange on hover.

### Changes are compared with what was saved (the Unsaved Changes Standard)

In `useGptGateway.client.ts`:
- **The saved form:** each connection keeps the form it was saved with (`savedForms`; before any save in this session, what the gateway reported).
- **Changed or not:** `settingsSaved` is true while the current form (model id, settings and non-secret credential values) equals it.
  - `formChanged` and `formSnapshot` in `gptGatewayRows.ts` compare by content, not key order.
  - A typed key is unsaved work (`hasUnsavedWork`), but Save Settings does not save it; it has its own save.
- **The buttons** (`GptDenseEditorParts`), in both dense editors:
  - **Save Settings** (Update Settings on Gemini) is greyed while nothing changed and Signal Orange with white text once something differs.
  - **Discard Changes** puts every field back to the saved form and clears a typed key. It is live only when there is something to discard.
- **Choosing another model with unsaved work** does not open it. `U6ConfirmationDialog` asks "Save changes first?":
  - **Save Changes:** saves the form, and a typed key, then opens the chosen model.
  - **Discard Changes:** drops the changes, then opens it.
  - **Stay:** keeps the open model and its changes.
- **Other ways out:** the page reports to `useReportUnsavedChanges`, so the Settings tabs, Back and Log out ask too.
- **Before this patch:** any edit marked the form unsaved for good, so a value set back still showed as a change.

### Remove Saved Key

- **The button:** beside "Use a saved provider key" while a key is saved (outlined in the danger color).
- **It asks first:** "Remove the saved key?".
- **Then:** `removeGptCredential` (`DELETE /api/v1/gpt/credentials`, API patch 70) removes the key. The connection reads "Off: the Workers AI binding" again and the key fields are greyed.

### Tests

`gpt.test.tsx` has two new tests:
- the form comparison: a value set back, key order, a typed key, the model and a config value;
- the buttons: Save and Discard live when changed and greyed when not, INFO as the word only, Remove Saved Key only with a saved key.

The 603 test now checks that Save is disabled instead of reading "Settings saved".

### Checks

- `pnpm check` passes (API 1303, web 724). `wrangler deploy --dry-run` of the GPT Worker: 59.14 KiB.
- Seen in the browser pane (local edits only, nothing saved):
  - INFO is the word only, white on dark orange.
  - Save Settings and Discard Changes are greyed on load.
  - Max output tokens 2048 lights Save (Signal Orange) and Discard; typing 1024 back greys both.
  - With a change, choosing Gemini 3.7 Flash showed "Save changes first?" and kept the gateway editor open. Discard Changes opened Gemini, and the gateway form was back at 1024 and clean.
- Not tried live: Remove Saved Key. No key is saved, and the deployed GPT Worker does not have the command yet; the API tests cover it.

## Immediate (the requester)

- Commit with API patch 70 and repository patch 85.
- Deploy in this order: the GPT Worker (repository patch 85), then the API and web (`pnpm.cmd deploy:hot`).

## Later

- The gateway keeps one set of saved settings for the whole application (`gpt_approved_application`). Saving one model's settings replaces another's, so after a reload the other model shows defaults.
  - Settings per connection would need a Worker and schema change.
