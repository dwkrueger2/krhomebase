'use client'
// file: apps/web/components/shell/workspaceLeave.client.ts
/**
 * Asking before a screen that holds unsaved work is left (web patch 631, the requester, Dec 2, 2026: "Warn when clicking
 * away if some written data is to be discarded"). A form calls `useWorkspaceLeaveGuard`; the frame runs every move to
 * another section or open item through `requestWorkspaceLeave`, and so may a screen with tabs of its own. Back and Forward
 * ask too (`addShellLeaveGuard`).
 *
 * Only forms in the workspace count: a pop-out and the record panel stay when the workspace moves.
 */

import { useEffect, useRef } from 'react'
import { addShellLeaveGuard } from './shellHistory'
import { useOpenItem, useSectionPlace } from './shellNavigation'

/** Asks the person; calls `proceed` when they choose to leave. */
export type LeaveAsk = (proceed: () => void) => void

const guards = new Set<LeaveAsk>()

/** Registers one question; returns the function that takes it back. */
export function addWorkspaceLeaveGuard(ask: LeaveAsk): () => void {
  guards.add(ask)
  return () => {
    guards.delete(ask)
  }
}

/** Runs `move` at once, or after every form with unsaved work in the workspace was answered "Leave". */
export function requestWorkspaceLeave(move: () => void): void {
  const asks = [...guards]
  const next = (at: number): void => {
    const ask = asks[at]
    if (ask) ask(() => next(at + 1))
    else move()
  }
  next(0)
}

/** Asks before the workspace is left, while `dirty`. */
export function useWorkspaceLeaveGuard(dirty: boolean, ask: LeaveAsk): void {
  const section = useSectionPlace()
  const item = useOpenItem()
  const inWorkspace = (item?.place ?? section?.place) === 'workspace'
  const askRef = useRef(ask)
  askRef.current = ask
  useEffect(() => {
    if (!dirty || !inWorkspace) return undefined
    const asks: LeaveAsk = (proceed) => askRef.current(proceed)
    const takeBack = [addWorkspaceLeaveGuard(asks), addShellLeaveGuard({ blocks: () => true, ask: asks })]
    return () => takeBack.forEach((remove) => remove())
  }, [dirty, inWorkspace])
}
