# Outstanding Task List: Repository Patch 117

<small>Version 1.0</small><br>
<small>Updated Dec 4, 2026 8:36pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 117  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch116_12_04.md`
**Same change set:** API patch 102, web patch 653. No database change.

## Completed by this patch

- **A warn deploy checks who is signed in first** (the requester, Dec 4, 2026: "if there are not any active connections deploy right away"). `scripts/Deploy-Krhomebase.ps1`, warn mode (`pnpm deploy:hotDelay3`, `:hotDelay5`, `deploy:warn`):
  - After the tool check it lists who is signed in (`apps/api/scripts/check-active-sessions.ts`: one read-only SELECT of `kr_session`; a session counts when it is not revoked, not expired, and was seen within the person's own idle limit, 60 minutes unless they chose another).
  - Nobody, before the upload and again after it: the versions go live at once, as `pnpm deploy:hot` does. No countdown, no deploy window.
  - Someone, or no answer: the warning and countdown as before, after the list of names.
  - `-Me you@firm.com` (or the environment variable `KR_DEPLOY_ME`) leaves the deploying person's own sign-in out of the count; `-AlwaysWarn` counts down anyway.
  - A tab closed without logging out keeps counting until its idle limit passes (the server never ends an idle session itself).
- `docs/11_Deployment_PromptStart.md` and the root `AGENTS.md` name the check.

## Immediate (the requester)

1. To deploy without waiting when only you are signed in, set your sign-in email once, in PowerShell:

   ```powershell
   [Environment]::SetEnvironmentVariable('KR_DEPLOY_ME', 'your-sign-in@address', 'User')
   ```

   then open a new terminal.

## Open

- None.
