# BIL-6: Post a payment and read the statement

<small>Version 1.1</small><br>
<small>Updated Dec 24, 2026 12:39pm</small>

**After this module you can** post a payment to the right invoice and tell a client what they still owe.

**Remember:** Right invoice, right amount, right date.

| | |
|---|---|
| Lesson | 10 minutes |
| Exercise and test | about 12 minutes |
| Take first | BIL-5. |
| Status | Current |
| Checked against | web 1.1.5 p722 · API 1.2.0 p153 · repository 1.2.0 p182 |
| At commit | `2b35151` |
| Checked on | Dec 24, 2026 |
| Refresher needed for this version | No |

## Why it matters

A payment on the wrong invoice makes a paid bill look unpaid. Only a super admin can void a payment.

## The files

| File | For |
|---|---|
| `01_Trainer.md` | The trainer: run sheet, slides and what to say |
| `BIL-6_Slides.pptx` | The lesson, with a recorded voice. Made from `01_Trainer.md` |
| `BIL-6_Test.pptx` | The test, read aloud. Each answer is shown after its question. Made from `03_Test.md` and `04_Answer-Key.md` |
| `BIL-6_Lesson-and-Test.pptx` | Both, one after the other |
| `02_Learner.md` | The learner: lesson and exercise |
| `03_Test.md` | The learner: five questions |
| `04_Answer-Key.md` | The trainer only |

## What this module depends on

**Screens:** Billing → Payments; Billing Overview; Trust.

**Help tour on the screen:** None yet. The billing **Help** tab's "Workflow" section can be read aloud.

**Files.** When one of these changes, read the module again (`docs/Training/AGENTS.md`, section 4):

- `apps/web/features/billing/components/PaymentsTab.client.tsx`
- `apps/web/features/billing/components/PostedPaymentsLedger.client.tsx`
- `apps/web/features/billing/components/BillingOverview.client.tsx`
- `apps/web/features/billing/components/ClientAccountingLedger.client.tsx`
- `apps/web/features/billing/components/TrustInstructionsDialog.client.tsx`
- `apps/web/features/billing/paymentPostingDate.ts`

## What's new

| Module version | Change | Refresher |
|---|---|---|
| 1.1 | A recorded voice on every slide, slides that can play by themselves, a test PowerPoint that shows each answer, and one PowerPoint with both. The lesson is the same. | No |
| 1.0 | First version | No |
