# Training and Certification Plan: Teaching Staff to Set Up Accounts in KR Homebase

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 12:36am</small>

The requester asked for this outline on Dec 7, 2026, while approving the joint account and estate work (repository patch 137): "Remember the notes on The Estate Account setup in the training proposal. Users/Employees will need to know how to set those up."

This is an outline and a plan. Nothing in it is built. Every stage waits for the requester's approval. The help tours (`docs/15_Trainer_Help_Tours_Plan.md`) show a person where things are; this plan is about proving a person knows how to do a task correctly, and recording that they do.

## 1. What it is for

- Staff set up client accounts the same way every time: the right account type, the right people, the right roles, the right person receiving bills.
- A mistake in the account (the wrong Client, a beneficiary added as a Client, bills going to a person who has died) is a client-relations and an ethics problem, not only a data problem. Training comes before the first account a person makes.
- The firm can see who has been trained on what, and who needs a refresher after KR Homebase changes.
- The model should be written a way to apply to other training areas in the account such as workstream entries, Lead entries, Billing and accounting. 

## 2. Modules (first set)

Each module is a short lesson (words and pictures from the help documents and tours), a practice task on made-up data, and a few questions. A module has a version; a new version can mark people as needing a refresher (section 4).
Questions should be very easy to answer and testing should be 80% pass but no penalty for retrying. 3-5 questions at a time should be presented unless otherwise specified when providing the instructions for module development.

1. **Finding and creating contacts.** The one contact editor, the duplicate question, Lead or Client or Non-client, Read with AI and what it is not trusted for (`docs/17_Contact_Creation_Review.md`).
2. **Client and matter numbers.** The `.0` General Matter and `.1` and higher, from `docs/help-docs/Client-and-Matter-Numbering.md`.
3. **Account types and account people.** The four cases in that help document, "Shared Client accounts": a joint account, Bill to or Guarantor, an estate or a trust as the Client, one person. Practice: make a person's account a joint account with **People → Make joint account**; mark who receives bills and who signs.
4. **Setting up an estate account** (section 3 below; required before a person may set one up).
5. **Billing basics.** Time entries, invoices, Bill to and Guarantor, sending (Send starts with the people marked "Receives bills"), payments, and Bill Plans.
6. **WorkStream.** Entries, tags, tasks, emails, and what KR Homebase records by itself (an email names each person it went to).

More modules follow the screens as they are finished (Attendance, Leads, Publishing).

## 3. Setting up an estate account (module 4)

The notes the requester asked to keep, written for staff:

1. **The estate is the Client.** Make a business-type contact named "Estate of <full legal name>, Deceased", subtype Estate, and open its client account. Use the name on the death certificate: when the court papers spell it differently, record both on the deceased person's contact notes and use the death certificate's (the Yates estate, account 091: "Goldie Fay Yates" on the death certificate, "Goldie Faye Yates" in the court record).
2. **The person who acts for the estate is an account person, in that capacity.** On the estate's card, **People**: add them with the role **Executor** (named in a will), **Administrator** (appointed by the court without one) or **Trustee** (a trust). Mark them **Primary**, **Receives bills** and **Signs**.
3. **Name them in capacity.** Letters, engagement letters and invoices name the person and the capacity: "Clint Edward Yates, Independent Executor of the Estate of Goldie Fay Yates, Deceased". The engagement letter says the firm represents them in that capacity.
4. **Beneficiaries and heirs are not Clients.** Do not add them as account people of the estate and do not open accounts for them because of the estate. The firm's lawyer for an executor or trustee represents the fiduciary, not the beneficiaries (Texas: *Huie v. DeShazo*, 922 S.W.2d 920 (Tex. 1996)). Record them as related contacts when they need to be found.
5. **Record the death.** On the deceased person's contact, enter the **Date of death** (Died row). Their card shows "Deceased"; KR Homebase never offers them as a bill recipient, and the People dialog refuses to mark them as receiving bills.
6. **Their own matters stay theirs.** The executor's own estate planning is their own account (a person's account, or a joint account with a spouse), made in KR Homebase like any other client; not a matter of the estate. (The Yates family: Clint and Emily's own account is to be made later through KRH, the requester, Dec 7, 2026.)
7. **Check before saving.** The account's subtitle reads "Business, trust or estate"; the Executor shows on the estate's People list and as a pill "Executor 091" on their own card.

Practice task: a made-up estate with an executor, a spouse who is a beneficiary, and a death certificate spelling that differs from the court's.

## 4. Certificates on the user or employee file

- Passing a module writes a **certificate**: the person, the module, its version, the date, the score. Kept on the person's user record and shown on their Employee File (User Settings → Employee File; Firm Settings → Users → Edit Employee).
- A certificate is never deleted; a newer one replaces it in the list.
- **Needs a refresher:** when a module gets a new version that the requester marks as important, everyone whose certificate is for an older version shows "Needs a refresher" (on their file and on Users).
- **See what's new:** a short lesson made from the changes between two versions of a module, so a refresher is minutes, not the whole module again.
- Possible later: the IT Overview or a report lists who is certified for what.
- Storage in the R2 allocated to the user is ideal

## 5. Optional: blocking a task until a module is passed

The requester may choose, per module, to require it before a task:

- **Create a client** (module 3) and **set up an estate account** (module 4) are the first candidates. Without the certificate, Create (client) and People → Executor say "Complete the Account types training first" with a link to it.
- A super admin can always do the task, and can grant an exception per person.
- Off by default. Turning it on is the requester's decision, per module.

## 6. Stages (none built)

1. **Lessons only:** modules 3 and 4 as help documents and help tours (no records). Cheapest; can start now.
2. **Certificates:** the table for certificates (a migration), the routes, the Employee File list, the practice tasks and questions.
3. **Refreshers and "See what's new":** module versions and the needs-a-refresher flag.
4. **Blocking (optional):** the per-module switch and the checks in the create paths.

## 7. Questions for the requester

1. Who writes the module text and the questions: drafted by Claude from the help documents, then reviewed by the requester? - Claude writes with review.
2. Pass mark, and how many tries? 80% pass with no penalty for retrying unless specified otherwise when requesting a training module.
3. Which modules, if any, block a task (section 5)? TBD
4. Are certificates visible to the person only, or to their team lead too? Answer: Add to viewing to individual and the following roles, Super admin, Attorney, Office Manager, HR, Manager.

## 8. Other
1. Be creative with the certificate. Make them PDF and make it look 'official' with a  seal. 
2. Come up with a term KR University or something like that.
3. Use actual screen shots when possible. It is frustrating that the Training tours do not use the actual screens. In the future we may have a sandboxed 'santa clause' client that can be used as practice for the user / employee. 
