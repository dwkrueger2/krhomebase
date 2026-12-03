# Outstanding Task List: API Patch 88

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 11:28pm</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 88  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch087_12_02.md`
**Same change set:** Web patch 637 (deploy it after). Branch `impeccable-11-09`. No migration.

## Completed by this patch

- A new preference, `workstreamContactTags`: the Any contact tag (`++`) and the New contact tag (`+++`). It is saved on its own, so the four tags people saved earlier do not change.
- Tags that are in each other's way are refused (`WORKSTREAM_TAGS_CLASH`). Only the New contact tag may start with another tag (Any contact).

### Checks

- `pnpm check` passed: contracts 78, tool kit 32, documents 39, API 1424, external API 5, sandbox 151, Feedback Viewer 54, web 896 tests.
- Not deployed.

## Known limits

- Two saves of the tags at the same instant, from two windows, can both pass the check.
- From patch 87: the notes the AI reads are checked only for numbers, emails and web addresses; a street for its numbers and one word; the kind of business is the model's choice; two presses at the same instant can both pass the hourly limit.

## Later

- From patch 86: the duplicate check and the save are two steps; a phone with fewer than ten digits is not compared.
- From patch 85: an entry's note does not follow a later change to its task's description; a task whose entry was deleted gets a new one only when its client changes; a task for a lead can be made only on one of the lead's WorkStream entries.
