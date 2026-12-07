# Outstanding Task List: Web Patch 678

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 10:30am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 678  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch677_12_07.md`
**Same change set:** web only (no API, no migration). `packages/documents` changed with it (a worded QR placeholder, the watermark style and the regenerated PDF stylesheet); the API renders exactly as before, because only the web print view sets the new fields.

## Completed by this patch

- **Draft invoices print as drafts** (the requester, Dec 7, 2026: "a Diagonal DRAFT in watermark when printing an invoice that is not locked or sent"). The print handoff marks an invoice that is not locked and not void (`isDraftInvoice`, `InvoiceReportData.draft`; sending locks an invoice, so a sent one is never a draft). The print view then writes **DRAFT** diagonally across every page, on screen and on paper (`PaginatedPrintPreview`'s `watermark`, `.kr-print-page-watermark` in `print-document.css`: faint navy, over the content so the banners cannot hide it).
- **QR placeholder on a draft:** the QR box reads **QR code generated when sent** (`PayOnlineInfo.qrNote`; `payQrOf` and `QrPlaceholder` draw a dashed box with the words, so it never passes for a code). A note above the pages says why there is no code or pay link. Print asks the API for no pay link for a draft (it would refuse one).
- **Dev Mode server** (`pnpm dev`): a warning above the pages, "Dev Mode server: invoices cannot be printed for clients from here. No QR code or pay link is generated; print from krhomebase.com.", and the QR box reads **Dev Mode server: no QR code generated**. Print issues no pay link there (a printed link would be a real, live one). Print itself still works, for checking the layout. The samples are unchanged.
- **Lock and print** in the invoice editor now hands over the locked invoice (`openPrintView(true)`); it passed the copy read before the lock, which would have printed DRAFT on the client's copy.
- Tests: `templates.test.tsx` (the worded placeholder, the real code over it), `printDocuments.test.tsx` (`isDraftInvoice`, the handoff's `draft`). `pnpm documents:css` run.

## Checks

- `pnpm check` passed: web 1062 tests, documents 51, API 1726, and every other package.
- Browser (`pnpm dev`, client 307, invoice #18 unlocked, Print → Just reviewing; nothing written): 3 pages, DRAFT on each of the 3, the QR box reads "QR code generated when sent" in Option 1 and Option 2, the Dev Mode warning and the draft note above the pages. The sample invoice is unchanged (navy square, no DRAFT, no warning). No console errors. Not checked: a locked invoice printed on krhomebase.com (its real code, no DRAFT), and the watermark on paper.

## Immediate (the requester)

1. Commit (with web patch 677 if it is not committed yet).
2. Deploy: `pnpm deploy:hotDelay3`.
3. On krhomebase.com: print an unlocked invoice (Just reviewing) and see DRAFT and the QR words; print a locked one and see the real code and no DRAFT.

## Open

- From list 677: none of its own. From list 676: its browser check, the change feed for WorkStream, Tasks and Notes, the Account people and Help tab tours, and a Joint account choice in the create editor.
