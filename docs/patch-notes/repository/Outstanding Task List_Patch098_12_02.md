# Outstanding Task List: Repository Patch 98

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 6:23pm</small>

**Track:** Repository (`package.json`)
**Version:** 1.2.0  **Patch:** 98  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch097_12_02.md`
**Same change set:** API patch 82 and web patch 630. Branch `impeccable-11-09`. Migration 098.

## Completed by this patch

- Migration 098: the entry a task belongs to, and the task a comment was written on. Tried on a throwaway database: the links are set, a second run stops, and deleting an entry keeps its tasks. **Not applied.**

## Immediate (the requester), in this order

1. Commit.
2. Apply migration 098.
3. `pnpm deploy:hot` (API and web). The API reads the new columns, so never before step 2.
4. `pnpm deploy:sandbox` when convenient (it answers with the same contracts; nothing breaks without it).

## Later

- Stage 3 step 3: a client Tasks tab; every client task in WorkStream. Step 4: one conversation.
- Stage 4: review. Stage 5: FB-0021.
