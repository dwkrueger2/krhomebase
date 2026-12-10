# file: scripts/SignOut-All.ps1
# Signs everyone out of KR Homebase, with or without a warning, and deploys nothing (repository patch 156; the
# requester, Dec 10, 2026: "give me a pnpm command that is like the deploy hot, but it'll be the sign out all").
#
#   pnpm signoutAll:hot                  no warning: everyone is signed out now
#   pnpm signoutAll:hotDelay3            warn everyone for 3 minutes (the deploy banner above the top bar), then sign out
#   pnpm signoutAll:hotDelay5            the same with 5 minutes of warning
#   pnpm signoutAll:warn 10              the same with any number of minutes (1 to 120)
#   pnpm signoutAll:status               a sign-out waiting, the window, and who is signed in
#   pnpm signoutAll:finish               continue a sign-out whose terminal was closed (or clear its stuck window)
#   pnpm signoutAll:cancel               end the warning; nobody is signed out
#
# How it works (the deploy window of scripts/Deploy-Krhomebase.ps1, repository patch 34; nothing in the apps changed):
#  1. Who is signed in (apps/api/scripts/check-active-sessions.ts, read-only). Nobody: the open sessions left over are
#     ended (step 4) with no window and no wait.
#  2. The deploy window is written on the maintenance gate row (set by 'signout-script', estimate 1 minute), with an
#     audit_log row. With a warning, every open page shows "Server Maintenance in X minutes ... you will be logged out in
#     m:ss" and signs itself out at 0:00, as for a warn deploy. Hot: the window starts at once, so the API is closed and
#     each open page signs itself out on its next reading (every 30 seconds, and when its tab is shown).
#  3. After the sign-out time the API stays closed for 45 seconds (the banner reads every 30 seconds; the API caches the
#     window for 10), so nobody signs in again in between and every page in view has left.
#  4. Every session still open in kr_session is ended (revoked_at, revoked_reason 'sign_out_all'), with an audit_log row
#     naming how many. A tab that was hidden or asleep is refused at its next call and its sign-in page waits.
#  5. The window is cleared (green), with an audit_log row. The login pages reload when they see green.
#
# Your own sign-in is ended too. Unsaved work on any page is lost, as in a warn deploy: warn first unless nobody is working.
# It refuses while a deploy is pending or a deploy window is open (pnpm deploy:status). If this script never finishes,
# the window ends on its own 16 minutes after the sign-out time and nobody's session is ended by step 4.
#
# The small helpers below are copies of Deploy-Krhomebase.ps1's (that script runs its own mode switch at the top level,
# so it cannot be loaded into this one); change both together.
#
# The requester runs this script (it writes the live database): hard rule 4 of the root AGENTS.md.
# Windows PowerShell 5.1 or later. Run from anywhere; the script finds the repository from its own folder.

param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("hot", "warn", "status", "finish", "cancel")]
    [string]$Mode,
    # Minutes of warning before everyone is signed out (warn only).
    [Parameter(Position = 0)]
    [ValidateRange(1, 120)]
    [int]$Minutes = 5,
    # Warn only: the running person's sign-in email(s), comma-separated, not counted as someone signed in. They are
    # still signed out. Or set the environment variable KR_DEPLOY_ME.
    [string]$Me = $env:KR_DEPLOY_ME,
    # Count down (or close the API) even when nobody is signed in.
    [switch]$AlwaysWarn
)

$ErrorActionPreference = "Stop"
# wrangler writes UTF-8; Windows PowerShell 5.1 would read it in the console's old code page. This file stays plain ASCII.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
$Repo     = Split-Path -Parent $PSScriptRoot
$Api      = Join-Path $Repo "apps\api"
$Config   = "kr-api-wrangler.jsonc"
$Database = "krhomebase"
$StateDir        = Join-Path $Repo "deploy-state"
$DeployFile      = Join-Path $StateDir "pending.json"
$SignOutFile     = Join-Path $StateDir "signout-pending.json"
$SetBy           = "signout-script"
# The banner's estimate (minutes) and the window's own end after it (Deploy-Krhomebase.ps1 uses 15 too).
$EstimateMinutes = 1
$GraceMinutes    = 15
# Seconds the API stays closed after the sign-out time, before the sessions are ended and the window cleared.
$HoldSeconds     = 45

<# Runs pnpm.cmd in a folder, returns its output as text, and stops on failure (Deploy-Krhomebase.ps1's Invoke-Pnpm). #>
function Invoke-Pnpm([string]$Folder, [string[]]$Arguments, [switch]$Quiet) {
    Push-Location $Folder
    # Windows PowerShell 5.1 turns every line a program writes to stderr into an error; wrangler writes notices there.
    $previous = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $lines = & pnpm.cmd @Arguments 2>&1 | ForEach-Object {
            $text = "$_"
            if (-not $Quiet) { Write-Host $text }
            $text
        }
        $code = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $previous
        Pop-Location
    }
    $output = ($lines -join "`n")
    if ($code -ne 0) { throw "pnpm $($Arguments -join ' ') failed (exit $code).`n$output" }
    return $output
}

<# Runs one read-only SELECT and returns its first result set's rows. #>
function Read-Rows([string]$Sql) {
    $raw = Invoke-Pnpm $Api @("exec", "wrangler", "d1", "execute", $Database, "--remote", "--config", $Config, "--json", "--command", $Sql) -Quiet
    $start = $raw.IndexOf("[")
    if ($start -lt 0) { throw "wrangler d1 execute did not answer with JSON." }
    return @(($raw.Substring($start) | ConvertFrom-Json)[0].results)
}

<# Runs SQL that writes the live database (the window, the sessions and their audit rows). #>
function Invoke-Write([string]$Sql) {
    Invoke-Pnpm $Api @("exec", "wrangler", "d1", "execute", $Database, "--remote", "--config", $Config, "--command", $Sql) -Quiet | Out-Null
}

<#
.SYNOPSIS
Builds an audit_log insert (no person: the script acts, the requester runs it). Details go through SQLite's
json_object, so the command carries no double quotes (Windows PowerShell 5.1 does not escape them for pnpm.cmd).
#>
function Get-AuditSql([string]$Action, [string]$TargetTable, [string]$TargetId, [hashtable]$Details, [string]$Now) {
    $pairs = foreach ($key in ($Details.Keys | Sort-Object)) {
        $value = $Details[$key]
        if ($value -is [int]) { "'$key', $value" } else { "'$key', '$(([string]$value).Replace("'", "''"))'" }
    }
    $id = [guid]::NewGuid().ToString()
    return "INSERT INTO audit_log (id, request_id, actor_user_id, actor_email, actor_role, source, resource, action, target_table, target_id, matter_id, client_id, previous_json, new_json, idempotency_key, success, error_message, created_at) VALUES ('$id', 'signout-$id', NULL, NULL, NULL, 'deploy-script', 'deploy', '$Action', '$TargetTable', '$TargetId', NULL, NULL, NULL, json_object($($pairs -join ', ')), NULL, 1, NULL, '$Now');"
}

function Get-IsoNow { return [DateTime]::UtcNow.ToString("yyyy-MM-ddTHH:mm:ss.fffZ") }
function Format-Iso([DateTime]$When) { return $When.ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ") }

<# The deploy window on the gate row now: set_by, logout and expiry, or $null when there is none (migration 034 needed). #>
function Read-Window {
    $rows = Read-Rows "SELECT deploy_set_by AS setBy, deploy_logout_at AS logoutAt, deploy_expires_at AS expiresAt FROM kr_maintenance_gate WHERE id = 'krhomebase';"
    if ($rows.Count -eq 0 -or -not $rows[0].logoutAt) { return $null }
    # A window past its own end no longer closes anything (deployMaintenanceStatus).
    if ($rows[0].expiresAt -and [DateTime]::Parse($rows[0].expiresAt).ToUniversalTime() -le [DateTime]::UtcNow) { return $null }
    return $rows[0]
}

<# Stops when a deploy is pending or a window is open that this script did not write. #>
function Assert-NothingElseWaiting {
    if (Test-Path $DeployFile) { throw "A warn deploy is pending (deploy-state\pending.json). It signs everyone out itself; wait for it or run pnpm deploy:cancel." }
    $window = Read-Window
    if ($window -and $window.setBy -ne $SetBy) { throw "A deploy window is open (set by $($window.setBy), sign-out at $($window.logoutAt)). See pnpm deploy:status." }
    if ($window -or (Test-Path $SignOutFile)) { throw "A sign-out is already waiting. See pnpm signoutAll:status; pnpm signoutAll:cancel ends it." }
}

<# Writes the window: the banner from now, sign-out at $LogoutAt (now for hot), estimate 1 minute. #>
function Set-SignOutWindow([DateTime]$LogoutAt, [string]$Kind) {
    $now = Get-IsoNow
    $logout = Format-Iso $LogoutAt
    $expires = Format-Iso ($LogoutAt.AddMinutes($EstimateMinutes + $GraceMinutes))
    $sql = "INSERT INTO kr_maintenance_gate (id, locked, updated_at, deploy_notice_at, deploy_logout_at, deploy_expires_at, deploy_estimate_minutes, deploy_set_by) " +
        "VALUES ('krhomebase', 0, '$now', '$now', '$logout', '$expires', $EstimateMinutes, '$SetBy') " +
        "ON CONFLICT (id) DO UPDATE SET deploy_notice_at = excluded.deploy_notice_at, deploy_logout_at = excluded.deploy_logout_at, " +
        "deploy_expires_at = excluded.deploy_expires_at, deploy_estimate_minutes = excluded.deploy_estimate_minutes, deploy_set_by = excluded.deploy_set_by, updated_at = excluded.updated_at; " +
        (Get-AuditSql "SIGN_OUT_ALL_WARN" "kr_maintenance_gate" "krhomebase" @{ kind = $Kind; logoutAt = $logout; expiresAt = $expires } $now)
    Invoke-Write $sql
    if (-not (Test-Path $StateDir)) { New-Item -ItemType Directory -Path $StateDir | Out-Null }
    @{ logoutAt = $logout; kind = $Kind; startedAt = $now } | ConvertTo-Json | Set-Content -Path $SignOutFile -Encoding UTF8
    if ($Kind -eq "hot") {
        Write-Host "The API is closed now: every open page signs itself out within about 30 seconds." -ForegroundColor Yellow
    } else {
        Write-Host "Warning shown now; everyone is signed out at $($LogoutAt.ToLocalTime().ToString('h:mm:ss tt'))." -ForegroundColor Yellow
    }
}

<# Clears the window this script wrote (green). A window another script wrote is left alone. #>
function Clear-SignOutWindow([string]$Why) {
    $now = Get-IsoNow
    $sql = "UPDATE kr_maintenance_gate SET deploy_notice_at = NULL, deploy_logout_at = NULL, deploy_expires_at = NULL, deploy_estimate_minutes = NULL, deploy_set_by = NULL, updated_at = '$now' WHERE id = 'krhomebase' AND deploy_set_by = '$SetBy'; " +
        (Get-AuditSql "SIGN_OUT_ALL_CLEAR" "kr_maintenance_gate" "krhomebase" @{ reason = $Why } $now)
    Invoke-Write $sql
    if (Test-Path $SignOutFile) { Remove-Item $SignOutFile -Force }
    Write-Host "Window cleared: server status green (the API sees it within 10 seconds)." -ForegroundColor Green
}

<# Ends every session still open, with one audit row naming how many. #>
function Close-AllSessions {
    $open = [int](Read-Rows "SELECT COUNT(*) AS n FROM kr_session WHERE revoked_at IS NULL;")[0].n
    $now = Get-IsoNow
    $sql = "UPDATE kr_session SET revoked_at = '$now', revoked_reason = 'sign_out_all' WHERE revoked_at IS NULL; " +
        (Get-AuditSql "SIGN_OUT_ALL" "kr_session" "all" @{ sessionsEnded = $open } $now)
    Invoke-Write $sql
    Write-Host "Ended $open open session(s). Everyone must sign in again." -ForegroundColor Green
}

<# Lists who is signed in and returns $true only when nobody is (check-active-sessions.ts: 0 nobody, 10 someone, 20 unknown). #>
function Test-NobodySignedIn {
    Write-Host ""
    Write-Host "== Who is signed in ==" -ForegroundColor Cyan
    $arguments = @("exec", "tsx", "scripts/check-active-sessions.ts")
    if ($Me) { $arguments += @("--me", $Me) }
    Push-Location $Api
    $previous = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & pnpm.cmd @arguments 2>&1 | ForEach-Object { Write-Host "$_" }
        $code = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $previous
        Pop-Location
    }
    if ($code -eq 20) { Write-Host "Could not tell who is signed in, so the sign-out goes ahead as asked." -ForegroundColor Yellow }
    return ($code -eq 0)
}

<# Waits for the sign-out time and the hold after it; returns $false when the sign-out was cancelled meanwhile. #>
function Wait-ForSignOut {
    while ($true) {
        if (-not (Test-Path $SignOutFile)) { Write-Host "`nThe sign-out was cancelled." -ForegroundColor Yellow; return $false }
        $state = Get-Content $SignOutFile -Raw | ConvertFrom-Json
        $left = ([DateTime]::Parse($state.logoutAt).ToUniversalTime().AddSeconds($HoldSeconds) - [DateTime]::UtcNow).TotalSeconds
        if ($left -le 0) { Write-Host ""; return $true }
        $text = "{0}:{1:D2}" -f [int][Math]::Floor($left / 60), [int]([Math]::Floor($left) % 60)
        Write-Host -NoNewline "`rSessions end and the API opens in $text  (Ctrl+C stops waiting; pnpm signoutAll:finish continues later)   "
        Start-Sleep -Seconds 1
    }
}

<# The end of every sign-out: the sessions, then green. #>
function Complete-SignOut {
    Close-AllSessions
    Clear-SignOutWindow "signed out"
}

switch ($Mode) {
    "status" {
        if (Test-Path $SignOutFile) {
            $state = Get-Content $SignOutFile -Raw | ConvertFrom-Json
            Write-Host "A sign-out is waiting: $($state.kind), sign-out at $(([DateTime]::Parse($state.logoutAt)).ToLocalTime().ToString('h:mm:ss tt'))."
        } else { Write-Host "No sign-out is waiting." }
        $window = Read-Window
        if ($window) { Write-Host "Window open: set by $($window.setBy), sign-out at $($window.logoutAt) (UTC), ends by itself at $($window.expiresAt)." }
        else { Write-Host "No window open: server status green." }
        Test-NobodySignedIn | Out-Null
    }

    "cancel" {
        $window = Read-Window
        if ($window -and $window.setBy -ne $SetBy) { throw "The open window belongs to a deploy (set by $($window.setBy)); use pnpm deploy:cancel." }
        Clear-SignOutWindow "cancelled"
        Write-Host "Cancelled. Nobody's session was ended by this script (a page past 0:00 had already signed itself out)."
    }

    "finish" {
        $window = Read-Window
        if ($window -and $window.setBy -ne $SetBy) { throw "The open window belongs to a deploy (set by $($window.setBy)); use pnpm deploy:finish." }
        if (-not (Test-Path $SignOutFile)) {
            if ($window) { Clear-SignOutWindow "finish without a waiting sign-out" } else { Write-Host "No sign-out is waiting." }
            return
        }
        if (Wait-ForSignOut) { Complete-SignOut }
    }

    { $_ -in "hot", "warn" } {
        Assert-NothingElseWaiting
        if ((-not $AlwaysWarn) -and (Test-NobodySignedIn)) {
            Write-Host ""
            Write-Host "Nobody is signed in: ending any session left open, with no warning and no wait." -ForegroundColor Green
            Close-AllSessions
            return
        }
        if ($Mode -eq "hot") {
            Set-SignOutWindow ([DateTime]::UtcNow) "hot"
        } else {
            Set-SignOutWindow ([DateTime]::UtcNow.AddMinutes($Minutes)) "warn $Minutes"
        }
        if (Wait-ForSignOut) { Complete-SignOut }
    }
}
