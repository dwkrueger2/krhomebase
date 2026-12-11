# Outstanding Task List: Web Patch 702

<small>Version 1.2</small><br>
<small>Updated Dec 11, 2026 3:29am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 702  **Patch date:** 12-11
**Previous list:** `Outstanding Task List_Patch701_12_10.md`
**Same change set:** repository patch 160 and API patch 136 (needed first: the keys' removal window).
**Asked for:** the requester, Dec 11, 2026, after testing the AI connector locally: name the confirmation dialog's marker, limit removing a key's entries together, explain how to use AI keys, check the card's edge cases, and stop the Dashboard flashing before the start page.

## Completed by this patch

- `U6ConfirmationDialog` takes `krId`: `data-kr-id="u6-confirmation-dialog-<krId>"` and `u6-confirmation-dialog-backdrop-<krId>`; left out, the shared marker stays. The AI keys card's two: `RevokeAIKey`, `DeleteAIEntries`.
- AI keys card (`features/ai-connector/components/AiKeysCard.client.tsx`):
  - **How to use AI keys** (`KeyHelp`): the steps, the skill download, staying signed in, a lost key, removing entries, the setup page. Folding; open until the person has an active key; its heading in the link blue.
  - Make key says why it waits (`aiKeyLabelProblem`: no label yet, too long, `<` or `>`; or every open key used) in its tip and beside it, and shows "n of 5 open".
  - **Entries** follows the key's window from the API (`wipeClosedWords`, `wipeReachWords`): the last 30 days; a revoked or ended key for 7 days after it stopped. The dialog and the Revoke dialog say so.
  - Edge cases fixed: revoking the key just shown closes its notice; a wipe report that could not be read now closes on Close (it did nothing); only the latest list read is drawn when Everyone's keys is ticked twice quickly.
  - **How to use AI keys as a walkthrough** (the requester, Dec 11, 2026: "more like a wizard with arrows ... a little bit more human", read aloud, lighting each step, speeds 1.1, 1.5 and 2.0): `AiKeysWalkthrough.client.tsx` (five colored step cards with drawings and arrows; the old `KeyHelp` removed), `useNarration.client.ts` (a **Voice** list, the requester: "Add a voice picker"; then, "I like the OpenAI voices way better": first the recorded voice, "KR Homebase voice: Coral (AI)", when the guide's current words are recorded, loaded as a blob on the first Listen and followed by its step start seconds, the status saying "AI-generated voice"; else the browser's own voices, the most natural first; a recording that fails falls back to the browser voice), `aiKeysWalkthrough.ts` (the steps from the contracts' spoken guide `ai-keys`, header colors, `stepAtTime`, voice ranking and labels), `fetchNarration` and `fetchNarrationAudio` in `api.client.ts`, `play` and `pause` in the icon registry. Seen in the browser: step 1 lit on Listen, a card jump to step 4, 1.5×, Pause, and a voice change while reading (kept in this browser). Edge offers its Natural voices and Chrome Google's; the built-in app browser only David, Mark and Zira.
  - **The Label box starts with a suggested label** (the requester, Dec 11, 2026: "use the person's first name API key and then call it _1, _2"): the API's `suggestedLabel`, "Dan API Key_1", the next number after each key made; typing replaces it, and the suggestion alone is not unsaved work. Seen in the browser: "Dan API Key_1", Make key on.
  - Everyone's keys has a tip: super admins only (it was already shown only to them).
- `ApplicationShell`: the workspace draws only its watermark logo until the address is read, so a reload of the Workstream or Leads no longer shows the Dashboard's widgets first.
- Tests: `aiConnector.test.tsx` (+2), `U6ConfirmationDialog.test.tsx` (+1), `ApplicationShell.test.tsx` and `preferences.test.tsx` (the first draw names the section but holds no panel).
- Checks: `pnpm check` passed every package except two web tests, which were then corrected; the web tests (1,229) and type check passed again.
- `apps/web/AGENTS.md` 4.61.

- **Spoken guides** (Firm Settings → Firm IT → Spoken guides, super admin; `features/narrations/`: `SpokenGuidesPage.client.tsx`, `api.client.ts`): each guide with where it is used, voice and model, steps, words, length, state (Recorded, Words changed, Not recorded), last recorded, a player when recorded, and the record command with Copy. `settingsAreas.ts` (`spoken-guides`, after GPT Performance Reports), `FirmSettingsPanel` (`spokenGuides`), `app/page.tsx`; settings tests updated. Seen in the browser against the live bucket: AI keys guide, version f3cd8676, Not recorded.

- **Spoken guides on the billing Help tab** (the requester, Dec 11, 2026: "Lets build audio guides for the billing help. Build the a separate audio for the flat fee portions"): `BillingHelp.client.tsx` has two players, **Listen to how billing works** over the five steps (`billing-workflow-narration`, guide `billing-workflow`) and **Listen to flat fees in parts** over the four Billing Plans steps (`billing-flat-fees-narration`, guide `billing-flat-fees`). The cards are drawn from the guides (their words, word for word as before, are in the contracts now; colors and drawings stay in the component); the step being read is outlined, the others dimmed; a card (click, Enter or Space) starts its guide there; starting one guide pauses the other. Seen in the browser (client 304): both guides answer 200, card 2 of the flat fee guide lit and read, Listen on the other paused it.
- **The player is shared** (`components/narration/`): `useNarration.client.ts` (moved from `features/ai-connector`, adds `pause`), `NarrationPlayer.client.tsx` (the player bar moved out of `AiKeysWalkthrough`, look unchanged, with `listenLabel` and `onBeforeStart`; `narrationCardLook`), `narrationText.ts` (the pure helpers moved out of `aiKeysWalkthrough.ts`), and `lib/narrations.client.ts` (`fetchNarration`, `fetchNarrationAudio`, moved out of the AI keys `api.client.ts`). The AI keys walkthrough uses them unchanged.
- Tests: `billingPlans.test.tsx` (+1: both players, the cards' titles from the guides).

- **Theme bar** (`components/themes/ThemeSelector.client.tsx`, `data-kr-element="theme-selector"`; the requester, Dec 11, 2026: "has some layout issues"): the screen's fields keep their own width, so Text size no longer cuts off at "Compact 13/11 (standa", and a narrow bar moves the buttons to a row of their own; the wastebasket's slot is drawn only when there is a wastebasket, so the bar is no taller than its buttons. Seen in the browser (User Settings → Theme and text size).

## Not done

- **"Cannot make another key"** (checked in the requester's browser, Dec 11, 2026): Make key waits for a label of 2 characters or more, and the empty box showed the example "Dan's GPT" in grey, which read as a label already typed. The placeholder is now "Type a short label" and the reason shows beside Make key while it waits, an empty label too.
- Not seen in the browser: the built-in browser is not signed in, and the sign-in needs the Cloudflare check.
- The other `U6ConfirmationDialog` uses keep the shared marker until their screens are next worked on.
