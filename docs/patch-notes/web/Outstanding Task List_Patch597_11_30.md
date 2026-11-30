# Outstanding Task List: Web Patch 597

<small>Version 1.0</small><br>
<small>Updated Nov 30, 2026 5:02pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 597  **Patch date:** 11-30
**Previous list:** `Outstanding Task List_Patch596_11_30.md` (not committed yet)
**Same change set:** none. Web only: no API change and no migration. Branch `impeccable-11-09`.

## Completed by this patch

- **The side card steps aside (the requester, Nov 30, 2026: "That's too redundant"):**
  - **When:** on the client tab, while any row shows its entry in place, the selected entry's side card (`workstream-summary-card`) is not drawn and the rows take the whole width. An entry is in place when its row is expanded or opened by Open full view, Edit note or a double-click.
  - **After:** the card returns when the rows fold. The remembered Hide choice is unchanged.
- **The matter is named once (the requester):**
  - **The context line** of the full view carries the matter's title ("Client 090 · Matter 090.0 Client General Matter · Phone call · WSID ..."; `withMatterTitle`).
  - **The matter box** that repeated it under the line is gone, both in place and in the pop-up.
- **Chip tips name the client (the requester: the `##` link should say "Open Client 090 Best In Class"):**
  - **New chips:**
    - a client tag reads "Open Client 090 Best In Class";
    - a matter tag reads "Open Client 090 Best In Class · Matter 090.0 · Client General Matter".
  - **Chips already in saved notes:** they get the same tip when drawn, from the contact list (`retitleWorkstreamTagChips`). This covers notes saved before patch 596 and works in the feed, the full view and the side card. A record the list does not know keeps its stored tip.
- **The feed opens entries in place (the requester: "the main workstream note is still using the pop ups"):**
  - **The tools:** each feed entry has Open (its full view in place of its bubble) and Edit (straight to the editor), and a double-click opens it too. It is the same in-place view as the client tab: Save, Reassign and, for a super admin, Delete entry.
  - **One at a time:** opening another entry while the open one holds an unsaved change asks "Leave without saving?" first.
  - **Data:** each feed entry now carries its record (`CommunicationEntry.activity`).
  - **Still a pop-up:** the WSID link (the "Following a code" rule) and the row's own Reassign picker.
- **Tests:**
  - `clientWorkstream.test.tsx`: the side card steps aside, and the matter is named once.
  - `communications.test.tsx`: a feed entry opens in place.
  - `workstreamTags.test.tsx`: the new tips, and the tips drawn onto older saved chips.
- `apps/web/AGENTS.md` 3.64.

### Checks

- `pnpm check`: see the final report.
- **Tried by Claude in the browser pane, signed in, without saving anything (Nov 30, 2026):**
  - **Feed:** the newest entry's saved `090.0` chip reads "Open Client 090 Best In Class · Matter 090.0 · Client General Matter". Open showed the entry in place (`workstream-entry-inline-PWS6WXE`) with no pop-up and the matter on one line.
  - **Leave without saving?** The pencil opened the editor. After a word was added to the title, Open on the next entry asked the question. Leave opened the next entry, and the first was unchanged. Close folded it.
  - **Client 090's tab:** the side card was shown, then hidden after Open full view, back after Close, and hidden again while a row was expanded. The chip tip matched the feed's. Folding the row brought the card back.
  - **Not tried:** saving or deleting in place (both write the live database).

## Immediate (the requester)

1. Commit with web patches 592 to 596, API patch 62 and repository patch 81, then run `pnpm.cmd deploy:hot`.
2. Check, signed in:
   - **Feed:** press Open and Edit on an entry. Save a small change in place.
   - **Client tab:** expand a row. The side card steps aside, and the matter shows once.
   - **Tips:** hover a `##` chip in an older note. It names the client.

## Later

- The rest of the WorkStream usability review (A2, A3, B2, B3, C2, C4, D2 to D4, E, F), as listed in `Outstanding Task List_Patch596_11_30.md`. D1 (edit on feed rows) is done by this patch.
