# Outstanding Task List: Bulk Billing Entry Patch 4

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 2:22am</small>

**Version:** 1.0.0  **Patch:** 4  **Patch date:** 12-03
**Same change set:** repository 106. No API, web or kit change. No migration.

## Completed by this patch

- **Import:** a file can be dropped anywhere on the tool, chosen with a real button, or pasted as text. Before, the file control looked like plain words and nothing could be dropped. A new file asks "Leave without saving?" first when entries are waiting.
- **Instructions:** rewritten in four steps. Every file opens in a pop-up that says what it is: the rules, the reference sheet, the notes, the report and the JSON file. A button copies the message for the GPT.
- **Sandbox:** three practice files on the Import tab, a practice Time & Fees pop-up, and a History that remembers what was saved until the page is reloaded (`src/lib/practice.ts`). Sandbox only.
- **`billing-instructions.md` 1.3:** what the GPT does when a file is missing.
- **Fixed:** the "already in Billing" warning now also reads dates written YYYY-MM-DD.
- Tried in a local sandbox with made-up client 901, in the light and dark themes. Not tried with a GPT or on live data.

## Next (the requester)

1. Commit.
2. `pnpm.cmd run deploy:sandbox`.
3. Later: deploy and register the live copy.
