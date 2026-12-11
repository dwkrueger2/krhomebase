# Outstanding Task List: Repository Patch 160

<small>Version 1.2</small><br>
<small>Updated Dec 11, 2026 3:29am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 160  **Patch date:** 12-11
**Previous list:** `Outstanding Task List_Patch159_12_10.md`
**Same change set:** API patch 136 and web patch 702.
**Asked for:** see web list 702.

## Completed by this patch

- Contracts (`packages/contracts/src/aiConnector.ts`): `aiKeyWipeWindow`, `AI_KEY_WIPE_DAYS` (30), `AI_KEY_WIPE_AFTER_END_DAYS` (7), and `wipeOpen`, `wipeSince`, `wipeClosesAt` on `AiKey`; `suggestedAiKeyLabel` and `AiKeysData.suggestedLabel` (test `aiKeyLabel.test.ts`).
- Contracts spoken guides: `src/narrations.ts` (`NarrationScript`, `NARRATIONS`, `narrationVersion` from the words, voice and vibe, `narrationKey`, the reply shapes) and the folder `src/narrations/` (`aiKeys.ts`, the AI keys guide's words, voice `coral`, model `gpt-4o-mini-tts` and vibe; `README.md`); test `narrations.test.ts` (4).
- Root script `narrations:record` (`pnpm --dir apps/api run narrations:record`).
- `docs/09_ENV_KeyMappings.md` 2.2: `KR_OPENAI_TTS_KEY_FILE`.
- Root `AGENTS.md` 2.81: `pnpm narrations:record` in Commands and the scripts table.
- Root `AGENTS.md` 2.80: a new `U6ConfirmationDialog` use names its marker with `krId`.
- `docs/24_AI_Connector_Plan.md` 1.5: decision 9 and section 4.4, the removal window.
- **Billing spoken guides** (the requester, Dec 11, 2026: "Build the a separate audio for the flat fee portions"): `packages/contracts/src/narrations/billing.ts`, two guides with one voice and vibe: `billing-workflow` (How client billing works, 5 steps) and `billing-flat-fees` (Billing a flat fee in parts, 4 steps); their ids in `NARRATION_IDS` and `NARRATIONS`; `narrations.test.ts` checks their steps; the folder's `README.md` 1.1 lists the guides. Record them with `pnpm narrations:record` (all three) or `-- --only billing-workflow` and `-- --only billing-flat-fees`.

## Not done

- Nothing committed or deployed. Patch 159 (with the personal skill and the local connector script, still uncommitted) and this patch go in one commit; deploy order as before: `pnpm deploy:hotDelay3`, then `pnpm deploy:ai-connector`, then the Custom Domain ai.krhomebase.com.
