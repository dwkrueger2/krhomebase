# Outstanding Task List: API Patch 119

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 2:41am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 119  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch118_12_07.md`
**Same change set:** repository patch 140, web patch 676. No migration.

## Completed by this patch

- **Which account a member is the Client of** (`contacts/rules.ts` `clientForContact`): a person without an account of their own is the Client only of accounts where their role is Primary, Spouse or Co-client; with several, an active account first, then Primary, Spouse, Co-client, then the lowest number. Executor, Trustee, Agent and the other roles are only `accountMemberships`. Clint Yates (Executor of the estate's 091) no longer reads as Client 091. Tests in `contacts.test.ts`; `clientAccounts.test.ts` now expects the Executor to have no client number.
- **`GET /v1/changes?since=`** (`src/features/changes/`, contracts `changes.ts`): what other people saved since a time, read from `audit_log` (latest successful write per resource and client), mapped to the areas contacts, leads and billing; 10 seconds of overlap, at most 200, `more` when too many or `since` is over an hour old. Staff roles, closed to tools, writes nothing; 503 `CHANGES_UNAVAILABLE`. Tests in `changes.test.ts`.
- `openapi.json` rewritten. `apps/api/AGENTS.md` 2.13 (Changes section, the member rule).

## Immediate (the requester)

1. Commit with repository patch 140 and web patch 676.
2. Deploy API then web (`pnpm deploy:hotDelay3` does both, API first). No migration.

## Open

- **Decision:** the contact list and detail are open to tools (`contacts:read`, call 1). `clientId` and `clientNumber` of a member with another role now read null. `pnpm tool-calls` cannot see this; the call number was not raised, because the field still means "the account this person is the Client of" and the earlier value (since API patch 116, today) was the error. Raise it if a tool relied on it.
- Writes made outside the API (sign-in through the crud Worker) are not in `audit_log`, so `/v1/changes` does not report them; the browser's 5-minute contact delta still finds them.
- `contact-maintenance/queries.ts` `CLIENT_HISTORY_TABLES` does not list `billing_plan.client_id` (from list 118).
- Link a person who died to their estate's contact (a "Decedent" entity contact role; from list 118).
- Divorce: ending a spouse's membership of a joint account works (Account people, the x); splitting the matters and billing of a joint account into two accounts has no tool yet.
