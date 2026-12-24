# BIL-1: Choosing the entry type

<small>Version 1.1</small><br>
<small>Updated Dec 24, 2026 12:39pm</small>

**After this module you can** look at a piece of work and choose the right one of the six billing entry types.

**Remember:** Ask: does the client pay for this by itself? If not, why not?

| | |
|---|---|
| Lesson | 8 minutes |
| Exercise and test | about 9 minutes |
| Take first | None. This is the first Billing module. |
| Status | Current |
| Checked against | web 1.1.5 p722 · API 1.2.0 p153 · repository 1.2.0 p182 |
| At commit | `2b35151` |
| Checked on | Dec 24, 2026 |
| Refresher needed for this version | No |

## Why it matters

The entry type decides what the client is charged and what they read. A wrong type can bill a client twice for work their flat fee already covers.

## The files

| File | For |
|---|---|
| `01_Trainer.md` | The trainer: run sheet, slides and what to say |
| `BIL-1_Slides.pptx` | The lesson, with a recorded voice. Made from `01_Trainer.md` |
| `BIL-1_Test.pptx` | The test, read aloud. Each answer is shown after its question. Made from `03_Test.md` and `04_Answer-Key.md` |
| `BIL-1_Lesson-and-Test.pptx` | Both, one after the other |
| `02_Learner.md` | The learner: lesson and exercise |
| `03_Test.md` | The learner: five questions |
| `04_Answer-Key.md` | The trainer only |

## What this module depends on

**Screens:** Billing → Time & Fees → Add billing entry; Billing → Help.

**Help tour on the screen:** "Entering time and fees" (the flag in the entry window). It can be read aloud with **Listen**.

**Files.** When one of these changes, read the module again (`docs/Training/AGENTS.md`, section 4):

- `apps/web/features/billing/components/EditTimeAndFeeDialog.client.tsx`
- `apps/web/features/billing/entryTypeBanners.ts`
- `apps/web/features/billing/components/BillingEntryTypesHelp.tsx`
- `apps/web/features/billing/noCharge.ts`
- `apps/web/features/billing/flatFeeWork.ts`

## What's new

| Module version | Change | Refresher |
|---|---|---|
| 1.1 | A recorded voice on every slide, slides that can play by themselves, a test PowerPoint that shows each answer, and one PowerPoint with both. The lesson is the same. | No |
| 1.0 | First version | No |
