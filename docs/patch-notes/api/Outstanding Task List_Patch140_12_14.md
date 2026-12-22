# Outstanding Task List: API Patch 140

<small>Version 1.0</small><br>
<small>Updated Dec 14, 2026 9:12am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 140  **Patch date:** 12-14
**Previous list:** `Outstanding Task List_Patch139_12_12.md`
**Same change set:** repository patch 166 (migration 166) and web patch 708.
**Asked for:** the requester, Dec 14, 2026: "change it so that everyone's practice accounts is visible to each other. But 304 was supposed to be available for everyone to see. I didn't mean for that to be Marcus's MER1's account. Lets make a new practice account for Marcus." (plan `docs/19_Practice_Accounts_Plan.md`, section 8)

## Completed by this patch

- `GET /v1/ai/clients` and `POST /v1/ai/workstream-entries` find every practice account, whoever's AI key asks. Before, only the account's owner's key did, so client 304 could not be found. A code such as `Client 304` in a note becomes a chip too.
- Each match that is a practice account carries `practice: true` (new, optional). A search lists the number asked for first, then the real clients, then practice accounts.
- Tests changed in `aiConnector.test.ts`: the search, an entry on another person's and on the shared practice account, and the chip.
- The skill's words and version stay 1.2.0, so nobody is told to update. `krhomebase-ai-connector` needs no deploy; its next one adds the new field to the ChatGPT Actions description.

## Carried over from patch 139

- No spoken guide is recorded by this session; the requester runs `pnpm narrations:record`. The Record button on Spoken guides is a later stage.
- A skill downloaded before 1.2.0 does not name its key until it is updated with Update skill.

## Not done

- Not deployed. Not tried with a real key.
