# Outstanding Task List: Web Patch 649

<small>Version 1.1</small><br>
<small>Updated Dec 4, 2026 10:36am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 649  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch648_12_04.md`
**Same change set:** web only. Repository and API unchanged.

## Completed by this patch

- **FB-0030, Entry Context (Dan; "the record panel is intrusive here"):**
  - **Client code** (`Client 090` in `entry-context-group`): opens the client's WorkStream tab in a new browser tab. It no longer opens the record panel (`ClientDetail-KRModuleCard`) over the page.
  - **Matter code** (`090.1`): opens the same WorkStream in a new tab, filtered to that matter.
    - The address is `?go=matter&goId=<id>&goClient=<client>&goTab=workstream`.
    - `CodeLinkHost` asks the contact workspace for the WorkStream tab with that matter. Without `goTab` it still opens Projects & Matters at that matter.
  - **A contact's Open icon** (on its line, `entry-context-person`): opens the contact's own page in a new tab instead of the record panel.
  - A person's phones, email and address stay in their line, which opens when the pointer rests on it.
  - **`KRCodeLink` takes `href`:** it then draws an anchor that opens in a new tab. The caller builds the address with the new `recordHref` in `features/code-links/codeAddress.ts`, so `components/` still imports no feature.
- **The client's WorkStream tab: More filters** (`ClientWorkstreamTab`, through `WorkstreamActivityLedger`'s new `moreFilters` slot):
  - The same button and menu as the Workstream section: Entered by, Mentions me, Assigned to me, Has open tasks, and the dates.
  - **Matter** comes first in the menu, only here. It lists the client's matters, `.0` first, one at a time.
    - `matterId` is new in `workstreamFilters.ts`.
    - The `.0` matter also keeps older entries saved without a matter, as the API's matter filter does.
  - The tab already holds every entry, so the filters work in the browser with no spinner.
  - **All** clears them too, and is not lit while one is on.
  - Opening the tab from a matter code starts it filtered to that matter.
- Tests:
  - `recordPanel.test.tsx`: the new addresses.
  - `workstreamFilters.test.tsx`: the matter filter and its `.0` rule.
  - `workstreamEntryContext.test.tsx`: the two codes are new-tab links.
  - `clientWorkstream.test.tsx`: the More filters button and All.
- `apps/web/AGENTS.md` 4.10.

### Checks

- `pnpm check`: see the final report.

## Decided

- **The Matter default** (the requester, Dec 4, 2026: "No, show all matters"): the tab opens with every matter shown, with `.0` listed first in the menu. It opens filtered only when a matter code opened it.

## Immediate (the requester)

1. Commit, then deploy (web only).
2. **Workstream section:** choose client 090.
   - In Entry Context, press `Client 090`. A new tab opens on the client's WorkStream tab, and no panel opens over the page.
   - Press a matter code such as `090.1`. The new tab's More filters reads "More filters · 1", and only that matter's entries show.
   - Rest on a contact's line, then press its Open icon. A new tab opens on that contact.
3. **A client's WorkStream tab:** open More filters, choose a matter and then a person. Press **All** to clear everything.

## Later

- The record panel still opens from codes elsewhere (Tasks, entries, the feed). FB-0030 asked only about Entry Context.
