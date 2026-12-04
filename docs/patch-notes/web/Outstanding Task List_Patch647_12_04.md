# Outstanding Task List: Web Patch 647

<small>Version 1.0</small><br>
<small>Updated Dec 4, 2026 9:39am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 647  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch646_12_03.md`
**Same change set:** repository 115, API 100, web 647. Migration 115.

## Completed by this patch

- Plugins screen: the "Plugin calls" switch (Watch only / Stop plugins; Stop asks first and names how many plugins would stop), the "stopped by KR Homebase" badge with its reason, and a warning before a stopped plugin is turned back on (`OutsideToolsAdmin`, `toolCallWords.ts`).
- The plugin window shows "{plugin} is stopped" or "{plugin} is paused" (with Check again) in place of the plugin (`ExternalToolFrame`).
- Tests: `ToolCallWatchList.test.tsx` (one more), `ToolRegistrationForm.test.tsx` fixture.

## Open

- Not looked at in a browser: the screen needs a super admin's sign-in, and the notices need a stopped plugin on the deployed app.
