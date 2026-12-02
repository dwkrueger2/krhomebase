'use client'
// file: apps/web/components/trainer/useTrainerFrame.client.ts
/**
 * Watches the window a help tour is drawn in. Gives a number that moves on whenever the parts may have moved (scroll,
 * resize, a change of the page outside the trainer), at most once a frame, and reports a dialog that opens over the
 * page (an idle warning, a confirmation), because the tour then closes.
 */

import { useEffect, useRef, useState, type RefObject } from 'react'

const DIALOG = '[role="dialog"], [role="alertdialog"]'

/** True when an added node is, or holds, a dialog. */
function holdsDialog(node: Node): boolean {
  if (node.nodeType !== 1) return false
  const element = node as Element
  return element.matches(DIALOG) || element.querySelector(DIALOG) !== null
}

/**
 * @param doc - The document the tour is drawn in (a pop-out window has its own).
 * @param rootRef - The trainer's root; its own changes are ignored.
 * @param onDialog - Called when another dialog opens in that document.
 */
export function useTrainerFrame(doc: Document, rootRef: RefObject<HTMLElement | null>, onDialog: () => void): number {
  const [tick, setTick] = useState(0)
  const onDialogRef = useRef(onDialog)
  useEffect(() => {
    onDialogRef.current = onDialog
  })

  useEffect(() => {
    const win = doc.defaultView
    if (!win) return
    let frame = 0
    const moved = (): void => {
      win.cancelAnimationFrame(frame)
      frame = win.requestAnimationFrame(() => setTick((value) => value + 1))
    }
    const observer = new MutationObserver((records) => {
      const outside = records.filter((record) => !rootRef.current?.contains(record.target))
      if (!outside.length) return
      const added = outside.flatMap((record) => Array.from(record.addedNodes)).filter((node) => !rootRef.current?.contains(node) && !node.contains(rootRef.current))
      if (added.some(holdsDialog)) onDialogRef.current()
      moved()
    })
    observer.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] })
    doc.addEventListener('scroll', moved, true)
    win.addEventListener('resize', moved)
    return () => {
      win.cancelAnimationFrame(frame)
      observer.disconnect()
      doc.removeEventListener('scroll', moved, true)
      win.removeEventListener('resize', moved)
    }
  }, [doc, rootRef])

  return tick
}
