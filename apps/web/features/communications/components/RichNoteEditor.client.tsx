'use client'
// file: apps/web/features/communications/components/RichNoteEditor.client.tsx
/**
 * The one note editor of KR Homebase (web patch 638, the requester, Dec 2, 2026: no separate component for the composer
 * input): the formatting row, the contentEditable note, the tag list, New contact, and links. `WorkStreamRTE` puts the
 * entry's own parts around it (types, client, date, Send); the task card and New task use it for the description. Moved
 * out of `WorkStreamRTE` with its behavior unchanged, links apart (`useNoteLinks`).
 *
 *  - Bold, Italic and Underline use `document.execCommand` (deprecated in browsers but still supported).
 *  - A tag chip pressed in the note is followed (`useFollowNoteTag`): its line in Entry Context where there is one, else
 *    the record panel.
 *  - It keeps no copy of the text: `onChange` hands over the words and the HTML after every change, and `handle` reaches
 *    the note itself.
 *  - `tone="page"` is for a card in the theme's own colors.
 *  - Web patch 681 (the requester, Dec 7, 2026; a composer fix goes to every composer): Backspace and Delete take a whole
 *    tag chip (`chipBesideCaret`), and **Clear** (the eraser, after Link) empties the note as one edit,
 *    so Ctrl+Z brings it back. Every note editor gets both: the Workstream composer, a client's entry editor, Edit note
 *    and a task's description.
 *  - Web patch 683 (voice notes stage V1, `docs/20_Voice_Notes_Plan.md`): the **microphone** after Clear
 *    (`DictationButton`) types dictated phrases in at the caret, on this computer only. Escape, Clear and the parent's
 *    `clear` stop it; the words not yet final show in the slot under the note.
 *  - Web patch 685 (voice notes stage V3; the requester, Dec 8, 2026: "Keep the toggle but add a tidy button"): the
 *    **wand** after the microphone (`NoteTidyButton`) has the AI model tidy the note, chips and links kept as tokens, and
 *    shows the result in a slot under the note with Accept and Keep mine. Typing, Clear and the parent's `clear` close it.
 *  - Web patch 687 (voice notes stage V3b; the requester, Dec 8, 2026): **probable chips**, the yellow names Tidy with AI
 *    noticed (`probableChips.ts`). The note is reported, and `handle.html()` answers, without them (`withoutProbableChips`:
 *    saved and kept in the draft as plain words); `onChange` lists them (`NoteValue.probable`) for Entry Context. Typing
 *    inside one turns it into plain words before the tag list looks at the note, so a tag typed in it rematches the
 *    words (`probableChipToUnwrap`). Right after Accept, **Approve auto chips** (`ProbableChipApproval`) offers the yellow
 *    names with one sure match (`autoChipOffers`, in the browser only); Approve selected turns each ticked one into its
 *    chip, as a pick from the tag list does (a client chip then sets the entry's client, as `@@` does). The note's yellow
 *    names are published for Entry Context's **Probable names** (`publishProbableNames`), with Use, New contact and Not a
 *    name done here; a yellow name pressed in the note opens its row there, or under the note when no Entry Context is
 *    in view (`ProbableNamesSection` with `placement="note"`).
 */

import { cleanNoteHtml } from '@krhomebase/contracts'
import { useEffect, useImperativeHandle, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from 'react'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import type { KRContactRecord } from '@/features/contacts/types'
import { useContactCapabilities } from '@/features/contacts/useContactCapabilities.client'
import { noteIsRich } from '../noteLinks'
import { PROBABLE_CHIP_PAGE_STYLES, PROBABLE_CHIP_STYLES, plainWordsEdit, probableChipToUnwrap, readProbableChips, withoutProbableChips, type ProbableName } from '../probableChips'
import { useNoteLinks } from '../useNoteLinks.client'
import { autoChipOffers, type AutoChipOffer } from '../probableMatches'
import { forgetProbableNames, probableNamesInView, publishProbableNames, type ProbableNamesSource } from '../probableNames.client'
import { loadTagLeads, loadTagUsers, useWorkstreamTagging } from '../useWorkstreamTagging.client'
import { chipBesideCaret, chipPlace, removeChip, replaceWithChip, replaceWithChips, type NewContactRequest } from '../workstreamChipInsert.client'
import { useFollowNoteTag } from '../workstreamFollow.client'
import { useWorkstreamInsertTarget } from '../workstreamInsert.client'
import { WORKSTREAM_TAG_CHIP_PAGE_STYLES, WORKSTREAM_TAG_CHIP_STYLES, type WorkstreamTagCandidate } from '../workstreamTags'
import DictationButton, { type DictationControl } from './DictationButton.client'
import NoteLinkBox from './NoteLinkBox.client'
import NoteTidyButton, { type NoteTidyControl } from './NoteTidyButton.client'
import ProbableChipApproval from './ProbableChipApproval.client'
import ProbableNamesSection from './ProbableNamesSection.client'
import type { WorkStreamRTEMatterOption } from './WorkStreamEntrySelector.client'
import WorkstreamNewContact, { type NewContactResult } from './WorkstreamNewContact.client'
import WorkstreamTagList from './WorkstreamTagList.client'

/** The note as it is now. */
export interface NoteValue {
  body: string
  html: string
  /** Differs from where the editor started. */
  changed: boolean
  /** Has something plain text cannot hold (bold, a link, a tag). */
  rich: boolean
  /** The probable chips still in the note (web patch 687); `html` holds them as plain words. */
  probable: ProbableName[]
}

/** Reaches the note from around it. */
export interface RichNoteEditorHandle {
  html: () => string
  /** Empties the note without reporting it, and closes everything open under it. */
  clear: () => void
  /** Replaces the note with plain words. */
  setText: (text: string) => void
  /** Closes New contact before a save. False, with the reason shown, while its form holds work. */
  readyToSave: () => boolean
}

export interface RichNoteEditorProps {
  ariaLabel: string
  /** Takes the keyboard when it is drawn. */
  autoFocus?: boolean
  /** Lines under the note (suggestions). */
  children?: ReactNode
  /** Pass a stable list (the data store's), never a fresh `[]`. */
  contacts?: readonly KRContactRecord[]
  dataKrElement: string
  disabled?: boolean
  /** New contact asks before leaving on its own; false where the form around the note asks. */
  guardNewContact?: boolean
  handle?: RefObject<RichNoteEditorHandle | null>
  initialBody?: string
  initialHtml?: string
  /** A low box (a form with other fields). */
  low?: boolean
  matters?: readonly WorkStreamRTEMatterOption[]
  newContactSlot?: HTMLElement | null
  placeholder?: string
  /** The client the note is about, so its matters list first. */
  tagClientId?: string | null
  tone?: 'dark' | 'page'
  /** After the formatting buttons. */
  toolbarEnd?: ReactNode
  /** `typed` is false when a chip, a link or an insert changed it. */
  onChange?: (value: NoteValue, typed: boolean) => void
  /** Keys the form around the note takes first; true when it used one. */
  onKey?: (event: ReactKeyboardEvent<HTMLDivElement>) => boolean
  onNewContactDirtyChange?: (dirty: boolean) => void
  /** Ctrl+Enter. */
  onSubmit?: () => void
  /** A chip went in. */
  onTagged?: (candidate: WorkstreamTagCandidate) => void
}

/** Color, type, border, and general-esthetic utilities, on the dark Communication Colors and on a page. */
const STYLES = {
  dark: {
    // Web patch 595: the formatting buttons are symbols in 22px squares; the letters carry their own look.
    symbol: 'w-[22px] h-[22px] p-0 inline-flex items-center justify-center cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-[12px] leading-none text-(color:--kr-theme-communication-text-muted) hover:border-(--kr-theme-communication-accent-strong) hover:text-(color:--kr-theme-communication-text) disabled:cursor-not-allowed disabled:opacity-40',
    input: `${WORKSTREAM_TAG_CHIP_STYLES} ${PROBABLE_CHIP_STYLES} px-[6px] py-[4px] box-border w-full rounded-[4px] border bg-(--kr-theme-communication-composer-surface) text-[12px] leading-[1.3] text-(color:--kr-theme-communication-text) outline-none whitespace-pre-wrap [overflow-wrap:anywhere] [&_a]:cursor-pointer [&_a]:text-(color:--kr-theme-communication-accent) [&_a]:underline empty:before:content-[attr(data-placeholder)] empty:before:text-(color:--kr-theme-communication-text-subtle)`,
    idle: 'border-(--kr-theme-communication-line)',
    active: 'border-(--kr-theme-communication-accent-strong) ring-2 ring-[color-mix(in_srgb,var(--kr-theme-communication-accent-strong)_28%,transparent)]',
    said: 'text-[11px] text-(color:--kr-theme-communication-text-muted)',
    // The tidied note's preview (web patch 685): the note's text, chips and links, without the box.
    tidied: `${WORKSTREAM_TAG_CHIP_STYLES} ${PROBABLE_CHIP_STYLES} text-[12px] leading-[1.3] text-(color:--kr-theme-communication-text) whitespace-pre-wrap [overflow-wrap:anywhere] [&_a]:text-(color:--kr-theme-communication-accent) [&_a]:underline`,
  },
  page: {
    symbol: 'w-[22px] h-[22px] p-0 inline-flex items-center justify-center cursor-pointer rounded-[3px] border border-(--kr-theme-line) bg-transparent text-[12px] leading-none text-(color:--kr-theme-text) hover:border-(--kr-theme-accent) hover:text-(color:--kr-theme-accent) disabled:cursor-not-allowed disabled:opacity-40',
    input: `${WORKSTREAM_TAG_CHIP_PAGE_STYLES} ${PROBABLE_CHIP_PAGE_STYLES} px-[6px] py-[3px] box-border w-full rounded-[3px] border bg-(--kr-theme-card-surface) text-[12px] leading-[1.3] text-(color:--kr-theme-text) outline-none whitespace-pre-wrap [overflow-wrap:anywhere] [&_a]:cursor-pointer [&_a]:text-(color:--kr-theme-accent) [&_a]:underline empty:before:content-[attr(data-placeholder)] empty:before:text-(color:--kr-theme-text-muted)`,
    idle: 'border-(--kr-theme-line)',
    active: 'border-(--kr-theme-accent)',
    said: 'text-[11px] text-(color:--kr-theme-text-muted)',
    tidied: `${WORKSTREAM_TAG_CHIP_PAGE_STYLES} ${PROBABLE_CHIP_PAGE_STYLES} text-[12px] leading-[1.3] text-(color:--kr-theme-text) whitespace-pre-wrap [overflow-wrap:anywhere] [&_a]:text-(color:--kr-theme-accent) [&_a]:underline`,
  },
  symbolBold: 'font-extrabold',
  symbolItalic: 'font-serif italic font-bold',
  symbolUnderline: 'font-bold underline',
  symbolIcon: 'size-[13px]',
  notice: 'text-[11px] font-bold text-(color:--kr-theme-warning)',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

const LAYOUT_STYLES = {
  root: 'min-w-0',
  toolbar: 'mb-[3px] gap-[3px] flex flex-wrap items-center',
  input: 'min-h-[72px]',
  inputLow: 'min-h-[44px]',
  line: 'm-0 mt-[3px]',
} as const

/** Words, a chip, a link or a picture: something Clear would take away. */
function noteHasContent(element: HTMLElement): boolean {
  return Boolean((element.textContent ?? '').trim() || element.querySelector('a, img, [data-ws-tag]'))
}

/** What one editor belongs to: pressing anywhere in it keeps the blue box. */
const EDITOR_AREA = '[data-kr-id^="workstream-entry-inline"], [data-kr-id="workstream-summary-edit-dialog"], [data-kr-id="communication-composer-card"]'

// Fixed empty lists for the defaults: a fresh `[]` on every draw would make new tag lists on every draw.
const NO_CONTACTS: readonly KRContactRecord[] = []
const NO_MATTERS: readonly WorkStreamRTEMatterOption[] = []

/** See the file comment. */
export default function RichNoteEditor({
  ariaLabel,
  autoFocus = false,
  children,
  contacts = NO_CONTACTS,
  dataKrElement,
  disabled = false,
  guardNewContact = true,
  handle,
  initialBody = '',
  initialHtml,
  low = false,
  matters = NO_MATTERS,
  newContactSlot = null,
  onChange,
  onKey,
  onNewContactDirtyChange,
  onSubmit,
  onTagged,
  placeholder,
  tagClientId = null,
  tone = 'dark',
  toolbarEnd,
}: RichNoteEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null)
  // Where the note started, as the browser drew it.
  const startRef = useRef({ html: '', body: '' })
  const follow = useFollowNoteTag()
  // New contact (web patch 635): what it was asked for, whether its form holds work, and why the save is waiting.
  const { canCreate } = useContactCapabilities()
  const [newContact, setNewContact] = useState<(NewContactRequest & { key: number }) | null>(null)
  const [newContactDirty, setNewContactDirty] = useState(false)
  const [newContactNotice, setNewContactNotice] = useState('')
  // The blue box (web patch 631, the requester): on when the note takes the keyboard, off when the person goes somewhere
  // else in KR Homebase. Another program's window taking over is not going somewhere else.
  const [active, setActive] = useState(false)
  // Whether there is anything to clear (web patch 681).
  const [filled, setFilled] = useState(false)
  // Dictation (web patch 683): the microphone's handle, and the slot under the note for the words not yet final.
  const dictation = useRef<DictationControl | null>(null)
  const [dictationLine, setDictationLine] = useState<HTMLDivElement | null>(null)
  // Tidy with AI (web patch 685): the wand's handle, and the slot under the note for its preview.
  const tidy = useRef<NoteTidyControl | null>(null)
  const [tidyLine, setTidyLine] = useState<HTMLDivElement | null>(null)
  // Approve auto chips (web patch 687): the yellow names with one sure match, offered right after Accept.
  const [autoOffers, setAutoOffers] = useState<AutoChipOffer[] | null>(null)
  // Probable names (web patch 687): what was last published for Entry Context, the press count, and the yellow name shown
  // under the note when no Entry Context is in view.
  const publishedKey = useRef('')
  const askedCount = useRef(0)
  const [noteProbable, setNoteProbable] = useState<ProbableNamesSource | null>(null)
  useEffect(() => {
    const editor = editorRef.current
    const doc = editor?.ownerDocument
    if (!active || !editor || !doc) return undefined
    const area = editor.closest(EDITOR_AREA) ?? editor.closest('[data-kr-element="workstream-rte"]') ?? editor.closest('[data-kr-element="rich-note-editor"]') ?? editor
    const onElsewhere = (event: Event): void => {
      const target = event.target as Element | null
      // Its own dialogs, lists and calendar, and Entry Context (Insert), belong to it.
      if (!target?.closest || area.contains(target) || target.closest('[role="dialog"], [role="alertdialog"], [role="listbox"], [data-kr-id="communication-attribution-panel"]')) return
      setActive(false)
    }
    doc.addEventListener('pointerdown', onElsewhere, { capture: true })
    doc.addEventListener('focusin', onElsewhere)
    return () => {
      doc.removeEventListener('pointerdown', onElsewhere, { capture: true })
      doc.removeEventListener('focusin', onElsewhere)
    }
  }, [active])

  // Edit note: the cursor goes to the end of the text (after the click that asked for it is over).
  useEffect(() => {
    if (!autoFocus) return undefined
    const timer = window.setTimeout(() => {
      const editor = editorRef.current
      if (!editor) return
      editor.focus()
      const selection = editor.ownerDocument.getSelection()
      selection?.selectAllChildren(editor)
      selection?.collapseToEnd()
      setActive(true)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [autoFocus])

  // Probable names (web patch 687): a note that goes takes its yellow names out of Entry Context.
  useEffect(() => {
    const editor = editorRef.current
    return () => {
      if (editor) forgetProbableNames(editor)
    }
  }, [])

  // FB-0027: tags.
  const tagging = useWorkstreamTagging({
    editorRef,
    contacts,
    matters,
    clientId: tagClientId,
    canCreate,
    // A form that holds work stays open, and its contact goes to the newest place.
    onNewContact: (request) => {
      setNewContact((current) => ({ ...request, key: current && newContactDirty ? current.key : (current?.key ?? 0) + 1 }))
      // Symbols after a name were taken out of the note.
      report()
    },
    onTagged: tagged,
  })

  /** A chip went in: the form around the note hears of it, and the note is read again. */
  function tagged(candidate: WorkstreamTagCandidate): void {
    onTagged?.(candidate)
    report()
  }

  /** Reads the note and hands it over. */
  function report(typed = false): void {
    const element = editorRef.current
    if (!element) return
    const body = element.innerText || element.textContent || ''
    // Probable chips are never saved (web patch 687): the note is handed over with their plain words.
    const html = withoutProbableChips(element.innerHTML)
    const rich = noteIsRich(html)
    const start = startRef.current
    // Plain words are compared as words: the browser wraps typed lines in its own way.
    const changed = rich || noteIsRich(start.html) ? html !== start.html : body.trim() !== start.body.trim()
    setFilled(noteHasContent(element))
    onChange?.({ body, html, changed, rich, probable: readProbableChips(element.innerHTML) }, typed)
    publishNames(element)
  }

  /** The yellow name's element in the note, by its id. */
  function probableElement(id: string): HTMLElement | null {
    const editor = editorRef.current
    if (!editor) return null
    return (Array.from(editor.querySelectorAll('[data-ws-probable-id]')).find((element) => element.getAttribute('data-ws-probable-id') === id) as HTMLElement | undefined) ?? null
  }

  /** A range over a yellow name, with the note focused so the change is one undoable edit. */
  function probableRange(id: string): Range | null {
    const editor = editorRef.current
    const element = probableElement(id)
    if (!editor || !element) return null
    editor.focus()
    const range = editor.ownerDocument.createRange()
    range.selectNode(element)
    return range
  }

  /** Use: the yellow name becomes the record's chip. */
  function chooseProbable(id: string, candidate: WorkstreamTagCandidate): void {
    const editor = editorRef.current
    const range = probableRange(id)
    setNoteProbable(null)
    if (!editor || !range) return
    replaceWithChip(editor, range, candidate)
    tagged(candidate)
  }

  /** Not a name: the yellow name becomes its plain words, as one undoable edit where the browser allows it. */
  function plainProbable(id: string): void {
    const editor = editorRef.current
    const element = probableElement(id)
    setNoteProbable(null)
    if (!editor || !element) return
    editor.focus()
    const edit = plainWordsEdit(element)
    const selection = editor.ownerDocument.getSelection()
    if (edit && selection) {
      selection.removeAllRanges()
      selection.addRange(edit.range)
      editor.ownerDocument.execCommand('insertText', false, edit.text)
    }
    // No plain words beside it, or the browser kept a yellow wrapper: its words move out of it.
    const left = probableElement(id)
    if (left) left.replaceWith(...Array.from(left.childNodes))
    report()
  }

  /** New contact: the `++` box opens with the yellow name filled in; its chip takes the name's place. */
  function newContactForProbable(id: string): void {
    const element = probableElement(id)
    const range = probableRange(id)
    setNoteProbable(null)
    if (!element || !range) return
    const words = element.textContent ?? ''
    setNewContact((current) => ({ query: words, typed: words, range, key: current && newContactDirty ? current.key : (current?.key ?? 0) + 1 }))
  }

  /** The source Entry Context reads; its actions reach this editor's latest functions. */
  const probableActions = useRef({ choose: chooseProbable, plain: plainProbable, newContact: newContactForProbable })
  probableActions.current = { choose: chooseProbable, plain: plainProbable, newContact: newContactForProbable }

  function probableSource(element: HTMLElement, asked: ProbableNamesSource['asked']): ProbableNamesSource {
    return {
      editor: element,
      names: readProbableChips(element.innerHTML),
      asked,
      contacts,
      matters,
      clientId: tagClientId,
      canCreate,
      choose: (id, candidate) => probableActions.current.choose(id, candidate),
      plain: (id) => probableActions.current.plain(id),
      newContact: (id) => probableActions.current.newContact(id),
    }
  }

  /** Tells Entry Context about the note's yellow names when they changed (web patch 687). */
  function publishNames(element: HTMLElement): void {
    const names = readProbableChips(element.innerHTML)
    const key = names.map((name) => `${name.id}:${name.text}`).join('|')
    if (key === publishedKey.current) return
    publishedKey.current = key
    publishProbableNames(probableSource(element, null))
  }

  /** A yellow name pressed in the note: its row opens in Entry Context, or under the note when none is in view. */
  function askProbable(target: EventTarget | null): boolean {
    const editor = editorRef.current
    const chip = target instanceof Element ? target.closest('[data-ws-probable-id]') : null
    if (!editor || !chip || !editor.contains(chip)) return false
    const id = chip.getAttribute('data-ws-probable-id') ?? ''
    askedCount.current += 1
    const source = probableSource(editor, { id, count: askedCount.current })
    if (probableNamesInView(editor)) {
      publishProbableNames(source)
      setNoteProbable(null)
    } else setNoteProbable(source)
    return true
  }

  const links = useNoteLinks({ editorRef, disabled, onChanged: () => report() })
  // Entry Context's Insert (web patch 601): what went in is read back as if typed.
  useWorkstreamInsertTarget(editorRef, () => report(), disabled)

  useEffect(() => {
    const editor = editorRef.current
    if (!editor) return
    if (initialHtml?.trim()) editor.innerHTML = cleanNoteHtml(initialHtml)
    // Plain words go in as words, so a "<" in them cannot become markup.
    else editor.textContent = initialBody
    links.normalize()
    startRef.current = { html: editor.innerHTML, body: editor.innerText || editor.textContent || '' }
    setFilled(noteHasContent(editor))
    // The link normalizer only touches the editor DOM and is intentionally not a reactive dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialBody, initialHtml])

  useImperativeHandle(handle, () => ({
    html: () => withoutProbableChips(editorRef.current?.innerHTML ?? ''),
    clear: () => {
      dictation.current?.stop()
      tidy.current?.dismiss()
      tagging.close()
      links.forget()
      setAutoOffers(null)
      setNoteProbable(null)
      if (editorRef.current) {
        editorRef.current.innerHTML = ''
        publishNames(editorRef.current)
      }
      setFilled(false)
    },
    setText: (text) => {
      if (!editorRef.current) return
      editorRef.current.textContent = text
      report()
    },
    readyToSave: () => {
      if (newContactDirty) {
        setNewContactNotice('Finish or cancel the new contact first.')
        return false
      }
      setNewContact(null)
      return true
    },
  }))

  /** The page the editor is on: the main window's, or a pop-out's (web patch 627). */
  function page(): Document {
    return editorRef.current?.ownerDocument ?? document
  }

  /** New contact was closed without one: a tag with no name after it goes, and the cursor is back in the note. */
  function closeNewContact(): void {
    const editor = editorRef.current
    const range = newContact?.range
    const bare = newContact && !newContact.query ? newContact.typed : null
    setNewContact(null)
    if (!editor || !range || !editor.contains(range.commonAncestorContainer)) return
    if (range.toString() === bare) range.deleteContents()
    editor.focus()
    range.collapse(false)
    const selection = editor.ownerDocument.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    report()
  }

  function changeNewContactDirty(dirty: boolean): void {
    setNewContactDirty(dirty)
    onNewContactDirtyChange?.(dirty)
    if (!dirty) setNewContactNotice('')
  }

  /**
   * The New contact box is done: its chips take the place of the typed `++name`, in order (web patch 657: one paste may
   * name several people, and every one created or chosen gets its chip).
   */
  function finishNewContact(results: readonly NewContactResult[]): void {
    const editor = editorRef.current
    const request = newContact
    setNewContact(null)
    if (results.some((result) => result.created)) tagging.forgetLeads()
    if (!editor || !request || !results.length) return
    editor.focus()
    replaceWithChips(editor, chipPlace(editor, request), results.map((result) => result.candidate))
    for (const result of results) tagged(result.candidate)
  }

  function applyCommand(command: 'bold' | 'italic' | 'underline'): void {
    editorRef.current?.focus()
    page().execCommand(command)
  }

  /**
   * Clear (web patch 681): selects the whole note and deletes it as one edit, so Ctrl+Z brings it back; the form around
   * the note hears of it as of typing (the Workstream composer then lets go of what the note chose).
   */
  function clearNote(): void {
    const editor = editorRef.current
    if (!editor) return
    dictation.current?.stop()
    tidy.current?.dismiss()
    tagging.close()
    editor.focus()
    editor.ownerDocument.getSelection()?.selectAllChildren(editor)
    if (!editor.ownerDocument.execCommand('delete')) editor.innerHTML = ''
    handleInput(editor)
  }

  function handleInput(element: HTMLDivElement, typed = true): void {
    // A tidied note shown under it no longer matches once the person changes the note (web patch 685).
    if (typed) tidy.current?.dismiss()
    // FB-0017: a cleared editor keeps a stray line break, so `:empty` (the prompt) never matched again; empty it.
    if (!(element.textContent ?? '').trim() && !element.querySelector('a, img')) element.innerHTML = ''
    if (typed) {
      unwrapTypedProbableChip(element)
      setAutoOffers(null)
    }
    report(true)
    tagging.detect()
  }

  /**
   * Typing inside a probable chip makes it plain words (web patch 687, answer D): its words move out of it unchanged, so
   * the caret stays where it was, and a tag typed in it then reads those words.
   */
  function unwrapTypedProbableChip(element: HTMLDivElement): void {
    const caret = element.ownerDocument.getSelection()?.anchorNode ?? null
    const chip = probableChipToUnwrap<Node & { getAttribute?: (name: string) => string | null; hasAttribute?: (name: string) => boolean }>(caret, element)
    if (chip instanceof element.ownerDocument.defaultView!.HTMLElement) chip.replaceWith(...Array.from(chip.childNodes))
  }

  /**
   * After Accept (web patch 687): the yellow names with exactly one sure match are offered in Approve auto chips. The
   * leads and staff are the tag list's, read once per page; nothing goes to the API but those two reads.
   */
  async function offerAutoChips(): Promise<void> {
    const editor = editorRef.current
    const names = editor ? readProbableChips(editor.innerHTML) : []
    if (!names.length) return
    const [leads, users] = await Promise.all([loadTagLeads(), loadTagUsers()])
    const offers = autoChipOffers(names, { contacts, leads, users, matters, clientId: tagClientId })
    setAutoOffers(offers.length ? offers : null)
  }

  /** Approve selected: each ticked yellow name still in the note, its words unchanged, becomes its chip. */
  function approveAutoChips(ids: readonly string[]): void {
    const editor = editorRef.current
    const offers = autoOffers
    setAutoOffers(null)
    if (!editor || !offers) return
    editor.focus()
    for (const offer of offers) {
      if (!ids.includes(offer.name.id)) continue
      const chip = Array.from(editor.querySelectorAll('[data-ws-probable-id]')).find((element) => element.getAttribute('data-ws-probable-id') === offer.name.id)
      if (!chip || chip.textContent !== offer.name.text) continue
      const range = editor.ownerDocument.createRange()
      range.selectNode(chip)
      replaceWithChip(editor, range, offer.match.candidate)
      tagged(offer.match.candidate)
    }
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>): void {
    // An open tag list takes the arrow keys, Tab, Enter and Escape first (FB-0027).
    if (tagging.handleKeyDown(event) || links.onKeyDown(event) || onKey?.(event)) return
    if (removeChipAtCaret(event)) return
    // Escape stops dictation first (web patch 683); a form around the note sees a handled Escape.
    if (event.key === 'Escape' && dictation.current?.active()) {
      event.preventDefault()
      dictation.current.stop()
      return
    }
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && onSubmit) {
      event.preventDefault()
      onSubmit()
    }
  }

  /**
   * Backspace and Delete take a whole chip (web patch 681; the requester, Dec 7, 2026: "hitting backspace on a chip did
   * not delete the chip"). The browser left a chip that cannot be typed into (`contenteditable="false"`) in place.
   */
  function removeChipAtCaret(event: ReactKeyboardEvent<HTMLDivElement>): boolean {
    if ((event.key !== 'Backspace' && event.key !== 'Delete') || event.ctrlKey || event.metaKey || event.altKey) return false
    const editor = editorRef.current
    const selection = editor?.ownerDocument.getSelection()
    if (!editor || !selection?.rangeCount || !selection.isCollapsed || !selection.anchorNode || !editor.contains(selection.anchorNode)) return false
    const chip = chipBesideCaret(editor, selection.anchorNode, selection.anchorOffset, event.key === 'Backspace' ? 'before' : 'after')
    if (!chip) return false
    event.preventDefault()
    removeChip(chip)
    handleInput(editor)
    return true
  }

  const look = STYLES[tone]
  const symbol = (name: string, key: string, command: 'bold' | 'italic' | 'underline', letterStyle: string) => (
    <button aria-label={`${name} (Ctrl+${key})`} className={look.symbol} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={() => applyCommand(command)} title={`${name} (Ctrl+${key})`} type="button">
      <span className={letterStyle}>{key}</span>
    </button>
  )

  return (
    <div className={LAYOUT_STYLES.root} data-kr-element="rich-note-editor">
      {/* Formatting toolbar: symbols (web patch 595); the name and the key are the tip */}
      <div className={LAYOUT_STYLES.toolbar} aria-label="Rich text formatting toolbar" role="toolbar">
        {symbol('Bold', 'B', 'bold', STYLES.symbolBold)}
        {symbol('Italic', 'I', 'italic', STYLES.symbolItalic)}
        {symbol('Underline', 'U', 'underline', STYLES.symbolUnderline)}
        <button aria-label="Link (Ctrl+K)" className={look.symbol} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={() => void links.link()} title="Link (Ctrl+K): copy a web address, select words, press Ctrl+K. Right-click a link to change it." type="button">
          <KRHomebaseIcon className={STYLES.symbolIcon} name="link" />
        </button>
        {/* Clear (web patch 681): after Link, its place kept (the date stays at the right end); greyed while the note is empty */}
        <button aria-label="Clear the note" className={look.symbol} data-kr-element="rich-note-clear" disabled={disabled || !filled} onMouseDown={(event) => event.preventDefault()} onClick={clearNote} title="Clear the note (Ctrl+Z brings it back)" type="button">
          <KRHomebaseIcon className={STYLES.symbolIcon} name="eraser" />
        </button>
        {/* Dictate (web patch 683): after Clear; on this computer only, greyed where the browser cannot promise that */}
        <DictationButton buttonClassName={look.symbol} control={dictation} disabled={disabled} editorRef={editorRef} line={dictationLine} lineClassName={look.said} onInserted={() => { if (editorRef.current) handleInput(editorRef.current) }} />
        {/* Tidy with AI (web patch 685): after the microphone; greyed while the note is empty or Tidy is switched off */}
        <NoteTidyButton buttonClassName={look.symbol} control={tidy} disabled={disabled} editorRef={editorRef} filled={filled} line={tidyLine} noteClassName={look.tidied} onApplied={() => {
            if (!editorRef.current) return
            handleInput(editorRef.current, false)
            void offerAutoChips()
          }} onBeforeTidy={() => { const was = dictation.current?.active() ?? false; dictation.current?.stop(); return was }} tone={tone} />
        {toolbarEnd}
      </div>
      {/* Note: the contentEditable surface */}
      <div
        aria-label={ariaLabel}
        aria-multiline="true"
        className={`${low ? LAYOUT_STYLES.inputLow : LAYOUT_STYLES.input} ${look.input} ${active ? look.active : look.idle}`}
        contentEditable={!disabled}
        data-kr-element={dataKrElement}
        data-placeholder={placeholder}
        onBlur={tagging.close}
        onClick={(event) => {
          if (!follow(event) && !askProbable(event.target)) links.onClick(event)
          // A click elsewhere in the note closes an open tag list (web patch 687).
          tagging.followCaret()
        }}
        onContextMenu={links.onContextMenu}
        onFocus={() => setActive(true)}
        onInput={(event) => handleInput(event.currentTarget)}
        onKeyDown={handleKeyDown}
        onKeyUp={(event) => {
          // The caret moved with a key (web patch 687): an open tag list closes when the caret left its tag.
          if (/^(?:ArrowLeft|ArrowRight|Home|End|PageUp|PageDown)$/.test(event.key)) tagging.followCaret()
        }}
        onPaste={links.onPaste}
        ref={editorRef}
        role="textbox"
        suppressContentEditableWarning
      />
      {/* Dictation line (web patch 683): the words not yet final, or why dictation stopped; drawn by DictationButton */}
      <div ref={setDictationLine} />
      {/* Tidy line (web patch 685): the tidied note with Accept and Keep mine, or why it was not tidied; drawn by NoteTidyButton */}
      <div ref={setTidyLine} />
      {/* A yellow name pressed with no Entry Context in view (web patch 687): its row, under the note */}
      {noteProbable?.asked ? <ProbableNamesSection key={`${noteProbable.asked.id}-${noteProbable.asked.count}`} onClose={() => setNoteProbable(null)} onlyId={noteProbable.asked.id} placement="note" source={noteProbable} tone={tone} /> : null}
      {/* Approve auto chips (web patch 687): the yellow names with one sure match, right after Accept */}
      {autoOffers ? <ProbableChipApproval key={autoOffers.map((offer) => offer.name.id).join(' ')} offers={autoOffers} onApprove={approveAutoChips} onDismiss={() => setAutoOffers(null)} tone={tone} /> : null}
      {/* Tag list (FB-0027): the records for the tag being typed */}
      {tagging.trigger && tagging.trigger.kind !== 'newContact' ? <WorkstreamTagList candidates={tagging.candidates} highlighted={tagging.highlighted} kind={tagging.trigger.kind} onHighlight={tagging.setHighlighted} onNewContact={tagging.offersNew ? tagging.startNewContact : undefined} onPick={tagging.accept} prefix={tagging.trigger.prefix} query={tagging.query} /> : null}
      {/* Why the save is waiting (web patch 635) */}
      {newContactNotice ? <p className={`${LAYOUT_STYLES.line} ${STYLES.notice}`} role="alert">{newContactNotice}</p> : null}
      {/* New contact: in Entry Context, or a pop-out */}
      {newContact && editorRef.current ? <WorkstreamNewContact guardLeave={guardNewContact} key={newContact.key} leads={tagging.leads} page={page()} request={newContact} slot={newContactSlot} onClose={closeNewContact} onDirtyChange={changeNewContactDirty} onDone={finishNewContact} /> : null}
      {children}
      {/* Link box: Ctrl+K without a copied address, or a right-click on a link */}
      <NoteLinkBox links={links} tone={tone} />
      {links.said ? <p className={`${LAYOUT_STYLES.line} ${look.said}`} role="status">{links.said}</p> : null}
    </div>
  )
}
