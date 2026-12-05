# Outstanding Task List: API Patch 106

<small>Version 1.0</small><br>
<small>Updated Dec 5, 2026 1:29am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 106  **Patch date:** 12-05
**Previous list:** `Outstanding Task List_Patch105_12_05.md`
**Same change set:** web patch 658, repository patch 120.

## Completed by this patch

- **Stored emails show their pictures** (the requester, Dec 5, 2026: "Make sure all the invoices, receipts, images and sent communications have proper and valid image links").
  - The stored copy of a sent email still references its footer logo and pay QR as `cid:` images, which a browser cannot show. Preview sent email, the "email" link on a sent copy and a WorkStream entry's stored copy showed broken images.
  - `readDocumentFile` now serves the HTML through `viewableEmailHtml`: the logo and the QR (rebuilt from the link it wraps) go in as data addresses. The stored bytes do not change, so a re-send is still exact.
  - The file route is open to tools (`billing:read`, call 1). Its HTML is the same email, now with its pictures, so the call number was not raised.
- **Mail structure:** `multipart/related` now carries `type="multipart/alternative"` (RFC 2387), so a mail program does not list the inline logo as an attachment too.
- **PDFs:** the invoice and statement PDFs no longer print a QR square that cannot be scanned (`packages/documents`, repository patch 120).
- Comment fix: `emailLogo.ts` names `emailFooter()` in `firmEmail.ts`.
- Tests: viewing a stored email (logo and QR as data addresses, the stored copy unchanged), the related part's `type`.
- Checked and sound (no change): the logo PNG (valid, 512 by 512, identical to the old app's), the pay QR PNG and SVG, every `cid:` matched by its inline part, previews, re-send, no outside image addresses in any email.
- Guide: `apps/api/AGENTS.md` 2.1 ("Viewing a stored email").

## Immediate (the requester)

1. Deploy with web patch 658 (`pnpm deploy:hotDelay3`). No migration. Migration 118 is still needed for API patches 103 and 104.
2. Commit.

## Open

- The email preview's sample QR encodes the bare pay address (`https://pay.krhomebase.com/`), which answers the pay Worker's "not found" page when scanned. Staff only; leave it or point it at a sample page.
- The Statement of Account has no pay link yet, so its "Pay" button in the PDF is not a link. A statement pay link (an account link with its QR) is a separate piece of work.
- `pay.krhomebase.com/favicon.ico` answers 404 (the pay page has the browser's default tab icon). The pay Worker is in `workers/` and was not changed.
