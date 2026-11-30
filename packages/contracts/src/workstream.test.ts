// file: packages/contracts/src/workstream.test.ts
/**
 * `workstreamDateLocked` (API patch 62, web patch 595, the requester, Nov 25, 2026): the entries KR Homebase wrote
 * itself keep their date. The API refuses a date change on one, and the editor shows its date without the picker.
 *
 * Run: pnpm --dir packages/contracts exec vitest run src/workstream.test.ts
 */
import { describe, expect, it } from 'vitest'
import { workstreamDateLocked } from './workstream.ts'

const entry = (title: string, note: string, documentRecordId: string | null = null) => ({ title, note, documentRecordId })

describe('workstreamDateLocked', () => {
  it('locks a billing document the system sent (it carries the stored copy)', () => {
    expect(workstreamDateLocked(entry('Payment Receipt emailed to ann@example.com', 'Stored copy: ABC1234', 'doc-1'))).toBe(true)
    // Whatever its title and note say.
    expect(workstreamDateLocked(entry('Renamed by hand', '', 'doc-1'))).toBe(true)
  })

  it('locks an email sent from WorkStream by its title and the lines the send writes', () => {
    expect(workstreamDateLocked(entry('Email to ann@example.com: Closing', 'Sent by Dan Krueger via KR Homebase.\n\nHello\n\nGmail message id: 18c2'))).toBe(true)
    // Gmail gave no id: the first line still marks it.
    expect(workstreamDateLocked(entry('Email to ann@example.com: Closing', 'Sent by Dan Krueger via KR Homebase.\n\nHello'))).toBe(true)
    // Saved since through the editor (the plain text of the HTML note keeps the lines).
    expect(workstreamDateLocked(entry('Email to ann@example.com: Closing', 'Hello again\nGmail message id: 18c2'))).toBe(true)
  })

  it('leaves entries a person typed alone', () => {
    expect(workstreamDateLocked(entry('Phone call with Ann', 'Spoke about the deed.'))).toBe(false)
    // A typed note about an email is not a sent email.
    expect(workstreamDateLocked(entry('Email to the title company', 'Sent the deed release.'))).toBe(false)
    expect(workstreamDateLocked(entry('Called Ann', 'Sent by Dan Krueger via KR Homebase.'))).toBe(false)
  })
})
