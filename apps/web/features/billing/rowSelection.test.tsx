// file: apps/web/features/billing/rowSelection.test.tsx
// Web patch 720 (the requester, Dec 23, 2026): selecting Time & Fees rows as Windows Explorer selects files, the entry
// type colors shared by the entry dialog and the Help tab, and the Help tab's entry type cards.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import BillingHelp from './components/BillingHelp.client'
import EditTimeAndFeeDialog from './components/EditTimeAndFeeDialog.client'
import { ENTRY_TYPE_BANNERS } from './entryTypeBanners'
import { EMPTY_SELECTION, keepShown, rowRange, selectByClick, selectByDrag, type RowSelection } from './rowSelection'

const ORDER = ['a', 'b', 'c', 'd', 'e']
const plain = { ctrl: false, shift: false }
const ctrl = { ctrl: true, shift: false }
const shift = { ctrl: false, shift: true }
const ids = (selection: RowSelection) => [...selection.ids].sort().join('')
const click = (from: RowSelection, id: string, keys = plain) => selectByClick(from, ORDER, id, keys)

describe('selecting rows', () => {
  it('a click selects one row; Ctrl adds or removes one', () => {
    const one = click(click(EMPTY_SELECTION, 'a'), 'c')
    expect(ids(one)).toBe('c')
    const two = click(one, 'e', ctrl)
    expect(ids(two)).toBe('ce')
    expect(ids(click(two, 'c', ctrl))).toBe('e')
  })

  it('Shift selects the range from the last row clicked, either way, and keeps that anchor', () => {
    const start = click(EMPTY_SELECTION, 'c')
    const down = click(start, 'e', shift)
    expect(ids(down)).toBe('cde')
    expect(ids(click(down, 'a', shift))).toBe('abc')
    expect(ids(click(EMPTY_SELECTION, 'b', shift))).toBe('b')
  })

  it('Ctrl+Shift adds the range to the selection', () => {
    const start = click(click(EMPTY_SELECTION, 'a'), 'd', ctrl)
    expect(ids(click(start, 'e', { ctrl: true, shift: true }))).toBe('ade')
  })

  it('a drag selects the rows crossed, shrinks when it goes back, and keeps the rest with Ctrl', () => {
    expect(ids(selectByDrag(ORDER, 'b', 'd'))).toBe('bcd')
    expect(ids(selectByDrag(ORDER, 'b', 'a'))).toBe('ab')
    expect(ids(selectByDrag(ORDER, 'b', 'c', ['e']))).toBe('bce')
  })

  it('drops the rows a filter hides, and changes nothing when all are shown', () => {
    const all = selectByDrag(ORDER, 'a', 'c')
    expect(keepShown(all, ORDER)).toBe(all)
    const fewer = keepShown(all, ['b', 'c'])
    expect(ids(fewer)).toBe('bc')
    expect(fewer.anchor).toBeNull()
    expect(rowRange(ORDER, 'gone', 'b')).toEqual(['b'])
  })
})

describe('entry type colors', () => {
  it('No Charge and Pro Bono match; every other type has its own', () => {
    expect(ENTRY_TYPE_BANNERS['No Charge']).toBe(ENTRY_TYPE_BANNERS['Pro Bono'])
    expect(new Set(Object.values(ENTRY_TYPE_BANNERS)).size).toBe(5)
  })

  it('the entry dialog and the Help card of a type have the same color, and Help covers every type', () => {
    const help = renderToStaticMarkup(<BillingHelp />)
    for (const [type, banner] of Object.entries(ENTRY_TYPE_BANNERS)) {
      expect(help).toContain(`data-kr-element="billing-help-type-${type.toLowerCase().replaceAll(' ', '-')}"`)
      expect(help).toContain(banner)
    }
    const dialog = renderToStaticMarkup(<EditTimeAndFeeDialog matterNumbers={['501.1']} prefill={{ kind: 'Flat Fee Service', matterNumber: '501.1' }} staffOptions={[]} onCancel={() => {}} onSave={async () => {}} />)
    expect(dialog).toContain(ENTRY_TYPE_BANNERS['Flat Fee Service'])
    expect(help).toContain('Reclassify Selected')
  })
})
