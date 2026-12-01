# Outstanding Task List: Web Patch 601

<small>Version 1.0</small><br>
<small>Updated Nov 30, 2026 10:55pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 601  **Patch date:** 11-30
**Previous list:** `Outstanding Task List_Patch600_11_30.md`
**Same change set:** API patch 66 (`docs/patch-notes/api/Outstanding Task List_Patch066_11_30.md`). No migration. Branch `impeccable-11-09`.

## Completed by this patch

- **Entry Context (the requester, Nov 30, 2026):** the panel beside the Workstream section's composer is back (`CommunicationAttributionPanel`, `data-kr-id="communication-attribution-panel"`, 300px, on screens 1024px wide and wider).
  - **What it lists:**
    - the client chosen in the composer, and its matter;
    - the clients (`@@`), matters (`##`) and non-client contacts (`!!`, `$$`) tagged in the note;
    - for each: the client's own contacts, their related contacts and businesses, and a business's point of contact and registered agent, each with phone, email and address.
  - **Where it comes from:** the browser's contact list only, with no API call (`workstreamEntryContext.ts`). A lead chip is not listed, because the lead's details are not in the contact list.
  - **Copy** puts the row on the clipboard.
  - **Insert** copies it and puts it into the note at the caret (`workstreamInsert.client.ts`). The editor used last takes it; it keeps its caret while you click in the panel.
    - a name goes in as a chip that opens the record;
    - a phone as `(972) 555-0100`;
    - an email as a lower-case `mailto:` link;
    - an address on one line.
  - The client and matter codes are `KRCodeLink`s.
  - The panel's state changes only when the note's chips change (`workstreamNoteChipKey`), so typing does not redraw the feed.
- **Billing Rates card:**
  - the headings are centered;
  - Remove sits in a firm class's Kind cell, so built-in rows no longer leave a fifth column empty;
  - an editable Rate shows its box, so it reads as a field;
  - a built-in class keeps its name: the name is read-only, its tip says so, and the contracts restore it (API patch 66).
- Tests: `features/communications/workstreamEntryContext.test.tsx` (new, 6 tests). `communications.test.tsx` now expects the empty Entry Context.
- `apps/web/AGENTS.md` 3.68 (Billing Rates; Client WorkStream tab, Entry Context).

### Checks

- `pnpm check`: see the final report.
- Not tried in a browser: the screens need your sign-in. Insert cannot be tested in the node test runner (no DOM).

## Immediate (the requester)

1. Commit with API patch 66 (and web patch 600 / API patch 65 if they are not committed yet), then run `pnpm.cmd deploy:hot`.
2. **Workstream section, at 1024px or wider:**
   1. Choose a client, or type `##090.1` and pick the matter. Entry Context lists the client, the matter and the people.
   2. Click in the note, then press Insert on a name. A chip goes in at the caret.
   3. Press Insert on a phone and on an email. The phone goes in formatted; the email goes in as a link.
3. **Firm Settings → Billing Rates:**
   - the headings are centered, and no fifth column is left empty;
   - a built-in name cannot be typed into, but its rate can be changed and saved.

## Later

- Entry Context in the client tab's WorkStream (`ClientWorkstreamTab`) and in the entry dialog, and on narrow screens.
- Lead chips: list the lead's email and phone (they come from `fetchLeads`, already read once for the `!!` tag).
- The AI billing note (next in the order): the firm's GPT instruction files in R2, uploaded from Firm Settings (Billing Rates tab), super admin only.
