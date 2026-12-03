# Outstanding Task List: API Patch 96

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 2:03pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 96  **Patch date:** 12-03
**Previous list:** `Outstanding Task List_Patch095_12_03.md`
**Same change set:** repository 110, API 96 (API 95 and web 644 are a separate change: invitations and sign-in). No kit or tool change. No migration.

## Completed by this patch (the requester, Dec 3, 2026)

- Stage 1 of keeping tools safe (`docs/05_Outside_Tools.md`, section 4a): `callNumber` on all 64 calls open to tools, all at 1.
- `openapi/tool-calls.json` (`pnpm tool-calls`): each call's number, permission, tables and fields. The tables are read from the source.
- `src/platform/toolCallChanges.ts`: the log of changes, empty so far.
- `test/toolCalls.test.ts`: 106 tests. Tried on the real code and put back: a call closed, a permission changed, a number raised without an entry, a stricter `hours`, a reply field removed (all refused), an optional field added (accepted).

## Limits

- It cannot see a changed meaning or a rule made stricter in code. The number is raised by hand.
- Tables only, not columns. Columns come with stage 4.
- Tables reached through another Worker are not listed.

## Next

- Stages 2 to 6.
- No call behaves differently, so no deploy is needed for this patch; it goes out with the next one.
