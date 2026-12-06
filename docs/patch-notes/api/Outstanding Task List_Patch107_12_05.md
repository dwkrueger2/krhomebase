# Outstanding Task List: API Patch 107

<small>Version 1.0</small><br>
<small>Updated Dec 5, 2026 10:46am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 107  **Patch date:** 12-05
**Previous list:** `Outstanding Task List_Patch106_12_05.md`
**Same change set:** none (API only; the web and the repository tracks did not change).

## Completed by this patch

- **A sent copy keeps its own pictures** (the requester, Dec 5, 2026: "Yes store them"):
  - When a billing email is sent, its pictures are stored with the copy. These are the footer logo and, when the email has a pay link, its QR code. Each is a file with purpose `other` beside the PDF and the HTML, and its Content-ID is in the document notes (`files[].contentId`).
  - **No migration:** `media_asset.purpose` already allows `other`.
  - Opening a sent copy (the "email" link, Preview sent email, a WorkStream entry's copy) shows the pictures that were sent. A re-send sends them too, so an old copy stays as it went even after the logo changes.
  - A copy stored before this patch has no pictures of its own. It falls back to the current logo and a QR rebuilt from its link, as API patch 106 did.
- **The preview's QR** (the requester: "QR Code Generated on Send"):
  - An invoice or receipt email preview drew a sample QR of the pay site's bare address. Scanning it led to the pay site's "not found" page.
  - The preview now shows a marked square, "QR code generated on send", in the same place and size (`payQrPreviewImage`, an SVG). It is shown only in the preview frame and is never sent.
- The tool route for stored files (`billing:read`, call 1) returns the same email with the pictures it was sent with, so its call number was not raised.
- Tests:
  - A sent copy stores the logo (and the QR with a pay link), and its media row has purpose `other`.
  - Opening and re-sending use the stored pictures, which the tests show by swapping the stored logo.
  - `viewableEmailHtml` prefers the stored pictures.
  - The preview's QR is the placeholder.
- Guide: `apps/api/AGENTS.md` 2.2.

## Immediate (the requester)

1. Deploy with web patch 658 (`pnpm deploy:hotDelay3`). No migration for this patch. Migration 118 is still needed for API patches 103 and 104.
2. Commit.

## Open

- Each sent email now stores one more copy of the footer logo (about 23 KB) and, with a pay link, its QR (a few KB). Nothing removes them apart from the copy.
- In the preview, the link around the placeholder still points at the sample address (`<pay host>/p/…`). It is a preview frame for staff only; the sent email carries the real link.
- Still open from patch 106: the Statement of Account has no pay link, so the "Pay" button in its PDF is not a link. The pay site's favicon answers 404 (`workers/`, not changed).
