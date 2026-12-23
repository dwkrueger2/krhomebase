# Outstanding Task List: Bulk Billing Entry Patch 10

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 12:13am</small>

**Version:** 1.0.0  **Patch:** 10  **Patch date:** 12-23
**Previous list:** `09_Outstanding_Task_List_Patch009_12_10.md`
**Same change set:** KR Homebase repository patch 172, API patch 145 (docs/26 stage A4: a tool's Flat Fee Work names its fee with `includedInRef`). The tool needs that API live first; until then KR Homebase refuses a Flat Fee Work entry (`includedInRef` is not part of the older contract) and saves the rest. No migration. No new kit: the kit has no entry shapes.

## Completed by this patch

- **Flat Fee Work** (KR Homebase docs/26 stage A4; the requester, Dec 21, 2026): time worked under a flat fee, saved at 0.00 with its hours and rate kept as its value.
  - `src/lib/format.ts`: kind `Flat Fee Work`; field `includedIn`, `{ "row": n }` (a Flat Fee Service of the same matter in the file) or `{ "bcid": "XXXXXXX" }` (a fee already in Billing). Hours above 0, amount 0, always Not Billable; `includedIn` is refused on any other kind. A row reference to a row that is not a flat fee, has an error, or is on another matter takes the work out with an error. `EP Work` is the first usual category.
  - `src/lib/homebase.ts`: a BCID must be a flat fee of the same matter in the client's record; a missing rate takes the person's usual rate.
  - `src/lib/run.ts`: sent as kind Time with `includedInRef` (`{ entryKey: "row-n" }` or `{ bcid }`); flat fees are saved before Flat Fee Work (`saveOrder`), so a fee later in the file still comes first.
  - `src/lib/report.ts`: the client package lists the client's flat fees with their BCIDs.
  - `src/components/EntriesTable.tsx`: the kind says which fee ("Flat Fee Work (under row 3)").
- **`billing-instructions.md` 1.8:** rule 18 (Flat Fee Work), the field table (`kind`, `hours`, `amount`, `billingStatus`, `includedIn`) and check 6.
- **Example:** a seventh note line (Nov 6, 1.2 hours part of the flat fee), row 5 in `example-entries.json`, and the compliance report's totals, rates, checks, entries and judgment calls.
- Checked: `pnpm.cmd run typecheck` passes; the example JSON parses. Not opened in KR Homebase or the sandbox; no tests run (this folder's rule).

## Still open

- `README.md` ("Rules it keeps", the format summary) does not mention Flat Fee Work yet.
- The sandbox's own memory (`src/lib/practice.ts`) records Flat Fee Work as kind Time and keeps no `includedIn`.
- Expense entries from a file (docs/26 stage A6) wait for stage A5.

## Next (the requester)

1. After KR Homebase API patch 145 is deployed: `pnpm.cmd run deploy:sandbox`. The sandbox's client 901 has a sample flat fee, BCID `BCSBX03`, on matter 901.1. Upload the example file and check that row 5 is saved after row 3 and shows under it.
2. `pnpm.cmd run deploy:live`.
3. Make a new client package for each client (it now lists the flat fees) and start a new GPT conversation with the new `01 Billing Instructions for the GPT.md`.
