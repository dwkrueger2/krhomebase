// file: apps/web/features/communications/workstreamEditorTags.test.tsx
/**
 * The edit dialog's tags (web patch 593): `WorkstreamEditor` hands the browser's contact list and the entry's client to
 * the shared editor, so `@@` lists clients in `workstream-summary-edit-dialog` as it does in the composer (before, the
 * editor got no contacts and every tag said "No clients match"). The shared editor is replaced by a stand-in that keeps
 * the props it was given. Only made-up names are used.
 *
 * Run: pnpm --dir apps/web exec vitest run features/communications/workstreamEditorTags.test.tsx
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { KRContactRecord } from '@/features/contacts/types'
import type { WorkStreamRTEProps } from './components/WorkStreamRTE.client'

const seen: WorkStreamRTEProps[] = []
vi.mock('./components/WorkStreamRTE.client', () => ({
  default: (props: WorkStreamRTEProps) => {
    seen.push(props)
    return null
  },
}))

const { default: WorkstreamEditor } = await import('./components/WorkstreamEditor.client')

const CONTACTS = [{ id: 'c-ann', displayName: 'Ann Harrison', isClient: true, clientId: 'cl-077', clientNumber: '077' }] as unknown as KRContactRecord[]

describe('the edit dialog tags (web patch 593)', () => {
  it('gives the shared editor the contact list, the entry\'s client and a fixed context', () => {
    renderToStaticMarkup(<WorkstreamEditor contacts={CONTACTS} nextSteps={[]} note="" tagClientId="cl-077" onCancel={() => {}} onSave={() => {}} />)
    const props = seen.at(-1)!
    expect(props.contextCandidates).toBe(CONTACTS)
    expect(props.tagClientId).toBe('cl-077')
    expect(props.contextLocked).toBe(true)
  })

  it('starts the "When" chip at the time of the entry (web patch 594)', () => {
    renderToStaticMarkup(<WorkstreamEditor activityAt="2026-11-24T15:00:00.000Z" nextSteps={[]} note="" onCancel={() => {}} onSave={() => {}} />)
    expect(seen.at(-1)!.initialActivityAt).toBe('2026-11-24T15:00:00.000Z')
    renderToStaticMarkup(<WorkstreamEditor nextSteps={[]} note="" onCancel={() => {}} onSave={() => {}} />)
    expect(seen.at(-1)!.initialActivityAt).toBeNull()
  })
})
