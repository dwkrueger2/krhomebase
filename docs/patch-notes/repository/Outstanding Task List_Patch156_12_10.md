# Outstanding Task List: Repository Patch 156

<small>Version 1.0</small><br>
<small>Updated Dec 10, 2026 7:39am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 156  **Patch date:** 12-10
**Previous list:** `Outstanding Task List_Patch155_12_09.md`
**Same change set:** none. `apps/api/scripts/check-active-sessions.ts` changed, but it is a development script, not part of the API Worker, so the API track does not advance.
**Asked for (the requester, Dec 10, 2026):** "give me a pnpm command that is like the deploy hot, but it'll be the sign out all. And let's do the sign out all delay 3 or sign out all hot, sign out delay 5, just like we do for the deploy."

## Completed by this patch

- `scripts/SignOut-All.ps1` (new): modes `hot`, `warn`, `status`, `finish`, `cancel`. Uses the deploy window (set by `signout-script`, estimate 1 minute) so open pages show the banner and sign themselves out; holds the API closed 45 seconds after the sign-out time; ends every open `kr_session` row (`revoked_reason` `sign_out_all`); clears the window. Audit rows `SIGN_OUT_ALL_WARN`, `SIGN_OUT_ALL`, `SIGN_OUT_ALL_CLEAR`. Nobody signed in: only the leftover sessions are ended. Refuses while a deploy is pending or a deploy window is open.
- `pnpm list:signins` (the requester, Dec 10, 2026: "give me a pnpm command list:signins"): `apps/api/scripts/check-active-sessions.ts --list` prints "== Who is signed in ==" and the people, leaves nobody out (`KR_DEPLOY_ME` not used) and ends with 0 (1 when the sessions cannot be read), so pnpm does not report a failure when someone is signed in.
- Root scripts `signoutAll:hot`, `signoutAll:hotDelay3`, `signoutAll:hotDelay5`, `signoutAll:warn`, `signoutAll:status`, `signoutAll:finish`, `signoutAll:cancel`.
- `pnpm signoutAll:status` was run (read-only): no window, one person signed in.
- `docs/11_Deployment_PromptStart.md` 2.3 (section 6.2a); root `AGENTS.md` 2.76.

## Not done

- `hot`, `warn`, `finish` and `cancel` were not run: they write the live database and sign everyone out. The requester runs the first one.
- The banner says "Server Maintenance" (the deploy's words); a sign-out-only wording would need an API and web change.
- A tab hidden or asleep during the window is not sent to the login page until it next calls the API (then refused).
- Carried from list 155: Reset practice account; a practice switch in the Tasks list; a test for the practice filter in new reports; Schema 9.0 pages after migration 155; migration 155 and the deploy of API 132 and web 698 if not done yet.

## Immediate (the requester)

1. Nothing to deploy: the script runs from this checkout. Try it when it suits: `pnpm signoutAll:hotDelay3`.
