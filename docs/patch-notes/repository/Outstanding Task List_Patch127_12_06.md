# Outstanding Task List: Repository Patch 127

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 3:15pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 127  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch126_12_06.md`
**Same change set:** web patch 665.

## Completed by this patch

- **`docs/17_Contact_Creation_Review.md` 1.2:**
  - A matching login email links the user at once, with no super admin step. The requester: "a contact can have the same email as another user or contact. This needs to be allowed. And we don't need to have a SuperAdmin confrim this."
  - The rule: one person contact with that email and not yet a user is used. Otherwise a new person is made, as today.
  - Row 5 and stage C3 record that the editor moved into `apps/web` and the Legacy editor is gone (web patch 665).
- **`apps/test`:** `client-editor-dialog/` is removed (moved into `apps/web`); its README is 1.5.

## Immediate (the requester)

1. Deploy with web patch 665: `pnpm deploy:hotDelay3`. No migration.
2. Commit.

## Open

- docs/17 stages C1 to C7 wait for the requester's word to start.
- The Save Changes colour: see the web patch 665 list.
