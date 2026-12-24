# Outstanding Task List: API Patch 150

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 6:58pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 150  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch149_12_23.md`
**Same change set:** none. No migration (the live `time_entry` CHECK already allows `no_charge` and `pro_bono`; read Dec 23, 2026).
**Asked for:** the requester, Dec 23, 2026: "Build "No Charge" and "Pro Bono" time entries ... Start with stage 1 only, then stop for my review."

## Stages

1. API: contracts, rules, queries, tool sandbox, openapi. **Done (this patch).**
2. Billing screens and invoices: `EditTimeAndFeeDialog`, Time & Fees, Add Open Time & Fees, `packages/documents` (both invoice options, PDF, email).
3. Bulk billing entry tool: the kinds "No Charge" and "Pro Bono" with real hours, the GPT rules, the JSON format, the checks and the examples. The API goes live before the tool.
4. Correcting entries saved the old way, with the requester's review.

## Completed by this patch

- Contracts: `NoChargeReason` (`No Charge`, `Pro Bono`); `noChargeReason` on the time entry body, the record's entries and `ToolBatchEntry`; its rules for a tool in `toolTimeEntryProblem`.
- Rules (`billing/rules.ts`): `entryNoCharge` (Time only, hours above 0, amount 0.00, no fee; left out keeps, null clears), `noChargeReasonOf`, `withStandardRate`; stored as `billing_mode` `no_charge` or `pro_bono` with `included_in_entry_id` null. New codes `VALIDATION_NO_CHARGE_INVALID` and `VALIDATION_NO_CHARGE_AMOUNT`.
- Amounts: `entryAmount` and the WorkStream amount query answer 0 for `pro_bono` as for `no_charge`. The invoice line is the hours at unit rate 0, amount 0. No other place in the API works out an amount.
- `readToolBatch` names an Expense Recovery as one (it said Time).
- Moving an entry with a reason under a fee makes it Flat Fee Work; the audit row keeps `previousReason`.
- Tool sandbox: the shared rules, a sample No Charge entry (`BCSBX04`), and every sample entry of the record is refused to a tool's delete.
- Tests: `noCharge.test.ts` (new), `compliance.test.ts`. `openapi.json` and `tool-calls.json` rewritten; call numbers unchanged. API AGENTS 2.44.

## Still open

- **Do not use a reason before stage 2 is live.** The invoice documents print each entry's rate, so the standard rate would show beside 0.00; and today's entry dialog sends hours x rate, so changing such an entry there is refused (`VALIDATION_NO_CHARGE_AMOUNT`). Nothing on the screens or in the tools sends a reason yet.
- Stage 2 also: `TimeAndFeesLedger` works out hours x rate in the browser (`entry.hours * entry.rate`, twice); check it shows no charge.
- For the requester: whether `GET /v1/billing/clients/{clientId}` becomes call 3. It stayed 2 because `amount` still says what is charged and the field is new and optional; a tool that works out hours x rate itself would be wrong.
- The tool kit's guide (section 6.1) does not name the field yet; kit 1.5.0 is released, so it waits for the next kit version (stage 3).
- `krhomebase-sandbox-api` and `krhomebase-ai-connector` are deployed again after the API (`pnpm deploy:check-dependents`).
