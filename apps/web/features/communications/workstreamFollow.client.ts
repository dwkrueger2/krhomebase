'use client'
// file: apps/web/features/communications/workstreamFollow.client.ts
/**
 * What pressing a tag chip in a note does (web patch 638, the requester, Dec 2, 2026). Anywhere, it opens the record
 * panel. A screen with Entry Context gives its own answer through `NoteTagFollowContext` (`CommunicationsPanel`: a contact
 * or client opens its line in Entry Context). The shared editor and every drawn note use `useFollowNoteTag`.
 */

import { createContext, useContext } from 'react'
import { openKRCode, type KRCodeTarget } from '@/components/ui/codeLinks'
import { followWorkstreamTag } from './workstreamTags'

/** Follows the record of a pressed chip; `chip` says which note it is in. */
export type NoteTagFollow = (target: KRCodeTarget, chip: Element) => void

export const NoteTagFollowContext = createContext<NoteTagFollow>((target) => {
  openKRCode(target)
})

/** The note's `onClick` and `onKeyDown`; true when a chip was followed. */
export function useFollowNoteTag(): (event: Parameters<typeof followWorkstreamTag>[0]) => boolean {
  const follow = useContext(NoteTagFollowContext)
  return (event) => followWorkstreamTag(event, follow)
}
