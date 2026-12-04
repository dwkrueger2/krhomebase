# Billing Plans

<small>Version 1.1.5</small><br>
<small>Updated Dec 4, 2026 3:00pm</small>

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
4. Put the lines in the order they will be billed with the up and down arrows. A deposit fills the lines in this order.
5. Choose **Save Changes**.

## 3. Bill a deposit or a part

1. On the plan, choose **Bill from plan**.
2. Choose how much to bill:
   - **Percent of plan fee**: for example 50 for half. The amount fills the lines in order (Phase I first, then Phase II).
   - **Amount**: a dollar amount, filled the same way.
   - **By line**: type the amount for each line yourself (for example $825 of Phase I and $1,000 of Phase II).
3. Check the **Invoice date** and the table (Fee, Left, This invoice, Left after), then choose **Create draft invoice**.
4. The draft opens in the invoice editor like any invoice. Each part is a line marked **Plan**; while the invoice is a draft you may change a part's amount, add ordinary entries, or set the Write Off.

A line is never billed past its fee. A part on a void invoice counts as not billed.

## 4. Discounts

Give a discount with the invoice's **Write Off**, as on any invoice, usually on the invoice that bills the last part. Plan lines carry no discount of their own.

An invoice has one Write Off amount. Several separate discount lines on one invoice are not available.

## 5. What the client sees

- Each part prints as a flat-fee line of the part's amount, for example "Phase I - Exhibit A: Estate plan (part of 4,500.00)".
- Under the totals, a **Billing plan** table shows every line: its fee, what was billed before, this invoice, and what is not yet billed. What is not yet billed is not part of the balance due.
- The emailed invoice carries the same table. The Statement of Account shows invoices and payments as always.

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
