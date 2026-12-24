# BIL-5: Build, check and send an invoice

<small>Version 1.1</small><br>
<small>Updated Dec 24, 2026 12:39pm</small>

**After this module you can** make an invoice, check it, and send it.

**Remember:** Check it before you send it. Sending locks it.

| | |
|---|---|
| Lesson | 10 minutes |
| Exercise and test | about 12 minutes |
| Take first | BIL-2. |
| Status | Current |
| Checked against | web 1.1.5 p722 · API 1.2.0 p153 · repository 1.2.0 p182 |
| At commit | `2b35151` |
| Checked on | Dec 24, 2026 |
| Refresher needed for this version | No |

## Why it matters

After an invoice is sent, only a super admin can unlock it. The check before sending is the last easy chance to fix a mistake.

## The files

| File | For |
|---|---|
| `01_Trainer.md` | The trainer: run sheet, slides and what to say |
| `BIL-5_Slides.pptx` | The lesson, with a recorded voice. Made from `01_Trainer.md` |
| `BIL-5_Test.pptx` | The test, read aloud. Each answer is shown after its question. Made from `03_Test.md` and `04_Answer-Key.md` |
| `BIL-5_Lesson-and-Test.pptx` | Both, one after the other |
| `02_Learner.md` | The learner: lesson and exercise |
| `03_Test.md` | The learner: five questions |
| `04_Answer-Key.md` | The trainer only |

## What this module depends on

**Screens:** Billing → Invoices; the invoice editor; Add Open Time & Fees; Print; Send.

**Help tour on the screen:** None yet. The billing **Help** tab's "Workflow" section can be read aloud.

**Files.** When one of these changes, read the module again (`docs/Training/AGENTS.md`, section 4):

- `apps/web/features/billing/components/InvoicesTab.client.tsx`
- `apps/web/features/billing/components/InvoiceEditDialog.client.tsx`
- `apps/web/features/billing/components/AddOpenTimeFeesDialog.client.tsx`
- `apps/web/features/billing/components/InvoicePrintIntent.client.tsx`
- `apps/web/features/billing/components/SendInvoiceDialog.client.tsx`
- `apps/web/components/dialogs/SendEmailDialog.client.tsx`

## What's new

| Module version | Change | Refresher |
|---|---|---|
| 1.1 | A recorded voice on every slide, slides that can play by themselves, a test PowerPoint that shows each answer, and one PowerPoint with both. The lesson is the same. | No |
| 1.0 | First version | No |
