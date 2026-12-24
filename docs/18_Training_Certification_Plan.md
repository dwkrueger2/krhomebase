# Training and Certification Plan: Teaching Staff to Set Up Accounts in KR Homebase

<small>Version 1.1</small><br>
<small>Updated Dec 7, 2026 3:26pm</small>

The requester asked for this outline on Dec 7, 2026, while approving the joint account and estate work (repository patch 137): "Remember the notes on The Estate Account setup in the training proposal. Users/Employees will need to know how to set those up."

This is an outline and a plan. Nothing in it is built. Every stage waits for the requester's approval. The help tours (`docs/15_Trainer_Help_Tours_Plan.md`) show a person where things are; this plan is about proving a person knows how to do a task correctly, and recording that they do.

## 1. What it is for

- Staff set up client accounts the same way every time: the right account type, the right people, the right roles, the right person receiving bills.
- A mistake in the account (the wrong Client, a beneficiary added as a Client, bills going to a person who has died) is a client-relations and an ethics problem, not only a data problem. Training comes before the first account a person makes.
- The firm can see who has been trained on what, and who needs a refresher after KR Homebase changes.
- The model should be written a way to apply to other training areas in the account such as workstream entries, Lead entries, Billing and accounting. 

## 2. Modules (first set)

Each module is a short lesson (words and pictures from the help documents and tours), a practice task on made-up data, and a few questions. A module has a version; a new version can mark people as needing a refresher (section 5).
Questions should be very easy to answer and testing should be 80% pass but no penalty for retrying. 3-5 questions at a time should be presented unless otherwise specified when providing the instructions for module development.

1. **Finding and creating contacts.** The one contact editor, the duplicate question, Lead or Client or Non-client, Read with AI and what it is not trusted for (`docs/17_Contact_Creation_Review.md`). Its concepts are in section 4.
2. **Client and matter numbers.** The `.0` General Matter and `.1` and higher, from `docs/help-docs/01_Client-and-Matter-Numbering.md`.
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

## 4. Finding and creating contacts (module 1)

The requester, Dec 7, 2026: KR Homebase makes capturing a contact as easy as it can, but in the end the person entering it is responsible for the record being right. Staff must read what they save, must not make duplicates, and must know the different ways a contact is made. These are concepts for the module; nothing here is built.

### 4.1 The person owns the record

- **The tools help; they are not proof.** The duplicate question, the paste reading, Read with AI and the next client number all help. Read with AI can split a name the wrong way or copy a digit wrong. The duplicate check finds the same email or phone, or a name more than 80% alike; it misses a nickname, a maiden name or a new email.
- **Read every field before Create or Save Changes,** against the source (the email, the intake form, the call notes): the spelling of the name, which part is the first and which the last name, the preferred name, the email letter by letter, the phone digits, the address and state, and the type (Non-client, Lead, Business, Client).
- **Read the card once more after saving.** The contact opens on its card; a second look there catches what the form hid.

### 4.2 Spot the mistake (a test the person must catch)

- **The task.** The person gets a made-up source (an email or an intake note) and a contact already filled in "by Read with AI", with one planted mistake. They must find and fix it before Create.
- **Mistakes to rotate,** one at a time and chosen at random, so a retry is not the same task: the first and last name swapped; two phone digits swapped; an email one letter off; the preferred name saved as the legal name; a business saved as a person; the wrong type (Client chosen for a lead); the wrong state; a date of birth with the day and month swapped.
- **Some rounds have no mistake,** so the person reads every field rather than hunting for one. The right answer there is "Nothing to fix".
- **Scoring.** Catching the planted mistake is the point of the task. Whether missing it fails the module on its own is question 5 in section 8.

### 4.3 Never make a duplicate (taught at least three times, in different ways)

The requester: stress this at least three times, preferably in three different ways. The lesson says why: a duplicate splits a person's history between two cards, sends a bill or a letter to the copy with the old address, lets the conflict check find one card and miss the other, and takes a super admin's time to merge later.

1. **Told: the rule.** At the start of the lesson, in plain words: "Search first. One person, one contact." Search by last name, by email and by phone before making anyone. A nickname (Bill for William), a maiden name or a new email is not caught by KR Homebase.
2. **Shown: the cost.** A short before and after with made-up people: one person saved twice, their WorkStream entries split between the two cards, an invoice sent to the old address. Then the same person found by a search and used.
3. **Done: the trap in practice.** A practice task where the person asked for is already saved under a slightly different name (Robert Allen Jones saved as "Bob Jones"). In one round the duplicate question appears and the right answer is **Use this person** or **Oops - Don't Create**. In another the check can see nothing in common (no shared email or phone, only the nickname), so only a search made first finds them.
4. **Asked: in the questions.** At least one duplicate question every time the module is taken. For example, a picture of the "Create contact ...?" grid and "Which button?", or "The duplicate check found no one. Does that mean the person is new?" (No.)
5. **Repeated: at the end.** The module's summary, the certificate's short checklist and the contact editor's help tour (when one is built) end with the same rule in the same words, so it is the last thing read.

### 4.4 The ways a contact is made

The lesson shows each way and when to use it (as built through web patch 671; `docs/17_Contact_Creation_Review.md`, section 1 and sections 10 to 13):

| Way | Where | When to use it |
|---|---|---|
| 1 | Contacts → **Add contact** | Any new contact, with the full editor (Non-client chosen first). |
| 2 | Top bar **Create new → Client or contact**, or **→ Lead** | The same editor from any screen. |
| 3 | Leads → **Add Lead** | The editor with Lead chosen. For someone already saved, "Or find a person already saved", or **Use this person** on the duplicate question, opens Create Lead for them. |
| 4 | A contact's Detail tab → **Create Lead** | A person already saved becomes a lead. No new contact is made. |
| 5 | WorkStream note `++` or `+++` → **New contact** | The quick box while writing a note; the same check and question. |
| 6 | The contact editor's people found in pasted text → **Create and relate** | A spouse, child or other person named in an email, made while editing a contact. |
| 7 | Firm Settings → Users → **Add user** (administrators) | A new user who may already be a contact: choose **Use this contact** when they are. |
| 8 | Firm Settings → **Data Import** (super admin) | Many at once. It checks duplicates its own way, not with the API's check (`docs/17`, stage 7 not started), so it is taught to super admins only, with that warning. |

- **The same habits everywhere.** Every way above except Data Import ends in the same check and the same question, so what the person learns once applies to all of them.
- **Not taught as a way:** Google sign-in makes a person by itself only when it must.
- **Practice:** make three made-up people, each a different way, and once find that the person asked for already exists (4.3, item 3).

### 4.5 Where the practice happens

A practice contact saved in the firm's real list is itself a false record, and often a duplicate. Practice runs on the trainee's practice account (`docs/19_Practice_Accounts_Plan.md`) or on a practice form that does not save. Which one is question 6 in section 8.

The lesson parts (4.1, 4.3 items 1, 2 and 5, and 4.4) can be written in stage 1 as a help document and a help tour; the tests (4.2, and 4.3 items 3 and 4) need stage 2.

## 5. Certificates on the user or employee file

- Passing a module writes a **certificate**: the person, the module, its version, the date, the score. Kept on the person's user record and shown on their Employee File (User Settings → Employee File; Firm Settings → Users → Edit Employee).
- A certificate is never deleted; a newer one replaces it in the list.
- **Needs a refresher:** when a module gets a new version that the requester marks as important, everyone whose certificate is for an older version shows "Needs a refresher" (on their file and on Users).
- **See what's new:** a short lesson made from the changes between two versions of a module, so a refresher is minutes, not the whole module again.
- Possible later: the IT Overview or a report lists who is certified for what.
- Storage in the R2 allocated to the user is ideal

## 6. Optional: blocking a task until a module is passed

The requester may choose, per module, to require it before a task:

- **Create a client** (module 3) and **set up an estate account** (module 4) are the first candidates. Without the certificate, Create (client) and People → Executor say "Complete the Account types training first" with a link to it.
- A super admin can always do the task, and can grant an exception per person.
- Off by default. Turning it on is the requester's decision, per module.

## 7. Stages (none built)

1. **Lessons only:** modules 3 and 4 as help documents and help tours (no records). Cheapest; can start now.
2. **Certificates:** the table for certificates (a migration), the routes, the Employee File list, the practice tasks and questions.
3. **Refreshers and "See what's new":** module versions and the needs-a-refresher flag.
4. **Blocking (optional):** the per-module switch and the checks in the create paths.

## 8. Questions for the requester

1. Who writes the module text and the questions: drafted by Claude from the help documents, then reviewed by the requester? - Claude writes with review.
2. Pass mark, and how many tries? 80% pass with no penalty for retrying unless specified otherwise when requesting a training module.
3. Which modules, if any, block a task (section 6)? TBD
4. Are certificates visible to the person only, or to their team lead too? Answer: Add to viewing to individual and the following roles, Super admin, Attorney, Office Manager, HR, Manager.
5. Module 1: does missing the planted mistake (section 4.2) fail the module on its own, even with 80% on the questions?
6. Module 1: where are the practice contacts made: the trainee's practice account (`docs/19`), a practice form that does not save, or another way (section 4.5)?

## 9. Other
1. Be creative with the certificate. Make them PDF and make it look 'official' with a  seal. 
2. Come up with a term KR University or something like that.
3. Use actual screen shots when possible. It is frustrating that the Training tours do not use the actual screens. In the future we may have a sandboxed 'santa clause' client that can be used as practice for the user / employee. 
