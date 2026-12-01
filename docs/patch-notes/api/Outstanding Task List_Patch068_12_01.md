# Outstanding Task List: API Patch 68

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 1:03am</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 68  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch067_12_01.md`
**Same change set:** repository patch 83 (the GPT Worker). No route change, no migration.

## Completed by this patch

- `src/features/gpt/gpt.test.ts`: two tests for OpenAI models through the Workers AI binding, against the real Worker code.
  - The fields Cloudflare documents are sent: `max_completion_tokens` and `reasoning_effort`, with no Temperature or Top P.
  - The Responses-shaped reply is read: the text from `output[]` or `output_text`, and the tokens from `input_tokens` and `output_tokens`, cached tokens included.
  - A `workers-ai/@cf/...` model keeps `max_tokens`, `temperature` and `top_p`.

## Immediate (the requester)

- Commit with repository patch 83. The API itself has not changed, so it needs no deploy for this patch.
