# Outstanding Task List: Web Patch 705

<small>Version 1.0</small><br>
<small>Updated Dec 12, 2026 12:08pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 705  **Patch date:** 12-12
**Previous list:** `Outstanding Task List_Patch704_12_12.md`
**Same change set:** repository patch 163 and API patch 139.
**Asked for:** the requester, Dec 12, 2026: "lets fix the tip", "Show Revoked keys" (not ticked at first), the skill telling "which key it's using", "a way of deleting unused Keys that have no entries" and "I don't want duplicate keys names" (plan `docs/24_AI_Connector_Plan.md`, section 4.9).

## Completed by this patch

- The tip on "Not used yet" says that no skill download is recorded, not that the skill was not downloaded.
- **Show Revoked keys** (`data-kr-action="ai-keys-show-revoked"`), not ticked at first, with the number of keys it would add.
- **The wastebasket** after Revoke on a key with no entries (`data-kr-action="ai-key-delete"`, dialog `u6-confirmation-dialog-DeleteAIKey`).
- A label the person already has is refused beside Make key, before the press.
- Seen in the built-in browser with made-up keys, light and dark, on a temporary page that has been removed: the list, the box, the refused label, the dialog and the call it makes.
- `apps/web/AGENTS.md`.

## Not done

- Not seen signed in, with real keys.
- **To check:** no download was recorded for "Dan API Key_3", made after patch 704 went live (read-only look, Dec 12, 2026). Either Download Claude skill was not pressed, or the note of it failed; the requester is asked.
- Drive and Docs have no icon of their own (`note` stands in); plan docs/25 stage 6.
- Remove `apps/test/ai-entry-links` and its door once the requester has checked the real screen.
- The other `U6ConfirmationDialog` uses keep the shared marker until their screens are next worked on.
- Open question from Dec 11, 2026: should a recorded spoken guide always start in its recorded voice, even when the browser has a saved browser voice (`useNarration.client.ts`)?
