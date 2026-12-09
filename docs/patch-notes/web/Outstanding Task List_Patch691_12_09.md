# Outstanding Task List: Web Patch 691

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 10:05am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 691  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch690_12_09.md`
**Same change set:** none (web only). No API change, no migration.
**Asked for:** the requester, Dec 9, 2026: "I don't see that the proposed flags under http://localhost:3011/test/note-chips were ever implemented. I really like those flags better than the previous one." Made beside another fork's timer work, touching none of its files.

## Completed by this patch

- **The probable chip is the flag** (`probableChips.ts`, `PROBABLE_CHIP_STYLES` and `PROBABLE_CHIP_PAGE_STYLES`): the tour flag's pennant with its tails on the left (a V cut 5px into the left end, the right end square) and a 1px yellow outline all round, along both tails too. Two layers behind the words (`before:` the line color, `after:` 1px smaller in the fill), each cut by the same `clip-path`; the span has no background or border of its own. The note's HTML is unchanged (the same `data-ws-probable` span), so nothing about saving, the matcher or Entry Context changes.
- It shows wherever `RichNoteEditor` draws a note (the composers, Edit note, a task's description) and in the Tidy with AI preview.
- **The mockup** (`apps/test/note-chips`): the comparison now shows "Before (web patch 687)" (the saw-tooth chip, kept only in `flagChipStyles.ts` as `SAW_CHIP_STYLES`) beside "Built: the flag (web patch 691)" (the real classes). `apps/test/README.md` 1.9.
- `apps/web/AGENTS.md` 4.49 (the probable names bullet).

## Checks

- Seen in the in-app browser on `/test/note-chips`: the built classes draw the flag on the dark Communication Colors and on a light page, at note size and enlarged. Not seen inside a signed-in note editor (the browser's sign-in had ended); typing inside a chip is unchanged code.
- Web type check and tests passed (123 files, 1195 tests, which include the other fork's work in progress).

## Not changed

- `docs/20_Voice_Notes_Plan.md` still describes the chip as "a jagged left edge"; it is the repository track and was left alone to keep this change small.

## Immediate (the requester)

1. Commit. The other fork's timer work is in the same working tree: commit this patch's files on their own (listed in the response), or together with that work.
2. Deploy the web (`pnpm deploy:hotDelay3`). No migration.
