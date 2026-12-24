# Training Modules Plan: KR University

<small>Version 1.1</small><br>
<small>Updated Dec 24, 2026 12:39pm</small>

**Status:** the requester asked for a plan and for it to be carried out at once, with the review afterwards (Dec 24, 2026). Section 7 says what is built. Section 8 holds the questions.

## 1. The short version

- **Help documents:** numbered `00_` to `05_`, with `00_` the overview, every reference to them corrected, and outdated parts brought up to date.
- **Training folder:** `docs/Training`, with its own `AGENTS.md`, an overview, a glossary and a trainer handbook.
- **Eleven modules now:** six for Billing, three for WorkStream, two for the Time Card. Each teaches one thing in 7 to 10 minutes.
- **Three placeholders:** LeadStream, Tasks and Reporting say TBD until those screens are finished.
- **Each module:** an overview, a trainer guide with a PowerPoint, a learner guide with an exercise, a test and an answer key.
- **Certificates:** the rules of `docs/18_Training_Certification_Plan.md` (80% to pass, free retries, 3 to 5 questions), under the name **KR University**.

**The request** (the requester, Dec 24, 2026):

> "Review the D:\Repos\krhomebase\docs\help-docs for relating to current program states. Number documents in order, check for cross references to the files (which is likely to be minimal or none). Number documents "00_", "01_" etc... with 00 always being the overview to the other documents in the folder. Build a folder for Training. Build Training modules for employees. Lest start with a billing module Training and LeadStream, WorkStream, Task, Time Card, and Reporting. Put "TBD" placeholders for the non ready sections (i.e. don't develop LeadStream, Tasks, or Reporting but use placeholders for right now because these are under development). Build an AGENTS for this folder that define the structure of the Training modules, expectations for currency, version and KRH Version compatibility.
>
> Training modules should include an overview and should have a module for the trainer and the learner. Terms and Jargon should have clear definitions. Especially terms in KRH that are unique. Such as Billing Plan or Flat Fee Work. An eye for similar sounding terms should have emphasis put on their differences such as Flat Fee Work and Flat Fee Service will sound similar. The Trainer should have a PPT with screen shots using the Santa Clause Practice account to demonstrate to the users what the screens and entries look like. Exercises for the learner should be made for the Learner to practice on when ever possible using practice accounts. Testing should be done at the end. Modules should target concepts that could be taught in 5-10 minutes modules."

## 2. The help documents

| New name | Old name | Change |
|---|---|---|
| `00_Overview.md` | (new) | What each document is for, who reads it, and where the program uses it. |
| `01_Client-and-Matter-Numbering.md` | `Client-and-Matter-Numbering.md` | Name only, and its note about itself. |
| `02_Billing-Plans.md` | `Billing-Plans.md` | **Outdated:** it did not know **Divide**, so it described how an amount is spread wrongly. Corrected. |
| `03_Practice-Accounts.md` | `Practice-Accounts.md` | Current. A pointer to the training modules added. |
| `04_Contact-Import-JSONC-Instructions.md` | `001-contact-entity-trust-import-jsonc-instructions.md` | Its limits checked against the importer. |
| `05_Outside-Tools-README-First.md` | `Outside-Tools-README-First.md` | Name only, after checking its permission table. |

The order is by reader: everyone first, then a super admin's two documents. References were not minimal: three documents are read by the program itself (the contact Help tab, the Data Import download and Plugins → README First), so the code changes with the names.

## 3. The modules

| Area | Module | One thing it teaches | Minutes |
|---|---|---|---|
| Billing | BIL-1 | Choosing the entry type | 8 |
| | BIL-2 | Adding a time entry | 10 |
| | BIL-3 | Flat fees: the fee and the work under it | 10 |
| | BIL-4 | Billing plans | 10 |
| | BIL-5 | Build, check and send an invoice | 10 |
| | BIL-6 | Post a payment and read the statement | 10 |
| LeadStream | TBD | Waits for `docs/28_Relationships_Proposal_LeadStream_Plan.md` | |
| WorkStream | WKS-1 | Write an entry | 8 |
| | WKS-2 | Tag it, and find it again | 8 |
| | WKS-3 | From a note to a billing entry | 8 |
| Tasks | TBD | Waits for the requester to call the screen finished | |
| Time Card | TMC-1 | Clock in and out, and read the card | 7 |
| | TMC-2 | Fix a punch and approve the card | 8 |
| Reporting | TBD | Waits for `docs/27_Financial_Reports_Plan.md` | |

The minutes are the lesson. The exercise and the test come after it and take about as long again.

## 4. How a module is built

1. **Overview:** what it teaches, who takes it, the KR Homebase version it was checked against, and the screens and files it depends on.
2. **Trainer guide:** a run sheet and every slide with its words and its spoken notes. The PowerPoint is made from this file, so the two cannot drift apart.
3. **Learner guide:** the rule to remember, the words, the lesson, what is easy to mix up, and the exercise.
4. **Test:** five easy questions, one of them a filled-in screen to check. Sometimes nothing is wrong with it.
5. **Answer key:** for the trainer only.

## 5. Practice and pictures

- Exercises run on the learner's **own practice account**. It costs nothing, its emails go only to staff, and its cards are the Stripe sandbox.
- Pictures come from **Santa Clause (client 304)** and show the working panel only. The left menu and the search can show real client names, so they are cut away.
- **The Time Card has no practice version.** Punches are payroll records. Its exercises use a made-up card on paper, then a look at one's own card without changing it, and its slides use a drawn card, not a person's real one.

## 6. Keeping modules current

Each overview names the versions it was checked against and the files it teaches. One git command, in `docs/Training/AGENTS.md`, lists what changed in those files since. A module whose screens changed is marked **Check needed** until someone reads it again. This is a rule for people and agents; no program enforces it.

## 7. What is built

Built on Dec 24, 2026: 11 modules with their slides, 18 pictures, the glossary, the trainer handbook, the certificate and the agent guide. LeadStream, Tasks and Reporting are TBD.

**Training 1.1, the same day** (the requester: audio, auto play, and a PowerPoint for the test): each module has a lesson, a test and a combined PowerPoint, with a recorded voice, and all can play by themselves.

**No module has been taught yet**, so the minutes are estimates.

See `docs/Training/00_Overview.md` for the status of each module, and `docs/Training/03_Version-History.md` for the versions. The training keeps its own version numbers; KR Homebase's are not changed by it (the requester, Dec 24, 2026).

## 8. Questions for the requester

1. **The name.** "KR University" is used, from `docs/18`, section 9. Keep it?
2. **The planted mistake.** Does missing it fail the module by itself? For now it counts as one question of five, so a learner can miss it and still pass at 80%.
3. **Where results are kept until certificates are built.** For now the trainer fills in the certificate and files it in the person's Employee Documents.
4. **Rounding.** Billing takes hours in tenths. What should a person enter for 15 minutes, 0.2 or 0.3? The lessons use only times that divide evenly.
