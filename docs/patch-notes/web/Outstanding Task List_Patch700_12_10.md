# Outstanding Task List: Web Patch 700

<small>Version 1.0</small><br>
<small>Updated Dec 10, 2026 9:31pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 700  **Patch date:** 12-10
**Previous list:** `Outstanding Task List_Patch699_12_10.md`
**Same change set:** API patch 134 and repository patch 158.
**Asked for:** see repository list 158; plan `docs/23_GPT_Failure_Tracking_Plan.md`.

## Completed by this patch

- Firm Settings in two groups: `SettingsAreaFrame` takes `groups`; `SettingsSectionNav` (new) is the left nav (184px, a select under 768px, arrow keys, Home and End); `FIRM_SETTINGS_GROUPS` (Firm; Firm IT with Data Import last) and `visibleSettingsGroups` in `settingsAreas.ts`; the address still names the page.
- GPT Performance Reports (`gpt-performance`, super admin): `GptPerformancePage`, `GptFailedReplyView` (the colored reply, missing fields, cut-off mark, advice, what was sent), `GptTidyTestCard`, the rules in `gptOutcomeView.ts`; its IT card on Settings.
- **Report** with the 7-day failure count in both model editors (`GptReportButton`, `gptReportRequest.ts`).
- The hourly limit fields of the three AI cards allow up to 1,000.
- Calls in `features/gpt/api.client.ts`: `fetchGptOutcomes`, `fetchGptFailedRequest`, `testNoteCleanup`.
- Tests: `settings.test.tsx` (the groups, the nav, the page in Firm IT), `gptOutcomeView.test.ts` (new).
- `apps/web/AGENTS.md` 4.58.

## Not done

- Not seen in the browser (see repository list 158).
- Styling decision: new components keep `STYLES` and `LAYOUT_STYLES` maps on `--kr-theme-*` tokens, no CSS file, within the Density Contract; the gateway page's stated exception does not extend to the new page.
- No help tour (the requester decides).
