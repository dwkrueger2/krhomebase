# Outstanding Task List: Repository Patch 178

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 6:01pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 178  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch177_12_23.md`
**Same change set:** API patch 149, web patch 718, tool kit 1.5.0 patch 15, bulk billing entry tool patch 13. No migration.
**Asked for:** the requester, Dec 23, 2026: "if there's some way to build a dependency tree so that we know the next time the API shape changes, that this is one of the things in the tree that needs to get updated. I think it is still better that on the health check for the workers that we require a compatibility in the meta. So let's have compatibility : and then let's put toolkit version in that compatibility. Let's make that a requirement", then "Go ahead".

## Completed by this patch

- **The kit version in every tool's health answer, required.** Kit 1.5.0 writes `meta.compatibility.toolKit` (tool kit patch 15). The API refuses a health answer without it (API patch 149). Plugins shows the kit (web patch 718). The check before a deploy (`pnpm deploy:check-tools`) names an active tool without it as one that would stop.
- **Our tools on kit 1.5.0:** the Feedback Viewer (`public/health-check`, `public/tool-calls.json`, README 2.14), the kit's example (`examples/hello-tool`) and the bulk billing entry tool (its patch 13: vendor tgz, `healthDocument(tool, meta)`).
- **The sandbox says what it matches:** `meta.compatibility` with `api` (`1.2.0 p149`) and `toolKit`. It reads `packages/tool-sdk/package.json` for that: root `AGENTS.md` 2.90, "Dependency direction", and `isolation.test.ts` allow that one file.
- **The dependency tree:** `IT_DEPENDENTS` in `packages/contracts/src/it.ts` (the sandbox, the AI connector, the external API, the Feedback Viewer: what each is built from, the folders watched, its deploy command). `pnpm deploy:check-dependents` (`apps/api/scripts/check-dependents.ts`, rules in `dependents.ts`, tests `test/dependents.test.ts`; read-only) names each one that is behind. `scripts/Deploy-Krhomebase.ps1` runs it after the API goes live (`Show-Dependents`); it never stops a deploy.
- Docs: `docs/04_Deployed_Architecture.md` 4.5 (section 8, the table), `docs/05_Outside_Tools.md` 2.16, `apps/api/AGENTS.md` 2.43, root `AGENTS.md` 2.90 (commands, root scripts table), kit README 3.1, CHANGELOG 2.2.
- Run on Dec 23, 2026, read-only, against the live Workers, before these deploys: the sandbox (API p148), the AI connector (API p139, the contracts changed since) and the Feedback Viewer (no kit) are behind; the external API cannot be compared.

## Not done

- **Deploy order** (the API refuses a tool without the kit version, and the deploy check stops an API deploy while an active tool lacks it):
  1. Release kit 1.5.0: `pnpm release:tool-sdk`, the two R2 uploads it prints, optionally `-PublishTo` the SDK clone.
  2. The bulk billing entry tool, sandbox then live (its patch 13), and `pnpm deploy:feedback-viewer`.
  3. The API and web (`pnpm deploy:hot` or `deploy:warn`), then the sandbox and the AI connector, as the check after the deploy will list.
- Still from before: the 1.4.2 ZIP upload to R2, the commit and push of the SDK clone for 1.4.2, and `pnpm narrations:record` (the time entry tour, version 4).
- Hello KRH (`D:\Repos\krhomebase-sdk\hello-krhomebase`) and the Google Chat scraper (`standalone-sdk-tools/google-chat-scraper`) still answer without the kit version. They are not changed from this session; once API patch 149 is live, neither opens until it is rebuilt on kit 1.5.0.
- The external API reports no version, so the check can only say "not sure" for it (giving it a health route needs the requester's go-ahead).
