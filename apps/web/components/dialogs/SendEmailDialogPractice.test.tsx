// file: apps/web/components/dialogs/SendEmailDialogPractice.test.tsx
/**
 * A practice account's send dialog (web patch 698; docs/19, 4.3): the striped notice, staff addresses only, the
 * signed-in person's filled in, and the Send button naming who it goes to. Made-up people only.
 *
 * Run: pnpm --dir apps/web exec vitest run components/dialogs/SendEmailDialogPractice.test.tsx
 */

import type { PracticeRecipients } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import SendEmailDialog, { practiceRefused, practiceSendLabel, practiceSuggestions } from './SendEmailDialog.client'

const practice: PracticeRecipients = {
  notice: 'You are working on a practice account. Nothing here is sent to a client.',
  staff: [
    { email: 'ann@firm.test', label: 'ANN1 - Ann Staff', userId: 'u1' },
    { email: 'me@firm.test', label: 'ME01 - Me Myself', userId: 'u2', isViewer: true },
  ],
}

describe('a practice account in the send dialog', () => {
  it('offers staff only, the signed-in person first and filled in', () => {
    expect(practiceSuggestions(practice)).toEqual([
      { email: 'me@firm.test', label: 'Me (ME01 - Me Myself)', primary: true },
      { email: 'ann@firm.test', label: 'ANN1 - Ann Staff', primary: false },
    ])
  })

  it('names the addresses that are not staff', () => {
    expect(practiceRefused(practice, ['ME@firm.test', 'client@example.com'])).toEqual(['client@example.com'])
  })

  it('names who the Send button sends to', () => {
    expect(practiceSendLabel(practice, ['me@firm.test'], [])).toBe('Send to me')
    expect(practiceSendLabel(practice, ['ann@firm.test'], [])).toBe('Send to Ann Staff')
    expect(practiceSendLabel(practice, ['ann@firm.test', 'me@firm.test'], [])).toBe('Send')
  })

  it('draws the notice, the staff choices and Send to me', () => {
    const html = renderToStaticMarkup(
      <SendEmailDialog defaultMessage="Hello" defaultSubject="Invoice" inline practice={practice} suggestions={[{ email: 'client@example.com', label: 'Client', primary: true }]} title="Email Invoice" onCancel={() => {}} onSend={async () => ({ ok: true, detail: 'Sent.' })} />,
    )
    expect(html).toContain('data-kr-element="send-email-practice-notice"')
    expect(html).toContain('Me (ME01 - Me Myself)')
    expect(html).not.toContain('client@example.com')
    expect(html).toContain('value="me@firm.test"')
    expect(html).toContain('Send to me')
  })
})
