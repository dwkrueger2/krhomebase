# Outstanding Task List: Bulk Billing Entry Patch 9

<small>Version 1.0</small><br>
<small>Updated Dec 10, 2026 12:28pm</small>

**Version:** 1.0.0  **Patch:** 9  **Patch date:** 12-10
**Previous list:** `08_Outstanding_Task_List_Patch008_12_10.md`
**Same change set:** Bulk Billing Entry tool 9 only. No KR Homebase change, no migration. Patch 8 (Bill Next Invoice as the default) is not deployed yet; one deploy takes both.

## Completed by this patch

- **The GPT writes the rate** (the requester, Dec 10, 2026). Before, rule 5 told it to write `null` when the notes gave no rate, so its rates and amounts were empty and its report had no real dollars.
- **Client package** (`src/lib/report.ts`, `referenceSheet`): the date it was made; the staff table shows each usual rate with its rate class, or "no rate assigned"; a new **Firm rate table** lists every active rate class. KR Homebase has no client-specific rates, so none are listed.
- **`billing-instructions.md` 1.7** (served as `01 Billing Instructions for the GPT.md`):
  - Rule 5: the notes' dollar rate, else a rate class the notes name (Firm rate table), else the person's usual rate; always a number. No rate assigned and none in the notes: the entry is left out with the question "There is no rate assigned for <name> (<code>). The firm's rates are: <table>. Which rate should I use?" A notes rate that differs from the usual rate is a judgment call.
  - Rule 6: the amount is always hours times rate; `0` for a no-charge entry.
  - Field table: `rate` is needed for `Time` (`null` only for no-charge entries and flat fees); `amount` is always written.
  - Compliance report: a new **Rates used** section (staff, rate, where it came from, entries). New check 5 (every rate has a source and is in Rates used); the checks are now 1 to 10.
- **Upload check** (`src/lib/homebase.ts`, `matchToClient`): a warning when a file's rate matches no firm rate class, naming the person's usual rate. Not a refusal. A `null` rate is still accepted for older files (the usual rate is used, with the old warning). `src/lib/format.ts`: comment only.
- **Example:** `example-notes.md` now gives Jordan's review no rate (usual rate 300, Attorney) and Riley's call "at paralegal rate" (125); `example-entries.json` sources match (rates and amounts unchanged); `example-compliance.md` has Rates used, the ten checks and the rate judgment calls. The amounts match the sandbox's rate classes (Attorney 300, Paralegal 125).
- Not in the example: a "no rate assigned" question. The sandbox gives both its people a usual rate, so the example could not show one without a person the sandbox does not have. Rule 5 states the question word for word.
- `README.md` 1.6 ("Rules it keeps", the download list); the GPT message (`src/lib/gpt.ts`) and the step text (`StepsForGpt.tsx`) name the rate table; `package.json` patch 9.
- Checked: the example JSON parses; `pnpm.cmd run typecheck` passes. Not opened in KR Homebase.

## Next (the requester)

1. `pnpm.cmd run deploy:sandbox`. In the sandbox, download a new client package for 901 and check the Firm rate table; download `01 Billing Instructions for the GPT.md` and check rules 5 and 8.
2. `pnpm.cmd run deploy:live`.
3. Make a new client package for each client (old ones have no rate table), and start a new GPT conversation with the new files.
