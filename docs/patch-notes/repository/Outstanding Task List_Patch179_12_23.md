# Outstanding Task List: Repository Patch 179

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 7:13pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 179  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch178_12_23.md`
**Same change set:** API patch 151 and web patch 719. No migration.
**Asked for:** the requester, Dec 23, 2026: "Build "No Charge" and "Pro Bono" time entries", stage 2; then "don't deploy at each stage. Give me the deployments at stage 5. If you need a deployment first, such as an API give me that."

## Completed by this patch

- `packages/documents`: `InvoiceReportLine.noCharge` and `formatLineRate`; both invoice options, the HTML email and the plain-text email. The standard rate is not carried into the report, and the line's amount is always 0. Tests `noCharge.test.tsx`; its AGENTS 2.4.

## Still open

- Found, not changed: an invoice with no payment prints "Less amount received $-0.00" (`formatMoney(-0)`), in both options; the email uses the same calculation.
- Carried from patch 178: the deploy order for kit 1.5.0 (release the kit, the bulk billing entry tool and the Feedback Viewer, then the API and web, then the sandbox and the AI connector); Hello KRH and the Google Chat scraper must be rebuilt on kit 1.5.0; the external API reports no version.
