# TMC-2: Fix a punch and approve the card

<small>Version 1.0</small><br>
<small>Updated Dec 24, 2026 11:33am</small>

**After this module you can** correct a punch you missed and approve your card on time.

**Remember:** Fix it the same day. Approve it at the end of the period.

| | |
|---|---|
| Lesson | 8 minutes |
| Exercise and test | about 9 minutes |
| Take first | TMC-1. |
| Status | Current |
| Checked against | web 1.1.5 p722 · API 1.2.0 p153 · repository 1.2.0 p182 |
| At commit | `2b35151` |
| Checked on | Dec 24, 2026 |
| Refresher needed for this version | No: first version |

## Why it matters

You can change your own card only for a short time. After that a manager has to do it.

## The files

| File | For |
|---|---|
| `01_Trainer.md` | The trainer: run sheet, slides and what to say |
| `TMC-2_Slides.pptx` | The trainer: made from `01_Trainer.md` |
| `02_Learner.md` | The learner: lesson and exercise |
| `03_Test.md` | The learner: five questions |
| `04_Answer-Key.md` | The trainer only |

## What this module depends on

**Screens:** Attendance; Firm Settings → Employee Policies (the edit window).

**Help tour on the screen:** None yet.

**Files.** When one of these changes, read the module again (`docs/Training/AGENTS.md`, section 4):

- `apps/web/features/timekeeping/timeInput.ts`
- `apps/web/features/timekeeping/components/TimeCardLedger.client.tsx`
- `apps/web/features/timekeeping/components/TimeEntryControls.client.tsx`
- `apps/web/features/timekeeping/components/MissedPunchDialog.client.tsx`
- `packages/contracts/src/timekeeping.ts`

## What's new

| Module version | Change | Refresher |
|---|---|---|
| 1.0 | First version | No |
