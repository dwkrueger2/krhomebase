# Outstanding Task List: API Patch 120

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 11:34am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 120  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch119_12_07.md`
**Same change set:** web patch 679 (Stage A of the Leads and WorkStream plan, the requester's approval of Dec 7, 2026: "Approve, start A"). No migration.

## Completed by this patch

- **One open lead per person** (contracts `LEAD_CLOSED_STATUSES`, `isOpenLead`; `leads/rules.ts` `createLead`): `POST /v1/leads` for a person returns their lead only while it is open. A person whose latest lead is Won, Lost, Archived or converted gets a new lead with its own LCID (and the "See Lead" line on their notes).
- **A client's lead converts into their own account** (`convertLead`): `LeadConversionBody` takes `clientId` (the person's own account, or one they are a current member of; else 422 `LEAD_CONVERSION_CLIENT_MISMATCH`) and `matterId` (a matter of that client, else 422 `LEAD_CONVERSION_MATTER_MISMATCH`); `clientId` with `clientNumber` is refused by the contract. Without `clientId`, a person with an own account converts into it as it is (an inactive account is made active; the name changes only when `displayName` is sent). No account is opened and the lead's WorkStream entries go to the chosen matter, else the `.0`. `LeadConvertedData` adds `matterId`, `matterNumber` and `newAccount`. New queries `clientForPerson`, `ownClient` and `matterOfClient`.
- Sandbox sample answer for the conversion carries the new fields (`apps/sandbox-api/src/routes.ts`).
- Tests (`leads.test.ts`): a new lead after Lost, Archived and converted; a client's lead into their account and a chosen matter, opening nothing; an account the person is a member of, and someone else's refused.
- `openapi.json` and `tool-calls.json` rewritten; `pnpm tool-calls` found the new fields optional and safe for older tools (call numbers unchanged). `apps/api/AGENTS.md` 2.14 (Leads).

## Immediate (the requester)

1. Commit with web patch 679.
2. Deploy API then web: `pnpm deploy:hotDelay3`. No migration.

## Open

- **Decision (tools):** lead create and convert are open to tools (`leads:write`, call 1). Two meanings changed that `pnpm tool-calls` cannot see, and the call number was not raised: a create for a person whose lead is closed now makes a new lead (`created: true`) instead of returning the closed one, and converting a client's lead no longer renames their account or always uses the `.0`. Both are looser, not stricter; whether a registered tool calls them was not checked. Raise the number if a tool relied on the old answers.
- Stage B (the composer saves to a lead: `!!`, the `lead:` cue, `+++`), then C (chip colors), E (Entry Context on the client tab) and D (one shared composer), each on the requester's go-ahead.
- From list 119: writes outside the API are not in `/v1/changes`; `CLIENT_HISTORY_TABLES` lacks `billing_plan.client_id`; a "Decedent" contact role; splitting a joint account.
