# Outstanding Task List: Repository Patch 109

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 1:19pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 109  **Patch date:** 12-03
**Previous list:** `Outstanding Task List_Patch108_12_03.md`
**Same change set:** repository 109, tool kit 11. No API, web or tool change. No migration.

## Completed by this patch (the requester, Dec 3, 2026)

- `docs/04_Deployed_Architecture.md`: the two Bulk Billing Entry Workers, and the deploy of Dec 3, 2026.
- Tool kit 1.3.2 (guide, change list and API reference; the kit's code is the same as in 1.3.0).

Checked as done from earlier lists: the Dec 3 deploys, and the two R2 uploads for 1.3.1.

## Immediate (the requester), in this order

1. Commit and push this checkout.
2. Upload the 1.3.2 ZIP to R2, then `latest.json`.
3. Commit and push `D:\Repos\krhomebase-sdk`, and bring its `main` up to date with `testkrhtool`.

The Plugins screen says "Stored 1.3.2; this build is 1.3.1" until the next ordinary web deploy.

## Open

- The IT Overview: adding the two Workers to its catalog and diagram (an app change with a deploy).
- An automatic test that runs each released kit against the current KR Homebase page. Today there is none.
- `docs/patch-notes/README.md`, "Current lists", still names the lists of Nov 21, 2026.
