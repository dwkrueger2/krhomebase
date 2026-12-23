# Compliance report: client 901 Casey Testperson

Result: NEEDS REVIEW

## Totals

Lines in the notes: 7. Entries written: 6. Lines left out: 1.

| | Hours | Amount |
|---|---|---|
| All entries | 2.00 | 2,722.50 |
| Bill Next Invoice | 0.80 | 2,722.50 |
| Delay Bill | 0.00 | 0.00 |
| Not Billable | 1.20 | 0.00 |
| Jordan Sample (JS) | 1.70 | 2,685.00 |
| Riley Example (RE) | 0.30 | 37.50 |

## Rates used

| Staff code | Person | Rate | From | Entries |
|---|---|---:|---|---:|
| JS | Jordan Sample | 300.00 | Usual rate (Attorney) | 2 |
| RE | Riley Example | 125.00 | Rate class named in the notes (Paralegal) | 1 |

## Checks

1. PASS. The JSON is valid and has every needed field and no other.
2. PASS. The client number, matter numbers and staff codes are in the client package.
3. PASS. Every date is a real day and is not in the future.
4. PASS. Every amount is right: 0.5 x 300 = 150.00 and 0.3 x 125 = 37.50. 18 minutes is 0.3. The no-charge call is 0. Row 5 is Flat Fee Work: 0.00, its value 1.2 x 300 = 360.00, under the flat fee in row 3. Row 6 is an expense: 1 x 35.00 = 35.00 (its quantity is not counted as hours).
5. PASS. Every rate is Jordan's usual rate or the Paralegal class the notes name, and both are under "Rates used".
6. PASS. Every billing status is one of the three allowed.
7. PASS. 6 entries and 1 line left out make 7 lines.
8. PASS. The notes give no totals to compare.
9. PASS. Rows go 1 to 6 with no gaps.
10. PASS. This report and the report file say the same.

## Entries

| Row | Date | Matter | Staff | Hours | Rate | Amount | Status | Description |
|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-03 | 901.1 | JS | 0.50 | 300 | 150.00 | Bill Next Invoice | Reviewed the signed intake form and the list of assets. |
| 2 | 2026-11-04 | 901.1 | RE | 0.30 | 125 | 37.50 | Bill Next Invoice | Telephone call with the client about the choice of trustee. |
| 3 | 2026-11-05 | 901.1 | JS | 0.00 | none | 2,500.00 | Bill Next Invoice | Drafted the revocable trust (flat fee). |
| 4 | 2026-11-05 | 901.1 | JS | 0.00 | none | 0.00 | Delay Bill | Outgoing call to the client at 6:42 PM, 0:32 minutes, no charge. |
| 5 | 2026-11-06 | 901.1 | JS | 1.20 | 300 | 0.00 | Not Billable | Finished drafting the revocable trust. (Flat Fee Work under row 3) |
| 6 | 2026-11-12 | 901.1 | JS | 1 (quantity) | 35 (unit cost) | 35.00 | Bill Next Invoice | Recording fee. (Expense Recovery) |

## Left out

- "Nov 10: Jordan to get ready for the signing, about 1 hour." This is planned work with estimated time. **Was it done, and how long did it take?**

## Judgment calls

- Row 2 is Bill Next Invoice, because the notes do not say when to bill it (rule 8). Row 4 is Delay Bill at 0.00, as rule 17 says for a no-charge call.
- Row 1 uses Jordan's usual rate, 300.00 (Attorney), because the notes give no rate (rule 5). Row 2 uses 125.00, the Paralegal class the notes name; Riley's usual rate is 300.00 (Attorney).
- Row 5 is Flat Fee Work under the flat fee of row 3, because the notes say the time is part of the flat fee (rule 18). Its rate is Jordan's usual rate, kept as its value.
- Row 6 is an expense (rule 19): a recording fee of 35.00, quantity 1, category Filing fees, billed to the client. The notes name nobody for it, so it is Jordan's, the attorney the notes name for the matter.
- Categories: row 1 Review, row 2 Client communication, row 3 Drafting, row 4 Client communication, row 5 Drafting, row 6 Filing fees.
- All seven lines are for matter 901.1, from the heading of the notes.

## Possible duplicates

None
