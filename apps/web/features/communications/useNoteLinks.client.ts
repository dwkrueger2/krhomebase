'use client'
// file: apps/web/features/communications/useNoteLinks.client.ts
/**
 * Links in the shared note editor (web patch 638, the requester, Dec 2, 2026).
 *
 *  - **Ctrl+K** with words selected and a web address copied links the words at once. Chrome asks once whether this site
 *    may read the clipboard; when it may not, or no address was copied, the link box opens (`NoteLinkBox`).
 *  - **Pasting** a web address over selected words links them; with nothing selected the address goes in as a link.
 *    Ctrl+Shift+V pastes it as plain words. Ctrl+Z takes either back.
 *  - **Click** opens a link in a new tab. **Right-click**, or Ctrl+K with the caret in it, opens the box to change it.
 *
 * Works on the editor's own page, which may be a pop-out window.
 */

import { useRef, useState, type ClipboardEvent, type KeyboardEvent, type MouseEvent, type RefObject } from 'react'
import { L } from '@/lib/KRUtilities'
import { htmlText, safeAddress, typedAddress, webAddress } from './noteLinks'

/** The link box: a link being changed, or a new one for the place kept. */
export interface NoteLinkDraft {
  anchor: HTMLAnchorElement | null
  range: Range | null
  text: string
  address: string
}

interface UseNoteLinksOptions {
  editorRef: RefObject<HTMLDivElement | null>
  disabled: boolean
  /** A link was made, changed or removed: the note is read again. */
  onChanged: () => void
}

/** Said after words were linked. */
const LINKED = 'Linked. Right-click the link to change it.'

/** See the file comment. */
export function useNoteLinks({ disabled, editorRef, onChanged }: UseNoteLinksOptions) {
  const [draft, setDraft] = useState<NoteLinkDraft | null>(null)
  const [said, setSaid] = useState('')
  const plainPaste = useRef(false)

  /** The selection, while it is in the note. */
  function place(): Range | null {
    const editor = editorRef.current
    const selection = editor?.ownerDocument.getSelection()
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null
    return editor && range && editor.contains(range.commonAncestorContainer) ? range.cloneRange() : null
  }

  function anchorAt(node: Node | null): HTMLAnchorElement | null {
    const element = node?.nodeType === Node.ELEMENT_NODE ? (node as Element) : (node?.parentElement ?? null)
    const anchor = element?.closest('a') ?? null
    return anchor && editorRef.current?.contains(anchor) ? anchor : null
  }

  /** Every link opens in a new tab and tells the other site nothing. */
  function normalize(): void {
    editorRef.current?.querySelectorAll<HTMLAnchorElement>('a').forEach((anchor) => {
      anchor.target = '_blank'
      anchor.rel = 'noopener noreferrer'
    })
  }

  /** Links the words in `range`, or puts `text` in as a link there. */
  function makeLink(range: Range | null, address: string, text: string): void {
    const editor = editorRef.current
    const page = editor?.ownerDocument
    const selection = page?.getSelection()
    if (!editor || !page || !selection) return
    editor.focus()
    const kept = range && editor.contains(range.commonAncestorContainer) ? range : null
    const at = kept ?? page.createRange()
    if (!kept) {
      at.selectNodeContents(editor)
      at.collapse(false)
    }
    selection.removeAllRanges()
    selection.addRange(at)
    if (at.collapsed) page.execCommand('insertHTML', false, `<a href="${htmlText(address)}">${htmlText(text)}</a>`)
    else {
      page.execCommand('createLink', false, address)
      selection.collapseToEnd()
    }
    normalize()
    onChanged()
  }

  /** The box for a link, or for a new one at the caret. */
  function openBox(anchor: HTMLAnchorElement | null, range: Range | null, address = ''): void {
    setSaid('')
    setDraft(anchor ? { anchor, range: null, text: anchor.textContent ?? '', address: anchor.getAttribute('href') ?? '' } : { anchor: null, range, text: range?.toString().trim() ?? '', address })
  }

  /** Ctrl+K, or the Link button. */
  async function link(): Promise<void> {
    if (disabled) return
    const range = place()
    const anchor = range ? anchorAt(range.startContainer) : null
    if (anchor) return openBox(anchor, null)
    let copied: string | null = null
    try {
      const clipboard = editorRef.current?.ownerDocument.defaultView?.navigator.clipboard
      copied = webAddress((await clipboard?.readText()) ?? '')
    } catch {
      // Refused, or not offered by this browser: the box is used.
      L('[NOTE_LINKS:103] clipboard not read')
    }
    if (!editorRef.current?.isConnected) return
    if (copied && range && !range.collapsed) {
      makeLink(range, copied, '')
      setSaid(LINKED)
    } else openBox(null, range, copied ?? '')
  }

  function onPaste(event: ClipboardEvent): void {
    const plain = plainPaste.current
    plainPaste.current = false
    const words = event.clipboardData.getData('text/plain').trim()
    const address = plain ? null : webAddress(words)
    const range = place()
    if (!address || !range || anchorAt(range.startContainer)) return
    event.preventDefault()
    const selected = !range.collapsed
    makeLink(range, address, words)
    setSaid(selected ? LINKED : '')
  }

  /** True when the key was used. */
  function onKeyDown(event: KeyboardEvent): boolean {
    const key = event.key.toLowerCase()
    if (key === 'v') plainPaste.current = event.shiftKey
    if (said && !event.ctrlKey && !event.metaKey) setSaid('')
    if (!(event.ctrlKey || event.metaKey) || key !== 'k') return false
    event.preventDefault()
    void link()
    return true
  }

  function onContextMenu(event: MouseEvent): void {
    const anchor = disabled ? null : anchorAt(event.target as Node)
    if (!anchor) return
    event.preventDefault()
    openBox(anchor, null)
  }

  /** A click on a link opens it; not at the end of selecting words. */
  function onClick(event: MouseEvent): void {
    const anchor = anchorAt(event.target as Node)
    const page = editorRef.current?.ownerDocument
    if (!anchor || !page || page.getSelection()?.isCollapsed === false) return
    event.preventDefault()
    if (safeAddress(anchor.href)) page.defaultView?.open(anchor.href, '_blank', 'noopener,noreferrer')
  }

  /** The box closes, and the caret goes after the link, or back where it was. */
  function leaveBox(after?: Node | null): void {
    const editor = editorRef.current
    const range = draft?.range ?? null
    setDraft(null)
    if (!editor) return
    editor.focus()
    const selection = editor.ownerDocument.getSelection()
    const back = after && editor.contains(after) ? editor.ownerDocument.createRange() : range && editor.contains(range.commonAncestorContainer) ? range : null
    if (!back) return
    if (back !== range) {
      back.setStartAfter(after!)
      back.collapse(true)
    }
    selection?.removeAllRanges()
    selection?.addRange(back)
  }

  return {
    draft,
    /** What just happened, for one line under the note. */
    said,
    link,
    normalize,
    onClick,
    onContextMenu,
    onKeyDown,
    onPaste,
    change: (fields: Partial<Pick<NoteLinkDraft, 'text' | 'address'>>) => setDraft((current) => (current ? { ...current, ...fields } : current)),
    close: () => leaveBox(draft?.anchor),
    /** The note was emptied. */
    forget: () => {
      setDraft(null)
      setSaid('')
    },
    /** Saves the box; false when the address cannot be used. */
    save: (): boolean => {
      const address = draft ? typedAddress(draft.address) : null
      if (!draft || !address) return false
      const text = draft.text.trim()
      const { anchor, range } = draft
      if (anchor) {
        anchor.setAttribute('href', address)
        if (text && text !== anchor.textContent?.trim()) anchor.textContent = text
        leaveBox(anchor)
        normalize()
        onChanged()
        return true
      }
      setDraft(null)
      // Words changed in the box replace the selected ones.
      if (range && !range.collapsed && text && text !== range.toString().trim()) range.deleteContents()
      makeLink(range, address, text || draft.address.trim())
      return true
    },
    /** The words stay; the link goes. */
    remove: (): void => {
      const anchor = draft?.anchor
      if (!anchor) return
      const last = anchor.lastChild
      anchor.replaceWith(...anchor.childNodes)
      leaveBox(last)
      onChanged()
    },
  }
}

export type NoteLinks = ReturnType<typeof useNoteLinks>
