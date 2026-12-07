# Outstanding Task List: Web Patch 681

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 1:39pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 681  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch680_12_07.md`
**Same change set:** none; web patch 680 and API patch 121 were committed before it (bbfb334). No API change and no migration in this patch.
**Asked for:** the requester, Dec 7, 2026: "Go ahead with stage D. ... when I say fix an issue in the composer, I want this fix to apply to all the composers unless it's a non fit ... hitting backspace on a chip did not delete the chip. Check that potential bug and fix. ... there's no clear or reset composer input button. Something really small to clear the composer area."

## Completed by this patch

- **Backspace and Delete take a whole tag chip, in every note editor** (`RichNoteEditor`, so the Workstream composer, a client's composer, Edit note, a task's description). Chrome left a chip (`contenteditable="false"`) in place. The editor now removes the chip right before the caret (Backspace) or right after it (Delete) as one edit and puts the caret where it was (`chipBesideCaret`, `removeChip` in `workstreamChipInsert.client.ts`). The space after a chip goes first, then the chip. Backspace at the start of a line still joins lines; Ctrl, Alt and Meta keys are left to the browser.
- **Clear** (the eraser icon, after Link on the formatting row, `rich-note-clear`) empties the note as one edit, so Ctrl+Z brings it back. It is greyed while the note is empty. In a composer, emptying the note lets go of the client, lead or matter the note chose, as emptying by hand does (web patch 602). New `eraser` icon in `KRHomebaseIcon`.
- **Stage D1, one composer:** the composer's state, browser draft and save moved unchanged from `CommunicationsPanel` into `useWorkstreamComposer.client.tsx` (types, tasks, client state, client, lead and matter, the matter choices, the parser, `releaseChoices`, the Discard draft question). The panel keeps the list, the status line and what a saved entry does to the list.
- **Stage D2, a client's WorkStream tab writes with that composer:** above the ledger, fixed to the client, in place of the **+ AddActivity** pop-up (the button is gone). It brings the browser draft for that client, slash commands and the help line, the types, tasks, the date of the work and the matter list (the client's matters, `.0` first; no matter chosen saves to the `.0`). While no entry is selected, the card's column shows the composer's Entry Context with its Billing note and New contact box (`emptyDetail` on `WorkstreamActivityLedger`); working in the composer clears the selection, as in the Workstream section. Email, the ledger, in-row editing and the entry dialog for edits stay.
- **Help tours:** the editor tour's flag is on the client tab's composer (`useWorkstreamEditorTour`); its "Where the entry is saved" step now says the client is already chosen on a client's tab. Version not raised.
- `WorkstreamActivityLedger` takes `emptyDetail`: shown in the card's place while no entry is selected (then no row stands in as selected).
- Tests: `chipBesideCaret.test.ts` (8 cases with stand-in nodes: after and before a chip, the space first, through bold, on the chip, never across a line, empty text skipped). The panel and client tab tests pass unchanged.
- `apps/web/AGENTS.md` 4.40 (Communications).

## Checks

- `pnpm check` passed: web 1081 tests, API 1730, and every other package (type check included). Its first run failed one tour test (the "Where the entry is saved" step had 50 words, the most is 40); the step was shortened.
- Browser (`pnpm dev`, client 309's WorkStream tab; nothing saved or sent):
  - The composer sits above the list with Cnt:309, Matter, the eraser after Link, the help line and the editor tour's flag; + AddActivity is gone. The status line reads "New entries go to Client 309; with no matter chosen, to its matter 0."
  - Found and fixed: the ledger always stood the first row in as selected, so the composer's Entry Context never showed. With `emptyDetail` nothing is selected until a row is clicked; working in the composer then shows Entry Context with the Billing note and the client's people.
  - `@@` tagged Client 308 as a chip (the tab's client stayed 309). Backspace took the space, then the whole chip, with the caret in place; Entry Context dropped the tag.
  - Found and fixed: the chip was taken outside the browser's undo. It is now deleted as an edit (`execCommand('delete')` on the chip), and Ctrl+Z brought it back.
  - Clear emptied the note and greyed itself; Ctrl+Z brought the note back.
  - Typed words, reloaded: "Draft restored from 1:37pm" with the words; then Discard (asks first) removed the test draft.
  - The Workstream section still draws its composer with Clear; the requester's draft (`+++`, Internal) was restored unchanged.

## Immediate (the requester)

1. Commit.
2. Deploy: `pnpm deploy:hotDelay3` (it carries API patch 121 too if that is not live yet). No migration.
3. On krhomebase.com: in a note, tag a client with `@@`, then press Backspace twice (the space, then the chip); press the eraser to clear the note and Ctrl+Z to bring it back; open a client's WorkStream tab and write an entry in the composer above the list.

## Open

- **Decision (help tour):** the editor tour's words changed; raising its version (so people see it again) is the requester's choice.
- `WorkstreamEntryDialog` still has its create mode (`activity={null}`, `onCreate`), now used by no screen. Remove it, or keep it for later; the requester's choice.
- Entry Context layout polish on the client tab (from list 680).
- From list 680: the feed tour's version; Leads has no tour; the contact editor's tour does not name the Lead search.
- From lists 678 and 676: the change feed for WorkStream, Tasks and Notes, the Account people and Help tab tours, and a Joint account choice in the create editor.
