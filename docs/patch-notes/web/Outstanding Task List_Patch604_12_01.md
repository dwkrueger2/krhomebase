# Outstanding Task List: Web Patch 604

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 8:16am</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 604  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch603_12_01.md`
**Same change set:** none. Branch `impeccable-11-09`.

## Completed by this patch

The requester (Dec 1, 2026): an info icon beside the model's edit pencil, saying the model must be exactly the one listed in Cloudflare.

- `features/gpt/components/GptConnectionEditor_v2.client.tsx`: a `GptInfoTip` beside the pencil on the "Model:" line.
  - **Gateway connection:** "Must be exactly the model id Cloudflare lists, including its prefix", with `openai/gpt-6.2-sol` and `@cf/meta/llama-3.3-70b-instruct-fp8-fast` as examples and the Cloudflare model catalog as the place to look.
  - **OpenAI Direct:** the same words about OpenAI's model list.
- **Fixed, found while checking this in the browser:** a model changed with the pencil was always named "Gemini · <model>", because the pencil had been on the Gemini editor only. The save sends that name, so a Cloudflare connection would have been stored as "Gemini · openai/gpt-6.2-sol".
  - Now `renamedModelDisplayName` (`gptGatewayRows.ts`, used by `useGptGateway`) keeps the row's own provider part: "Cloudflare AI Gateway · openai/gpt-6.2-sol".
- `gpt.test.tsx`: both tips and the new name rule are checked.

### Checks

- `pnpm check` and the browser: see the final report.

## Immediate (the requester)

- Commit with web patch 603 or after it.
- On the gpt-6.2-sol connection, change the model to `openai/gpt-6.2-sol` with the pencil, then Save Settings.
