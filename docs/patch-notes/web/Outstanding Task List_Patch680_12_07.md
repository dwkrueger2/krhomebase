# Outstanding Task List: Web Patch 680

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 12:51pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 680  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch679_12_07.md`
**Same change set:** API patch 121 (needed first for the Leads button: the feed's `owner`). Stages B, C and E of the Leads and WorkStream plan and the Leads filter (the requester, Dec 7, 2026: "Go ahead and implement stage B,C,E. add in a main workstream filters ... need a filter for LEADs ... I think we can add a Leads Button."). No migration.

## Completed by this patch

- **Stage B, the composer saves to a lead** (`communicationSaveTarget.ts`, `CommunicationsPanel`, `WorkStreamRTE`, `WorkStreamEntrySelector`):
  - The Lead state no longer blocks a save once a lead is chosen (`composerLead`); the entry is saved with its `leadId` and no matter.
  - A lead is chosen by a lead chip (`!!` or `++`) while no client or lead is chosen, by a lead made with `+++`, by the `Lead:` cue (it now lists leads under the note: Up, Down, Tab or Enter; the chosen lead's LCID and name replace the typed words), or by the Lead button's search (`workstream-lead-search`; name, LCID, email or phone).
  - The button reads `Lead:L012 Ann Example`, the feed shows that lead's entries, the browser draft keeps the lead, and emptying the note lets go of it as of a client.
  - New helpers: `composerLeadLabel`, `rankTagLeads`, `useTagLeads`; lead candidates carry `lead`.
- **Stage C, chip colors:** lead chips and non-client contact (and business) chips have colors of their own in the composer, saved notes and task descriptions (`WORKSTREAM_TAG_CHIP_STYLES`, `WORKSTREAM_TAG_CHIP_PAGE_STYLES`). Four new personal theme settings under WorkStream Colors: `--kr-theme-workstream-tag-lead-line|text`, `--kr-theme-workstream-tag-contact-line|text` (`styles/theme.css`, contracts `themes.ts`, `themeTokenPurposes.ts`). A lead chip's tip reads "Lead L012 Ann Example: open lead". Client, matter and user chips are unchanged.
- **Stage E, Entry Context on the client tab:** under the selected entry's card on a client's WorkStream tab (`client-workstream-entry-context`), and under the editor while adding or editing an entry there (`workstream-entry-context`; it follows the note's chips as they are typed). Layout polish is left for later.
- **Leads filter:** the Workstream section's filter row (`Workstream-Activity-Filters`) has a **Leads** button after the types (`workstream-activity-leads-filter`): only the entries that belong to a lead (the feed's `owner=lead`). Pressed, it takes the lead chip's color and All activity is not lit; All activity clears it. Drawn only in the firm feed, not in a client's or a lead's own list.
- Help tours: the feed tour's filters step names and lights the Leads button (its version unchanged). The `Lead:` help line in the quick entry help says the lead chosen owns the entry.
- Tests: `communications.test.tsx` (the save target with a composer lead, the Leads button) and `workstreamTags.test.tsx` (the lead candidate, `rankTagLeads`, the lead chip title, the chip colors).
- `apps/web/AGENTS.md` 4.39 (Communications).

## Checks

- `pnpm check` passed after the browser fix: web 1073 tests, API 1730, and every other package (type check included).
- Browser (`pnpm dev`, signed in by the requester; nothing saved or sent):
  - **Leads** sits after the types; pressed, the feed asked `owner=lead`, showed the one lead entry (Lead L111), the button took the lead color and All activity went dark; All activity cleared it.
  - The composer's Lead button opened the lead search; "sarah" listed L111 Sarah Hasley Harold and L058 Sarah Oldfield; choosing L111 set the button to `Lead:L111 Sarah Hasley Harold`, the feed heading to the lead and enabled Send. Put back to Internal; the draft's text was unchanged.
  - Chip colors in the feed: lead chips pink (`#f48fb1`), non-client contact chips tan (`#c9b98f`), matter and user chips unchanged.
  - Found and fixed: a lead chip saved before this patch kept the tip "Open lead L111 ..."; `retitleWorkstreamTagChips` now gives it "Lead L111 Sarah Hasley Harold: open lead" when drawn (confirmed after reload; test added).
  - Client 309's WorkStream tab: Entry Context under the selected entry's card (Entry 45AGFH1, client, matter, people) and under the + AddActivity editor; closed with Cancel.
  - Not checked in the browser: the `Lead:` cue typed in the composer (typing would have changed the requester's saved draft) and saving to a lead. The tests cover the save target.

## Immediate (the requester)

1. Commit with API patch 121.
2. Deploy: `pnpm deploy:hotDelay3` (API first). No migration.
3. On krhomebase.com: Workstream → press **Leads** in the filter row; type `Lead:` and a name in the composer and choose a lead; the Lead button should read `Lead:L0xx Name`.

## Open

- **Decision (help tour):** the feed tour's words changed; raising its version (so people see it again) is the requester's choice.
- Stage D (one shared composer). Entry Context layout polish on the client tab.
- From list 679: the contact editor's tour does not name the Lead search; Leads has no tour.
- From lists 678 and 676: the change feed for WorkStream, Tasks and Notes, the Account people and Help tab tours, and a Joint account choice in the create editor.
