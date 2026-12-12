# Outstanding Task List: Web Patch 704

<small>Version 1.0</small><br>
<small>Updated Dec 12, 2026 11:26am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 704  **Patch date:** 12-12
**Previous list:** `Outstanding Task List_Patch703_12_11.md`
**Same change set:** repository patch 162 and API patch 138. Needs migration 162.
**Asked for:** the requester, Dec 12, 2026: "go ahead and build the Update skill button and Skill column", and a feedback request: Download Claude skill and I saved it "do not show the user that they are clickable".

## Completed by this patch

- **Skill column** in User Settings, AI keys (`data-kr-element="ai-key-skill"`): the version that last used the key, "update available" in Signal Orange when older, Claude Code, ChatGPT, or the version downloaded and not used yet.
- **Update skill** (`data-kr-action="ai-key-update-skill"`, dialog `u6-confirmation-dialog-UpdateAISkill`): a new key and the current skill in one step, on the person's own active keys. The notice then says how to finish the update in Claude.
- **Download Claude skill** is Signal Orange with a download icon inside and a rainbow border; **I saved it** is the standard dark blue (Ledger Slate). The card's other buttons change under the pointer.
- `apps/web/DESIGN.md`: the one exception to the spectrum rule. `apps/web/AGENTS.md`.
- Seen in the built-in browser with made-up keys, light and dark, on a temporary page that has been removed: the list, the dialog, the notice, the calls made and the file name. No console errors.

## Removed from the previous list

- Migration 161 not applied: applied by the requester, Dec 11, 2026.

## Not done

- Not seen signed in, with real keys: migration 162 is not applied.
- Drive and Docs have no icon of their own (`note` stands in); plan docs/25 stage 6.
- Remove `apps/test/ai-entry-links` and its door once the requester has checked the real screen.
- The other `U6ConfirmationDialog` uses keep the shared marker until their screens are next worked on.
- Open question from Dec 11, 2026: should a recorded spoken guide always start in its recorded voice, even when the browser has a saved browser voice (`useNarration.client.ts`)?
