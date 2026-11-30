# Outstanding Task List: Repository Patch 81

<small>Version 1.0</small><br>
<small>Updated Nov 25, 2026 9:45am</small>

**Track:** Repository (root `package.json`)
**Version:** 1.2.0  **Patch:** 81  **Patch date:** 11-25
**Previous list:** `Outstanding Task List_Patch080_11_23.md`
**Same change set:** web patch 593. Branch `impeccable-11-09`.

## Completed by this patch

- **The response header shows the time (the requester, Nov 25, 2026):** every response now begins with four lines. The new fourth line, `Response time: <date and time>`, gives the computer's local time when the response is written, read from the clock (`Get-Date`), never guessed.
  - `AGENTS.md` 2.39, "Announcement of Location - Every Response".
  - `docs/00_PromptMemoryStart.md` 2.3, section 1 (the source of truth for the header).

## Immediate (the requester)

- Commit with web patch 593. Both checkouts read the root `AGENTS.md`, so the GPT checkout picks the rule up when `GPTWork1` takes this change.
