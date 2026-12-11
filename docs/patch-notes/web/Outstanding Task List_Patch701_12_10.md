# Outstanding Task List: Web Patch 701

<small>Version 1.1</small><br>
<small>Updated Dec 11, 2026 12:54am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 701  **Patch date:** 12-10
**Previous list:** `Outstanding Task List_Patch700_12_10.md`
**Same change set:** repository patch 159 and API patch 135 (needed first, with migration 159).
**Asked for:** see repository list 159; plan `docs/24_AI_Connector_Plan.md`.

## Completed by this patch

- User Settings → Preferences → **AI keys** (`features/ai-connector/components/AiKeysCard.client.tsx`, `features/ai-connector/api.client.ts`; the nav item in `preferencesNav.ts`, the card in `PreferencesPage`): the label with its info mark, how long it lasts, Make key (shown once, Copy, the Claude and ChatGPT steps), the list, Entries (wipe report and removal in `U6ConfirmationDialog`), Revoke, and Everyone's keys for a super admin. Unsaved work (a typed label, a key not yet put away) is reported to the page.
- **Download Claude skill** in the new key's notice (the requester, Dec 11, 2026): builds the person's Claude skill ZIP in the browser (contracts `aiPersonalSkillZip`), named from the label; the steps now name Claude (browser or Desktop app), Claude Code and ChatGPT. Not seen in the browser.
- `WorkstreamAiBadge` ("AI · <label>") in the feed's byline, on a client's WorkStream rows and on the context line.
- IT Overview diagram: `krhomebase-ai-connector` right of the API box (`row: 'side'`), its arrow level into the API, its callers written in its box.
- Tests: `features/ai-connector/aiConnector.test.tsx` (new, 4); the Preferences card count is 13 and the diagram's binding count 8.
- `apps/web/AGENTS.md` 4.59.

## Not done

- Not seen in the browser (the card, the badge and the diagram's new box). The styling follows the `STYLES` and `LAYOUT_STYLES` maps and `--kr-theme-*` tokens, but its spacing was not measured against the Density Contract on screen.
- No help tour for AI keys (the requester decides).
- See repository list 159.
