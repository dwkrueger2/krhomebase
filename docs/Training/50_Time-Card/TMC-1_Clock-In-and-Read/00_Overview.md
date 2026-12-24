# TMC-1: Clock in and out, and read the card

<small>Version 1.1</small><br>
<small>Updated Dec 24, 2026 12:39pm</small>

**After this module you can** clock in and out, and read your own time card.

**Remember:** Clock in when you start. Clock out when you stop. Lunch too.

| | |
|---|---|
| Lesson | 7 minutes |
| Exercise and test | about 9 minutes |
| Take first | None. |
| Status | Current |
| Checked against | web 1.1.5 p722 · API 1.2.0 p153 · repository 1.2.0 p182 |
| At commit | `2b35151` |
| Checked on | Dec 24, 2026 |
| Refresher needed for this version | No |

## Why it matters

The time card is how you are paid. A missing punch stops the card from being approved.

## The files

| File | For |
|---|---|
| `01_Trainer.md` | The trainer: run sheet, slides and what to say |
| `TMC-1_Slides.pptx` | The lesson, with a recorded voice. Made from `01_Trainer.md` |
| `TMC-1_Test.pptx` | The test, read aloud. Each answer is shown after its question. Made from `03_Test.md` and `04_Answer-Key.md` |
| `TMC-1_Lesson-and-Test.pptx` | Both, one after the other |
| `02_Learner.md` | The learner: lesson and exercise |
| `03_Test.md` | The learner: five questions |
| `04_Answer-Key.md` | The trainer only |

## What this module depends on

**Screens:** Dashboard; Attendance.

**Help tour on the screen:** None yet.

**Files.** When one of these changes, read the module again (`docs/Training/AGENTS.md`, section 4):

- `apps/web/features/timekeeping/components/EmployeeClockInWidget.client.tsx`
- `apps/web/features/timekeeping/components/TimeCardLedger.client.tsx`
- `apps/web/features/timekeeping/components/TimeCardRow.client.tsx`
- `apps/web/features/timekeeping/timeCardRows.ts`
- `apps/api/src/features/timekeeping`

## What's new

| Module version | Change | Refresher |
|---|---|---|
| 1.1 | A recorded voice on every slide, slides that can play by themselves, a test PowerPoint that shows each answer, and one PowerPoint with both. The lesson is the same. | No |
| 1.0 | First version | No |
