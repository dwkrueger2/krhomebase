# Outstanding Task List: Web Patch 607

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 10:24am</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 607  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch606_12_01.md`
**Same change set:** API patch 71 and repository patch 86. Branch `impeccable-11-09`.

## Completed by this patch

The requester (Dec 1, 2026): a seven-character id like the WSIDs, a firm default model with a shield in the Models in use list, "Set as default" under "Enabled for application modules", and this user story:
- tick Set as default on Model 1 and save;
- tick it on Model 2 and save: a pop-up warns of changing the default from Model 1 to Model 2, with Yes, Save without Changing Default and Cancel save;
- leaving with unsaved changes in the editor warns.

- **The GPT code:** both editors' headers show "GPT code: K7P2QX4" with Copy (and "· firm default" on the default), from the connection's `gptCode` (`GptEditorIdLines`).
- **The shield:** the Models in use list draws a Signal Orange shield beside the pencil on the firm default's row. Every other row keeps the same space empty, so the pencils line up. The Actions column is 96px.
  - New `shield` icon (a shield with a check) in `KRHomebaseIcon`, with the `Shield` shortcut.
- **Set as default:** a check box under Enabled in both editors (`GptDefaultSwitch` in `GptEditorParts`). It is part of the form, so ticking it lights Save Settings and Discard Changes, and leaving asks.
- **Saving** (`useGptGateway`):
  - **No earlier default, or the box unticked on the default:** Save Settings saves the settings, then the default (`setGptDefault`, PUT /api/v1/gpt/default).
  - **Newly ticked while another connection is the default:** "Change the default model?" names both models.
    - **Yes:** save and move the default.
    - **Save without Changing Default:** save the rest, the box unticked.
    - **Cancel save:** nothing is saved, and the changes stay.
  - **Switching models:** the switch dialog's Save Changes asks the same question first, then opens the chosen model.
  - **After a move:** the earlier default loses its shield on the page at once.
- **Leaving:** closing or reloading the browser tab with unsaved work shows the browser's own warning (`useUnloadWarning`). The Settings tabs, Back, Log out and choosing another model already asked (web patch 606).
- **Docs:** `AGENTS.md` (web) 3.73.

### Checks

- `gpt.test.tsx` has two new tests:
  - one shield in the ledger, "Set as default" ticked and placed under Enabled, and the GPT code and "firm default" lines in both editors;
  - the box counts as a change of the form.
- `pnpm check` passes (API 1310, web 726). A WorkStream comment test failed once (two comments saved in the same moment came back in either order); it passed on three separate runs and the full re-run.
- Checked in the browser pane after migration GPT004 and the Worker were live:
  - The connections show their codes (E6BW5DA, 3LXI43O).
  - Gemini 3.7 Flash, saved as the default by the requester, has the shield and "· firm default".
  - Ticking and clearing Set as default lights and greys Save and Discard.
  - On gpt-6.2-sol, ticking Set as default and clicking Save Settings showed "Change the default model?" with both names and Yes, Save without Changing Default and Cancel save.
  - Cancel save saved nothing, kept the tick, and left the shield on Gemini. Discard Changes then cleared the tick.
- Not clicked live: Yes and Save without Changing Default (they write). The API tests cover the move of the default.

## Immediate (the requester)

- Commit with API patch 71 and repository patch 86. Deploy after migration GPT004 and the GPT Worker.

## Later

- A person's own GPT model choice (User Settings → Preferences), falling back to the firm default. Not built.
