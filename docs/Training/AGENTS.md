# Training Modules Agent Guide

<small>Version 1.2</small><br>
<small>Updated Dec 24, 2026 2:43pm</small>

This folder teaches staff to use KR Homebase, under the name **KR University**. The repository guides in the root apply here too, `AGENTS_03_documentation-standards.md` above all. The plan is `docs/29_Training_Modules_Plan.md`; the certification rules come from `docs/18_Training_Certification_Plan.md`.

## 1. Folder structure

```text
docs/Training/
  00_Overview.md          The catalog: every module, its status and the order to take them
  01_Glossary.md          Every term, and the terms that sound alike
  02_Trainer-Handbook.md  How to run a module, score a test and give a certificate
  03_Version-History.md   The training version, what changed in it, and every module's version
  10_Billing/             One folder for each area, numbered in tens
    00_Overview.md        The area: what it covers and its modules
    BIL-1_Entry-Types/    One folder for each module: <code>_<Short-Name>
      00_Overview.md      What it teaches, versions, files it depends on, What's new
      01_Trainer.md       Run sheet, and every slide with what to say
      02_Learner.md       Lesson and exercise
      03_Test.md          Five questions
      04_Answer-Key.md    The trainer only
      BIL-1_Slides.pptx           The lesson. The three PowerPoints are built, never edited by hand
      BIL-1_Test.pptx             The test: each question, then its answer
      BIL-1_Lesson-and-Test.pptx  Both, with "Test time" between them
  _templates/             The blank module, and the certificate
  _images/                Screenshots, and the list of them (README.md)
  _build/                 build-slides.mjs makes the PowerPoints; speech.mjs records their voice
```

- Area folders are numbered in tens, so that a new area fits between two others. `00_Overview.md` always comes first.
- Codes: `BIL`, `LDS` (LeadStream), `WKS`, `TSK`, `TMC`, `RPT`. A module keeps its code for good. A retired code is not used again.
- A folder that starts with `_` is not a module.

## 2. What every module has

1. **One idea.** If the rule to remember needs "and also", make two modules.
2. **5 to 10 minutes** of lesson. The run sheet's minutes add up to the lesson's.
3. **The rule**, in the same words, five times: the trainer says it, the screen shows it, the learner does it, the test asks it, and the learner says it back.
4. **A trainer guide and a learner guide.** The learner guide makes sense without the trainer.
5. **Words to know**, copied from `01_Glossary.md`. A new term goes into the glossary first.
6. **Easy to mix up.** Every module names the terms in it that sound alike and says the difference in one sentence.
7. **An exercise on the learner's own practice account**, with numbers that can be checked ("the footer shows 1.9 hours") and a line that says what it saves. Where there is no practice version, use a made-up example on paper.
8. **A test at the end:** five very easy questions, four to pass, no penalty for trying again. Question 5 is a filled-in screen that may have one mistake in it, in two rounds; one round has nothing wrong. Vary which.
9. **Plain words.** Short sentences. Use the exact words on the screen, in bold. No slang.

Start a new module by copying `_templates/Module/`.

## 3. Never

- **No real client, lead or employee**, by name, number or picture. Use made-up people, Santa Clause (client 304) or the learner's own practice account.
- **No real time card.** It is payroll information. Use a made-up card.
- **No exercise that emails, bills or charges anyone real.** Say what every exercise saves.
- **No feature that is not built.** An area under development has an overview that says TBD, and nothing else.
- **No account, password or key.**

## 4. Keeping modules current

Each module's `00_Overview.md` says what it was **checked against** (the web, API and repository patches), at which **commit**, on which date, and lists the **files** it depends on.

**The rule.** Whoever changes a screen checks whether a module teaches it, in the same change:

```powershell
Set-Location "D:\Repos\krhomebase"
Get-ChildItem docs\Training -Recurse -Filter 00_Overview.md | Select-String "EditTimeAndFeeDialog"
```

To see what changed in a module's files since it was checked, use its commit and its files:

```powershell
Set-Location "D:\Repos\krhomebase"
git log --oneline 2b35151.. -- apps/web/features/billing/components/EditTimeAndFeeDialog.client.tsx
```

- **Nothing listed:** the module is still current.
- **Something listed:** read the change. If the lesson is still true, move the versions, commit and date forward. If it is not, correct it.
- **No time to read it now:** set the status to **Check needed**, here and in `docs/Training/00_Overview.md`. Do not teach it until someone has read it.
- Check every module at least every 90 days, even if nothing seems to have changed.

A test in the web app does not check this. It depends on the person or agent doing the work.

## 5. Versions

The training keeps its own versions. **A change in this folder never changes a KR Homebase `version`, `patchNum` or `patchDate`, and needs no patch task list** (the requester, Dec 24, 2026: "Do not alter version of the main program KRH or patch. But do keep an internal tracking for version for the training documentation."). The KR Homebase numbers written in a module only say what it was checked against.

- **The training version** is in `03_Version-History.md`. Raise it by 0.1 once per change set, and add a row: the date, what changed, and the KR Homebase versions checked against. Raise it to the next whole number when an area is added or the modules are reorganized.
- **The module's version** is the version at the top of its `00_Overview.md`. Raise it by 0.1 when any file of the module changes, once per change set, and add a line to **What's new**. Change the same number in `00_Overview.md` and `03_Version-History.md`, and build the slides again: they print it. A check that finds the lesson still true only moves the "Checked against" lines: the version stays, and the slides are not built again.
- Each file also has its own version, as `AGENTS_03` says.
- **Refresher.** In What's new, answer one question: would someone who passed the older version now do something wrong? **Yes** means they take the module again. A clearer sentence or a new picture is **No**.
- A certificate names the module and its version, so these numbers must be right.

## 6. Compatibility with KR Homebase

| Status | Meaning |
|---|---|
| **Current** | True for the versions named in the overview, and nothing it depends on has changed since |
| **Check needed** | Something it depends on has changed. Do not teach it yet |
| **TBD** | The screen is not finished. No lesson yet |
| **Retired** | The screen is gone. Kept for its certificates |

The live site can be behind the repository (`docs/04_Deployed_Architecture.md`). When a module teaches something that is not live yet, its overview says which web patch it needs.

## 7. Building the PowerPoints

Each module has three PowerPoints. The lesson comes from the "Slides" section of `01_Trainer.md`, and the test from `03_Test.md` and `04_Answer-Key.md`. **Change the words there, never in the PowerPoint:** the next build replaces the file. The build stops when a test and its answer key do not agree.

| In `01_Trainer.md` | On the slide |
|---|---|
| `### Slide 3: Title` | A new slide |
| A list with `1.` | Numbered steps |
| A table | A table |
| A list with `-` and a **Picture** line | The list beside the picture |
| A list with `-` alone, each starting with a **bold** word | Cards |
| `**Picture:**` a path in backticks, `·`, a caption | The screenshot. A missing file shows a marked space |
| `**Say:**` | The speaker notes |
| `**Narration:**` | The recorded voice, and the end of the speaker notes. One line, the last of its slide. Every slide needs one |

The builder needs the `pptxgenjs` package, which is **not** a dependency of this repository. Install it once in a folder outside the repository, then name that folder:

```powershell
Set-Location "D:\Repos\krhomebase"
npm.cmd install --prefix "$HOME\kr-slides" pptxgenjs@4
node docs/Training/_build/build-slides.mjs --modules "$HOME\kr-slides\node_modules"
```

Add a module's code at the end to build only that one, for example `BIL-1`. Close the PowerPoints first: one that is open cannot be replaced, and the build says which.

**Writing a Narration line.** It is heard, not read. Write numbers as they are said ("two tenths"), spell out letters ("F F S", "K R Homebase") and name signs ("two at signs"). On a slide with a picture, first say **what the screen is and how to get there from the left menu**. For the test the build does this itself (`spoken` in `speech.mjs`): listen to a new question once.

**The voice.** It needs `ffmpeg` on the path. Recordings are kept in `dist/training-audio` (not in Git), so only changed words are recorded again.

| `--voice` | What it does |
|---|---|
| `auto` (the default) | The firm's voice for a module that has all of its recordings on this computer, else the Windows voice |
| `windows` | A voice of Windows. Free, and nothing leaves the computer |
| `firm` | The voice of the spoken guides in KR Homebase (OpenAI). It sends the words to OpenAI and costs a little. An agent runs it only when the requester asks for it, and never opens the key file: the script reads it. The key file is the one `pnpm narrations:record` uses: `--key-file <path>`, or `KR_OPENAI_TTS_KEY_FILE` in the root `.env` |

```powershell
Set-Location "D:\Repos\krhomebase"
node docs/Training/_build/build-slides.mjs --modules "$HOME\kr-slides\node_modules" --voice firm --key-file "private\dev-private-keys\openai-tts.key"
```

Every build with new recordings adds about 40 MB to the repository's history for all the modules together. Record when the words are settled, and commit once.

**The certificate** is built only when its name is given: `CERTIFICATE`.

Open every rebuilt file and look at every slide before you say it is done: text that runs out of its box shows only there.

## 8. Screenshots

- Santa Clause (client 304) only, and **the working panel only**. The left menu, the search, the recent list and the notifications can show real clients: cut them off.
- The light theme, a window 1280 pixels wide. The WorkStream is dark in both themes.
- **Made-up entries only.** The 18 pictures of Dec 24, 2026 show sample entries that were put on the page for the picture and never saved, with made-up staff (Taylor Trainer, Jordan Sample) in place of real ones.
- Never save, post or send anything to get a picture. Close with **Leave**.
- Keep the name listed in `_images/README.md`. A new picture with the same name replaces the old one at the next build.
- Look at the finished picture once more for names, emails and phone numbers of real people.
