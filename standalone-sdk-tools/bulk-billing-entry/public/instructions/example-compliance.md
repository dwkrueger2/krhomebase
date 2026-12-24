# Compliance report: client 901 Casey Testperson

Result: NEEDS REVIEW

## Totals

Lines in the notes: 9. Entries written: 8. Lines left out: 1.

| | Hours | Amount |
|---|---|---|
| All entries | 2.50 | 2,722.50 |
| Bill Next Invoice | 1.30 | 2,722.50 |
| Delay Bill | 0.00 | 0.00 |
| Not Billable | 1.20 | 0.00 |
| Jordan Sample (JS) | 2.20 | 2,685.00 |
| Riley Example (RE) | 0.30 | 37.50 |
| No Charge | 0.10 | 0.00 |
| Pro Bono | 0.40 | 0.00 |

## Rates used

| Staff code | Person | Rate | From | Entries |
|---|---|---:|---|---:|
| JS | Jordan Sample | 300.00 | Usual rate (Attorney) | 4 |
| RE | Riley Example | 125.00 | Rate class named in the notes (Paralegal) | 1 |

## Checks

1. PASS. The JSON is valid and has every needed field and no other.
2. PASS. The client number, matter numbers and staff codes are in the client package.
3. PASS. Every date is a real day and is not in the future.
4. PASS. Every amount is right: 0.5 x 300 = 150.00 and 0.3 x 125 = 37.50. 18 minutes is 0.3, 24 minutes is 0.4 and 0:32 minutes is 0.1. Rows 4 (No Charge) and 7 (Pro Bono) keep their hours and rate at 0.00, and their descriptions do not give the length. Row 6 has 0 hours because the notes give no time. Row 5 is Flat Fee Work: 0.00, its value 1.2 x 300 = 360.00, under the flat fee in row 3. Row 8 is an expense: 1 x 35.00 = 35.00 (its quantity is not counted as hours).
5. PASS. Every rate is Jordan's usual rate or the Paralegal class the notes name, and both are under "Rates used".
6. PASS. Every billing status is one of the three allowed.
7. PASS. 8 entries and 1 line left out make 9 lines.
8. PASS. The notes give no totals to compare.
9. PASS. Rows go 1 to 8 with no gaps.
10. PASS. This report and the report file say the same.

## Entries

| Row | Date | Matter | Staff | Hours | Rate | Amount | Status | Description |
|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-03 | 901.1 | JS | 0.50 | 300 | 150.00 | Bill Next Invoice | Reviewed the signed intake form and the list of assets. |
| 2 | 2026-11-04 | 901.1 | RE | 0.30 | 125 | 37.50 | Bill Next Invoice | Telephone call with the client about the choice of trustee. |
| 3 | 2026-11-05 | 901.1 | JS | 0.00 | none | 2,500.00 | Bill Next Invoice | Drafted the revocable trust (flat fee). |
| 4 | 2026-11-05 | 901.1 | JS | 0.10 | 300 | 0.00 | Bill Next Invoice | Outgoing call to the client at 6:42 PM. (No Charge) |
| 5 | 2026-11-06 | 901.1 | JS | 1.20 | 300 | 0.00 | Not Billable | Finished drafting the revocable trust. (Flat Fee Work under row 3) |
| 6 | 2026-11-09 | 901.1 | JS | 0.00 | none | 0.00 | Delay Bill | Text message to the client at 4:37 PM, no charge. |
| 7 | 2026-11-09 | 901.1 | JS | 0.40 | 300 | 0.00 | Bill Next Invoice | Explained the county's homestead form to the client. (Pro Bono) |
| 8 | 2026-11-12 | 901.1 | JS | 1 (quantity) | 35 (unit cost) | 35.00 | Bill Next Invoice | Recording fee. (Expense Recovery) |

## Left out

- "Nov 10: Jordan to get ready for the signing, about 1 hour." This is planned work with estimated time. **Was it done, and how long did it take?**

## Judgment calls

- Rows 2, 4, 7 and 8 are Bill Next Invoice, because the notes do not say when to bill them (rule 8).
- Row 4 is No Charge: the notes say "no charge" and give the time, 0:32 minutes, so it is 0.1 hours. Row 7 is Pro Bono: the notes say "pro bono". Both show their hours on the invoice at $0.00 (rule 17).
- Row 6 is a no-charge text with no time in the notes: 0 hours, Delay Bill (rule 17).
- Rows 1, 4 and 7 use Jordan's usual rate, 300.00 (Attorney), because the notes give no rate (rule 5). For rows 4 and 7 it is the work's value, not billed. Row 2 uses 125.00, the Paralegal class the notes name; Riley's usual rate is 300.00 (Attorney).
- Row 5 is Flat Fee Work under the flat fee of row 3, because the notes say the time is part of the flat fee (rule 18). Its rate is Jordan's usual rate, kept as its value.
- Row 8 is an expense (rule 19): a recording fee of 35.00, quantity 1, category Filing fees, billed to the client. The notes name nobody for it, so it is Jordan's, the attorney the notes name for the matter.
- Categories: row 1 Review, row 2 Client communication, row 3 Drafting, row 4 Client communication, row 5 Drafting, rows 6 and 7 Client communication, row 8 Filing fees.
- All nine lines are for matter 901.1, from the heading of the notes.

## Possible duplicates

None
