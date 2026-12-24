# BIL-4: Billing plans

<small>Version 1.1</small><br>
<small>Updated Dec 24, 2026 12:39pm</small>

**After this module you can** bill a large flat fee in parts, starting with a deposit.

**Remember:** Enter the whole fee once. The plan bills it in parts.

| | |
|---|---|
| Lesson | 10 minutes |
| Exercise and test | about 12 minutes |
| Take first | BIL-3. |
| Status | Current |
| Checked against | web 1.1.5 p722 · API 1.2.0 p153 · repository 1.2.0 p182 |
| At commit | `2b35151` |
| Checked on | Dec 24, 2026 |
| Refresher needed for this version | No |

## Why it matters

A client who pays half at signing should get a bill for half, and both of you should be able to see what is left.

## The files

| File | For |
|---|---|
| `01_Trainer.md` | The trainer: run sheet, slides and what to say |
| `BIL-4_Slides.pptx` | The lesson, with a recorded voice. Made from `01_Trainer.md` |
| `BIL-4_Test.pptx` | The test, read aloud. Each answer is shown after its question. Made from `03_Test.md` and `04_Answer-Key.md` |
| `BIL-4_Lesson-and-Test.pptx` | Both, one after the other |
| `02_Learner.md` | The learner: lesson and exercise |
| `03_Test.md` | The learner: five questions |
| `04_Answer-Key.md` | The trainer only |

## What this module depends on

**Screens:** Billing → Billing Plans; New plan; Bill from plan.

**Help tour on the screen:** The Billing Plans, plan form and Bill from plan tours (a flag on each). Help document: `docs/help-docs/02_Billing-Plans.md`.

**Files.** When one of these changes, read the module again (`docs/Training/AGENTS.md`, section 4):

- `apps/web/features/billing/components/BillingPlansTab.client.tsx`
- `apps/web/features/billing/components/BillingPlanDialog.client.tsx`
- `apps/web/features/billing/components/BillFromPlanDialog.client.tsx`
- `apps/web/features/billing/billingPlanDraft.ts`
- `packages/contracts/src/billingPlans.ts`

## What's new

| Module version | Change | Refresher |
|---|---|---|
| 1.1 | A recorded voice on every slide, slides that can play by themselves, a test PowerPoint that shows each answer, and one PowerPoint with both. The lesson is the same. | No |
| 1.0 | First version | No |
