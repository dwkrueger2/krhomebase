# Outstanding Task List: Web Patch 605

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 8:33am</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 605  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch604_12_01.md`
**Same change set:** none. Branch `impeccable-11-09`.

## Completed by this patch

The requester (Dec 1, 2026) asked for two things:
- an INFO button under "Enabled for application modules" that explains the Cloudflare fields, with the GPT and Cloudflare docs at the top;
- the binding explained, and the key box greyed out when no key is used.

### The INFO dialog

New file: `features/gpt/components/GptGatewayInfoDialog.client.tsx`, a custom `role="dialog"` in the pattern of `TrustInstructionsDialog`. It closes with Close, Escape or the backdrop. It holds:
- **Docs first:**
  - **GPT docs:** the model's page in Cloudflare's catalog (`modelDocLinks`), plus OpenAI's model docs for an `openai/...` model.
  - **Cloudflare docs:** AI Gateway, the Workers AI binding with AI Gateway, Unified Billing, Provider keys (BYOK), Gateway authentication and Workers AI.
- **The route in use now:** the Workers AI binding, or the gateway address with the saved key.
- **How the GPT Worker reaches the model:** both routes. A typed key is not used until it is saved, and a saved key cannot be removed on this page.
- **Drawn into the page body** (`createPortal`, with the theme scope). Drawn in place, the working panel held it under the top bar, which covered its header and links.
- **The fields:** Model, Gateway ID, the key switch, Cloudflare account ID, Credential type (the name a key is saved under: leave `api-key`; `gateway-auth-token` and how to save it), the key, Approved API key reference (a label only), Thinking level, Sampling and Rates.

### The editor (`GptConnectionEditor_v2.client.tsx`, Cloudflare AI Gateway connections only)

- **INFO button:** under the Enabled switch (Signal Orange outline, 22px).
- **Use a saved provider key** (a tick box with an info tip):
  - **Off** (the start when no key is saved): Credential type, the key box, hold-to-show, Upload .txt, Cloudflare account ID and Save Credential are greyed. The key box reads "Not used: the Workers AI binding needs no key".
  - **On:** they can be filled and the key saved.
  - **While a key is saved:** the switch stays on and locked.
- **Field order for a gateway connection:** Gateway ID beside Approved API key reference, then the switch beside Cloudflare account ID, then Credential type beside the key.

### Shared parts and tests

- `GptDenseEditorParts.client.tsx`:
  - `SecretField` takes `disabled`.
  - `DenseEditorActions` takes `credentialDisabled`.
  - New looks for the INFO button and the header's right side.
- `gpt.test.tsx` has two new tests:
  - the greyed fields and INFO, a saved key locking the switch on, and OpenAI Direct without either;
  - the dialog: the docs before the route line, the model links, the route wording, and `modelDocLinks` for `@cf/...` and `workers-ai/@cf/...`.

### Checks

- `pnpm check` passes (web 722 tests).
- Seen in the browser pane at 1373 by 612:
  - INFO under Enabled, and the greyed key fields with the switch off.
  - The dialog centered over the whole window (640 by 592 px), focus on Close, Escape closes it.

## Immediate (the requester)

- Commit (with web patches 603 and 604, or after them).

## Later

- **Removing a saved key.** There is no route to remove a saved key. A connection with a key always uses the gateway address until the connection is deleted and added again.
  - A "Remove saved key" action would need a GPT Worker command, an API route and a button here.
