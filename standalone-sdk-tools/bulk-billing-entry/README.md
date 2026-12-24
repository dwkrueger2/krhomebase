# Bulk Billing Entry

<small>Version 1.8</small><br>
<small>Updated Dec 23, 2026 9:38pm</small>

A KR Homebase outside tool. It reads a JSON file of Time & Fees entries, checks it, and saves the entries to one client, one at a time.

It is built as an outside developer would build it: only with the released tool kit (`vendor/krhomebase-tool-sdk-1.5.0.tgz`). Nothing here imports KR Homebase code, and nothing in KR Homebase depends on this folder. It can be moved to another repository as it is.

## What it does

**Wizard tab,** six steps with a colorful progress bar:

1. **Download:** `01 Billing Instructions for the GPT.md`, `02 JSON Example.json`, `03 Client Package - <number> <name>.md` (matters, staff codes with each person's usual rate, and the firm's rate table).
2. **Ask the GPT:** the message to paste.
3. **Upload:** the JSON file, dropped, chosen or pasted.
4. **Validate:** checks it, matches it to the client, shows errors and warnings, and a list to copy for the GPT. An entry with a warning can still be saved; its row is pale orange, here and in the results.
5. **Inject:** warns that it cannot be undone, then saves the entries one at a time.
6. **Review:** what became of each entry, the error report, retry, keep, or undo (deletes what it saved).

**History tab:** the batches saved with this tool, their entries, a button that opens the client's Time & Fees in a new tab, and deleting.

## Rules it keeps

- Only **Delay Bill**, **Bill Next Invoice** and **Not Billable**. Never Billed, never invoices, payments or trust. KR Homebase refuses those too.
- **No Charge** and **Pro Bono** (tool patch 14; needs KR Homebase API patch 151): time given away keeps its real hours and rate, is always $0.00 and goes on the invoice, so it takes any of the three statuses (Bill Next Invoice unless the notes say otherwise). The invoice shows the hours, so the description does not repeat them.
- A no-charge call or text whose notes give no time stays a Time entry of 0 hours at 0.00. It may be **Delay Bill**, so it waits for the client's invoice at $0.00, or **Not Billable**, never Bill Next Invoice. The GPT is told to use Delay Bill for them, unless the notes say otherwise.
- **Flat Fee Work** (tool patch 10) and an **Expense Recovery** a flat fee covers (tool patch 11) name their fee, are 0.00 and always Not Billable. Any other expense is quantity times unit cost.
- Any other entry whose notes do not say when to bill it is **Bill Next Invoice** (the requester, Dec 10, 2026; it was Delay Bill until patch 8).
- **Rates** (the requester, Dec 10, 2026; patch 9): the GPT writes a rate for every `Time` entry: the notes' dollar rate, else a rate class the notes name, else the person's usual rate. For a person with no rate assigned it asks, showing the firm's rate table. A file without a rate is still accepted (KR Homebase's usual rate is used, with a warning), and a rate that matches no firm rate class is a warning, not a refusal. KR Homebase has no client-specific rates.
- It makes only the calls on its list (`calls` in `src/tool.ts`, served at `/tool-calls.json`).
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

Open the sandbox page, `https://krhomebase-sandbox-api.dankrueger.workers.dev`, with the tool's address, client id and sandbox secret. Step 3 has practice files there. The sandbox keeps nothing, so the page itself remembers what was saved until it is reloaded (`src/lib/practice.ts`, sandbox build only). An entry whose description contains `[sandbox fail]` is refused there, to try the failure report.

## Icons

`public/tool-icon.svg` is the static hub mark redrawn for the menu (24 by 24, no text; the C is an arc). `public/hub-animated-logo.svg` is the animated mark, shown in the tool's header, copied unchanged from the Crendant design pack.
