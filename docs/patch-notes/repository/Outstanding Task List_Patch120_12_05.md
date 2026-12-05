# Outstanding Task List: Repository Patch 120

<small>Version 1.0</small><br>
<small>Updated Dec 5, 2026 1:29am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 120  **Patch date:** 12-05
**Previous list:** `Outstanding Task List_Patch119_12_04.md`
**Same change set:** API patch 106, web patch 658.

## Completed by this patch

- **The pay QR code in printed documents** (`packages/documents`; the requester, Dec 5, 2026: "proper and valid image links").
  - `payQrOf` (`reportParts.tsx`) decides for both invoice options and the Statement of Account: the real code when the document has a pay link with its QR, the placeholder square only on a sample (`PayOnlineInfo.sampleQr`), else no QR box and no "Scan the code" words.
  - Before, a statement and an invoice sent or printed without a link printed a square that could not be scanned, and the statement printed an empty "( )". Option 2 never drew the real code; it does now.
  - Test: `templates.test.tsx`. No template class changed, so the PDF stylesheet did not change.
- Guide: `packages/documents/AGENTS.md` 1.8 ("The pay QR code").

## Immediate (the requester)

1. Deploy with API patch 106 and web patch 658 (`pnpm deploy:hotDelay3`). No migration.
2. Commit.

## Open

- Carried from repository patch 119: see that list.
