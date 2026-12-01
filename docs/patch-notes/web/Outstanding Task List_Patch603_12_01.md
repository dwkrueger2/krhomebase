# Outstanding Task List: Web Patch 603

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 7:56am</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 603  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch602_12_01.md`
**Same change set:** none (repository patch 84 and API patch 69 are separate, also not committed). Branch `impeccable-11-09`.

## Completed by this patch

The requester (Dec 1, 2026): fix the layout of the Cloudflare AI Gateway editor (`data-kr-element="gpt-model-editor"`), its help texts as info icons, laid out like the Gemini 3.7 Flash editor; Impeccable `layout` on the GPT Models section.

- **`features/gpt/components/GptConnectionEditor_v2.client.tsx`** (new) is the OpenAI Direct and Cloudflare AI Gateway editor. `GptModelGatewayPage` draws it; the original `GptConnectionEditor.client.tsx` is unchanged and one import away.
  - **Header:** the same as the Gemini editor: "Selected connection · <provider>", the title, "Model:" with the pencil, the connection id with Copy, the credential status and Enabled.
  - **Fields:**
    - Labels sit beside their fields in the ruled column, two pairs a row from 1024px.
    - Every help text is an info tip. Before, the help lines ran into the next column.
    - For a gateway connection: Gateway ID, then Cloudflare account ID.
  - **One row each:** Temperature, Top P and Top K on a "Sampling" row; the three rates on a "Rates" row.
  - **System instruction:** a two-line box that can be pulled taller.
  - **Content storage:** the future content storage tick box.
  - **Actions:** the five actions at 24px. Save Settings shows "Settings saved" (grey) while nothing has changed.
  - **New for an outside provider's gateway model (`openai/...`):** Thinking level, which the GPT Worker sends as `reasoning_effort`. Temperature and Top P are greyed with a tip, because the Worker does not send them to those models.
  - **The key box:** hold-to-show and Upload .txt, as in the Gemini editor.
- **`GptDenseEditorParts.client.tsx`** (new): the Gemini editor `_v2`'s style maps, label, rate, key box and action row, moved unchanged so both editors draw alike. It adds `InlineNumber` and the text area and tick box looks. `GptGeminiEditor_v2.client.tsx` now imports them, with no visible change.
- **`useGptGateway.client.ts`:** a change to the key name or Config 1 to 3 now marks the settings unsaved for every provider (they are saved with the settings). Before, only Gemini's did, so the new "Settings saved" state would have blocked saving a changed Gateway ID.
- **Docs:** `DESIGN.md` 1.22 (Feature variations: the GPT editors' `_v2` layout) and `AGENTS.md` (web) 3.70.

### Checks

- `gpt.test.tsx` has a new test covering:
  - the gateway editor's fields and info tips, with no `<small>` help lines;
  - Thinking level and the greyed Temperature for `openai/gpt-6.2-sol`;
  - neither of those for a `@cf/...` model;
  - the OpenAI Direct words.
- `pnpm check`: see the final report.
- Browser: see the final report.

## Immediate (the requester)

- Commit (separately from repository patch 84 and API patch 69, or together).
- Deploy with the next web deploy (`pnpm.cmd deploy:hot` or `deploy:warn`).

## Later

- The Gemini editor's System instruction is still disabled ("not implemented at this time"), while the GPT Worker's `GENERATE` uses the saved instruction for every model. Enabling it there is a separate choice.
