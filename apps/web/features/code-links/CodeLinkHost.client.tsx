'use client'
// file: apps/web/features/code-links/CodeLinkHost.client.tsx
/**
 * The one listener for followed codes (web patch 571, "Following a code"; `components/ui/codeLinks.ts`). Drawn once
 * inside the frame (`ApplicationShell`'s `overlays`, from `app/page.tsx`), so every `KRCodeLink`, in the workspace or a
 * pop-out, opens its target the same way.
 *
 * Since web patch 625 (the requester, Dec 2, 2026) that way is the record panel at the right of the main window
 * (`RecordPanel`), for every kind. Since web patch 626 it sits beside the list on the Tasks screen, and can be popped out into
 * a browser window of its own. Before, a task and an entry opened in a pop-up, a client, matter, contact or lead moved
 * the screen, and a user opened everyone's tasks. Each record's own page is a link in the panel and opens in a new tab.
 *
 * The other half of those links: a new tab whose address asks for a client, contact or matter page (`readGo`) opens it
 * here, once the contact list is there. A web-only area: it owns no API routes and no contract of its own.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import PopOutBrowserWindow, { openPopoutBrowserWindow } from '@/components/shell/PopOutBrowserWindow.client'
import { useShellNavigation } from '@/components/shell/shellNavigation'
import { writeShellHistory } from '@/components/shell/shellHistory'
import { announceShownCode, recordPanelSlots, onRecordPanelSlots, onKRCodeOpen, type RecordPanelSlot } from '@/components/ui/codeLinks'
import type { CommunicationsViewer } from '@/features/communications/communicationTypes'
import { requestContactView } from '@/features/contacts/contactViewRequests'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import { openContact } from '@/features/contacts/openContact'
import type { KRContactRecord } from '@/features/contacts/types'
import { L } from '@/lib/KRUtilities'
import { readGo, withoutGo, type GoTarget } from './codeAddress'
import { contactForTarget, pushEntry, slotFor, type RecordPanelEntry } from './codeRecords'
import RecordPanel, { panelTitle, type RecordPanelPlace } from './components/RecordPanel.client'

const NO_CONTACTS: readonly KRContactRecord[] = []
/** The panel's own browser window, beside the main one. */
const PANEL_WINDOW = { width: 520, height: 'match', side: 'beside' } as const

/**
 * The panel's two elements, made once. Everything is drawn into them and they are moved between the Tasks screen, the page
 * and a browser window; a portal given another container would start again and lose what was typed.
 */
interface PanelHost {
  /** The panel. */
  panel: HTMLElement
  /** Its dialogs, at the end of the page body: inside a sticky place they would sit under the top bar. */
  dialogs: HTMLElement
}

/** Moves the panel's elements into a place (and that place's page). */
function placeHost(host: PanelHost, place: HTMLElement): void {
  place.appendChild(host.panel)
  place.ownerDocument.body.appendChild(host.dialogs)
}

/** Holds the panel where it is drawn now, outside a screen's own place. */
function PanelPlace({ host }: { host: PanelHost }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (ref.current) placeHost(host, ref.current)
  }, [host])
  return <div ref={ref} />
}

/** Listens for followed codes and shows each one in the panel. */
export default function CodeLinkHost({ viewer = null }: { viewer?: CommunicationsViewer | null }) {
  const navigation = useShellNavigation()
  const contacts = useOptionalDataStore()?.contacts ?? NO_CONTACTS
  const [entries, setEntries] = useState<RecordPanelEntry[]>([])
  const nextKey = useRef(1)
  const [host, setHost] = useState<PanelHost | null>(null)
  const [popup, setPopup] = useState<Window | null>(null)
  const [slot, setSlot] = useState<RecordPanelSlot | null>(null)
  const [notice, setNotice] = useState('')
  // Unsaved work, by open ID, and what waits for "Leave without saving?".
  const dirtyKeys = useRef(new Set<number>())
  const [asking, setAsking] = useState<(() => void) | null>(null)
  const entriesRef = useRef(entries)
  entriesRef.current = entries
  const slotRef = useRef(slot)
  slotRef.current = slot
  const popupRef = useRef(popup)
  popupRef.current = popup

  useEffect(() => setHost({ panel: document.createElement('div'), dialogs: document.createElement('div') }), [])
  useEffect(
    () => () => {
      host?.dialogs.remove()
    },
    [host],
  )

  /** Goes ahead, or asks first when the IDs being left hold unsaved work. */
  const leave = useCallback((keys: readonly number[], go: () => void): void => {
    const proceed = (): void => {
      for (const key of keys) dirtyKeys.current.delete(key)
      go()
    }
    if (keys.some((key) => dirtyKeys.current.has(key))) setAsking(() => proceed)
    else proceed()
  }, [])

  const closeAll = useCallback((): void => {
    setEntries([])
    setNotice('')
    setPopup((open) => {
      open?.close()
      return null
    })
  }, [])

  useEffect(
    () =>
      onKRCodeOpen((target, { fresh = false, from }) => {
        L(`[CODE_LINKS:93] open kind=${target.kind} code=${target.code} fresh=${fresh}`)
        // A link inside the panel keeps the panel where it is.
        if (!from || !host?.panel.contains(from)) setSlot(slotFor(recordPanelSlots(), from, document))
        setNotice('')
        popupRef.current?.focus()
        const entry = { key: nextKey.current, target }
        nextKey.current += 1
        if (!fresh) return setEntries((open) => pushEntry(open, entry))
        const top = entriesRef.current.at(-1)
        if (top && entriesRef.current.length === 1 && top.target.kind === target.kind && top.target.code === target.code && (top.target.clientId ?? null) === (target.clientId ?? null)) return undefined
        leave(entriesRef.current.map((open) => open.key), () => setEntries([entry]))
        return undefined
      }),
    [host, leave],
  )

  // A place that goes (Tasks is left) closes the panel that sat in it; unsaved work stays, over the page. A place that
  // comes (Tasks is opened) takes the panel.
  useEffect(
    () =>
      onRecordPanelSlots(() => {
        const gone = slotRef.current && !recordPanelSlots().includes(slotRef.current)
        if (gone && !popupRef.current && !dirtyKeys.current.size) setEntries([])
        if (gone || !slotRef.current) setSlot(slotFor(recordPanelSlots(), null, document))
      }),
    [],
  )

  // Lists mark the row of the task on show.
  const shown = entries.at(-1)?.target ?? null
  useEffect(() => announceShownCode(shown), [shown])
  useEffect(() => () => announceShownCode(null), [])

  // Beside the list: the panel's element goes straight into the screen's place. Taken out again when it leaves.
  const docked = !popup && entries.length ? slot : null
  useLayoutEffect(() => {
    if (!docked || !host) return undefined
    placeHost(host, docked.slot)
    return () => {
      if (host.panel.parentNode === docked.slot) docked.slot.removeChild(host.panel)
    }
  }, [docked, host])

  // The pop-out's title follows the ID. Set here: a new `title` would make the window draw itself again.
  useEffect(() => {
    if (popup && shown) popup.document.title = `${panelTitle(shown)} - KR Homebase`
  }, [popup, shown])

  /** Pop out, from the click; Put back when it is in its own window. */
  function move(): void {
    if (popup) {
      setPopup(null)
      popup.close()
      return
    }
    const opened = openPopoutBrowserWindow(0, PANEL_WINDOW)
    if (opened) setPopup(opened)
    setNotice(opened ? '' : 'The browser blocked the new window. Allow pop-ups for KR Homebase and try again.')
  }

  // A page asked for by the address of a new tab. Read once; opened when the contact list is there, one turn later, so
  // the frame has read its own part of the address first.
  const [go, setGo] = useState<GoTarget | null>(null)
  useEffect(() => setGo(readGo(window.location.search)), [])
  useEffect(() => {
    if (!go || !contacts.length) return undefined
    const timer = window.setTimeout(() => {
      setGo(null)
      writeShellHistory('replace', withoutGo(window.location.href))
      // An entry has no page of its own: it opens in the record panel (web patch 703).
      const contact = go.kind === 'workstream' ? null : contactForTarget(contacts, go)
      L(`[CODE_LINKS:62] go kind=${go.kind} found=${Boolean(contact)}`)
      if (!contact) {
        const key = nextKey.current
        nextKey.current += 1
        setEntries((open) => pushEntry(open, { key, target: go }))
        return
      }
      // A matter with the WorkStream tab (FB-0030): the client's WorkStream filtered to that matter.
      if (go.kind === 'matter') requestContactView({ contactId: contact.id, tab: go.tab ?? 'projects-matters', matterId: go.code })
      else if (go.tab) requestContactView({ contactId: contact.id, tab: go.tab, matterId: null })
      openContact(navigation, contact)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [contacts, go, navigation])

  if (!entries.length || !host) return null
  const place: RecordPanelPlace = popup ? 'window' : docked ? 'docked' : 'overlay'
  const keys = entries.map((entry) => entry.key)
  const back = (): void => leave([keys.at(-1)!], () => setEntries((open) => open.slice(0, -1)))
  return (
    <>
      {createPortal(
        <RecordPanel
          asking={asking !== null}
          dialogHost={host.dialogs}
          entries={entries}
          notice={notice}
          place={place}
          viewer={viewer}
          onAnswer={(goes) => {
            const proceed = asking
            setAsking(null)
            if (goes) proceed?.()
          }}
          onBack={back}
          onClose={() => leave(keys, closeAll)}
          onDirtyChange={(key, dirty) => (dirty ? dirtyKeys.current.add(key) : dirtyKeys.current.delete(key))}
          onGone={() => (entries.length > 1 ? setEntries((open) => open.slice(0, -1)) : closeAll())}
          onMove={move}
          onResolved={(key, target) => setEntries((open) => open.map((entry) => (entry.key === key ? { ...entry, target } : entry)))}
        />,
        host.panel,
      )}
      {popup ? (
        <PopOutBrowserWindow
          popupWindow={popup}
          title="Record panel"
          onClose={() => {
            // The window's own X: unsaved work comes back to the main window, anything else closes.
            setPopup(null)
            if (!dirtyKeys.current.size) setEntries([])
          }}
        >
          <PanelPlace host={host} />
        </PopOutBrowserWindow>
      ) : docked ? null : (
        createPortal(<PanelPlace host={host} />, document.body)
      )}
    </>
  )
}
