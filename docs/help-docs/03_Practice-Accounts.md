# Your Practice Account

<small>Version 1.3</small><br>
<small>Updated Dec 24, 2026 11:28am</small>

Every staff member has a practice account: a client account of their own for trying every screen of KR Homebase without touching a real client. Santa Clause (client 304) belongs to nobody and is there for everyone; the rest are numbered from 901 and named for the reindeer, with your own first name in the middle (for example "Rudolph Daniel Clause"). The design and the decisions behind it are in `docs/19_Practice_Accounts_Plan.md`. The training modules (`docs/Training/00_Overview.md`) run their exercises on it.

## 1. How to know you are on one

- A striped green and red **Practice** pill sits beside the client number on the contact card, in the Billing header and on its WorkStream entries.
- Billing shows a striped band above the tabs: "Practice account. Emails go only to staff. Card payments use the Stripe sandbox."
- A practice account's WorkStream tab shows the same band, which says whether its entries are showing.

## 2. Find your practice account

- **Your own contact card** shows it at the bottom of its left column: **Practice account**, the striped pill, its number (a link that opens it) and its name. Open it from User Settings → Employee File, or by searching your own name. If it says "None yet", ask a super admin.
- **A practice account's card** says whose it is ("Practice account of" and the staff member, a link), and Billing's striped band names the owner too. Santa Clause's says "Practice account for everyone".
- A super admin also sees it on the Employee card (Firm Settings → Users, the person's row), and makes one there with **Make practice account** for anyone who has none; Add user offers it for a new person too.
- Everyone can open everyone's practice account. Training often uses another person's.
- Your own Claude or ChatGPT, with your AI key, can find any practice account by name or number and add entries to it.

## 3. What you can do on it

Everything you do for a real client: WorkStream notes, tasks, time entries, invoices, billing plans, payments, statements and receipts. It counts in no firm figure: the WorkStream WIP view of the whole firm and the next real client number leave it out.

## 4. Email goes only to staff

- A send dialog on a practice account shows the striped notice "You are working on a practice account. Nothing here is sent to a client."
- The To field starts with your own address, and the Send button reads **Send to me**. You may choose another staff member instead (the button then names them).
- Any address that is not a staff sign-in email is refused, in the dialog and again by KR Homebase itself.
- The subject starts with **[PRACTICE]**, and the email, its text and its PDF start with the line "Practice account — not a real bill. No money is owed."

## 5. Money is never real

- Card payments, pay links and their QR codes always use the Stripe sandbox, also on krhomebase.com. In Post Payment, choose one of the Stripe test cards offered; a card number is never typed.
- Live payments are refused on a practice account.
- Invoices are numbered P1, P2, P3 and on, apart from the firm's real invoice numbers.

## 6. Its WorkStream entries

- In the Workstream section, practice entries are hidden. Open **More filters** and turn on **Practice accounts** to see them.
- On a practice account's own WorkStream tab, its entries show at once, because **More filters → Practice accounts** starts turned on there. Turn it off to hide them; the band at the top says which.
- The Workstream help tour has a step about it.

## 7. What a super admin can change

- Only a super admin marks or unmarks a practice account. An account that already has invoices, payments, register rows or time entries cannot be marked or unmarked.
- Practice client numbers 901 to 999 are kept for practice accounts.
