# WKS-1: Write a WorkStream entry

<small>Version 1.2</small><br>
<small>Updated Dec 24, 2026 2:43pm</small>

**After this module you can** record a call, an email or a note where the next person will find it.

**Remember:** Who, what happened, what is next. One entry for each event.

| | |
|---|---|
| Lesson | 8 minutes |
| Exercise and test | about 10 minutes |
| Take first | None. |
| Status | Current |
| Checked against | web 2.0.0 p723 · API 2.0.0 p154 · repository 2.0.0 p183 |
| At commit | `e297c1a` |
| Checked on | Dec 24, 2026 |
| Refresher needed for this version | No |

## Why it matters

When a client calls, whoever answers reads the WorkStream first. If it is not there, nobody else knows it happened.

## The files

| File | For |
|---|---|
| `01_Trainer.md` | The trainer: run sheet, slides and what to say |
| `WKS-1_Slides.pptx` | The lesson, with a recorded voice. Made from `01_Trainer.md` |
| `WKS-1_Test.pptx` | The test, read aloud. Each answer is shown after its question. Made from `03_Test.md` and `04_Answer-Key.md` |
| `WKS-1_Lesson-and-Test.pptx` | Both, one after the other |
| `02_Learner.md` | The learner: lesson and exercise |
| `03_Test.md` | The learner: five questions |
| `04_Answer-Key.md` | The trainer only |

## What this module depends on

**Screens:** Workstream; a client's WorkStream tab.

**Help tour on the screen:** The Workstream editor tour (the flag at the composer).

**Files.** When one of these changes, read the module again (`docs/Training/AGENTS.md`, section 4):

- `apps/web/features/communications/components/CommunicationComposer.client.tsx`
- `apps/web/features/communications/useWorkstreamComposer.client.tsx`
- `apps/web/features/communications/communicationTypes.ts`
- `apps/web/features/communications/components/ClientWorkstreamTab.client.tsx`
- `apps/web/features/communications/components/WorkstreamComments.client.tsx`

## What's new

| Module version | Change | Refresher |
|---|---|---|
| 1.2 | Lead is for a person with no client account yet: since KR Homebase 2.0.0 a proposal opens an account. A lead's own list is called LeadStream. | No |
| 1.1 | A recorded voice on every slide, slides that can play by themselves, a test PowerPoint that shows each answer, and one PowerPoint with both. The lesson is the same. | No |
| 1.0 | First version | No |
