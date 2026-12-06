# Outstanding Task List: Repository Patch 123

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 12:51am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 123  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch122_12_05.md`
**Same change set:** API patch 108, web patch 661.

## Completed by this patch

- **Contracts:** `ContactOtherAddress` on every contact (`otherAddresses`) and `ContactOtherAddressInput` in `ContactUpdateBody` (at most 5). Used by the API and the web app (API patch 108).
- **`docs/16_Date_Time_Picker_Plan.md` 1.1:** the requester's decisions of Dec 6, 2026, what was built (stages D1 to D3), the keys as built, the answer on one picker or a family, and what is still open (section 6).
- **`apps/test`:** `components/date-time-pickers/` (moved from `date-time-pickers/`), the favicon hook in `route/`; `README.md` 1.2.
- Guide: root `AGENTS.md` 2.54 (Important Documentation).

## Immediate (the requester)

1. Deploy with API patch 108 and web patch 661: `pnpm deploy:hotDelay3`. No migration.
2. Commit.

## Open

- The date picker decisions still open (plan section 6).
- Carried from repository patch 122: see that list.
