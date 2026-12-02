# Outstanding Task List: Web Patch 615

<small>Version 1.1</small><br>
<small>Updated Dec 2, 2026 11:51am</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 615  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch614_12_02.md`
**Same change set:** repository patch 90. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- **Billing note in the client's WorkStream tab:** a Billing note button on the card beside the list, and on each entry opened in its row (read, edited or added), opens the AI billing note in a pop-out that can be moved and sized. It works from that entry's note.
- **When it shows:** an entry with a note. Not on billing documents KR Homebase sent. While a note is being written and still empty, the button is greyed.
- `PopOutWindow`: a small size, a choice not to close on Escape, and it takes the cursor only once, when it opens.
- `apps/web/AGENTS.md` 3.81.

### Checks

- `billingNote.test.tsx`, `clientWorkstream.test.tsx`; `pnpm check`: see the final report.
- **Not tried in a browser:** the screens need your sign-in.

## Immediate (the requester)

- Restart `pnpm dev`. Open a client, WorkStream tab, open an entry, press **Billing note**, then Suggest. Try it while adding and while editing too.
- Create Billing Entry saves to live billing; press Cancel unless the entry is real.

## Later

- **Tasks:** open on the tagged user's tasks.
- A Suggest button inside the billing area's time entry dialog.
