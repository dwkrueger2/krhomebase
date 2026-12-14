'use client'
// file: apps/web/features/communications/useWorkstreamColumns.client.ts
/**
 * What the two WorkStream screens share around their lists: the right column's place, the person card, and what pressing a
 * name chip does. Used by the Workstream section (`CommunicationsPanel`) and a client's WorkStream tab
 * (`ClientWorkstreamTab`), drawn by `WorkstreamColumns`.
 *
 * Web patch 706 (Dec 13, 2026; the requester: "We should have the client's workstream tab follow the WorkStream tab where
 * the right column is the Entry Context and the feed is below the composer", and, about a name chip, "this should match
 * DRY principles"). Moved here unchanged from `CommunicationsPanel`, so one copy serves both screens:
 *
 *  - **The right column stays in view** under the sticky filter row (web patch 631). Its top and height are measured
 *    (`style`, two custom properties for the screen's root): the screen's scroll box is the nearest one around it, the
 *    section itself in the Workstream section and the workspace on a client's tab.
 *  - **The person card** (web patch 633) opens over Entry Context where that column shows (1024px and wider), else the
 *    record panel opens.
 *  - **A contact's or client's chip** (web patch 638) opens its line in Entry Context when it is listed there, and selects
 *    the entry it is in; else its record opens.
 *  - **The note being edited** in place (`noteTagsChanged`): Entry Context lists its tags as they are typed.
 */

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { WorkstreamActivity } from '@krhomebase/contracts'
import { openKRCode, type KRCodeTarget } from '@/components/ui/codeLinks'
import type { KRContactRecord } from '@/features/contacts/types'
import { staffCodesOf, writerPhotosOf, type WriterPhoto } from './writerPhotos'
import { entryContextPlace, workstreamEntryContext } from './workstreamEntryContext'
import type { NoteTagFollow } from './workstreamFollow.client'

/** Between the filter row and the right column, and under it. */
const ASIDE_GAP = 6
/** The right column is never shorter than this, then it scrolls inside itself. */
const ASIDE_LEAST_HEIGHT = 120

export interface WorkstreamColumnsOptions {
  contacts: readonly KRContactRecord[]
  /** The staff ("SAM1 - Sam Staff"), for the writers' codes. */
  staff: ReadonlyArray<{ id: string; label: string }>
  /** A listed entry by its WSID, or null. */
  activityOf: (wsid: string) => WorkstreamActivity | null
  /** What the composer is about: its client, its matter and its note's HTML. */
  composing: { clientId: string | null; matterId: string | null; html: string }
  /** Selects an entry (a chip in it was followed to Entry Context). */
  onSelectEntry: (wsid: string) => void
}

export interface WorkstreamColumnsState {
  /** For the screen's root element, which also takes `style`. */
  rootRef: (element: HTMLElement | null) => void
  /** The root element once drawn (the help tours' host). */
  root: HTMLElement | null
  style: CSSProperties | undefined
  /** For the sticky filter row. */
  barRef: (element: HTMLElement | null) => void
  writerPhotos: ReadonlyMap<string, WriterPhoto>
  person: { userId: string; name: string } | null
  openPerson: (userId: string, name: string) => void
  closePerson: () => void
  shownContact: { target: KRCodeTarget; count: number } | null
  followNoteTag: NoteTagFollow
  /** The note being edited in place and its HTML, or null. */
  edited: { wsid: string; html: string } | null
  noteTagsChanged: (wsid: string, html: string | null) => void
}

/** The nearest element around (or including) this one that scrolls up and down. */
function scrollBoxOf(element: HTMLElement): HTMLElement | null {
  const view = element.ownerDocument.defaultView
  for (let box: HTMLElement | null = element; box && view; box = box.parentElement) {
    if (/^(auto|scroll)$/.test(view.getComputedStyle(box).overflowY)) return box
  }
  return null
}

/** The right column's place, the person card and chip following (see the file comment). */
export function useWorkstreamColumns({ activityOf, composing, contacts, onSelectEntry, staff }: WorkstreamColumnsOptions): WorkstreamColumnsState {
  const [root, setRoot] = useState<HTMLElement | null>(null)
  const [bar, setBar] = useState<HTMLElement | null>(null)
  const [place, setPlace] = useState<{ top: number; height: number } | null>(null)
  const [person, setPerson] = useState<{ userId: string; name: string } | null>(null)
  const [shownContact, setShownContact] = useState<{ target: KRCodeTarget; count: number } | null>(null)
  const [edited, setEdited] = useState<{ wsid: string; html: string } | null>(null)
  // FB-0019 (web patch 586): each writer's photo, from their linked contact.
  const writerPhotos = useMemo(() => writerPhotosOf(contacts, staffCodesOf(staff)), [contacts, staff])

  // The right column: under the filter row, as tall as what is left of the scroll box (web patch 631).
  useEffect(() => {
    const view = root?.ownerDocument.defaultView
    if (!root || !bar || !view) return undefined
    const box = scrollBoxOf(root)
    const measure = (): void => {
      const top = bar.offsetHeight + ASIDE_GAP
      const height = Math.max(ASIDE_LEAST_HEIGHT, Math.min(box?.clientHeight ?? view.innerHeight, view.innerHeight) - top - ASIDE_GAP)
      setPlace((current) => (current?.top === top && current.height === height ? current : { top, height }))
    }
    measure()
    const observer = new view.ResizeObserver(measure)
    observer.observe(bar)
    if (box) observer.observe(box)
    return () => observer.disconnect()
  }, [bar, root])

  /** Entry Context and the person card have their column. */
  function asideShows(): boolean {
    return Boolean(root?.ownerDocument.defaultView?.matchMedia('(min-width: 1024px)').matches)
  }

  const noteTagsChanged = useCallback((wsid: string, html: string | null): void => {
    setEdited((current) => (html === null ? (current?.wsid === wsid ? null : current) : { wsid, html }))
  }, [])

  return {
    rootRef: setRoot,
    root,
    style: place ? ({ '--WorkstreamAsideTop': `${place.top}px`, '--WorkstreamAsideHeight': `${place.height}px` } as CSSProperties) : undefined,
    barRef: setBar,
    writerPhotos,
    person,
    // The person card: beside the entries where that column shows, else in the record panel.
    openPerson: (userId, name) => {
      if (asideShows()) setPerson({ userId, name })
      else openKRCode({ kind: 'user', code: userId })
    },
    closePerson: () => setPerson(null),
    shownContact,
    // A chip was pressed: a contact or client opens its line in Entry Context when it is listed there, else its record opens.
    followNoteTag: (target, chip) => {
      const wsid = chip.closest('[data-kr-wsid]')?.getAttribute('data-kr-wsid') ?? null
      const activity = wsid ? activityOf(wsid) : null
      const groups = !asideShows() || (wsid && !activity)
        ? []
        : activity
          ? workstreamEntryContext({ contacts, clientId: activity.clientId, matterId: activity.matterId, html: edited?.wsid === wsid ? edited.html : activity.noteHtml })
          : workstreamEntryContext({ contacts, clientId: composing.clientId, matterId: composing.matterId, html: composing.html })
      if (!entryContextPlace(groups, target)) {
        openKRCode(target)
        return
      }
      if (wsid) onSelectEntry(wsid)
      setShownContact((current) => ({ target, count: (current?.count ?? 0) + 1 }))
    },
    edited,
    noteTagsChanged,
  }
}
