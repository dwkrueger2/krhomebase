---
name: KR Homebase help tours
description: A filing-folder note laid over a greyed screen. One bright part, one note, one line between them.
colors:
  trainer-tab: "#8a715c"
  trainer-on-tab: "#ffffff"
  trainer-paper: "#f9f8f7"
  trainer-text: "#243142"
  trainer-muted: "#5a6775"
  trainer-rule: "#d7dee5"
typography:
  title:
    fontFamily: "Raleway, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 700
    lineHeight: 1.2
  notice-title:
    fontFamily: "Raleway, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 700
  body:
    fontFamily: "Raleway, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    lineHeight: 1.4
  note:
    fontFamily: "Raleway, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    lineHeight: 1.3
  tab:
    fontFamily: "Raleway, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 800
rounded:
  part: "3px"
  sheet: "4px"
  tab: "10px"
---

# Design System: KR Homebase help tours

<small>Version 1.8</small><br>
<small>Updated Dec 24, 2026 12:24am</small>

This is the design of the help tours only (`apps/web/components/trainer/`). Impeccable loads one main design file for all of `apps/web`, so it reaches this file through the trainer's brief (`.impeccable/surfaces/components-trainer-traineroverlay-client-tsx.md`), which it loads by itself for any file of this folder and which says to read this file first. Here this file comes before `apps/web/DESIGN.md`. Nothing here changes any other screen. The AGENTS files come first (root `AGENTS.md`, "Impeccable").

## Overview

**Look B, the folder tab** (the requester, Dec 2, 2026). A tour is a note clipped to one part of a greyed screen. A person reads it once, so the note may have a little more room than the Density Contract allows. The screen under it never moves or changes.

## Colors

- Every color is a `--kr-trainer-*` setting in `trainer.css`, read only inside the trainer.
- **Tab** is the person's accent (Warm Camel): the tab, the part's outline, the main button, the numbers.
- **Paper** is the card color with a touch of the accent. **Line** is the same, paler.
- **Backdrop** is a dark grey that lets the screen show through. It is not a theme color.
- No orange, red or green on the cards: those mean a state elsewhere. Inside a picture, a mark a person draws is orange, as in the real tool.
- **Dark theme:** deeper grey, dark words on the pale tab.

## Typography

One family, as the app. Title 17px bold, words 13px, summary notes 12px, tab 11px extra-bold. Nothing smaller than 11px.

## Layout

| Thing | Size |
|---|---|
| Card | 340px wide; 420px with pictures; never wider than the window less 16px |
| Card padding | 10px top, 14px sides, 12px bottom |
| Part to card | 30px, crossed by the joining line |
| Part outline | 2px, 4px outside the part (1px in the summary) |
| Summary note | at most 296px or 46% of the window; wider with pictures |
| Button | 26px tall |

- **Where the card goes:** under the part, else over it, else beside it, else at the far end of the window (`trainerPlacement.ts`).
- **Summary:** no note covers another note or a bright part. A note may sit on the empty right side of a large part. No room, or under 480px wide: one numbered list (`trainerSummaryLayout.ts`).

## Elevation & Depth

Cards and notes float, so they have a soft shadow. The grey layer sits over pages and in-page pop-outs and under the app's dialogs.

## Shapes

Sheet corners 4px. The tab's outer corner is 10px, which makes it read as a folder. The line ends in a dot on the part.

## Components

- **Card:** tab ("Step 2 of 5", then a small X that ends the tour as Skip tour does; web patch 694, the requester, Dec 9, 2026), sheet with a 3px top line, title, words, drawing or pictures, then Skip tour (a quiet link), for Internal Developers Report and Pick (quiet links), Back, Next. The last Next reads **See it all**.
- **Listen** (web patch 721, the requester, Dec 24, 2026): a tour with a spoken script has one more row above the buttons: a second (outlined) button with a play or pause symbol, reading Listen, Pause or Resume, and the time in small muted text, ending "AI-generated voice" while the recording is used. No bar, speed or voice list: those belong to the player on the Help pages.
- **Pictures:** every tour draws with the shared pieces in `TrainerPictureParts.tsx`. A tour file has no drawing, color or class of its own (a test checks).
- **Cascade:** two or three overlapping pictures, each 14px lower. The front one is full strength.
- **Summary:** a number on the corner of each part, every note, and one last line with Back and Done. When the screen has another tour, the line ends with **Next tour:** and its name as the main button, and Done becomes the second (web patch 650).
- **Message after Skip:** shown once. It says where to turn tours back on.
- **Tour button: the tour flag** (the requester, Dec 4, 2026). A pennant on a pole, the sign a tour guide holds up, chosen over a plain **?** because "?" will later mean help pages. It sits beside the title of a card or window that has a tour, 20px, and starts the tour. Draw it only with `KRHomebaseIcon` (`components/ui/KRHomebaseIcon.client.tsx`), never as a drawing of its own:
  - `<KRHomebaseIcon name="tour-flag-teal" className="size-[20px]" />`: **the usual one**, teal outline.
  - `tour-flag-purple` and `tour-flag-green`: the other two colors; `tour-flag-<color>-shaded` fills the pennant at one third strength. `tour-flag` takes the color of the words around it.
  - The colors are `TOUR_FLAG_COLORS` in that file (teal `#23949e` from Received files, purple `#9b5de5` from Note, green `#3f9a5c` from Phone Call, each darkened to read on light and dark headers). They are the button's colors only; the cards keep the rule above (no green on a card).
  - **Hover** (web patch 655, the requester, Dec 4, 2026): under the pointer or with keyboard focus the flag becomes `tour-flag-teal-shaded`, the same flag with its pennant filled, so it reads as a button. Nothing moves.
  - **Red dot** (web patch 707, the requester, Dec 13, 2026): a tour that changed since the person saw it has the notification bell's dot (`UnreadDot`, 7px, red) on the flag's top right corner, 2px outside it. The flag does not move or change otherwise, and the tip says what changed. The dot means "changed" only, never "not seen".
  - `TrainerHelpButton` draws `tour-flag-teal` (web patch 650; the **?** circle is gone). Place it at the top right of the part its tour teaches, beside that part's title: a card's header, a panel's header, a box's title line. The main overview's flag sits beside the application's name in the top bar.

## Motion

Cards and notes rise 6px in 180ms. Pictures slide in 180ms. No motion when the computer asks for less.

## Do's and Don'ts

- **Do** keep a step to about 35 words, and a tour to 3 to 7 steps.
- **Do** draw pictures in code with made-up content. **Don't** use real screenshots: they can show client data.
- **Do** keep every press inside the tour. **Don't** switch the page off with `inert`: Pick could not see it.
- **Don't** read or change a `--kr-trainer-*` setting outside this folder.
