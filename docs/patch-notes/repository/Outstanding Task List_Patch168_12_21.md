# Outstanding Task List: Repository Patch 168

<small>Version 1.0</small><br>
<small>Updated Dec 21, 2026 10:43pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 168  **Patch date:** 12-21
**Previous list:** `Outstanding Task List_Patch167_12_21.md`
**Same change set:** none (guides only; no API or web change, no migration).
**Asked for:** the requester, Dec 21, 2026: "Some of the things that I would like to incorporate is that naming with the work versus home, and the colorful squares. So if there was a way that we can incorporate some of those ideals into the agents so that we have a more unified heading and naming convention for the chats, that would be great." The draft was approved with "Apply the draft".

## Completed by this patch

- Root `AGENTS.md` 2.87:
  - "Announcement of Location" is now "Response Header - Every Response". It uses the requester's shared four-line header ("Rules 1.2"): square, session name, computer (Home, Work, QB, Cloud), Git and push state, matter and folder, subject and detail, time as `YYYY-MM-DD HH:MM`, handoff and source tag. It has a table of the computers and their squares and name letters.
  - New "Session names": `<letter>-WEB.<n>`, with the number from the handoff-log registry. Forks add a letter. A GPT (Codex) session uses `G-`.
  - Hard Rule 1 has a second stated exception: a session may write its own number into the registry in `I:\My Drive\002 Claude Handoff\handoff-log.md`, and nothing else there.
  - "Closing a Chat or Fork": a closed session gets an X in front of its letter. The banner uses red squares (shared rule 7) and names the session to go back to. The red circles are gone.
- `docs/00_PromptMemoryStart.md` 2.6: section 1 shows the new header and one command that reads every value it needs.
- `docs/11_Deployment_PromptStart.md` 2.4: the header now points to `docs/00` section 1 instead of the old two lines.

## Not done

- `docs/02_AGENTS_Review.md` still records the history of the old `Git branch:` header. Left as it is: it is a record.
- The GPT checkout (`D:\Repos\KrhomebaseGPT`) gets these guides only after it merges this commit.
- Carried from patch 167: the decisions of docs/26 section 13. Carried from patch 166: migration 166 not applied; API patch 140 and web patch 708 not deployed.
- Carried: audio guidance in the help tours (docs/15, section 11); regenerate the Schema 9.0 pages (migrations 161 and 162); the open items of docs/25 and docs/19 listed in patch 166.
