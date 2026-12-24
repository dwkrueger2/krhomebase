# Help Documents: Overview

<small>Version 1.1.5</small><br>
<small>Updated Dec 24, 2026 11:28am</small>

These documents explain how to do a task in KR Homebase. To learn a screen from the beginning, with an exercise and a test, use the training modules instead: `docs/Training/00_Overview.md`.

## The documents, in order

| Number | Document | What it answers | Who it is for | Where KR Homebase uses it |
|---|---|---|---|---|
| 01 | `01_Client-and-Matter-Numbering.md` | What a client number and a matter number mean; joint accounts, estates and who receives the bills | Everyone | A contact's **Help** tab shows its "Shared Client accounts" section |
| 02 | `02_Billing-Plans.md` | Billing a flat fee in parts | Billing, attorneys | Not shown on a screen; the billing **Help** tab teaches the same steps |
| 03 | `03_Practice-Accounts.md` | How to try every screen without touching a real client | Everyone | Not shown on a screen |
| 04 | `04_Contact-Import-JSONC-Instructions.md` | How to prepare a file of contacts for Data Import | Super admins | Firm Settings → Data Import offers it as a download |
| 05 | `05_Outside-Tools-README-First.md` | What a plugin can see and do before you allow it | Super admins | Application Settings → Plugins → **README First** |

## Rules for this folder

- **Numbers.** `00_` is always this overview. A new document takes the next number and a row in the table above.
- **Names are used by the program.** Documents 01, 04 and 05 are built into the web app by file name, so a renamed file breaks the build until the code is changed too. Search the whole repository for the old name before renaming.
- **Headings are used too.** The contact Help tab finds "## Shared Client accounts" in document 01 by its exact words, and a test reads the permission table of document 05.
- **Versions** follow the web app's version, not 1.0, 1.1 and on (`AGENTS_03_documentation-standards.md`, "Help-document exception").
