# Outstanding Task List: Repository Patch 99

<small>Version 1.1</small><br>
<small>Updated Dec 2, 2026 10:56pm</small>

**Track:** Repository (`package.json`)
**Version:** 1.2.0  **Patch:** 99  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch098_12_02.md`
**Same change set:** API patch 87 and web patch 636. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- The GPT models Worker allows a second job, `contact-text-reading` (Read with AI).
- `AGENTS.md` 2.47: a closed chat or fork ends with a red-circle line too (the requester).
- Test answered `VALIDATION_PURPOSE_NOT_ALLOWED` under `pnpm dev`: local development uses the live GPT Worker, and the live one is still older. Step 2 below fixes it.

### Checks

- `pnpm check` passed: contracts 76, tool kit 32, documents 39, API 1423, external API 5, sandbox 151, Feedback Viewer 54, web 895 tests.
- Not deployed.

## Immediate (the requester), in this order

1. Commit.
2. Deploy the GPT models Worker.
3. Deploy the API and web.
4. Press **Test** in Firm Settings → Billing Rates → Read with AI.

## Later

- If the model runs through a Cloudflare AI Gateway: check whether that gateway's logging keeps the text sent. Not checked here.
- From patch 98: Tasks stage 3 step 4 (one conversation), stage 4 (review), stage 5 (FB-0021).
