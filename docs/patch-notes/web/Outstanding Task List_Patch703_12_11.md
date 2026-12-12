# Outstanding Task List: Web Patch 703

<small>Version 1.3</small><br>
<small>Updated Dec 11, 2026 2:18pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 703  **Patch date:** 12-11
**Previous list:** `Outstanding Task List_Patch702_12_11.md`
**Same change set:** repository patch 161 (`docs/25_AI_Entry_Chips_And_Links_Plan.md`) and API patch 137. Needs migration 161.
**Then asked for:** the requester, Dec 11, 2026: "Let's go ahead and implement this", with no safety service and "I want to make sure that it can copy".
**Asked for:** the requester, Dec 11, 2026: "give me some ideas on where the links show. Maybe build a prototype on the test route to give me a mock-up of what that would look like. Don't implement anything".

## Completed by this patch

- `apps/test/ai-entry-links/AiEntryLinksMockupPage.client.tsx` (development only, `/test/ai-entry-links`): one made-up AI entry (the real `WorkstreamAiBadge` and `KRCodeLink`s for Client, Matter, Task and WS) with three sample links drawn four ways: a "Files and emails" list under the note, inside the sentences, numbered notes, and a link count in the header. No link leaves the page (a click writes the address it would open). Under them, what the AI would say: the confirmation with the entry's address, the out-of-date skill notice, a refused link. Light and dark switch.
- **Changed to the chosen design** (the requester, Dec 11, 2026: "list this under the note, but can I have a little wire connector things just like we do with the task? ... I do not like it inside the sentences. I do like the link counter in the item 4"): the page now draws one design, twice (folded as in the feed, open as in the full view): the "3 links" count with the `chevron` in the header folds and opens the list under the note, each link on a line joined by `EntryTasks`' wire. The ways inside the sentences and numbered notes are removed.
- **Web pages** (the requester, Dec 11, 2026: no "Trust this site" list, a safety service check, no leave dialog, a new window cut off from KR Homebase): a web page among the sample links with "Checked" (shield) or "Not checked" (yellow warning) and its hover; a card with the four rules, the two saved states and a refused page; the AI's words for a flagged page. A click reports what it would do (check first when not checked; a new window with noopener and noreferrer).
- **Built:** `features/communications/components/AiEntryLinks.client.tsx`: the link count in the feed's entry header, the wired list under the note with Copy on each link, always open in the entry's full view. `readGo` takes `go=workstream`, and the code-link host opens that entry in the record panel. Tests: `aiConnector.test.tsx`, `recordPanel.test.tsx`.
- The page `/test/ai-entry-links` draws the real components and the API's own check; the safety service's card is gone. Checked in the built-in browser: the list draws and folds, Copy copies the address, no console errors.
- `apps/web/AGENTS.md` 4.64; `apps/test/README.md` 2.1.
- `apps/web/app/test/ai-entry-links/page.tsx`: the door (lazy import in development, `notFound()` otherwise).
- `apps/test/route/TestIndex.client.tsx`: the list item and link card. `apps/test/README.md` 2.0: the row in "Screens here now".
- Checked in the built-in browser under `pnpm dev`: both entries draw with the wire, the link count opens and folds its list, a link click only writes its address, no console errors. Web type check and tests (1,235) passed; the other packages were not changed and not rerun.

## Removed from the previous list

- "Cannot make another key" and "Not seen in the browser" (patch 702): fixed in that patch and since deployed and used by the requester.

## Not done

- Not seen on the real WorkStream with a saved AI entry: the local API was not running and migration 161 is not applied. The requester checks it under `pnpm dev`.
- Drive and Docs have no icon of their own (`note` stands in); plan docs/25 stage 6.
- Remove `apps/test/ai-entry-links` and its door once the requester has checked the real screen.
- The other `U6ConfirmationDialog` uses keep the shared marker until their screens are next worked on.
- Open question from Dec 11, 2026: should a recorded spoken guide always start in its recorded voice, even when the browser has a saved browser voice (`useNarration.client.ts`)?
