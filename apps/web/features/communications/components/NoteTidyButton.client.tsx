'use client'
// file: apps/web/features/communications/components/NoteTidyButton.client.tsx
/**
 * The wand in a note editor's formatting row: **Tidy with AI** (voice notes stage V3, web patch 685;
 * `docs/20_Voice_Notes_Plan.md`; the requester, Dec 8, 2026: "Work on the AI tidy design. Keep the toggle but add a tidy
 * button."). `RichNoteEditor` draws it after the microphone, so every note editor has it; the composer's greyed Auto AI
 * switch keeps its place for stage V4.
 *
 * - **Pressed:** dictation stops (`onBeforeTidy`; its last words are waited for), the note is read with its chips, links and Social Security-shaped
 *   numbers as tokens (`noteForCleanup`), and one call goes to the API (`tidyNote`; the same text again on this page
 *   calls nothing). A note under four words is not sent.
 * - **Seen first:** the tidied note shows in the slot under the note (`line`) with **Accept** and **Keep mine**, the
 *   names the model noticed that are not tags yet, and the model and tokens used. Accept replaces the note as one
 *   undoable edit (Ctrl+Z puts it back) and the editor hears of it as of typing (`onApplied`).
 * - **Closed** by Keep mine, by typing in the note, by Clear or a save (`control.dismiss`, which `RichNoteEditor` calls),
 *   and a call still waiting is let go.
 * - **Off:** greyed while the note is empty, or while Tidy is switched off (Firm Settings → Billing Rates).
 * - **Probable chips** (web patch 687; voice notes stage V3b): the names the model noticed are yellow in the preview and
 *   go into the note that way on Accept (`withProbableChips`); the line under the preview says they are saved as plain
 *   words until tagged. Each one is resolved in Entry Context or tagged by hand.
 * - **The rainbow border** (web patch 690; the requester, Dec 9, 2026: "Let's add just a rainbow border around the tidy
 *   up icon"): a 1px rainbow drawn over the button's own border, so the wand stands out a little from the formatting
 *   buttons. It is a ring only (a mask cuts out the middle), so the icon and the button's hover stay as they were.
 * - **A plain text box** (web patch 696; B004, the Feedback text): `editorRef` may be a `<textarea>`. Its text is sent
 *   with Social Security-shaped numbers and `keep`'s matches as tokens (`plainTextForCleanup`), the preview is plain
 *   text, and Accept replaces the text with `insertText`, so Ctrl+Z puts it back. No yellow names: there are no chips.
 */

import { cleanNoteHtml, NOTE_CLEANUP_MIN_WORDS, NOTE_CLEANUP_TEXT_MAX_CHARS, type NoteCleanupMention } from '@krhomebase/contracts'
import { useEffect, useImperativeHandle, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { withModelLine } from '@/features/gpt/modelInUse'
import { useModelInUse } from '@/features/gpt/useModelInUse.client'
import { NoteCleanupApiError, tidyNote, useNoteCleanupOn } from '@/features/note-cleanup/api.client'
import { escapeNoteText, noteForCleanup, plainTextForCleanup, tidiedNoteHtml, tidiedPlainText, type NoteNode } from '@/features/note-cleanup/noteCleanupText'
import { withProbableChips } from '../probableChips'
import { L } from '@/lib/KRUtilities'

/** What the editor around it may do. */
export interface NoteTidyControl {
  /** Closes the preview or the message, and lets go of a call still waiting. */
  dismiss: () => void
}

export interface NoteTidyButtonProps {
  /**
   * The note that is tidied: a note editor, or a plain text box (web patch 696; B004, the Feedback text), whose text is
   * sent with `keep`'s matches as tokens and put back as plain text.
   */
  editorRef: RefObject<HTMLElement | null>
  /** In a plain text box: text that must reach the model only as tokens (the Feedback form's markers, web addresses). */
  keep?: readonly RegExp[]
  /** The editor's own handle on the button. */
  control: RefObject<NoteTidyControl | null>
  disabled?: boolean
  /** The note has words, a chip or a link. */
  filled: boolean
  /** Where the preview and messages are shown (under the note). */
  line: HTMLElement | null
  tone: 'dark' | 'page'
  /** The look of the formatting row's buttons (dark or page). */
  buttonClassName: string
  /** The note's own look, so chips and links in the preview look as in the note. */
  noteClassName: string
  /** Before the note is read: dictation stops. True when it was on, so its last words may still be coming. */
  onBeforeTidy: () => boolean
  /** The tidied note went in: the editor reads the note again, as after typing. */
  onApplied: () => void
}

/** What the slot under the note shows. */
type TidyState =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'message'; text: string; problem: boolean }
  | { kind: 'preview'; html: string; mentions: NoteCleanupMention[]; hadFormatting: boolean; model: string; tokens: number; plain?: string }

/** Color, type, border, and general-esthetic utilities, on the dark Communication Colors and on a page. */
const STYLES = {
  icon: 'size-[13px]',
  // The rainbow ring over the button's border (web patch 690): the RainbowBusySpinner's colors, so AI work reads as one
  // family; fixed colors, as the spinner's are. The mask shows the 1px padding only, so the middle stays clear.
  rainbow: 'pointer-events-none rounded-[3px] [background:linear-gradient(135deg,#ff0000,#ff9900,#ffff00,#00cc00,#0066ff,#6600cc)] [mask:linear-gradient(#000_0_0)_content-box_exclude,linear-gradient(#000_0_0)]',
  dark: {
    box: 'rounded-[3px] border border-(--kr-theme-communication-accent-strong) bg-(--kr-theme-communication-composer-surface)',
    heading: 'text-[10.5px] font-bold uppercase tracking-[.04em] text-(color:--kr-theme-communication-text-muted)',
    small: 'text-[11px] text-(color:--kr-theme-communication-text-muted)',
    keep: 'cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-[12px] font-bold text-(color:--kr-theme-communication-text) hover:border-(--kr-theme-communication-accent-strong)',
  },
  page: {
    box: 'rounded-[3px] border border-(--kr-theme-accent) bg-(--kr-theme-card-surface)',
    heading: 'text-[10.5px] font-bold uppercase tracking-[.04em] text-(color:--kr-theme-text-muted)',
    small: 'text-[11px] text-(color:--kr-theme-text-muted)',
    keep: 'cursor-pointer rounded-[3px] border border-(--kr-theme-line) bg-transparent text-[12px] font-bold text-(color:--kr-theme-text) hover:border-(--kr-theme-accent)',
  },
  // Accept is the step that changes the note: the brightest button in the box.
  accept: 'cursor-pointer rounded-[3px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[12px] font-extrabold text-white',
  problem: 'font-bold text-(color:--kr-theme-warning)',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  // The button holds the rainbow ring, laid over its 1px border.
  wand: 'relative',
  rainbow: 'absolute inset-[-1px] p-px',
  line: 'm-0 mt-[3px] gap-[4px] flex items-center',
  box: 'mt-[3px] px-[6px] py-[4px] gap-[3px] grid',
  head: 'gap-[6px] flex flex-wrap items-center justify-between',
  actions: 'gap-[4px] flex items-center',
  button: 'min-h-[22px] px-[8px] py-[2px]',
  preview: 'min-h-0',
  text: 'm-0',
} as const

/** How long after dictation stops the note is read, so its last words are in. */
const DICTATION_SETTLE_MS = 700

/** The button's tip. */
export const TIDY_TIP_ON = 'Tidy with AI: your AI model cleans up this note (ums, repeats, spelling, punctuation). Tags and links stay as they are, and you see it before it changes.'
// Web patch 688: the tip adds the model in use and whether it is the firm default (`useModelInUse`).
const TIP_OFF = 'Tidy with AI is switched off (Firm Settings → Billing Rates).'

/** See the file comment. */
export default function NoteTidyButton({ buttonClassName, control, disabled = false, editorRef, filled, keep, line, noteClassName, onApplied, onBeforeTidy, tone }: NoteTidyButtonProps) {
  const on = useNoteCleanupOn()
  const model = useModelInUse()
  const [state, setState] = useState<TidyState>({ kind: 'idle' })
  const waiting = useRef<AbortController | null>(null)

  function dismiss(): void {
    waiting.current?.abort()
    waiting.current = null
    setState({ kind: 'idle' })
  }

  useImperativeHandle(control, () => ({ dismiss }))
  // A call still waiting is let go when the editor goes.
  useEffect(() => () => waiting.current?.abort(), [])

  async function tidy(): Promise<void> {
    const editor = editorRef.current
    if (!editor) return
    // Dictation's last words reach the note a moment after it stops; the note is read once they are in.
    if (onBeforeTidy()) await new Promise((settled) => setTimeout(settled, DICTATION_SETTLE_MS))
    // A plain text box (web patch 696) is read as text; a note editor as its elements.
    const field = editor.tagName === 'TEXTAREA' ? (editor as HTMLTextAreaElement) : null
    const read = field ? plainTextForCleanup(field.value, keep) : noteForCleanup(editor as unknown as NoteNode)
    if (read.words < NOTE_CLEANUP_MIN_WORDS) {
      setState({ kind: 'message', text: 'Write a few more words first.', problem: false })
      return
    }
    if (read.text.length > NOTE_CLEANUP_TEXT_MAX_CHARS) {
      setState({ kind: 'message', text: `The note is too long to tidy (${NOTE_CLEANUP_TEXT_MAX_CHARS.toLocaleString()} characters at most).`, problem: true })
      return
    }
    waiting.current?.abort()
    const controller = new AbortController()
    waiting.current = controller
    setState({ kind: 'busy' })
    try {
      const data = await tidyNote(read.text, controller.signal)
      if (controller.signal.aborted) return
      waiting.current = null
      if (data.note.trim() === read.text.trim()) {
        setState({ kind: 'message', text: 'The note is already tidy.', problem: false })
        return
      }
      if (field) {
        // Plain text: no chips, so no yellow names; the preview is the text as it will go in.
        const plain = tidiedPlainText(data.note, read.pieces)
        setState({ kind: 'preview', html: escapeNoteText(plain).replace(/\n/g, '<br>'), mentions: [], hadFormatting: false, model: data.model.name, tokens: data.totalTokens, plain })
        return
      }
      setState({ kind: 'preview', html: withProbableChips(cleanNoteHtml(tidiedNoteHtml(data.note, read.pieces)), data.mentions), mentions: data.mentions, hadFormatting: read.hadFormatting, model: data.model.name, tokens: data.totalTokens })
    } catch (caught) {
      if (controller.signal.aborted) return
      waiting.current = null
      L(`[NOTE_TIDY:139] not tidied code=${caught instanceof NoteCleanupApiError ? caught.code : 'unknown'}`)
      setState({ kind: 'message', text: caught instanceof Error ? caught.message : 'Tidy with AI did not complete.', problem: true })
    }
  }

  /** Replaces the note with the tidied one as one undoable edit (`plain`: a plain text box's new text). */
  function accept(html: string, plain?: string): void {
    const editor = editorRef.current
    if (!editor) return
    editor.focus()
    const page = editor.ownerDocument
    if (plain !== undefined && editor.tagName === 'TEXTAREA') {
      const field = editor as HTMLTextAreaElement
      field.select()
      // insertText keeps Ctrl+Z; a browser that refuses it gets the value and an input event, so React hears of it.
      if (!page.execCommand('insertText', false, plain)) {
        field.value = plain
        field.dispatchEvent(new Event('input', { bubbles: true }))
      }
      setState({ kind: 'message', text: 'Tidied. Ctrl+Z puts your text back.', problem: false })
      onApplied()
      return
    }
    page.getSelection()?.selectAllChildren(editor)
    if (!page.execCommand('insertHTML', false, html)) editor.innerHTML = html
    setState({ kind: 'message', text: 'Tidied. Ctrl+Z puts your note back.', problem: false })
    onApplied()
  }

  const look = STYLES[tone]
  const busy = state.kind === 'busy'

  return (
    <>
      <button
        aria-label="Tidy with AI"
        className={`${buttonClassName} ${LAYOUT_STYLES.wand}`}
        data-kr-element="rich-note-tidy"
        disabled={disabled || !filled || !on || busy}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => void tidy()}
        title={on ? withModelLine(TIDY_TIP_ON, model.line) : TIP_OFF}
        type="button"
      >
        {/* Rainbow ring over the button's border (web patch 690) */}
        <span aria-hidden="true" className={`${LAYOUT_STYLES.rainbow} ${STYLES.rainbow}`} data-kr-element="rich-note-tidy-rainbow" />
        <KRHomebaseIcon className={STYLES.icon} name="wand" />
      </button>
      {line && state.kind !== 'idle'
        ? createPortal(
            state.kind === 'busy' ? (
              <p aria-live="polite" className={`${LAYOUT_STYLES.line} ${look.small}`} data-kr-element="rich-note-tidy-line" role="status">
                <RainbowBusySpinner busy label="Tidying the note..." size={14} />
                Tidying the note...
              </p>
            ) : state.kind === 'message' ? (
              <p className={`${LAYOUT_STYLES.line} ${look.small} ${state.problem ? STYLES.problem : ''}`} data-kr-element="rich-note-tidy-line" role={state.problem ? 'alert' : 'status'}>
                {state.text}
              </p>
            ) : (
              <div className={`${LAYOUT_STYLES.box} ${look.box}`} data-kr-element="rich-note-tidy-preview" role="region" aria-label="Tidied note">
                {/* Head: what this is, and the two choices */}
                <div className={LAYOUT_STYLES.head}>
                  <span className={look.heading}>Tidied note</span>
                  <span className={LAYOUT_STYLES.actions}>
                    <button className={`${LAYOUT_STYLES.button} ${look.keep}`} data-kr-element="rich-note-tidy-keep" onClick={dismiss} type="button">
                      Keep mine
                    </button>
                    <button className={`${LAYOUT_STYLES.button} ${STYLES.accept}`} data-kr-element="rich-note-tidy-accept" onClick={() => accept(state.html, state.plain)} type="button">
                      Accept
                    </button>
                  </span>
                </div>
                {/* The tidied note, cleaned by cleanNoteHtml, chips and links as in the note */}
                <div className={`${LAYOUT_STYLES.preview} ${noteClassName}`} dangerouslySetInnerHTML={{ __html: state.html }} data-kr-element="rich-note-tidy-text" />
                {state.mentions.length ? (
                  <p className={`${LAYOUT_STYLES.text} ${look.small}`} data-kr-element="rich-note-tidy-mentions">
                    Yellow names are not tagged yet ({state.mentions.map((mention) => mention.text).join(', ')}): they are saved as plain words unless you tag them.
                  </p>
                ) : null}
                {state.hadFormatting ? <p className={`${LAYOUT_STYLES.text} ${look.small}`}>Bold, italic and underline are not kept.</p> : null}
                <p className={`${LAYOUT_STYLES.text} ${look.small}`}>
                  {state.model} · {state.tokens.toLocaleString()} tokens
                </p>
              </div>
            ),
            line,
          )
        : null}
    </>
  )
}
