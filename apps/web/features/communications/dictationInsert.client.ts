// file: apps/web/features/communications/dictationInsert.client.ts
/**
 * Putting a dictated phrase into the note (voice notes stage V1, web patch 683): at the caret, cleaned
 * (`cleanDictation`), and typed the way a person would (`insertText`, `insertLineBreak`), so Ctrl+Z takes back one
 * phrase, as Pick from page does in the Feedback form (`markerInsert.ts`). When the caret is not in the note it goes
 * to the end first.
 */

import { cleanDictation } from './dictationText'

/** A plain text box (web patch 696: the Feedback text), by its tag, so a pop-out window's own elements count too. */
export function isTextField(element: HTMLElement): element is HTMLTextAreaElement {
  return element.tagName === 'TEXTAREA'
}

/**
 * The same for a plain text box (web patch 696; B004, the Feedback text): at its caret, cleaned against the words
 * before it, typed with `insertText` so Ctrl+Z takes it back and the box's `input` event tells React. A browser that
 * refuses `insertText` gets the words set into the box and an `input` event of its own.
 */
function insertDictatedInField(field: HTMLTextAreaElement, phrase: string): boolean {
  const doc = field.ownerDocument
  if (doc.activeElement !== field) field.focus()
  const start = field.selectionStart ?? field.value.length
  const text = cleanDictation(phrase, field.value.slice(0, start))
  if (!text) return false
  if (!doc.execCommand('insertText', false, text)) {
    field.setRangeText(text, start, field.selectionEnd ?? start, 'end')
    field.dispatchEvent(new Event('input', { bubbles: true }))
  }
  return true
}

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
  if (isTextField(editor)) return insertDictatedInField(editor, phrase)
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
