# Outstanding Task List: API Patch 132

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 9:48pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 132  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch131_12_09.md`
**Same change set:** web patch 698 and repository patch 155. **Needs migration 155 first.**
**Asked for:** see repository list 155 (practice accounts).

## Completed by this patch

- `features/practice/` (new): `PUT /v1/clients/{clientId}/practice` and `POST /v1/users/{userId}/practice-account` (super admin; closed to tools); history refusal, owner checks, the reindeer name, numbers 901 to 999, one batch with its audit rows; registered in `app.ts`; tests `practice.test.ts`.
- Contacts: `clientIsPractice` on every contact; the next real client number leaves practice accounts out (`contact-edits`).
- Billing: `isPractice` and `practiceOwnerUserId` on the record's client; P-numbered invoices (`VALIDATION_INVOICE_NUMBER_PRACTICE`); live card payments refused (`PRACTICE_LIVE_NOT_ALLOWED`); the firm-wide WIP view leaves practice accounts out.
- Card payments and pay links: the Stripe sandbox for a practice account on every server.
- Billing documents: the staff-only recipient rule before anything is stored (`PRACTICE_RECIPIENT_NOT_ALLOWED`), `practice` in the email info, `[PRACTICE]` and the document line in the email, its text and the PDF, sandbox preview and receipt links; tests in `billing-documents.test.ts`.
- WorkStream: `clientIsPractice` on entries; the feed leaves practice entries out unless `practice=true`; recipients answer `practice` (the signed-in person marked `isViewer`); the email rule and `[PRACTICE]`.
- Users: `practiceAccount` on each user.
- `openapi.json` and `tool-calls.json` rewritten (64 calls; new optional fields; call numbers unchanged).
- `apps/api/AGENTS.md` 2.26 (Practice accounts).

## Not done

- See repository list 155.
