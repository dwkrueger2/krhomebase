# BIL-2: Adding a time entry

<small>Version 1.0</small><br>
<small>Updated Dec 24, 2026 11:33am</small>

**After this module you can** enter time so that the matter, the hours and the words are right the first time.

**Remember:** Matter first. Hours in tenths. Write for the client.

| | |
|---|---|
| Lesson | 10 minutes |
| Exercise and test | about 12 minutes |
| Take first | BIL-1. |
| Status | Current |
| Checked against | web 1.1.5 p722 · API 1.2.0 p153 · repository 1.2.0 p182 |
| At commit | `2b35151` |
| Checked on | Dec 24, 2026 |
| Refresher needed for this version | No: first version |

## Why it matters

The client reads your description and pays for your hours. An entry on the wrong matter goes on the wrong bill.

## The files

| File | For |
|---|---|
| `01_Trainer.md` | The trainer: run sheet, slides and what to say |
| `BIL-2_Slides.pptx` | The trainer: made from `01_Trainer.md` |
| `02_Learner.md` | The learner: lesson and exercise |
| `03_Test.md` | The learner: five questions |
| `04_Answer-Key.md` | The trainer only |

## What this module depends on

**Screens:** Billing → Time & Fees; the entry window.

**Help tour on the screen:** "Entering time and fees" (the entry window) and the Time & Fees tour (the flag at the end of that tab's header).

**Files.** When one of these changes, read the module again (`docs/Training/AGENTS.md`, section 4):

- `apps/web/features/billing/components/EditTimeAndFeeDialog.client.tsx`
- `apps/web/features/billing/components/TimeAndFeesLedger.client.tsx`
- `apps/web/features/billing/timeEntryChoices.ts`
- `apps/web/features/billing/rowSelection.ts`

## What's new

| Module version | Change | Refresher |
|---|---|---|
| 1.0 | First version | No |
