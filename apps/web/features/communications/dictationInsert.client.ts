// file: apps/web/features/communications/dictationInsert.client.ts
/**
 * Putting a dictated phrase into the note (voice notes stage V1, web patch 683): at the caret, cleaned
 * (`cleanDictation`), and typed the way a person would (`insertText`, `insertLineBreak`), so Ctrl+Z takes back one
 * phrase, as Pick from page does in the Feedback form (`markerInsert.ts`). When the caret is not in the note it goes
 * to the end first.
 */

import { cleanDictation } from './dictationText'

/** The caret's range in the note, moved to the note's end when the caret is elsewhere. */
function caretIn(editor: HTMLElement): Range | null {
  const doc = editor.ownerDocument
  const selection = doc.getSelection()
  if (!selection) return null
  if (!selection.rangeCount || !editor.contains(selection.anchorNode)) {
    const end = doc.createRange()
    end.selectNodeContents(editor)
    end.collapse(false)
    selection.removeAllRanges()
    selection.addRange(end)
  }
  return selection.getRangeAt(0)
}

/** The note's text before the caret (for the capital and the space in front). */
function textBefore(editor: HTMLElement, caret: Range): string {
  const before = editor.ownerDocument.createRange()
  before.selectNodeContents(editor)
  before.setEnd(caret.startContainer, caret.startOffset)
  return before.toString()
}

/**
 * Cleans the phrase and types it into the note at the caret.
 *
 * @returns True when anything went in (a phrase of fillers only puts in nothing).
 */
export function insertDictated(editor: HTMLElement, phrase: string): boolean {
  const doc = editor.ownerDocument
  if (doc.activeElement !== editor) editor.focus()
  const caret = caretIn(editor)
  if (!caret) return false
  const text = cleanDictation(phrase, textBefore(editor, caret))
  if (!text) return false
  const lines = text.split('\n')
  lines.forEach((line, index) => {
    if (index > 0 && !doc.execCommand('insertLineBreak')) doc.execCommand('insertText', false, '\n')
    // `execCommand('insertText')` is the one way a page can add words that the browser's own undo takes back.
    if (line && !doc.execCommand('insertText', false, line)) {
      const range = doc.getSelection()?.getRangeAt(0)
      if (!range) return
      const node = doc.createTextNode(line)
      range.insertNode(node)
      range.setStartAfter(node)
      range.collapse(true)
    }
  })
  return true
}
