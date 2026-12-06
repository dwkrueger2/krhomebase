# Outstanding Task List: Web Patch 664

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 2:19pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 664  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch663_12_06.md`
**Same change set:** repository patch 126.

## Completed by this patch

- **The tour flag in the contact editor works.** The requester, Dec 6, 2026: "I see the Tour Flag but it is unresponsive in data-kr-id="ContactDetailEditDialog"".
  - **The cause:** a tour is drawn under the app's dialogs (layer 900), and the editor sits on the dialogs' layer (1000). The tour opened behind the dialog and could not be seen.
  - **The fix:** `useTrainerTour` and `TrainerOverlay` take `layer: 'dialog'`, which draws the tour at 1005, over the dialog it teaches and under any dialog opened from it (one that opens closes the tour anyway).
  - **Where it is used:**
    - the test design (`ContactEditPreview`);
    - the WorkStream New contact box when it is popped out, which sat on the same layer.
  - Guide: `apps/web/AGENTS.md` 4.25, Help tours item 8.
- **The New contact box's paste box works like the editor's.** The requester, Dec 6, 2026: "modify the past box to behave in a similar manner as the edit form box. Keep the same height. and put the buttons to the right of it."
  - It keeps its two-line height (35px).
  - Pasted text turns it into **Input received - click to view**. Typed text stays a text box until the person leaves it.
  - The button opens a small pop-up over the box with:
    - the text;
    - **Clear input**;
    - the X.

    Escape closes the pop-up only.
  - Clear input empties the box, and `WorkstreamNewContact` then reads the next paste again, even the same text. The fields already filled stay.
  - **Read with AI** and **Stop** are to the right of the box. What the paste found is the line under it.
  - Tests (`contactReading.test.tsx`):
    - the button is locked while the AI reads;
    - an empty box is still a text box, with Read with AI beside it.
- **Darker text in the Feedback request box.** The requester: "Make text darker in the feedback text box data-kr-element="feedback-request-text"".
  - The text is at weight 500.
  - The hint uses the theme's muted text color in place of the browser's pale grey.
  - This reads darker in both themes. The text color itself was already the darkest text token.

## Checks

- `pnpm check`: see the report of this change set.
- **Not tried in the browser:** signing in needs the Cloudflare human check. Still to see:
  - the editor tour opening from its flag;
  - the New contact box after a paste, in Entry Context and popped out;
  - the Feedback text.

## Immediate (the requester)

1. Deploy with API patch 109 and web patch 663 if they are not out yet: `pnpm deploy:hotDelay3`. No migration.
2. Commit.

## Open

- `docs/17_Contact_Creation_Review.md` 1.1: stages C1 to C7, with the answers recorded. One point is still open: whether a user whose login email matches a contact is linked at once or after the super admin confirms.
- The New contact tour's paste step does not yet mention "click to view".
- Carried from web patch 663: see that list.
