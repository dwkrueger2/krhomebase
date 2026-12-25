# KR University: Version History

<small>Version 1.3</small><br>
<small>Updated Dec 24, 2026 8:41pm</small>

**Current training version: 1.3**

The training has its own version number. It is separate from KR Homebase: changing a lesson never changes a KR Homebase version or patch number (the requester, Dec 24, 2026). The rules are in `AGENTS.md`, section 5.

## Training versions

| Training | Date | What changed | Checked against |
|---|---|---|---|
| 1.3 | Dec 24, 2026 | WKS-1 and WKS-2 read against web patch 724 before its commit (LeadStream in the menu, two more lines in More filters): the lessons are still true and no module changed. The glossary and the LeadStream page follow it. | WKS-1 and WKS-2: web 2.0.0 p724 · API 2.0.0 p155 · repository 2.0.0 p184. The others: as 1.2 |
| 1.2 | Dec 24, 2026 | Checked against KR Homebase 2.0.0. BIL-3 and WKS-3: nothing to change. WKS-1: a lead is a person with no client account yet. WKS-2: entries from when a client was a lead, and the LeadStream button. The glossary and the LeadStream page say that LeadStream is built. | BIL-3 and WKS-1 to WKS-3: web 2.0.0 p723 · API 2.0.0 p154 · repository 2.0.0 p183 · commit `e297c1a`. The others: as 1.1 |
| 1.1 | Dec 24, 2026 | A recorded voice on every slide, which also says how to get to each screen shown; slides that can play by themselves; and for each module a test PowerPoint that shows the answers, and one with the lesson and the test together. No lesson changed. | The same |
| 1.0 | Dec 24, 2026 | First version: 11 modules (Billing 6, WorkStream 3, Time Card 2), the glossary, the trainer handbook, the slides with 18 pictures and the certificate. LeadStream, Tasks and Reporting are TBD. | web 1.1.5 p722 · API 1.2.0 p153 · repository 1.2.0 p182 · commit `2b35151` |

## Module versions

| Code | Module | Version now | Since training |
|---|---|---|---|
| BIL-1 | Choosing the entry type | 1.1 | 1.1 |
| BIL-2 | Adding a time entry | 1.1 | 1.1 |
| BIL-3 | Flat fees: the fee and the work under it | 1.1 | 1.1 |
| BIL-4 | Billing plans | 1.1 | 1.1 |
| BIL-5 | Build, check and send an invoice | 1.1 | 1.1 |
| BIL-6 | Post a payment and read the statement | 1.1 | 1.1 |
| WKS-1 | Write a WorkStream entry | 1.2 | 1.2 |
| WKS-2 | Tag it, and find it again | 1.2 | 1.2 |
| WKS-3 | From a note to a billing entry | 1.1 | 1.1 |
| TMC-1 | Clock in and out, and read the card | 1.1 | 1.1 |
| TMC-2 | Fix a punch and approve the card | 1.1 | 1.1 |

What changed in a module, and whether people must take it again, is in that module's `00_Overview.md` under **What's new**.
