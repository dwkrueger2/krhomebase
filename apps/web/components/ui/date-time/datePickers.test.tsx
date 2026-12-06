// file: apps/web/components/ui/date-time/datePickers.test.tsx
/**
 * The date and time picker family drawn to text (web patch 661, the requester, Dec 6, 2026; moved here with plan stage
 * D4): each picker draws, shows its value in the firm's form, carries its marker and its keys help. The keys are tested
 * in `dateTimeRules.test.ts`. Run: pnpm --dir apps/web exec vitest run components/ui/date-time/datePickers.test.tsx
 */

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import KRDatePicker from './KRDatePicker.client'
import KRDateTimePicker from './KRDateTimePicker.client'
import KRDateTimePopup from './KRDateTimePopup.client'
import { isInPickerLayer } from './KRPickerLayer.client'
import { KRPickerKeyTable, PICKER_KEY_ROWS } from './KRPickerKeys.client'
import KRTaskDuePicker from './KRTaskDuePicker.client'

const noop = () => {}

describe('the pickers draw', () => {
  it('KRDatePicker shows MM/DD/YYYY, the keys in its tip, and its marker', () => {
    const html = renderToStaticMarkup(<KRDatePicker aria-label="Date" markerElement="test-date" value="2026-03-05" onChange={noop} />)
    expect(html).toContain('value="03/05/2026"')
    expect(html).toContain('data-kr-element="test-date"')
    expect(html).toContain('T or N today')
    expect(html).toContain('aria-label="Open calendar"')
  })

  it('KRDatePicker read only has no calendar button', () => {
    expect(renderToStaticMarkup(<KRDatePicker readOnly value="2026-03-05" onChange={noop} />)).not.toContain('Open calendar')
  })

  it("KRDatePicker wears the screen's look, its own problem and the text the screen owns", () => {
    const html = renderToStaticMarkup(<KRDatePicker aria-invalid fieldClassName="screen-field" text="11/5" title="Check this date." value="2026-11-05" onChange={noop} onTextChange={noop} />)
    expect(html).toContain('value="11/5"')
    expect(html).toContain('screen-field')
    expect(html).toContain('aria-invalid="true"')
    expect(html).toContain('title="Check this date. T or N today')
  })

  it('KRDateTimePicker reads Now while adding, a Central time while editing, and a padlock when locked', () => {
    expect(renderToStaticMarkup(<KRDateTimePicker allowNow value={null} onChange={noop} />)).toContain('Now')
    // 21:00 UTC on Dec 4, 2026 is 3:00 PM in Chicago; the server draw has no today, so the year shows.
    expect(renderToStaticMarkup(<KRDateTimePicker allowNow={false} value="2026-12-04T21:00:00.000Z" onChange={noop} />)).toContain('Dec 4, 2026, 3:00 PM')
    const locked = renderToStaticMarkup(<KRDateTimePicker allowNow={false} locked lockedTitle="Written by KR Homebase." markerElement="workstream-work-date" value="2026-12-04T21:00:00.000Z" onChange={noop} />)
    expect(locked).toContain('data-kr-element="workstream-work-date-locked"')
    expect(locked).toContain('Written by KR Homebase.')
    expect(renderToStaticMarkup(<KRDateTimePicker emptyLabel="Any" value={null} withTime={false} onChange={noop} />)).toContain('Any')
    expect(renderToStaticMarkup(<KRDateTimePicker allowNow aria-label="When the work was done" className="ml-auto" markerElement="workstream-work-date" value={null} onChange={noop} />)).toMatch(/class="relative inline-flex ml-auto".*aria-label="When the work was done: Now".*data-kr-element="workstream-work-date"/)
  })

  it('KRDateTimePopup draws the typing line (numbers only), the condensed grid, the time box and the keys help', () => {
    const html = renderToStaticMarkup(<KRDateTimePopup markerElement="workstream-work-date-editor" timeMarkerElement="workstream-work-time" today="2026-12-04" tone="work" value="2026-12-04T15:00" withTime onCancel={noop} onChange={noop} onDone={noop} />)
    expect(html).toContain('value="12/4/2026 3:00 PM"')
    expect(html).toContain('role="grid"')
    expect(html).toContain('value="3:00 PM"')
    expect(html).toContain('Yesterday')
    expect(html).toContain('data-kr-element="workstream-work-date-editor"')
    expect(html).toContain('data-kr-element="workstream-work-time"')
    expect(html).toContain('data-kr-element="kr-picker-help"')
    expect(html).not.toContain('yesterday 9am')
    const dateOnly = renderToStaticMarkup(<KRDateTimePopup today="2026-12-04" tone="page" value={null} withTime={false} onCancel={noop} onChange={noop} onDone={noop} />)
    expect(dateOnly).toContain('Clear')
    expect(dateOnly).not.toContain('kr-time-box')
  })

  it("KRTaskDuePicker reads No date, or the date, and wears a row's look and markers", () => {
    expect(renderToStaticMarkup(<KRTaskDuePicker value={null} onChange={noop} />)).toContain('No date')
    expect(renderToStaticMarkup(<KRTaskDuePicker value="2026-12-04" onChange={noop} />)).toContain('12/04/2026')
    const row = renderToStaticMarkup(<KRTaskDuePicker actionMarker="task-row-due" buttonClassName="row-cell" markerElement="task-overdue" value="2026-12-04" words="Fri 12/4 (overdue)" onChange={noop} />)
    expect(row).toContain('data-kr-action="task-row-due"')
    expect(row).toContain('data-kr-element="task-overdue"')
    expect(row).toContain('class="row-cell"')
    expect(row).toContain('Fri 12/4 (overdue)')
  })
})

describe('the keys table and help', () => {
  it('draws one table from one list: Key and Date box for a date box, a Time box column with a time', () => {
    const date = renderToStaticMarkup(<KRPickerKeyTable kind="date" />)
    expect(date).toContain('Date box')
    expect(date).not.toContain('Time box')
    expect(date).toContain('Alt ↓')
    const all = renderToStaticMarkup(<KRPickerKeyTable kind="all" />)
    expect(all).toContain('Time box')
    expect(all).toContain('Ctrl ↑ / Ctrl ↓')
    expect(all).toContain('a minute on / back')
    const dateTime = renderToStaticMarkup(<KRPickerKeyTable kind="date-time" tone="work" />)
    expect(dateTime).not.toContain('Alt ↓')
    expect(dateTime).toContain('>Now<')
  })

  it('names N and drops the Alt minute keys', () => {
    const keys = PICKER_KEY_ROWS.map((row) => row.key)
    expect(keys).toContain('N')
    expect(keys.some((key) => key.startsWith('Alt +'))).toBe(false)
  })

  it('tells a press inside a picker layer from one outside', () => {
    const inside = { closest: (selector: string) => (selector === '[data-kr-picker-layer]' ? {} : null) }
    const outside = { closest: () => null }
    expect(isInPickerLayer(inside as unknown as EventTarget)).toBe(true)
    expect(isInPickerLayer(outside as unknown as EventTarget)).toBe(false)
    expect(isInPickerLayer(null)).toBe(false)
  })
})
