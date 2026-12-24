# BIL-6 Trainer Guide: Post a payment and read the statement

<small>Version 1.1</small><br>
<small>Updated Dec 24, 2026 12:39pm</small>

**Teach one thing:** Right invoice, right amount, right date.

**Have ready:** the slides, the learner's own computer signed in to KR Homebase, and `02_Learner.md`. Show Santa Clause (client 304) on your screen. The learner works on their own practice account.

## Run sheet

| Part | Minutes |
|---|---|
| Say the rule (slide 2) | 1 |
| Post Payment (slide 3) | 4 |
| The date (slide 4) | 1 |
| Read the account (slide 5) | 3 |
| Payment or trust (slide 6) | 1 |
| **Lesson** | **10** |
| Exercise (`02_Learner.md`) | 8 |
| Test (`03_Test.md`) | 4 |

## While they practice

- If the invoice is not listed, it is still a draft. Go back to BIL-5 and lock it.
- Never let a learner try this on a real client.
- To show a card payment, choose Credit card and one of the test cards. A practice account always uses the Stripe sandbox.

## Slides

`BIL-6_Slides.pptx` is made from this section. **Say** is for you. **Narration** is what the recorded voice reads when the slides play by themselves. Change the words here, then build the slides again (`docs/Training/AGENTS.md`, section 7).

### Slide 1: Post a payment and read the statement

- After this you can post a payment to the right invoice and tell a client what they still owe.

**Say:** A payment on the wrong invoice makes a paid bill look unpaid. Only a super admin can void a payment. By the end you will be able to post a payment to the right invoice and tell a client what they still owe.

**Narration:** Welcome to K R University. This lesson is about posting a payment and reading the statement. A payment on the wrong invoice makes a paid bill look unpaid, and only a super admin can void a payment. When you finish, you will be able to post a payment to the right invoice, and tell a client what they still owe.

### Slide 2: Three things to get right

1. The right invoice
2. The right amount
3. The right date

**Say:** Say the rule, then say why: only a super admin can void a payment.

**Narration:** There are three things to get right. One, the right invoice. Two, the right amount. Three, the right date. Check all three before you post, because you cannot void a payment yourself. Only a super admin can.

### Slide 3: Post Payment

- Tick the locked invoice
- Check the Pay Amount
- Choose the type
- Who paid, and on what date
- Email a receipt, or not

**Picture:** `../../_images/bil-post-payment.png` · Post Payment for Santa Clause

**Say:** Walk down the window from top to bottom. If an invoice is missing from the list, it is still a draft.

**Narration:** This is Post Payment. To get here, choose Billing in the left menu, search for your client, press Enter, open the Payments tab, and choose Post Payment. Work from the top to the bottom. Tick the invoice the money is for. If it is not in the list, it is still a draft. Check the Pay Amount. It starts with the whole balance, and it can be less. Choose the type of payment, who it is received from, and the posting date. To email a receipt, tick the box and check the address. Read it all once more, then post it.

### Slide 4: Who sets the date?

| Type | Date |
|---|---|
| Check, Cash, Wire | You choose, never after today |
| Credit card | Stripe sets it |
| ACH | Not available yet |

**Say:** A check that arrived on Friday and is posted on Monday should carry the date the firm wants on its books. Ask your supervisor if you are not sure which day that is.

**Narration:** Who sets the date? For a check, cash or a wire, you do. It can never be later than today. For a credit card, Stripe sets it, on the day it takes the money. A C H is not available yet. Suppose a check arrives on Friday and you post it on Monday. If you are not sure which date to use, ask your supervisor.

### Slide 5: What does the client owe?

- Billing Overview, read down
- Each row changes the balance
- The last line is owed now
- Send it as a Statement of Account

**Picture:** `../../_images/bil-overview.png` · Billing Overview for Santa Clause

**Say:** Read three rows aloud: a charge makes the balance go up, a payment makes it go down. Then read the last line.

**Narration:** This is Billing Overview, the whole account in one list. To get here, choose Billing in the left menu, search for your client, and press Enter. Then open the Billing Overview tab. Read it from the top down. An invoice makes the balance go up. A payment makes it go down. The last line is what the client owes now. From this same tab, you can print or email it to the client. That is called a Statement of Account.

### Slide 6: Payment or trust?

| Payment | Trust |
|---|---|
| Pays an invoice | Held for the client |
| The firm has earned it | Not earned yet |
| Payments tab | Trust tab |

**Say:** Keep this short. The lesson is one sentence: if you are not sure whether money is earned, ask before you post it.

**Narration:** Is it a payment, or is it trust money? A payment pays an invoice. The firm has earned it, and it goes on the Payments tab. Trust money is held for the client. The firm has not earned it yet, and it goes on the Trust tab. If you are not sure whether the money is earned, ask before you post it.

### Slide 7: Remember

- Right invoice, right amount, right date.

**Say:** Ask the learner to say the rule without looking. Then start the exercise. It posts a practice payment to your practice account. No money moves.

**Narration:** Here is the rule to remember. Right invoice, right amount, right date. Say it once without looking. Next, do the exercise in your Learner Guide. It posts a practice payment to your practice account. No money moves. Then take the test.
