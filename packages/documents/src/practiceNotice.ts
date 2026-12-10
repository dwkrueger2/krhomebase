// file: packages/documents/src/practiceNotice.ts
/**
 * The practice account line on a billing document (plan `docs/19_Practice_Accounts_Plan.md`, 4.4; the requester's
 * decision 8, Dec 9, 2026: "Yes, show the line"): every invoice, statement, receipt and refund notice of a practice
 * account carries "Practice account — not a real bill. No money is owed." at the top, in the style of the sandbox
 * receipt's TEST RECEIPT line. Everything else is drawn exactly as a client would see it (that is the point of
 * practising).
 *
 * The API adds it to the email HTML, the email text and the HTML it renders to PDF (`billing-documents/rules.ts`); the
 * builders and templates are unchanged, so a real client's document never carries it. Pure: no browser, no Worker
 * types.
 */

import { PRACTICE_DOCUMENT_LINE } from '@krhomebase/contracts'

/** The banner's own HTML: a bordered box with inline styles (email programs ignore style sheets). */
export const PRACTICE_NOTICE_HTML = `<div data-kr-practice-notice="true" style="margin:0 0 12px 0;padding:8px 10px;border:2px solid #c8102e;border-radius:3px;background:#fff4f4;color:#9b0c23;font:bold 13px/1.3 Arial,Helvetica,sans-serif;text-align:center;">${PRACTICE_DOCUMENT_LINE}</div>`

/**
 * The document's HTML with the practice line first in its body (after `<body ...>`), or at the very start when it has
 * no body tag. A document already carrying the line is returned unchanged.
 */
export function withPracticeNoticeHtml(html: string): string {
  if (html.includes('data-kr-practice-notice')) return html
  const body = /<body[^>]*>/i.exec(html)
  if (!body) return `${PRACTICE_NOTICE_HTML}${html}`
  const at = body.index + body[0].length
  return `${html.slice(0, at)}${PRACTICE_NOTICE_HTML}${html.slice(at)}`
}

/** The plain-text email with the practice line and a blank line first (once). */
export function withPracticeNoticeText(text: string): string {
  return text.startsWith(PRACTICE_DOCUMENT_LINE) ? text : `${PRACTICE_DOCUMENT_LINE}\n\n${text}`
}
