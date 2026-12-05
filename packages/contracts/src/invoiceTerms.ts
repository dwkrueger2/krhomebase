// file: packages/contracts/src/invoiceTerms.ts
/**
 * Invoice terms (the requester, Dec 4, 2026: "Invoice options should include Term Net 30 and Due upon Receipt. Default
 * should be due on receipt."). Repository patch 119, API patch 104, web patch 656.
 *
 * The terms are not a column of their own: an invoice already keeps its due date (`invoice.due_date`), and the terms
 * are the number of days between the invoice date and the due date.
 *  - **Due upon receipt** (`receipt`, the default for a new invoice): the due date is the invoice date.
 *  - **Net 30** (`net30`): the due date is 30 days after the invoice date.
 * An older invoice with another gap reads as "Net n" (its own number of days), and its due date is kept until someone
 * chooses one of the two terms. Shared by the web editor, the API and the printed and emailed invoice.
 */

/** The terms an invoice may be given. */
export const INVOICE_TERMS = ['receipt', 'net30'] as const
export type InvoiceTerms = (typeof INVOICE_TERMS)[number]

/** The terms for a new invoice. */
export const DEFAULT_INVOICE_TERMS: InvoiceTerms = 'receipt'

/** How the terms are written on the screen, the invoice and the email. */
export const INVOICE_TERMS_LABELS: Record<InvoiceTerms, string> = {
  receipt: 'Due upon receipt',
  net30: 'Net 30',
}

/** Days from the invoice date to the due date for each of the terms. */
export const INVOICE_TERMS_DAYS: Record<InvoiceTerms, number> = {
  receipt: 0,
  net30: 30,
}

/** A calendar date (MM/DD/YYYY or YYYY-MM-DD) as a day count, or null when it is not a date. */
function dayNumber(value: string | null | undefined): number | null {
  const text = (value ?? '').trim()
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text)
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text)
  const [year, month, day] = us ? [Number(us[3]), Number(us[1]), Number(us[2])] : iso ? [Number(iso[1]), Number(iso[2]), Number(iso[3])] : [NaN, NaN, NaN]
  if (!Number.isFinite(year)) return null
  const time = Date.UTC(year, month - 1, day)
  const check = new Date(time)
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null
  return Math.round(time / 86_400_000)
}

/** Days from the invoice date to the due date, or null when either is missing or not a date. */
export function invoiceTermsDaysBetween(invoiceDate: string | null | undefined, dueDate: string | null | undefined): number | null {
  const start = dayNumber(invoiceDate)
  const end = dayNumber(dueDate)
  return start === null || end === null ? null : end - start
}

/** The terms an invoice has: `receipt` or `net30`, or null for another gap (or no due date). */
export function invoiceTermsOf(invoiceDate: string | null | undefined, dueDate: string | null | undefined): InvoiceTerms | null {
  const days = invoiceTermsDaysBetween(invoiceDate, dueDate)
  return INVOICE_TERMS.find((terms) => INVOICE_TERMS_DAYS[terms] === days) ?? null
}

/**
 * The words for an invoice's terms: "Due upon receipt", "Net 30", or "Net n" for another gap. With no due date the
 * old printed default, "Net 30", is kept.
 */
export function invoiceTermsLabel(invoiceDate: string | null | undefined, dueDate: string | null | undefined): string {
  const days = invoiceTermsDaysBetween(invoiceDate, dueDate)
  if (days === null) return INVOICE_TERMS_LABELS.net30
  const terms = INVOICE_TERMS.find((item) => INVOICE_TERMS_DAYS[item] === days)
  if (terms) return INVOICE_TERMS_LABELS[terms]
  return days < 0 ? INVOICE_TERMS_LABELS.receipt : `Net ${days}`
}

/** The due date (MM/DD/YYYY) for an invoice date and terms, or null when the invoice date is not a date. */
export function invoiceDueDateFor(invoiceDate: string, terms: InvoiceTerms): string | null {
  const start = dayNumber(invoiceDate)
  if (start === null) return null
  const due = new Date((start + INVOICE_TERMS_DAYS[terms]) * 86_400_000)
  return `${String(due.getUTCMonth() + 1).padStart(2, '0')}/${String(due.getUTCDate()).padStart(2, '0')}/${due.getUTCFullYear()}`
}
