# Outstanding Task List: Repository Patch 96

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 4:32pm</small>

**Track:** Repository (`package.json`)
**Version:** 1.2.0  **Patch:** 96  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch095_12_02.md`
**Same change set:** API patch 81 and web patch 628. Branch `impeccable-11-09`. Migration 096.

## Completed by this patch

- **Bill to:** a bill can be titled to, sent to and paid by someone who is not the client. Migration `docs/Schema_8.0/migrations/Migration_Patch096_12_02_bill_to.sql`.
- `kr-pay-worker-live`: a link on such a bill shows and pays that bill only. Type checked on its own and tested from `apps/api` (`payPage.test.ts`); `pnpm check` does not type check `workers/`.
- `packages/contracts` (`billTo.ts`) and `packages/documents` (Bill to, For, On behalf of).
- `docs/04_Deployed_Architecture.md`: what waits to deploy, and in what order.

## Immediate (the requester)

1. Migration 096, and check it.
2. `pnpm deploy:pay`.
3. API and web together (`pnpm deploy:hot` or `pnpm deploy:warn`).

## Later

- Trainer stage 5 (`docs/15_Trainer_Help_Tours_Plan.md`, section 8). On hold. Ask whether the Bill to dialog gets a tour.
- FB-0028 stage 2: `docs/14_Future_Low_Probability_Bugs.md`, item 1.
- After the old Gemini key is removed, the GPT Worker's code and optional secret for the old key form (`GPT_LEGACY_WORKER_PRIVATE_KEY`) are unused.
