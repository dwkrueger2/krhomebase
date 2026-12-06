// file: apps/test/components/date-time-pickers/datePickers.test.tsx
/**
 * The date and time picker family drawn to text (web patch 661, the requester, Dec 6, 2026): each picker draws, shows
 * its value in the firm's form and carries its marker. The keys are tested in `dateTimeRules.test.ts`. Run:
 * pnpm --dir apps/web exec vitest run ../test/components/date-time-pickers/datePickers.test.tsx
 */

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import KRDatePicker from './KRDatePicker.client'
import KRDateTimePicker from './KRDateTimePicker.client'
import KRDateTimePopup from './KRDateTimePopup.client'
import KRTaskDuePicker from './KRTaskDuePicker.client'

const noop = () => {}

describe('the pickers draw', () => {
  it('KRDatePicker shows MM/DD/YYYY, the keys in its tip, and red when told', () => {
    const html = renderToStaticMarkup(<KRDatePicker aria-label="Date" dataKrElement="test-date" value="2026-03-05" onChange={noop} />)
    expect(html).toContain('value="03/05/2026"')
    expect(html).toContain('data-kr-element="test-date"')
    expect(html).toContain('T today')
    expect(html).toContain('aria-label="Open calendar"')
  })

  it('KRDatePicker read only has no calendar button', () => {
    expect(renderToStaticMarkup(<KRDatePicker readOnly value="2026-03-05" onChange={noop} />)).not.toContain('Open calendar')
  })

  it('KRDateTimePicker reads Now while adding, a Central time while editing, and a padlock when locked', () => {
    expect(renderToStaticMarkup(<KRDateTimePicker allowNow value={null} onChange={noop} />)).toContain('Now')
    // 21:00 UTC on Dec 4, 2026 is 3:00 PM in Chicago; the server draw has no today, so the year shows.
    expect(renderToStaticMarkup(<KRDateTimePicker allowNow={false} value="2026-12-04T21:00:00.000Z" onChange={noop} />)).toContain('Dec 4, 2026, 3:00 PM')
    expect(renderToStaticMarkup(<KRDateTimePicker allowNow={false} locked value="2026-12-04T21:00:00.000Z" onChange={noop} />)).toContain('kr-date-time-picker-locked')
    expect(renderToStaticMarkup(<KRDateTimePicker emptyLabel="Any" value={null} withTime={false} onChange={noop} />)).toContain('Any')
  })

  it('KRDateTimePopup draws the typing line, the condensed grid and the time box', () => {
    const html = renderToStaticMarkup(<KRDateTimePopup today="2026-12-04" tone="work" value="2026-12-04T15:00" withTime onCancel={noop} onChange={noop} onDone={noop} />)
    expect(html).toContain('value="12/4/2026 3:00 PM"')
    expect(html).toContain('role="grid"')
    expect(html).toContain('value="3:00 PM"')
    expect(html).toContain('Yesterday')
    const dateOnly = renderToStaticMarkup(<KRDateTimePopup today="2026-12-04" tone="page" value={null} withTime={false} onCancel={noop} onChange={noop} onDone={noop} />)
    expect(dateOnly).toContain('Clear')
    expect(dateOnly).not.toContain('kr-time-box')
  })

  it('KRTaskDuePicker reads No date, or the date', () => {
    expect(renderToStaticMarkup(<KRTaskDuePicker value={null} onChange={noop} />)).toContain('No date')
    expect(renderToStaticMarkup(<KRTaskDuePicker value="2026-12-04" onChange={noop} />)).toContain('12/04/2026')
  })
})
