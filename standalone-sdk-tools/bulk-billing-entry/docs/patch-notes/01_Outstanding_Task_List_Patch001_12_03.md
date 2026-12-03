# Outstanding Task List: Bulk Billing Entry Patch 1

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 1:02am</small>

**Version:** 1.0.0  **Patch:** 1  **Patch date:** 12-03. Kit 1.3.0.

## Completed

- The tool: Instructions, Import and History tabs; sandbox and live builds; the Worker; icons; GPT instructions with the compliance report; example file.

## Checked (local copy of the sandbox, made-up data, Dec 3, 2026)

- Broken JSON, another format, an unknown client, Billed, a wrong amount, another client's matter, an unreal date, an unknown field, a missing rate, a different client name.
- The warning must be ticked before saving. Three entries saved, one failed after three tries and was offered for retry, the three were deleted, the history showed a batch and refused to delete an entry on an invoice.
- Light and dark. Both builds and a deploy dry run. The Worker refuses the wrong build.
- Type check passes. There are no automatic tests for this tool (`../AGENTS.md`: none unless asked for).

## Not checked

- Continuing an earlier batch, and the "used before" warning, in the browser: the sandbox keeps nothing. KR Homebase's side is covered by `toolEntries.test.ts` there.
- Anything on live data. Do the first live use with one small entry on a test client, then delete it.

## Open

- The firm's own billing rules and the John Harris sample were not supplied yet. Make a JSON file from them with the GPT and adjust `billing-instructions.md` where it falls short. Keep client data out of this folder.
- This Worker is not in KR Homebase's IT Overview catalog, because the tool must not touch the other code. The requester decides.
