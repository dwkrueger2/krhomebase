# WKS-3: From a note to a billing entry

<small>Version 1.1</small><br>
<small>Updated Dec 24, 2026 12:39pm</small>

**After this module you can** turn a WorkStream note into a billing entry without typing it twice.

**Remember:** The note is for us. The billing description is for the client.

| | |
|---|---|
| Lesson | 8 minutes |
| Exercise and test | about 10 minutes |
| Take first | WKS-1 and BIL-2. |
| Status | Current |
| Checked against | web 1.1.5 p722 · API 1.2.0 p153 · repository 1.2.0 p182 |
| At commit | `2b35151` |
| Checked on | Dec 24, 2026 |
| Refresher needed for this version | No |

## Why it matters

Work that is written down but never billed is lost. This takes ten seconds while the work is fresh.

## The files

| File | For |
|---|---|
| `01_Trainer.md` | The trainer: run sheet, slides and what to say |
| `WKS-3_Slides.pptx` | The lesson, with a recorded voice. Made from `01_Trainer.md` |
| `WKS-3_Test.pptx` | The test, read aloud. Each answer is shown after its question. Made from `03_Test.md` and `04_Answer-Key.md` |
| `WKS-3_Lesson-and-Test.pptx` | Both, one after the other |
| `02_Learner.md` | The learner: lesson and exercise |
| `03_Test.md` | The learner: five questions |
| `04_Answer-Key.md` | The trainer only |

## What this module depends on

**Screens:** A client's WorkStream tab; Entry Context; the billing entry window.

**Help tour on the screen:** The Entry Context tour (the flag on that panel).

**Files.** When one of these changes, read the module again (`docs/Training/AGENTS.md`, section 4):

- `apps/web/features/communications/components/CommunicationAttributionPanel.client.tsx`
- `apps/web/features/billing-note/components/BillingNoteSuggestBlock.client.tsx`
- `apps/web/features/billing/components/EditTimeAndFeeDialog.client.tsx`
- `apps/web/features/communications/workstreamLedgerRows.ts`

## What's new

| Module version | Change | Refresher |
|---|---|---|
| 1.1 | A recorded voice on every slide, slides that can play by themselves, a test PowerPoint that shows each answer, and one PowerPoint with both. The lesson is the same. | No |
| 1.0 | First version | No |
