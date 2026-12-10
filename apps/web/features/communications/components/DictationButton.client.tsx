'use client'
// file: apps/web/features/communications/components/DictationButton.client.tsx
/**
 * The microphone in a note editor's formatting row (voice notes stage V1, web patch 683; `docs/20_Voice_Notes_Plan.md`;
 * the requester, Dec 7, 2026: "Start stage V1"). `RichNoteEditor` draws it, so every note editor has it: the Workstream
 * composer, a client's composer, Edit note and a task's description.
 *
 * - **On this computer only.** The session (`dictationSession.client.ts`, loaded on the first press so nobody downloads
 *   it before) refuses any browser that cannot keep speech on the computer; the button is then greyed with the reason.
 * - **Pressed:** the note takes the keyboard and listening starts (a download of the English language may come first,
 *   once). Each finished phrase is cleaned (`dictationText.ts`: ums and ahs, spoken punctuation, capitals) and typed in at
 *   the caret as one undoable edit (`insertDictated`), and the editor hears of it as of typing (`onInserted`).
 * - **The words not yet final** are shown in the line under the note (`line`, a slot `RichNoteEditor` keeps), never in
 *   the note, so the note and the form around it are not redrawn while the person talks.
 * - **Stopped by** pressing it again, Escape, Clear, a save that empties the note, leaving the note, or leaving the page
 *   (`control`, which `RichNoteEditor` calls). The last words heard still go in.
 * - **The voice bar** (web patch 684; the requester, Dec 7, 2026): while listening, a red bar behind the icon rests low,
 *   and moves up and down while a voice was heard in the last moment (`onVoice`: speech began or words came in). It
 *   follows the recognizer's own events, so no second microphone stream is opened to measure the sound.
 * - **Experimental** (web patch 684): every tip starts with it, since on-device speech is new in the browsers.
 * - **Yellow** (web patch 690; the requester, Dec 9, 2026: "Let's do yellow because that's the color of the unprocessed
 *   chips"): while not listening the icon is tinted with the probable chip's yellow, mixed with the button's own text
 *   color so it stays readable on the dark Communication Colors and on a page. Listening, it is red as before.
 * - **A plain text box** (web patch 696; B004, the Feedback text): `editorRef` may be a `<textarea>`; `insertDictated`
 *   then types each phrase at its caret with `insertText` (undoable, and React hears the box's `input` event).
 */

import { useEffect, useImperativeHandle, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { insertDictated } from '../dictationInsert.client'
import type { DictationSession } from '../dictationSession.client'
import { canDictateOnDevice } from '../dictationSupport'
import motion from './DictationButton.module.css'

/** What the editor around it may do. */
export interface DictationControl {
  /** Stops listening (the last words heard still go in). */
  stop: () => void
  /** True while listening or starting. */
  active: () => boolean
}

export interface DictationButtonProps {
  /** The note the words go into: a note editor, or a plain text box (web patch 696, the Feedback text). */
  editorRef: RefObject<HTMLElement | null>
  /** The editor's own handle on the button. */
  control: RefObject<DictationControl | null>
  disabled?: boolean
  /** Where the words not yet final and the reasons are shown (under the note). */
  line: HTMLElement | null
  /** The look of the formatting row's buttons (dark or page). */
  buttonClassName: string
  /** The look of the line under the note (dark or page). */
  lineClassName: string
  /** A phrase went in: the editor reads the note again, as after typing. */
  onInserted: () => void
}

type DictationState = 'off' | 'starting' | 'downloading' | 'listening'

/** Color, type and state utilities. */
const STYLES = {
  icon: 'size-[13px]',
  // Not listening (web patch 690): the probable chip's yellow, mixed with the button's text color (`currentColor` here
  // is the button's), so it reads on dark and on a page.
  idleIcon: 'text-[color-mix(in_srgb,var(--kr-theme-workstream-tag-probable-line)_70%,currentColor)]',
  // Listening: the danger red, so the person sees the microphone is open.
  listening: 'border-(--kr-theme-danger) text-(color:--kr-theme-danger) bg-[color-mix(in_srgb,var(--kr-theme-danger)_14%,transparent)] hover:border-(--kr-theme-danger) hover:text-(color:--kr-theme-danger)',
  dot: 'size-[6px] rounded-full bg-(--kr-theme-danger)',
  heard: 'italic',
  // The voice bar: the danger red, soft enough that the icon stays clear over it.
  voiceBar: 'rounded-[2px] bg-[color-mix(in_srgb,var(--kr-theme-danger)_38%,transparent)]',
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

const LAYOUT_STYLES = {
  line: 'm-0 mt-[3px] gap-[4px] flex items-center',
  // While listening the button holds the voice bar; the icon is drawn after it, so it stays on top.
  listeningButton: 'relative overflow-hidden',
  voiceBar: 'absolute inset-[1px]',
  icon: 'relative',
} as const

/** The button's tip in each state; each starts with "Experimental" (web patch 684). */
const TIPS: Record<DictationState, string> = {
  off: 'Experimental. Dictate: speak into the note. Speech is turned into words on this computer only; nothing is sent anywhere.',
  starting: 'Experimental. Starting the microphone...',
  downloading: 'Experimental. Downloading English speech to this computer (once)...',
  listening: 'Experimental. Listening on this computer. Press again or Escape to stop.',
}

/** How long after the last sign of a voice the bar keeps moving. */
const VOICE_HOLD_MS = 700

/** See the file comment. */
export default function DictationButton({ buttonClassName, control, disabled = false, editorRef, line, lineClassName, onInserted }: DictationButtonProps) {
  const [state, setState] = useState<DictationState>('off')
  const [heard, setHeard] = useState('')
  const [problem, setProblem] = useState('')
  // A voice was heard in the last VOICE_HOLD_MS: the voice bar moves.
  const [hearing, setHearing] = useState(false)
  const voiceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Whether this browser can keep speech on the computer: read once it is drawn (no window on the server).
  const [supported, setSupported] = useState(true)
  const session = useRef<DictationSession | null>(null)
  // A press while starting cancels the start.
  const cancelled = useRef(false)
  const onInsertedRef = useRef(onInserted)
  onInsertedRef.current = onInserted

  useEffect(() => {
    const win = editorRef.current?.ownerDocument.defaultView
    if (!win) return
    // A pop-out window has its own page and its own recognizer (web patch 627).
    setSupported(canDictateOnDevice(win))
  }, [editorRef])

  /** A voice was heard: the bar moves, and settles VOICE_HOLD_MS after the last sign. Redraws only when it turns. */
  function heardVoice(): void {
    setHearing(true)
    if (voiceTimer.current) clearTimeout(voiceTimer.current)
    voiceTimer.current = setTimeout(() => setHearing(false), VOICE_HOLD_MS)
  }

  /** The voice bar settles at once. */
  function quiet(): void {
    if (voiceTimer.current) clearTimeout(voiceTimer.current)
    voiceTimer.current = null
    setHearing(false)
  }

  /** Stops listening, or a start still under way. */
  function stop(): void {
    cancelled.current = true
    session.current?.stop()
    session.current = null
    setState('off')
    setHeard('')
    quiet()
  }

  useImperativeHandle(control, () => ({ stop, active: () => state !== 'off' }))

  // Leaving the note (another field, another window) or leaving the page stops listening.
  useEffect(() => {
    const editor = editorRef.current
    if (state === 'off' || !editor) return undefined
    const onLeave = (): void => stop()
    editor.addEventListener('blur', onLeave)
    return () => editor.removeEventListener('blur', onLeave)
    // `stop` only touches refs and setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, editorRef])
  useEffect(
    () => () => {
      session.current?.stop()
      if (voiceTimer.current) clearTimeout(voiceTimer.current)
    },
    [],
  )

  /** The press: starts (the file comment), or stops when listening. */
  async function press(): Promise<void> {
    if (state !== 'off') {
      stop()
      return
    }
    const editor = editorRef.current
    const win = editor?.ownerDocument.defaultView
    if (!editor || !win) return
    editor.focus()
    cancelled.current = false
    setProblem('')
    setState('starting')
    const { startDictation } = await import('../dictationSession.client')
    const started = await startDictation(win, {
      onDownloading: () => setState('downloading'),
      onListening: () => setState('listening'),
      onInterim: setHeard,
      onVoice: heardVoice,
      onFinal: (words) => {
        const note = editorRef.current
        if (note && insertDictated(note, words)) onInsertedRef.current()
      },
      onStopped: (reason) => {
        session.current = null
        setState('off')
        setHeard('')
        quiet()
        if (reason) setProblem(reason)
      },
    })
    if (started && cancelled.current) started.stop()
    else session.current = started
  }

  const on = state !== 'off'
  const said = problem || (state === 'downloading' ? TIPS.downloading : on ? heard || 'Listening...' : '')
  return (
    <>
      {/* Microphone: dictation on this computer only; red while listening */}
      <button
        aria-label={on ? 'Stop dictating' : 'Dictate'}
        aria-pressed={on}
        className={`${buttonClassName} ${on ? `${LAYOUT_STYLES.listeningButton} ${STYLES.listening}` : ''}`}
        data-kr-element="rich-note-dictate"
        disabled={disabled || (!supported && !on)}
        onClick={() => void press()}
        onMouseDown={(event) => event.preventDefault()}
        title={supported ? TIPS[state] : 'Experimental. Dictation needs speech recognition that runs on this computer; this browser does not offer it.'}
        type="button"
      >
        {/* Voice bar: rests low while listening, moves while a voice is heard (web patch 684) */}
        {state === 'listening' ? <span aria-hidden="true" className={`${LAYOUT_STYLES.voiceBar} ${STYLES.voiceBar} ${motion.voiceBar} ${hearing ? motion.voiceBarHearing : ''}`} data-kr-element="rich-note-dictate-voice-bar" /> : null}
        <KRHomebaseIcon className={`${LAYOUT_STYLES.icon} ${STYLES.icon} ${on ? '' : STYLES.idleIcon}`} name="microphone" />
      </button>
      {/* Under the note: the words not yet final, or why dictation stopped */}
      {line && said
        ? createPortal(
            <p aria-live="polite" className={`${LAYOUT_STYLES.line} ${lineClassName}`} data-kr-element="rich-note-dictation-line" role="status">
              {on && !problem ? <span aria-hidden="true" className={STYLES.dot} /> : null}
              <span className={problem ? STYLES.problem : STYLES.heard}>{said}</span>
            </p>,
            line,
          )
        : null}
    </>
  )
}
