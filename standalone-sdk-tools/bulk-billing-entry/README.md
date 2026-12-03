# Bulk Billing Entry

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 1:02am</small>

A KR Homebase outside tool. It reads a JSON file of Time & Fees entries, checks it, and saves the entries to one client, one at a time.

It is built as an outside developer would build it: only with the released tool kit (`vendor/krhomebase-tool-sdk-1.3.0.tgz`). Nothing here imports KR Homebase code, and nothing in KR Homebase depends on this folder. It can be moved to another repository as it is.

## What it does

1. **Instructions tab:** `billing-instructions.md` for the GPT, an example file, and a reference sheet for one client (matters, staff codes, rates).
2. **Import tab:** checks the JSON file, matches it to the client, shows errors and warnings, warns that saving cannot be undone, saves, retries, reports, and deletes what it saved.
3. **History tab:** the batches saved with this tool, their entries, a button that opens the client's Time & Fees in a new tab, and deleting.

## Rules it keeps

- Only **Delay Bill**, **Bill Next Invoice** and **Not Billable**. Never Billed, never invoices, payments or trust. KR Homebase refuses those too.
- The file stays in the browser page. KR Homebase gets each entry, the file's name and its fingerprint (SHA-256). The file is not kept anywhere.
- Every entry has its own key, so a retry can never save it twice.
- The same file used again for the same client is recognized, and the earlier batch can be continued.
- The tool deletes only entries it saved, and only while they are on no invoice.

## Two copies

| | Sandbox | Live |
|---|---|---|
| Worker | `krhomebase-bulk-billing-sandbox` | `krhomebase-bulk-billing` |
| Trusts | the tool sandbox only | `https://krhomebase.com` only |
| Build | `pnpm run build:sandbox` | `pnpm run build:live` |
| Deploy | `pnpm run deploy:sandbox` | `pnpm run deploy:live` |
| Shown as | Loud yellow banner: made-up data | Small LIVE mark |

The page asks KR Homebase where it is. A sandbox build in live, or a live build in the sandbox, shows nothing. The Worker's `/health-check` fails when it serves the wrong build.

## Install, run, register

```powershell
$Tool = "D:\Repos\krhomebase\standalone-sdk-tools\bulk-billing-entry"
Set-Location $Tool
pnpm install
pnpm dev               # serves the sandbox build's page (Vite prints the address)
pnpm run typecheck
pnpm run registration  # prints what the super admin types in, for both copies
```

Open the sandbox page, `https://krhomebase-sandbox-api.dankrueger.workers.dev`, with the tool's address, client id and sandbox secret. An entry whose description contains `[sandbox fail]` is refused there, to try the failure report.

## Icons

`public/tool-icon.svg` is the static hub mark redrawn for the menu (24 by 24, no text; the C is an arc). `public/hub-animated-logo.svg` is the animated mark, shown in the tool's header, copied unchanged from the Crendant design pack.
