# Outstanding Task List: Web Patch 684

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 11:50pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 684  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch683_12_07.md`
**Same change set:** web only. No API change, no migration, no repository patch.
**Asked for:** the requester, Dec 7, 2026, after trying stage V1: "It would be nice if the microphone icon could have a little bit of flickering ... a bar that would just go vertically up and down on the background of the little microphone icon ... Hover on the microphone could put experimental."

## Completed by this patch

- **The voice bar.** While listening, a soft red bar fills the microphone button from the bottom (`rich-note-dictate-voice-bar`).
  - It rests low while the microphone is open and quiet.
  - It moves up and down at uneven heights while a voice was heard in the last 0.7 seconds.
  - With reduced motion it stands still at half height instead.
- **What moves it.** `dictationSession.client.ts` calls a new `onVoice` when speech begins (`onspeechstart`) and each time words come in. It follows the recognizer's own events, so no second microphone stream is opened to measure the sound. The button redraws only when the bar starts or stops moving.
- **The animation** is in `DictationButton.module.css`, read by the component (an animation is an AGENTS_05 exception). Its color and place are in the component's `STYLES` and `LAYOUT_STYLES`.
- **Experimental.** Every tip on the microphone starts with "Experimental."
- `apps/web/AGENTS.md` 4.43: the dictation bullet names both.

## Checks

- `dictationSession.test.ts`: the phrase test also checks that `onVoice` is called when words come in.
- `pnpm check` passed: the type check and every package's tests (web 1094, API 1730).
- Not seen with a real microphone; the app's browser pane has no on-device English, so the bar cannot show there.

## Immediate (the requester)

1. Commit, together with web patch 683 and repository patch 143 if those are not committed yet.
2. Deploy: `pnpm deploy:hotDelay3`. No migration.
3. In desktop Chrome or Edge, press the microphone and speak: the bar should move while you talk and settle when you stop.

## Open

- **Voice notes V2 to V5.** See `docs/20_Voice_Notes_Plan.md`. The requester asked (Dec 7, 2026) about a "wand" for AI tidying that also suggests chips; the proposal is in this patch's report and is not yet in the plan.
- Carried from list 683: the editor tour's version (the requester's choice); Entry Context layout polish on the client tab; the feed tour's version; Leads has no tour; the contact editor's tour does not name the Lead search.
