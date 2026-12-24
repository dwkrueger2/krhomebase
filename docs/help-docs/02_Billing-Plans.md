# Billing Plans

<small>Version 1.1.5</small><br>
<small>Updated Dec 24, 2026 11:28am</small>

A billing plan bills a flat-fee engagement in parts: a deposit at signing, then the rest as each piece of work is finished. The work is entered once, whole, and each invoice bills a part of it. The design and the decisions behind it are in `docs/16_Billing_Plans_Plan.md`.

Each part of the Billing Plans tab has a tour flag: at the top of the tab ("How a billing plan works"), and beside the title of the plan form and of Bill from plan. The billing **Help** tab shows the same four steps.

## 1. Before you start

1. Open the client's **Billing** and, in **Time & Fees**, enter each piece of work as one **Flat Fee Service** entry for its full fee, all on the same matter. For example:
   - Phase I - Exhibit A, Estate plan, $4,500
   - Phase II - Exhibit B, LLC agreements, $1,500
   - Phase III - Exhibit C, New LLC, $1,850
2. Leave them unbilled. An entry already on an invoice, or on another plan, cannot be added to a plan.

## 2. Make the plan

1. Open the **Billing Plans** tab (after Invoices) and choose **New plan**.
2. Choose the **Matter**, give the plan a **Title** and, if useful, **Notes** for staff (the client never sees the notes).
3. Under the lines, choose each flat-fee entry and **Add** it. Give each line a **Label** (for example "Phase I - Exhibit A"); the label prints on the invoice.
4. Choose **Divide**: how Bill from plan spreads an amount over the plan.
   - **The invoice as a whole** (the usual way, and what a new plan starts with): the invoice bills toward the plan, not toward any one phase.
   - **Each phase in order**: the amount fills the first line, then the next. Put the lines in the order they will be billed with the up and down arrows.
   - **Each phase in proportion**: every line gets a share, by what it has left.
5. Choose **Save Changes**.

A plan made before Dec 4, 2026 divides each phase in order until someone changes it with **Edit**.

## 3. Bill a deposit or a part

1. On the plan, choose **Bill from plan**.
2. Choose how much to bill:
   - **Percent of plan fee**: for example 50 for half. A plan with nothing billed starts at 50.
   - **Amount**: a dollar amount.
   - **By line**: type the amount for each line yourself (for example $825 of Phase I and $1,000 of Phase II).
3. For a percent or an amount, check **Divide**. It starts with the plan's own choice, explained in section 2.
4. Check the **Invoice date** and the table (Fee, Left, This invoice, Left after), then choose **Create draft invoice**.
5. The draft opens in the invoice editor like any invoice. The plan's amount is a row of its own, or one row for each phase billed. While the invoice is a draft you may change those amounts, add ordinary entries, or set the Write Off.

Neither a line nor the plan is ever billed past its fee. A part on a void invoice counts as not billed.

## 4. Discounts

Give a discount with the invoice's **Write Off**, as on any invoice, usually on the invoice that bills the last part. Plan lines carry no discount of their own.

An invoice has one Write Off amount. Several separate discount lines on one invoice are not available.

## 5. What the client sees

- The invoice is headed as a **Billing plan invoice**. It lists the plan's phases with their fees, what was billed before, this invoice, and what remains.
- It says that the amount remaining will be invoiced under the Engagement Agreement and is not part of the balance due.
- The emailed invoice shows the same. The Statement of Account shows invoices and payments as always.

## 6. Locked plans and entries

- Once any part is billed, on a draft invoice too, the plan is **locked**: its entries cannot be changed or deleted (they show a lock in Time & Fees), lines cannot be added or removed, and the plan cannot be removed. The title, notes, labels and order can still change.
- Voiding every invoice that bills the plan unlocks it.
- An entry is marked **Billed** only when its whole fee is billed.

## 7. Reading a plan

Each plan shows its status (**Draft**: nothing billed; **Active**: part billed; **Completed**: every line fully billed) and its totals: Fee, Billed, Not yet billed, Paid and Owed on its invoices. Each line lists the invoices that billed it; choose an invoice number to open it.

Under its title, each plan says what to do next, with the button that does it:

- a draft invoice bills part of it: **Open draft**, check it and lock it (a payment can be posted only to a locked invoice);
- nothing billed yet, or its invoices are paid and work is left: **Bill from plan**;
- money is owed on its locked invoices: **Go to Payments**;
- every line billed and paid: done.
