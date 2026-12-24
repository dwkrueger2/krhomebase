# BIL-6 Trainer Guide: Post a payment and read the statement

<small>Version 1.0</small><br>
<small>Updated Dec 24, 2026 11:33am</small>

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

`BIL-6_Slides.pptx` is made from this section. Change the words here, then build the slides again (`docs/Training/AGENTS.md`, section 7).

### Slide 1: Post a payment and read the statement

- After this you can post a payment to the right invoice and tell a client what they still owe.

**Say:** A payment on the wrong invoice makes a paid bill look unpaid. Only a super admin can void a payment. By the end you will be able to post a payment to the right invoice and tell a client what they still owe.

### Slide 2: Three things to get right

1. The right invoice
2. The right amount
3. The right date

**Say:** Say the rule, then say why: only a super admin can void a payment.

### Slide 3: Post Payment

- Tick the locked invoice
- Check the Pay Amount
- Choose the type
- Who paid, and on what date
- Email a receipt, or not

**Picture:** `../../_images/bil-post-payment.png` · Post Payment for Santa Clause

**Say:** Walk down the window from top to bottom. If an invoice is missing from the list, it is still a draft.

### Slide 4: Who sets the date?

| Type | Date |
|---|---|
| Check, Cash, Wire | You choose, never after today |
| Credit card | Stripe sets it |
| ACH | Not available yet |

**Say:** A check that arrived on Friday and is posted on Monday should carry the date the firm wants on its books. Ask your supervisor if you are not sure which day that is.

### Slide 5: What does the client owe?

- Billing Overview, read down
- Each row changes the balance
- The last line is owed now
- Send it as a Statement of Account

**Picture:** `../../_images/bil-overview.png` · Billing Overview for Santa Clause

**Say:** Read three rows aloud: a charge makes the balance go up, a payment makes it go down. Then read the last line.

### Slide 6: Payment or trust?

| Payment | Trust |
|---|---|
| Pays an invoice | Held for the client |
| The firm has earned it | Not earned yet |
| Payments tab | Trust tab |

**Say:** Keep this short. The lesson is one sentence: if you are not sure whether money is earned, ask before you post it.

### Slide 7: Remember

- Right invoice, right amount, right date.

**Say:** Ask the learner to say the rule without looking. Then start the exercise. It posts a practice payment to your practice account. No money moves.
