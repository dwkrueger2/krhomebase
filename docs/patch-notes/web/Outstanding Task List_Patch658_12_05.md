# Outstanding Task List: Web Patch 658

<small>Version 1.0</small><br>
<small>Updated Dec 5, 2026 1:29am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 658  **Patch date:** 12-05
**Previous list:** `Outstanding Task List_Patch657_12_05.md`
**Same change set:** API patch 106, repository patch 120.

## Completed by this patch

- **A real 404 page** (the requester, Dec 5, 2026: "the 404 is not showing more than a simple page"; shaped with Impeccable, the requester's choices: on its own, and "Nothing more" than the address and two actions).
  - `app/not-found.tsx` places `features/not-found/components/NotFoundScreen.client.tsx`. It is served with HTTP 404 for any unknown address and wherever a page calls `notFound()`.
  - It stands outside the frame, so it works signed in or out: its own theme scope, the navy title band with the KR Homebase mark, and one card on Shell Mist: "Page not found" with 404, the address asked for, one sentence, **Open KR Homebase** and **Go back**.
  - Density Contract and DESIGN.md button rules (26px buttons, 100ms hover, focus ring). Checked in the browser at 1280 and 375 wide.
- **Printed documents draw only a QR code that can be scanned** (shared `packages/documents`; see repository patch 120). In the print view an invoice shows its QR once the printed pay link is issued, and no square before. Billing Document Samples keep the placeholder square.
- Guide: `apps/web/AGENTS.md` 4.19 ("The 404 page").

## Immediate (the requester)

1. Deploy with API patch 106 (`pnpm deploy:hotDelay3`). No migration.
2. Commit.

## Open

- Help tour: the 404 page has none and needs none (nothing to learn). Say so if you want one.
- The 404 page is light only: it does not read the person's theme preference.
