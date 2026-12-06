# Outstanding Task List: Web Patch 663

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 1:51pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 663  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch662_12_06.md`
**Same change set:** API patch 109, repository patch 125.

## Completed by this patch

### Phone labels and the fax (the requester, Dec 6, 2026)

- **The pattern reader** (`features/contacts/contactPaste.ts`) reads the label beside each number, before it or after it (`(c)`, or `972-555-0199 fax` at the end of a line).
- **Labels may be shortened:** the same first letter, then some of the word's letters in order. So `ofc`, `off`, `wk`, `mob`, `cel` and `fx` all work.
- **One letter alone** is read for `c`, `m`, `o`, `w`, `d`, `h` and `f`.
- **Words that say nothing are passed over:** "phone", "#", "at", "my" and the like, so "Cell phone #:" and "call my cell at" read as cell.
- **Where each number goes:**
  - the phone: the first office or unlabeled number;
  - the second phone: a cell number;
  - `fax`: the first fax;
  - `extraPhones`: the rest;
  - `phoneKinds`: what each phone is.
- **The New contact box** is unchanged: it has no fax. `withReading` now takes only the form's own fields.
- **The contact editor's test design** (`apps/test/client-editor-dialog`):
  - the fax fills the fax number;
  - numbers past two phones and a fax go under Notes ("Other number: (972) 555-0111 (home)"), because the contact holds no more numbers;
  - the AI's kinds are used too (`splitReadingKinds`).
- **Phone rows follow the paste:**
  - a number filled in a slot no row shows gets its row, named by its label;
  - a marked number takes its label's kind;
  - reverted (the field's arrow, Revert all, Clear input), a row the paste added goes again, and a kind the paste set goes back.
- **Read with AI's test words** name the fax and the kinds (`contactReadingText.ts`).

### The contact editor's help tour (the requester: "Make a tour for this edit contact")

- **`contactEditorTour.tsx` written again** for the design as it is now. Version 2, six steps:
  1. paste;
  2. put values back;
  3. phones by kind;
  4. the client account;
  5. other people in the text;
  6. Save Changes.
- **It runs in the design:** `ContactEditPreview` adds it with the trainer's new `registerTour` while the design shows, with the tour flag beside the header's buttons. It opens by itself the first time, while nothing is unsaved, and greys only the editor's dialog.
- **`registerTour`** is new in the trainer (`components/trainer/trainerContext.ts`, `features/trainer/TrainerProvider.client.tsx`). It is a general way for a screen to add a tour that `app/trainerTours.ts` cannot name. The deployed app does not import `apps/test`.
- **Test** (`contactEditorTour.test.ts`) applies the listed tours' rules (steps, words, real markers) and checks that the deployed list does not name this tour.

### Date pickers: three behaviors kept (the requester: "Keep All three behaviors")

- Date of birth refuses a date after today.
- A task row's due date saves on each key.
- Escape in the WorkStream pop-up puts back the time it opened with.
- Recorded in `docs/16_Date_Time_Picker_Plan.md` 1.3, which also records the check that:
  - no browser date box is left;
  - production code reaches `apps/test` only through its three development doors.

## Checks

- `pnpm check`: see the report of this change set.
- **Not tried in the browser.** The browser pane was signed out, and signing in needs the Cloudflare human check. Still to see:
  - the phone rows after a paste with "o / c / fx";
  - Revert taking an added row away;
  - the tour opening.

## Immediate (the requester)

1. Deploy with API patch 109: `pnpm deploy:hotDelay3`.
   - No migration.
   - The deployed web app changes only in `contactPaste.ts`, `newContactForm.ts`, `contactReadingText.ts` and the trainer's `registerTour`.
   - The design and its tour are left out of the build.
2. Commit.

## Open

- `docs/17_Contact_Creation_Review.md`: stages C1 to C7 and three questions, waiting for the requester.
- Phone kinds other than Fax are not saved (API patch 108 and 109 lists).
- Stage D7 (Attendance's typed times) is not started.
- Carried from web patch 662: see that list.
