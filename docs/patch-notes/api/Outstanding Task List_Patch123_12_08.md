# Outstanding Task List: API Patch 123

<small>Version 1.0</small><br>
<small>Updated Dec 8, 2026 1:53pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 123  **Patch date:** 12-08
**Previous list:** `Outstanding Task List_Patch122_12_08.md`
**Same change set:** web patch 687 and repository patch 146 (voice notes stage V3b; the requester, Dec 8, 2026: "Build the API Stage for V3b then continue with the rest of V3b"). No migration.

## Completed by this patch

- **Contracts `noteCleanup.ts`:**
  - each mention adds `hint` (at most 60 characters) and `variants` (at most three, 40 characters each);
  - the answer adds `tasks` (at most three: `what`, `who`, `when`, `why`) and `firmInstructions`;
  - `NoteCleanupInstructions` and `instructions` on the settings reply;
  - `NoteCleanupUpdateBody` takes `settings`, `instructionsMarkdown` (at most 12,000 characters) or both;
  - `noteCleanupTaskProblem`: a task may not hold a token, number or address the note did not have.
- **`note-cleanup/rules.ts`:**
  - part 1 (`NOTE_CLEANUP_FRAME`) asks for the new fields;
  - part 2, the firm's file, follows under `NOTE_CLEANUP_FIRM_HEADING`; a file that cannot be read is logged and left out;
  - `readNoteCleanupReply` drops made-up variants, hints and tasks.
- **`note-cleanup/routes.ts`:** the `GET` and `PUT` read and write the file. R2 `DOCUMENTS` `firm-settings/ai-instructions/workstream-note.md` through `aiInstructions.ts` (name `workstream-note` added), the earlier file kept under `history/`, audit `AI_INSTRUCTIONS` (resource `firm_details`).
- `openapi.json` rewritten. `apps/api/AGENTS.md` 2.17 ("Tidy with AI": two-part instructions, mentions and tasks).

## Checks

- `noteCleanup.test.ts` and the contracts' `noteCleanup.test.ts` cover the new fields, the drops, part 2 in the messages and a bucket that fails. The upload through `PUT /v1/firm/note-cleanup` has no test of its own (it reuses the AI billing note's tested `aiInstructions.ts`); the route contract tests check its body. `pnpm check`: see the web list 687.
- Not called against the deployed GPT Worker. The browser was checked with a made-up reply in place of the AI call.

## Immediate (the requester)

1. Commit with web patch 687 and repository patch 146.
2. Deploy order: the GPT Worker of repository patch 144 first if not yet live, then this API, then web 687 (`pnpm deploy:hotDelay3` deploys API and web in that order). No migration.
3. Optional: upload the firm's Tidy instructions (Firm Settings → Billing Rates → Tidy with AI → Upload .md). Without one, part 1 alone is sent.

## Open

- V3c: a Test route for a super admin, as Read with AI has.
- V3d: the `tasks` are returned but not shown yet (web).
- A route test for the instructions upload (`PUT` with `instructionsMarkdown`: stored, history kept, audit row).
- From list 121: the tools decision on lead create and convert; writes outside the API are not in `/v1/changes`; `CLIENT_HISTORY_TABLES` lacks `billing_plan.client_id`; a "Decedent" contact role; splitting a joint account.
