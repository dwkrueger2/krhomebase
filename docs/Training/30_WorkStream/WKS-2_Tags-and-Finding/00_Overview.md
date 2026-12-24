# WKS-2: Tag it, and find it again

<small>Version 1.2</small><br>
<small>Updated Dec 24, 2026 2:43pm</small>

**After this module you can** link people and matters inside an entry, and find an entry later.

**Remember:** Tag names. Do not just type them.

| | |
|---|---|
| Lesson | 8 minutes |
| Exercise and test | about 10 minutes |
| Take first | WKS-1. |
| Status | Current |
| Checked against | web 2.0.0 p723 · API 2.0.0 p154 · repository 2.0.0 p183 |
| At commit | `e297c1a` |
| Checked on | Dec 24, 2026 |
| Refresher needed for this version | No |

## Why it matters

A typed name is only words. A tag is a link: it opens the person, and it can set the entry's client and matter for you.

**Needs web patch 723** on the live site for the **LeadStream** button. Until then, skip that sentence.

**After it is live,** take the picture `wks-filters.png` again: the LeadStream button stands before **Collapsed view**, and the picture does not show it.

## The files

| File | For |
|---|---|
| `01_Trainer.md` | The trainer: run sheet, slides and what to say |
| `WKS-2_Slides.pptx` | The lesson, with a recorded voice. Made from `01_Trainer.md` |
| `WKS-2_Test.pptx` | The test, read aloud. Each answer is shown after its question. Made from `03_Test.md` and `04_Answer-Key.md` |
| `WKS-2_Lesson-and-Test.pptx` | Both, one after the other |
| `02_Learner.md` | The learner: lesson and exercise |
| `03_Test.md` | The learner: five questions |
| `04_Answer-Key.md` | The trainer only |

## What this module depends on

**Screens:** Workstream; a client's WorkStream tab; User Settings → Preferences → WorkStream.

**Help tour on the screen:** The Workstream feed and Entry Context tours (a flag on each).

**Files.** When one of these changes, read the module again (`docs/Training/AGENTS.md`, section 4):

- `apps/web/features/communications/workstreamTags.ts`
- `apps/web/features/communications/workstreamContactTag.ts`
- `apps/web/features/communications/components/WorkstreamMoreFilters.client.tsx`
- `apps/web/features/communications/workstreamFilters.ts`
- `apps/web/features/communications/components/CommunicationActivityFilters.client.tsx`
- `apps/web/features/communications/components/CommunicationAttributionPanel.client.tsx`

## What's new

| Module version | Change | Refresher |
|---|---|---|
| 1.2 | One more reason an entry can seem to be missing: it was written while the client was a lead. The LeadStream button shows it. | No |
| 1.1 | A recorded voice on every slide, slides that can play by themselves, a test PowerPoint that shows each answer, and one PowerPoint with both. The lesson is the same. | No |
| 1.0 | First version | No |
