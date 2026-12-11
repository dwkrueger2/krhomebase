// file: apps/web/features/ai-connector/aiKeysWalkthrough.ts
/**
 * How to use AI keys, as five connected steps with a spoken guide (web patch 702; the requester, Dec 11, 2026: "more
 * like a wizard with arrows ... a little bit more human instead of dense text", read aloud "as the user's talking, just
 * have it go from section to section", under about three minutes, with 1.1, 1.5 and 2.0 speeds).
 *
 * Pure: the steps with their header colors. The player's helpers (speeds, sentences, voices) are in
 * `components/narration/narrationText.ts`, shared with the billing Help tab. The words are the spoken guide `ai-keys` in the contracts
 * (`packages/contracts/src/narrations/aiKeys.ts`). It is read by the recorded OpenAI voice when its current version is
 * recorded (`pnpm narrations:record`; the requester, Dec 11, 2026: "I like the OpenAI voices way better"), and the
 * person may choose one of their browser's own voices instead (the Voice list).
 */

import { AI_KEYS_NARRATION, type NarrationStep } from '@krhomebase/contracts'

/** One step of the walkthrough: the guide's step (`say` is read aloud, `body` is the card) and its header color. */
export interface WalkthroughStep extends NarrationStep {
  /** The card's header color (the billing Help tab's palette). */
  band: string
}

/** Each step's header color, by step id. */
const BANDS: Record<string, string> = { make: '#dcecf1', keep: '#fff7cf', claude: '#e8e2f2', ask: '#e6f1e8', control: '#f2e9de' }

/** The steps, from the one copy of the words in the contracts (`src/narrations/aiKeys.ts`), which a recording follows. */
export const AI_KEYS_WALKTHROUGH: readonly WalkthroughStep[] = AI_KEYS_NARRATION.steps.map((step) => ({ ...step, band: BANDS[step.id] ?? '#e8eef2' }))
