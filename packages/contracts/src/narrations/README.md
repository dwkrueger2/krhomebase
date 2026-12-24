# Spoken Guides (Narrations)

<small>Version 1.2</small><br>
<small>Updated Dec 24, 2026 12:24am</small>

This folder holds the words of every spoken guide in KR Homebase: help that a recorded AI voice reads aloud while the screen lights up each step (the requester, Dec 11, 2026: "all in one place"). The shapes and rules are in `../narrations.ts`.

## What one guide is

One file here, for example `aiKeys.ts`, exporting a `NarrationScript`:

| Field | Meaning |
|---|---|
| `id` | The guide's id, also listed in `NARRATION_IDS` (`ai-keys`, `billing-workflow`, `billing-entry-types`, `billing-flat-fees`, `billing-time-entry`). |
| `title`, `usedIn` | Its name, and where it is shown, for Firm Settings → Firm IT → Spoken guides. |
| `model`, `voice` | The OpenAI speech model and voice. Hear the voices at openai.fm. |
| `vibe` | How the voice should speak (OpenAI's "instructions"; openai.fm calls it the vibe). |
| `steps` | Each step's `title` and `body` (its card on screen) and `say` (the words read aloud). |

Write `say` as it should be spoken: numbers in words where that reads better ("client one twenty"), and web addresses spelled out ("ai dot krhomebase dot com").

## The guides

| File | Guides | Shown in |
|---|---|---|
| `aiKeys.ts` | `ai-keys`, How to use AI keys (5 steps) | User Settings → Preferences → AI keys |
| `billing.ts` | `billing-workflow`, How client billing works (5 steps); `billing-entry-types`, Billing entry types and categories (7 steps; web patch 721); `billing-flat-fees`, Billing a flat fee in parts (4 steps), recorded on its own (the requester, Dec 11, 2026); `billing-time-entry`, Entering time and fees (7 steps), the script of the entry dialog's help tour (web patch 711), played by the tour's **Listen** (web patch 721) | Billing → a client → Help; the time and fee entry dialog |

The billing cards' words (`body`) live in `billing.ts` too: the Help tab draws its cards from there, so a card and its spoken step change together.

## Versions and recordings

A guide's version is worked out from its model, voice, vibe and spoken words (`narrationVersion`); nobody types it. Changing a spoken word gives a new version, and the old recording is no longer played: the screen reads with the browser's own voice (the Voice list) until the guide is recorded again. Changing only a card's `title` or `body` keeps the recording.

Record every guide whose current version is not recorded yet (the requester runs this; it needs the OpenAI key file named in the root `.env` as `KR_OPENAI_TTS_KEY_FILE`, and the Cloudflare sign-in for the upload):

```powershell
$Repo = "D:\Repos\krhomebase"
Set-Location $Repo
pnpm narrations:record
```

Options: `-- --only ai-keys` records one guide, `-- --force` records again even when current, `-- --no-upload` writes the files to `dist/narrations/` and prints the upload commands instead. Each recording costs a few cents.

The script reads each step separately, joins them into one MP3 and stores it in R2 `krhomebase-media-dev` at `narrations/<id>/<version>.mp3`, with `narrations/<id>/<version>.json` (the second each step starts, the length, the voice). Spoken guides in Firm Settings shows each guide as Recorded, Words changed or Not recorded.

## Adding a guide

1. Write its file here and add its id to `NARRATION_IDS` and its script to `NARRATIONS` in `../narrations.ts`.
2. Draw its steps on the screen from that script (as `apps/web/features/ai-connector/aiKeysWalkthrough.ts` and the billing Help tab, `BillingHelp.client.tsx`, do), with the shared player: `useNarration` and `NarrationPlayer` in `apps/web/components/narration/`, and `narrationCardLook` for the step cards. Guides on one screen pause each other (`onBeforeStart`). A help tour plays its script through its `narration` (`apps/web/components/trainer/Readme-trainer.md`, "A tour that is read aloud").
3. Run `pnpm narrations:record -- --only <id>`.
