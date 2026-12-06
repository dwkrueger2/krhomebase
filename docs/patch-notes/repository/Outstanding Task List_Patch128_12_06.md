# Outstanding Task List: Repository Patch 128

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 4:08pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 128  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch127_12_06.md`
**Same change set:** none (a document only).

## Completed by this patch

- **`docs/17_Contact_Creation_Review.md` 1.3:**
  - **Section 5:** where stages C1 to C7 stand, checked in the code.
    - C3's move is done.
    - C5 is decided.
    - C1 is started (the duplicate question).
    - C2, C4, C6 and C7 are not started.
  - **Section 5 also records an accepted behavior** (the requester: "this is ok behavior"): pasted text alone is not unsaved work.
  - **Section 6:** saving the phone and address kinds needs an API change but no migration.
    - A phone's kind goes in the contact method's `label`, as imported rows already do.
    - An address's kind goes in `address_type_lookup_id`, from the existing `address_type` rows.
  - Checked with read-only `SELECT`s on `krhomebase` (counts only).

## Immediate (the requester)

1. Commit. Nothing to deploy.

## Open

- **Phone and address kinds:** the API change in docs/17 section 6 waits for the requester's word.
- docs/17 stages C1, C2, C4, C6 and C7 wait for the requester's word. The suggested order is in section 5.
- The Save Changes colour (web patch 665 list).
