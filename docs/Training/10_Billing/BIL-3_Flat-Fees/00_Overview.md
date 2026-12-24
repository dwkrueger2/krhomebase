# BIL-3: Flat fees: the fee and the work under it

<small>Version 1.1</small><br>
<small>Updated Dec 24, 2026 12:39pm</small>

**After this module you can** enter a flat fee, record the time worked under it, and fix time that was entered the wrong way.

**Remember:** The Service is the price. The Work is the time.

| | |
|---|---|
| Lesson | 10 minutes |
| Exercise and test | about 12 minutes |
| Take first | BIL-1 and BIL-2. |
| Status | Current |
| Checked against | web 1.1.5 p722 · API 1.2.0 p153 · repository 1.2.0 p182 |
| At commit | `2b35151` |
| Checked on | Dec 24, 2026 |
| Refresher needed for this version | No |

## Why it matters

Recording the work under a flat fee shows what the fee really cost the firm, without charging the client twice.

## The files

| File | For |
|---|---|
| `01_Trainer.md` | The trainer: run sheet, slides and what to say |
| `BIL-3_Slides.pptx` | The lesson, with a recorded voice. Made from `01_Trainer.md` |
| `BIL-3_Test.pptx` | The test, read aloud. Each answer is shown after its question. Made from `03_Test.md` and `04_Answer-Key.md` |
| `BIL-3_Lesson-and-Test.pptx` | Both, one after the other |
| `02_Learner.md` | The learner: lesson and exercise |
| `03_Test.md` | The learner: five questions |
| `04_Answer-Key.md` | The trainer only |

## What this module depends on

**Screens:** Billing → Time & Fees; the entry window; Reclassify Selected; the matter window (Flat fee work).

**Help tour on the screen:** The Reclassify Selected tour (the flag beside that window's X) and the Time & Fees tour.

**Files.** When one of these changes, read the module again (`docs/Training/AGENTS.md`, section 4):

- `apps/web/features/billing/components/EditTimeAndFeeDialog.client.tsx`
- `apps/web/features/billing/flatFeeWork.ts`
- `apps/web/features/billing/components/ReclassifyDialog.client.tsx`
- `apps/web/features/billing/components/TimeAndFeesLedger.client.tsx`
- `apps/web/features/matters/components/MatterEditCard.client.tsx`

## What's new

| Module version | Change | Refresher |
|---|---|---|
| 1.1 | A recorded voice on every slide, slides that can play by themselves, a test PowerPoint that shows each answer, and one PowerPoint with both. The lesson is the same. | No |
| 1.0 | First version | No |
