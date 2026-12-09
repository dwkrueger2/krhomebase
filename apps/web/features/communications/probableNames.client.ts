'use client'
// file: apps/web/features/communications/probableNames.client.ts
/**
 * Where Entry Context finds the yellow names (web patch 687; voice notes stage V3b, `docs/20_Voice_Notes_Plan.md`,
 * decision 4, answers A and C; the requester, Dec 8, 2026: "Probable chip items can be 'Yellow' Unchiped that can be
 * clicked on to resolve in the context on the right side"). A note editor that holds probable chips publishes them here
 * with what can be done to each (`publishProbableNames`); Entry Context's **Probable names** section reads the latest one
 * (`useProbableNames`), as Entry Context's Insert reaches the editor used last (`workstreamInsert.client.ts`). So the
 * names need not travel through the composer's draft state, which saves them as plain words anyway.
 *
 * - `choose` turns a yellow name into the chosen record's chip, `plain` into plain words, `newContact` opens the `++` box
 *   with the name filled in. Each is done by the editor that holds the name.
 * - `asked` is the yellow name last pressed in the note: its row opens in the section.
 * - The section says it is drawn (`markProbableNamesShown`), so a press on a yellow name in a note with no Entry Context in
 *   view (Edit note in a dialog, a task description, a narrow screen) opens the same row under the note instead.
 */

import { useSyncExternalStore } from 'react'
import type { KRContactRecord } from '@/features/contacts/types'
import type { ProbableName } from './probableChips'
import type { WorkstreamTagCandidate, WorkstreamTagMatter } from './workstreamTags'

/** One editor's yellow names and what may be done to them. */
export interface ProbableNamesSource {
  /** The note they are in. */
  editor: HTMLElement
  names: readonly ProbableName[]
  /** The yellow name last pressed in the note, and a count that grows with each press. */
  asked: { id: string; count: number } | null
  /** What the matcher searches with: the editor's own lists. */
  contacts: readonly KRContactRecord[]
  matters: readonly WorkstreamTagMatter[]
  clientId: string | null
  /** New contact may be offered. */
  canCreate: boolean
  choose: (id: string, candidate: WorkstreamTagCandidate) => void
  plain: (id: string) => void
  newContact: (id: string) => void
}

let current: ProbableNamesSource | null = null
const listeners = new Set<() => void>()

function announce(): void {
  for (const listener of listeners) listener()
}

/**
 * An editor's yellow names changed. With names it becomes the one shown; with none it stops being shown (another
 * editor's names are not brought back: they show again when that editor next changes).
 */
export function publishProbableNames(source: ProbableNamesSource): void {
  if (source.names.length) current = source
  else if (current?.editor === source.editor) current = null
  else return
  announce()
}

/** The editor is gone: its names go with it. */
export function forgetProbableNames(editor: HTMLElement): void {
  if (current?.editor !== editor) return
  current = null
  announce()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The yellow names Entry Context shows: the latest editor's, or null. */
export function useProbableNames(): ProbableNamesSource | null {
  return useSyncExternalStore(subscribe, () => current, () => null)
}

/** The Probable names sections drawn now (Entry Context), by element. */
const shownSections = new Set<HTMLElement>()

/** Entry Context's section says it is drawn (an element) or gone (null for the element it had). */
export function markProbableNamesShown(element: HTMLElement, shown: boolean): void {
  if (shown) shownSections.add(element)
  else shownSections.delete(element)
}

/** True when a Probable names section is in view on the editor's page (not hidden by a narrow screen). */
export function probableNamesInView(editor: HTMLElement): boolean {
  for (const element of shownSections) {
    if (element.isConnected && element.ownerDocument === editor.ownerDocument && element.getClientRects().length > 0) return true
  }
  return false
}
