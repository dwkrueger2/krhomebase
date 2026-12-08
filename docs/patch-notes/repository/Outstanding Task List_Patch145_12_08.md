# Outstanding Task List: Repository Patch 145

<small>Version 1.0</small><br>
<small>Updated Dec 8, 2026 1:11pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 145  **Patch date:** 12-08
**Previous list:** `Outstanding Task List_Patch144_12_08.md`
**Same change set:** web patch 686 (the Billing status default). No API patch, no migration.

## Completed by this patch

- `docs/20_Voice_Notes_Plan.md` 1.3: the requester's answers of Dec 8, 2026 recorded as decision 4 (A to E, and the two parts of the instructions). Two new stages:
  - **V3b**, probable chips:
    - the AI's mentions with `text`, `kind`, `hint` and `variants`;
    - the firm's own instructions file (part 2), added after the built-in part 1;
    - yellow probable chips with a jagged left edge, saved as plain words;
    - browser-only matching;
    - **Approve auto chips** at 85 points or more;
    - Entry Context's **Probable names** with its yellow notice;
    - the `@@` rematch of the next two words, with its list of edge-case tests;
    - six build stages.
  - **V3d**, suggested tasks: the AI finds the task; KR Homebase chooses the person and the date.
- Section 8 adds questions 5 (task defaults) and 6 (auto chips).
- Root `AGENTS.md` 2.70: the plan's line names V3b and V3d.

## Checks

- `pnpm check` passed (no code in this patch beyond web patch 686).

## Immediate (the requester)

1. Answer the plan's questions 5 and 6, or accept the proposals.
2. Approve the build order (V3b stage 1, the API, first; or stage 2, the tag rematch, which needs no AI).
3. Commit with web patch 686.

## Open

- Deploy of patch 144's GPT Worker, API 122 and web 685 (list 144), not yet done.
- Voice notes V2, V3c, V4 and V5 (`docs/20_Voice_Notes_Plan.md`).
- Carried from patch 143: training plan questions 5 and 6; Module 1's tests need stage 2; Data Import still checks duplicates its own way.
