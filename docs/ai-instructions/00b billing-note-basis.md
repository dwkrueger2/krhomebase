# Billing Note Instructions: Basis and Upload

<small>Version 1.1</small><br>
<small>Updated Dec 3, 2026 1:14am</small>

This file is for the attorneys and developers who keep `billing-note.md`. **It is never uploaded.** Everything in `billing-note.md` goes to the AI model with every billing note request, so that file holds only what changes the model's answer. The reasons and sources live here.

## Upload

A super admin uploads `billing-note.md` in Firm Settings → Billing Rates → AI billing note (Upload .md). KR Homebase keeps the earlier file under `history/` in storage. Upload again after every change to the repository copy.

## Size

The whole file is sent as the system instruction of every request, after the built-in frame (`apps/api/src/features/billing-note/rules.ts`, `BILLING_NOTE_FRAME`). Version 1.2 is about 11,900 characters, roughly 3,000 tokens (version 1.1 was 10,600; version 1.0, with review notes and sources, was 14,200 characters). For comparison, the client's past time entries may take up to 15,000 characters and the whole request up to 58,000 (`BILLING_NOTE_CAPS`). Keep the file at its present size or smaller: add a rule only when the model gets something wrong without it.

## Decisions (the requester, Dec 1, 2026)

- **Hours only from time the note states,** rounded up to the next 0.1. The frame lets the firm's file decide whether hours are suggested.
- **No review notes.** The model answers only the frame's fields: description, hours, category and similar entries. A clerical task shows as category Administration with no hours; a note too vague to bill shows "Description needed" in the description.
- **No sources in the uploaded file.** They do not change the model's answer and would add about 350 tokens to every request.

## Decision (the requester, Dec 3, 2026, version 1.2)

- **Official filings are billable.** Filing with a court, a county recorder or another government agency is valid billable time, by a lawyer or a paralegal. Filing in the firm's own files stays administrative. Version 1.1 treated both as clerical.
- **Category General** for official filings, because Administration is the clerical category. The category list in KR Homebase did not change.
- **Know before a fee dispute:** some courts treat filing and recording as clerical work when they decide what the other side must pay (see Sources: *Missouri v. Jenkins*, District of Kansas). This decision is about what the firm bills its own clients.

## What was kept and left out of the other attorney's skill files

The draft started from another attorney's GPT skill files (billing expansion rules, billing format, billable hours). Kept: plain action verbs, one or two sentences per entry, one entry per distinct task, a document vocabulary by practice area, and client 050 for internal time.

Left out, because a one-line WorkStream note cannot support them and they make a bill harder to defend:

- Splitting each task into phases (file review, research, drafting, revision, client communication) with "no phase gets zero time". This bills steps the note does not show happened.
- Target hours and days of 30 or more hours.
- Minimum charges (0.25 or 0.3 for an email or a short call). These bill more than the time spent, and the files disagreed with each other on the increment.

## Sources

The tags follow the firm's citation protocol: none of these sources was read in full for this draft. Check each one before citing it.

- ABA Formal Opinion 93-379 (1993): a lawyer billing hourly may not bill more time than was actually spent. [UNVERIFIED: check before citing]
- *Missouri v. Jenkins*, 491 U.S. 274, 288 n.10 (1989): purely clerical or secretarial tasks are not billed at a paralegal or lawyer rate, regardless of who performs them. One article cites the footnote at page 299. [UNVERIFIED: check before citing]
- *Hensley v. Eckerhart*, 461 U.S. 424, 434 (1983): billing judgment; hours that are excessive, redundant or otherwise unnecessary are excluded. [UNVERIFIED: check before citing]
- *Rohrmoos Venture v. UTSW DVA Healthcare, LLP*, 578 S.W.3d 469 (Tex. 2019): fee proof needs real substance, and billing records are strongly encouraged. [UNVERIFIED: check before citing]
- *Robinson v. City of Edmond*, 160 F.3d 1275 (10th Cir. 1998) and *Case v. Unified School District No. 233*, 157 F.3d 1243 (10th Cir. 1998): block billing and vague entries may be reduced, and records must show how hours were spent on specific tasks. [UNVERIFIED: check before citing]
- District of Kansas decisions treat filing, copying, mailing, scanning and organizing a file as clerical work. [UNVERIFIED: check before citing]
- Texas Disciplinary Rule 1.04, Kansas Rule of Professional Conduct 1.5 and Oklahoma Rule of Professional Conduct 1.5: fees must be reasonable (Texas: not unconscionable). [UNVERIFIED: check before citing]
