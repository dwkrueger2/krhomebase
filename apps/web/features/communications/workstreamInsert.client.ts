'use client'
// file: apps/web/features/communications/workstreamInsert.client.ts
/**
 * Insert into the WorkStream note from outside the editor (Entry Context, web patch 601; the requester, Nov 30, 2026:
 * "copies the field to the clipboard but also inserts into the current editing field at the cursor point, just like
 * the Feedback form's Pick from page").
 *
 * Every `WorkStreamRTE` registers itself (`useWorkstreamInsertTarget`) and keeps where its caret last was, even after
 * the person clicks elsewhere. `insertIntoWorkstreamEditor` puts the text, link or chip at that place in the editor
 * used last (the composer until another editor is focused), followed by a space, and tells the editor, so its draft
 * (and the panel) update as if the person had typed it. With no place kept, it goes at the end of the note.
 *
 * A chip has the same shape as one picked from a tag list (`workstreamTagChipAttributes`); it cannot be typed into.
 */

import { useEffect, useRef, type RefObject } from 'react'
import type { WorkstreamInsertion } from './workstreamEntryContext'
import { workstreamTagChipAttributes } from './workstreamTags'

interface InsertTarget {
  editorRef: RefObject<HTMLDivElement | null>
  /** Where the caret last was in this editor. */
  range: Range | null
  onInserted: () => void
  disabled: () => boolean
}

const targets: InsertTarget[] = []
let active: InsertTarget | null = null

/**
 * Registers one editor as a place to insert (see the file comment).
 *
 * @param editorRef - The contentEditable note.
 * @param onInserted - Called after something went in (the editor reads its text and HTML again).
 * @param disabled - True while the editor takes no input (saving).
 */
export function useWorkstreamInsertTarget(editorRef: RefObject<HTMLDivElement | null>, onInserted: () => void, disabled: boolean): void {
  const onInsertedRef = useRef(onInserted)
  onInsertedRef.current = onInserted
  const disabledRef = useRef(disabled)
  disabledRef.current = disabled

  useEffect(() => {
    const target: InsertTarget = { editorRef, range: null, onInserted: () => onInsertedRef.current(), disabled: () => disabledRef.current }
    targets.push(target)
    active ??= target
    const editor = editorRef.current
    const onFocus = () => { active = target }
    // The caret's place is kept while it is in this editor, so a click in the panel does not lose it.
    const onSelectionChange = () => {
      const selection = window.getSelection()
      const current = editorRef.current
      if (!selection?.rangeCount || !current || !current.contains(selection.getRangeAt(0).startContainer)) return
      target.range = selection.getRangeAt(0).cloneRange()
      active = target
    }
    editor?.addEventListener('focus', onFocus)
    document.addEventListener('selectionchange', onSelectionChange)
    return () => {
      editor?.removeEventListener('focus', onFocus)
      document.removeEventListener('selectionchange', onSelectionChange)
      targets.splice(targets.indexOf(target), 1)
      if (active === target) active = targets[0] ?? null
    }
  }, [editorRef])
}

/** The node for one insertion. */
function nodeFor(insertion: WorkstreamInsertion): Node {
  if (insertion.kind === 'text') return document.createTextNode(insertion.text)
  if (insertion.kind === 'link') {
    const anchor = document.createElement('a')
    anchor.href = insertion.href
    anchor.target = '_blank'
    anchor.rel = 'noopener noreferrer'
    anchor.textContent = insertion.text
    return anchor
  }
  const chip = document.createElement('span')
  for (const [name, value] of Object.entries(workstreamTagChipAttributes(insertion.candidate))) chip.setAttribute(name, value)
  chip.setAttribute('contenteditable', 'false')
  chip.textContent = insertion.candidate.label
  return chip
}

/**
 * Puts one insertion into the editor used last, at its caret (see the file comment).
 *
 * @returns False when no editor can take it (none on the screen, or it is saving).
 */
export function insertIntoWorkstreamEditor(insertion: WorkstreamInsertion): boolean {
  const target = active
  const editor = target?.editorRef.current
  if (!target || !editor || !editor.isConnected || target.disabled() || editor.getAttribute('contenteditable') !== 'true') return false
  let range = target.range && editor.contains(target.range.startContainer) ? target.range : null
  if (!range) {
    range = document.createRange()
    range.selectNodeContents(editor)
    range.collapse(false)
  }
  editor.focus()
  range.deleteContents()
  // A space before it when it would touch the word before the caret.
  const before = range.startContainer.nodeType === Node.TEXT_NODE ? (range.startContainer as Text).data.slice(0, range.startOffset) : ''
  const space = document.createTextNode(' ')
  range.insertNode(space)
  range.insertNode(nodeFor(insertion))
  if (before && !/\s$/.test(before)) range.insertNode(document.createTextNode(' '))
  const after = document.createRange()
  after.setStart(space, 1)
  after.collapse(true)
  const selection = window.getSelection()
  selection?.removeAllRanges()
  selection?.addRange(after)
  target.range = after.cloneRange()
  target.onInserted()
  return true
}
