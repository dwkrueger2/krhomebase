'use client'
// file: apps/web/features/homebase-feedback/components/FeedbackRequestForm.client.tsx
/**
 * The New request form of the Feedback pop-out (plan 12, stages F2 and F3): kind, title, the marker chips above the
 * text box (point 3), the text, the screenshot row (point 5, stage F3), the captured page read-only (point 4), then
 * Send.
 *
 * - The text is scanned for markers on every change (`findFeedbackMarkers`, the same reader the API uses); each one
 *   becomes a chip. Whether each is on the source window's page is read again whenever that page changes
 *   (`useSourcePageWatch`), so chips turn grey or live as screens change. A chip click selects it (an orange border)
 *   and keeps its elements outlined there until it is clicked again (`useMarkerSelection`).
 * - The captured page is read from the source window on the same changes and shown read-only. Send reads it once more,
 *   with where each marker is, and sends it all (`sendHomebaseFeedback`). The sender comes from the session (API).
 * - Screenshots (stage F3; up to `HOMEBASE_FEEDBACK_MAX_IMAGES`, five, since Nov 15, 2026): "Take screenshot" draws the
 *   main window (`captureSourceScreenshot`), adds it to the list and opens the annotation editor (`ScreenshotEditor`)
 *   on it; each one can be marked up again or removed. Send saves the request first, then uploads each PNG in turn with
 *   its shapes drawn in (`flattenScreenshot`) and its marker map (`uploadHomebaseFeedbackImage`). When some uploads
 *   fail, the request stands and the footer says which, with its number.
 * - Pick from page (stage F4, Internal Developers only): asks the main window's Dev View for one element
 *   (`kr-dev-view:command` `pick`); the picked element's marker comes back (`kr-dev-view:picked`) and is put into the
 *   text where the cursor was. Dev View itself is allowed by the panel once the API says the person is a developer.
 *   Since web patch 585 (the requester, Nov 23, 2026) the marker is typed in as one undoable edit (`markerInsert.ts`),
 *   so Ctrl+Z takes it back. Until the person puts the cursor elsewhere, it is on the line just below Problem Statement
 *   (`feedbackInsertPoint`, web patch 620), when the form opens and after it starts again.
 * - The suggested title may be sent as it is, or changed (web patch 620).
 * - Pick here (help tours stage 4, web patch 624, Internal Developers): the same Pick on the Feedback window itself
 *   (`FeedbackWindowPicker`, loaded when pressed), for a part of this form or of a help tour over it. The panel owns
 *   whether it is on, because the tour's card starts it too. `pendingMarker` is a help tour step someone reported.
 * - Dictation and Tidy with AI (web patch 696; B004, the requester, Dec 9, 2026: "Integrate the dictation
 *   (microphone) and 'Tidy Up' buttons into the feedback request text area"): the note editors' own microphone
 *   (`DictationButton`) and wand (`NoteTidyButton`) in a row above the text, drawn as in a page-tone note editor, with
 *   their lines under it. Dictation stays on this computer; Tidy sends the text with every marker, web address and
 *   Social Security-shaped number as a token (`FEEDBACK_TIDY_KEEP`), so none of them reaches the model or changes.
 * - Markers are for Internal Developers (the requester, Dec 2, 2026, web patch 622): the chip row and the marker words
 *   in the text box's hint show only for them. Staff use screenshots, and a developer refines the request afterwards.
 * - Clear asks first in `U6ConfirmationDialog` when there is text or a screenshot. A sent request shows its number (`FB-0012`) and
 *   the form starts again. `disabledReason` (the migration not applied yet) keeps Send off and says why.
 *
 * The parent (`HomebaseFeedbackPanel`) owns the source window and is told about each sent request.
 */

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import {
  findFeedbackMarkers,
  HOMEBASE_FEEDBACK_KIND_LABELS,
  HOMEBASE_FEEDBACK_MAX_IMAGES,
  HOMEBASE_FEEDBACK_KINDS,
  type HomebaseFeedbackDetail,
  type HomebaseFeedbackKind,
} from '@krhomebase/contracts'
import { DEV_VIEW_PICKED_EVENT, readDevViewPicked, sendDevViewCommand } from '@/components/dev-view/devViewRemote'
import { insertUndoably, markerInserted } from '../markerInsert'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { L } from '@/lib/KRUtilities'
import { annotationColor, flattenScreenshot } from '../annotation'
import { HomebaseFeedbackApiError, sendHomebaseFeedback, uploadHomebaseFeedbackImage } from '../api.client'
import { captureSourceScreenshot } from '../screenshot'
import { captureSourceContext, FEEDBACK_PANEL_ID, markerCaptures, markerPresence, readSourceArea } from '../sourcePage'
import { useMarkerSelection } from '../useMarkerSelection.client'
import { useSourcePageWatch } from '../useSourcePageWatch.client'
import { feedbackDefaultTitle, feedbackInsertPoint, feedbackReady, feedbackTemplate, hasOwnText, hasOwnTitle } from '../feedbackTemplate'
import CapturedContextCard from './CapturedContextCard.client'
import FeedbackScreenshotRow, { type FeedbackShot } from './FeedbackScreenshotRow.client'
import MarkerChipRow from './MarkerChipRow.client'
import DictationButton, { type DictationControl } from '@/features/communications/components/DictationButton.client'
import NoteTidyButton, { type NoteTidyControl } from '@/features/communications/components/NoteTidyButton.client'
import ScreenshotEditor from './ScreenshotEditor.client'

const FeedbackWindowPicker = lazy(() => import('./FeedbackWindowPicker.client'))

export interface FeedbackRequestFormProps {
  /** The window the pop-out was opened from: read for markers and the captured page. */
  sourceWindow: Window
  /** Why nothing can be sent right now (for example the migration is not applied); null when sending works. */
  disabledReason: string | null
  /** An Internal Developer (the API's `viewer.isDeveloper`): shows Pick from page (stage F4). */
  isDeveloper: boolean
  /** Called with each request the API saved. */
  onSent: (feedback: HomebaseFeedbackDetail) => void
  /** Told whether the form holds work not sent yet (a title, text or a screenshot), so closing can ask first. */
  onDirtyChange?: (dirty: boolean) => void
  /** The signed-in person's name, written into the starting text (FB-0006). */
  submitterName?: string
  /** Pick is on in the Feedback window itself. */
  pickingHere?: boolean
  onPickingHereChange?: (picking: boolean) => void
  /** A marker to put into the text (a help tour step someone reported); `key` tells one from the next. */
  pendingMarker?: { label: string; key: number } | null
  /** The marker is in the text, so it is not put in again when the form is drawn anew (another tab and back). */
  onPendingMarkerTaken?: () => void
}

/** Text Tidy sends only as tokens (web patch 696): markers, and web addresses (the API refuses digits it did not see). */
const FEEDBACK_TIDY_KEEP = [/data-kr-(?:id|element)="[^"\n]*"/g, /https?:\/\/\S+/g] as const

const LAYOUT_STYLES = {
  form: 'p-[8px] gap-[6px] grid',
  // Kind and title on one row: label left of each field.
  headRow: 'gap-x-[3px] gap-y-[3px] grid grid-cols-[auto_120px_auto_minmax(0,1fr)] items-center',
  headLabelGap: 'ml-[6px]',
  // A tall text box, so the whole form still fits a 720px pop-out with the captured page under it.
  // Web patch 696: 24px less, for the microphone and wand row above it (the form still fits a 720px pop-out).
  text: 'h-[176px] w-full px-[6px] py-[4px]',
  textTools: 'gap-[3px] flex items-center',
  footer: 'gap-[6px] flex items-center justify-between',
  footerActions: 'gap-[6px] flex items-center',
  buttonIcon: 'size-[12px]',
  pickRow: 'gap-[6px] flex items-center',
  // The Pick buttons keep their full width; the words beside them give way (the requester, Dec 2, 2026).
  pickButton: 'shrink-0',
} as const

const STYLES = {
  label: 'text-[12px] font-semibold text-(color:--kr-theme-text)',
  field:
    'h-[24px] min-w-0 px-[4px] py-[2px] rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] text-(color:--kr-theme-text) focus:outline-2 focus:outline-(--kr-theme-brand-primary-active) disabled:opacity-60',
  // Web patch 664 (the requester, Dec 6, 2026: "Make text darker in the feedback text box"): weight 500, and the hint in
  // the theme's muted text color in place of the browser's pale grey; both read darker in the light and dark themes.
  text: 'resize-none rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) font-[inherit] text-[12.5px] font-[500] leading-[1.3] text-(color:--kr-theme-text) placeholder:font-normal placeholder:text-(color:--kr-theme-text-muted) focus:outline-2 focus:outline-(--kr-theme-brand-primary-active) disabled:opacity-60',
  pickButton: 'whitespace-nowrap',
  // The microphone and wand look as in a page-tone note editor (RichNoteEditor's `page.symbol`), so they read as one family.
  textTool: 'w-[22px] h-[22px] p-0 inline-flex items-center justify-center cursor-pointer rounded-[3px] border border-(--kr-theme-line) bg-transparent text-[12px] leading-none text-(color:--kr-theme-text) hover:border-(--kr-theme-accent) hover:text-(color:--kr-theme-accent) disabled:cursor-not-allowed disabled:opacity-40',
  textToolLine: 'text-[11px] text-(color:--kr-theme-text-muted)',
  textToolNote: 'text-[12px] leading-[1.3] text-(color:--kr-theme-text) whitespace-pre-wrap [overflow-wrap:anywhere]',
  // Wraps instead of cutting off, so a narrow window still shows all of it.
  pickStatus: 'min-w-0 text-[12px] leading-[1.25] text-(color:--kr-theme-text-muted)',
  status: 'min-w-0 truncate text-[12px] text-(color:--kr-theme-text-muted)',
  statusError: 'min-w-0 text-[12px] text-(color:--kr-theme-danger)',
  statusSent: 'min-w-0 truncate text-[12px] font-semibold text-(color:--kr-theme-success)',
  button:
    'h-[26px] gap-[4px] px-[10px] py-[2px] inline-flex items-center rounded-[3px] border text-[12px] font-semibold cursor-pointer disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-(--kr-theme-brand-primary-active)',
  secondary: 'border-(--kr-theme-line) bg-transparent text-(color:--kr-theme-text) hover:bg-(--kr-theme-table-row-hover)',
  primary: 'border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) text-(color:--kr-theme-text-inverse) hover:bg-(--kr-theme-button-primary-hover-background)',
  pickOn: 'border-(--kr-theme-orange) bg-(--kr-theme-orange) text-white',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** The hint for people who do not work with markers. */
const PLACEHOLDER_STAFF = 'What should change, or what went wrong? A screenshot helps.'
const PLACEHOLDER = 'What should change, or what went wrong? To point at a part of the page, paste its marker, for example data-kr-id="TopTitleBar".'

/**
 * Renders the New request form.
 *
 * @param props - The source window, why sending is off (if it is) and the sent callback.
 * @returns `<form data-kr-element="feedback-request-form">` and the Clear confirmation.
 */
export default function FeedbackRequestForm({ sourceWindow, disabledReason, isDeveloper, onSent, onDirtyChange, submitterName, pickingHere = false, onPickingHereChange, pendingMarker = null, onPendingMarkerTaken }: FeedbackRequestFormProps) {
  // The text starts as the request template (FB-0006): Submitter, Problem Statement, Recommended Solution Details.
  const template = useMemo(() => feedbackTemplate(submitterName), [submitterName])
  const [kind, setKind] = useState<HomebaseFeedbackKind>('issue')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState(template)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [sentCode, setSentCode] = useState('')
  const [clearOpen, setClearOpen] = useState(false)
  // The screenshots (stage F3; up to HOMEBASE_FEEDBACK_MAX_IMAGES since Nov 15, 2026): each picture with its shapes,
  // which one the editor has open (or null), and the capture state.
  const [screenshots, setScreenshots] = useState<FeedbackShot[]>([])
  const [editing, setEditing] = useState<number | null>(null)
  const [capturing, setCapturing] = useState(false)
  const [captureError, setCaptureError] = useState('')
  // Moves on after each settled change of the source page; the chips and the captured page are read again then.
  // The Feedback panel and its window, once drawn: markers of this window itself are looked for there.
  const [panel, setPanel] = useState<Element | null>(null)
  const ownWindow = panel?.ownerDocument.defaultView ?? null
  const sourceVersion = useSourcePageWatch(sourceWindow)
  const ownVersion = useSourcePageWatch(isDeveloper && ownWindow && ownWindow !== sourceWindow ? ownWindow : null)
  const pageVersion = sourceVersion + ownVersion
  const markers = useMemo(() => findFeedbackMarkers(body), [body])
  const presence = useMemo(() => markerPresence(sourceWindow.document, markers, panel), [sourceWindow, markers, pageVersion, panel])
  const context = useMemo(() => captureSourceContext(sourceWindow), [sourceWindow, pageVersion])
  // The default title follows the main window (the requester, Nov 16, 2026): "Clients-Contacts>WorkStream: ". While the
  // title is still the last default (or empty), a move to another area or tab replaces it; once the person types their
  // own, it stays.
  const defaultTitle = useMemo(() => feedbackDefaultTitle(readSourceArea(sourceWindow)), [sourceWindow, pageVersion])
  const lastDefaultTitle = useRef('')
  useEffect(() => {
    const previous = lastDefaultTitle.current
    lastDefaultTitle.current = defaultTitle
    setTitle((current) => (current.trim() === '' || current === previous ? defaultTitle : current))
  }, [defaultTitle])
  // Selected chips and their lasting outlines in the source window.
  const selection = useMarkerSelection(sourceWindow, markers, presence, pageVersion, panel)
  // The template alone is not a request: some text of the person's own is needed to send.
  const ownText = hasOwnText(body, template)
  // The suggested title may be sent as it is (web patch 620); words of the person's own count as unsent work.
  const ownTitle = hasOwnTitle(title, defaultTitle)
  const canSend = !disabledReason && !sending && !capturing && feedbackReady(title, body, template)
  // Unsent work (Nov 15, 2026): a title beyond the default, text beyond the template, or a screenshot. The pop-out asks
  // before closing.
  const dirty = Boolean(ownTitle || ownText || screenshots.length)
  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange])

  // Pick from page (stage F4): waiting for the main window's Dev View to send back a picked marker.
  const [picking, setPicking] = useState(false)
  // True for a moment after a picked marker was also copied to the clipboard.
  const [pickCopied, setPickCopied] = useState(false)
  useEffect(() => {
    if (!pickCopied) return
    const timer = window.setTimeout(() => setPickCopied(false), 2500)
    return () => window.clearTimeout(timer)
  }, [pickCopied])
  const textRef = useRef<HTMLTextAreaElement | null>(null)
  // The microphone and the wand over the text (web patch 696), with the slots under it where they write.
  const dictation = useRef<DictationControl | null>(null)
  const tidy = useRef<NoteTidyControl | null>(null)
  const [dictationLine, setDictationLine] = useState<HTMLDivElement | null>(null)
  const [tidyLine, setTidyLine] = useState<HTMLDivElement | null>(null)
  useEffect(() => setPanel(textRef.current?.closest(`[data-kr-id="${FEEDBACK_PANEL_ID}"]`) ?? null), [])
  // The cursor starts on the line just below Problem Statement, when the form opens and each time it starts again
  // (`startCount`): setting the text moves the box's cursor to the end. The box takes the focus on opening only, so a
  // sent or cleared form does not pull the focus away from its buttons.
  const [startCount, setStartCount] = useState(0)
  useEffect(() => {
    const field = textRef.current
    if (!field) return
    const at = feedbackInsertPoint(field.value)
    field.setSelectionRange(at, at)
    if (startCount === 0) field.focus({ preventScroll: true })
  }, [startCount])

  /**
   * Puts a marker into the text at the cursor (or at the end), with a space on each side, as one undoable edit (Ctrl+Z,
   * web patch 585); where the browser refuses that, the text is set directly.
   */
  function putMarker(label: string): void {
    const field = textRef.current
    // An untouched box whose cursor the browser left at the very start: the line below Problem Statement.
    if (field && field.value === template && field.selectionEnd === 0) field.setSelectionRange(feedbackInsertPoint(template), feedbackInsertPoint(template))
    if (!field || !insertUndoably(field, label)) {
      setBody((current) => markerInserted(current, field && field.selectionStart <= current.length ? field.selectionStart : current.length, label))
    }
    setSentCode('')
  }

  // A help tour step someone reported: its marker goes in once (web patch 624).
  const putKey = useRef(0)
  useEffect(() => {
    if (!pendingMarker || pendingMarker.key === putKey.current) return undefined
    // After the screen has finished updating: during an update React puts the box's old text back, so the browser's
    // insert looks refused and the marker would go in twice.
    const timer = window.setTimeout(() => {
      putKey.current = pendingMarker.key
      putMarker(pendingMarker.label)
      onPendingMarkerTaken?.()
      L(`[HOMEBASE_FEEDBACK_FORM:205] reported ${pendingMarker.label.slice(0, 80)}`)
    }, 0)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each reported marker
  }, [pendingMarker])

  /** A part of the Feedback window was picked. */
  function pickedHere(label: string): void {
    void ownWindow?.navigator.clipboard?.writeText(label).then(
      () => setPickCopied(true),
      () => L('[HOMEBASE_FEEDBACK_FORM:214] picked marker not copied: the clipboard refused'),
    )
    putMarker(label)
    onPickingHereChange?.(false)
    L(`[HOMEBASE_FEEDBACK_FORM:218] picked here ${label.slice(0, 80)}`)
  }

  // Stage F4: a picked marker comes back from the main window's Dev View.
  useEffect(() => {
    if (!picking) return
    const onPicked = (event: Event) => {
      const picked = readDevViewPicked(event)
      if (!picked) return
      // The marker also goes to the clipboard, for pasting elsewhere (the requester, Nov 16, 2026). The main window
      // has the focus right after the pick, so its clipboard accepts the write; a refusal only skips the copy. Asked
      // before the text box takes the focus below.
      void sourceWindow.navigator.clipboard?.writeText(picked.label).then(
        () => setPickCopied(true),
        () => L('[HOMEBASE_FEEDBACK_FORM:160] picked marker not copied: the clipboard refused'),
      )
      putMarker(picked.label)
      setPicking(false)
      L(`[HOMEBASE_FEEDBACK_FORM:150] picked ${picked.label.slice(0, 80)}`)
    }
    sourceWindow.addEventListener(DEV_VIEW_PICKED_EVENT, onPicked)
    return () => sourceWindow.removeEventListener(DEV_VIEW_PICKED_EVENT, onPicked)
  }, [picking, sourceWindow, template])

  /** Asks the main window's Dev View for one element; a second click stops waiting. */
  function pickFromPage(): void {
    if (picking) return setPicking(false)
    setPicking(true)
    sendDevViewCommand(sourceWindow, { action: 'pick' })
  }

  function startOver(): void {
    dictation.current?.stop()
    tidy.current?.dismiss()
    setTitle(defaultTitle)
    setBody(template)
    setStartCount((count) => count + 1)
    setKind('issue')
    setError('')
    setScreenshots([])
    setEditing(null)
    setCaptureError('')
  }

  /** Draws the main window, adds it to the list and opens the editor on it. */
  async function takeScreenshot(): Promise<void> {
    if (screenshots.length >= HOMEBASE_FEEDBACK_MAX_IMAGES) return
    setCapturing(true)
    setCaptureError('')
    try {
      const shot = await captureSourceScreenshot(sourceWindow)
      L(`[HOMEBASE_FEEDBACK_FORM:118] screenshot ${shot.width}x${shot.height} markers=${shot.markerMap.length}`)
      setScreenshots((list) => [...list, { shot, shapes: [] }])
      setEditing(screenshots.length)
    } catch (caught) {
      L(`[HOMEBASE_FEEDBACK_FORM:123] screenshot failed error=${caught instanceof Error ? caught.message.slice(0, 80) : 'unknown'}`)
      setCaptureError('The screenshot could not be taken in this browser. Describe the screen in the text instead.')
    } finally {
      setCapturing(false)
    }
  }

  async function send(): Promise<void> {
    if (!canSend) return
    setSending(true)
    setError('')
    setSentCode('')
    try {
      // The page is read once more at the moment of sending, with where each marker is now.
      const saved = await sendHomebaseFeedback({
        kind,
        title: title.trim(),
        body: body.trim(),
        context: captureSourceContext(sourceWindow),
        markers: markerCaptures(sourceWindow.document, findFeedbackMarkers(body), panel),
      })
      L(`[HOMEBASE_FEEDBACK_FORM:152] sent code=${saved.feedback.code} markers=${saved.feedback.markerCount}`)
      let feedback = saved.feedback
      // Each screenshot is uploaded in turn; one that fails does not stop the others.
      const problems: string[] = []
      const color = annotationColor(sourceWindow.document)
      for (const [index, { shot, shapes }] of screenshots.entries()) {
        try {
          const png = await flattenScreenshot(shot.dataUrl, shot.width, shot.height, shapes, color)
          feedback = (await uploadHomebaseFeedbackImage(feedback.code, png, shapes, shot.markerMap)).feedback
          L(`[HOMEBASE_FEEDBACK_FORM:159] screenshot ${index + 1} saved code=${feedback.code} bytes=${png.size} shapes=${shapes.length}`)
        } catch (caught) {
          problems.push(`screenshot ${index + 1}: ${caught instanceof HomebaseFeedbackApiError ? caught.message : 'it could not be prepared.'}`)
        }
      }
      setSentCode(feedback.code)
      const sentShots = screenshots.length
      startOver()
      // The request stands even when a screenshot failed; say so with its number.
      if (problems.length) setError(`Sent as ${feedback.code}, but ${problems.length} of ${sentShots} screenshots were not saved (${problems.join('; ')})`)
      onSent(feedback)
    } catch (caught) {
      setError(caught instanceof HomebaseFeedbackApiError ? caught.message : 'The request was not sent. Try again.')
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <form
        className={LAYOUT_STYLES.form}
        data-kr-element="feedback-request-form"
        onSubmit={(event) => {
          event.preventDefault()
          void send()
        }}
      >
        {/* Kind and title: one row, labels beside their fields */}
        <div className={LAYOUT_STYLES.headRow} data-kr-element="feedback-kind-title-row">
          <label className={STYLES.label} data-kr-element="feedback-kind-label" htmlFor="homebase-feedback-kind">
            Kind
          </label>
          <select id="homebase-feedback-kind" data-kr-element="feedback-kind-field" className={STYLES.field} value={kind} disabled={sending} onChange={(event) => setKind(event.target.value as HomebaseFeedbackKind)}>
            {HOMEBASE_FEEDBACK_KINDS.map((value) => (
              <option key={value} value={value}>
                {HOMEBASE_FEEDBACK_KIND_LABELS[value]}
              </option>
            ))}
          </select>
          <label className={`${LAYOUT_STYLES.headLabelGap} ${STYLES.label}`} data-kr-element="feedback-title-label" htmlFor="homebase-feedback-title">
            Title
          </label>
          <input
            id="homebase-feedback-title"
            data-kr-element="feedback-title-field"
            className={STYLES.field}
            maxLength={200}
            placeholder="A short title"
            value={title}
            disabled={sending}
            onChange={(event) => {
              setTitle(event.target.value)
              setSentCode('')
            }}
          />
        </div>

        {/* Marker chips (Internal Developers): one per marker the text names, live or grey by the source page */}
        {isDeveloper ? (
          <MarkerChipRow
            markers={markers}
            presence={presence}
            selected={selection.selected}
            onToggle={selection.toggle}
            onToggleAll={selection.toggleAll}
            emptyHint='None yet. Paste data-kr-id="..." or data-kr-element="..." into the text.'
          />
        ) : null}

        {/* Pick from page (stage F4, Internal Developers): put a marker from the main window into the text */}
        {isDeveloper ? (
          <div className={LAYOUT_STYLES.pickRow} data-kr-element="feedback-pick-row">
            <button
              type="button"
              className={`${LAYOUT_STYLES.pickButton} ${STYLES.button} ${STYLES.pickButton} ${picking ? STYLES.pickOn : STYLES.secondary}`}
              aria-pressed={picking}
              disabled={sending}
              data-kr-action="feedback-pick-from-page"
              title="Pick from page: click an element in the main window, and its marker goes into the text where the cursor is and onto the clipboard. Up and Down arrows climb to a parent; Escape stops."
              onClick={pickFromPage}
            >
              <KRHomebaseIcons.OutlineTarget className={LAYOUT_STYLES.buttonIcon} />
              Pick from page
            </button>
            <button
              type="button"
              className={`${LAYOUT_STYLES.pickButton} ${STYLES.button} ${STYLES.pickButton} ${pickingHere ? STYLES.pickOn : STYLES.secondary}`}
              aria-pressed={pickingHere}
              disabled={sending}
              data-kr-action="feedback-pick-here"
              title="Pick here: click a part of this Feedback window, and its marker goes into the text and onto the clipboard. Escape stops."
              onClick={() => onPickingHereChange?.(!pickingHere)}
            >
              Pick here
            </button>
            <span className={STYLES.pickStatus} data-kr-element="feedback-pick-status">{pickingHere ? 'Click a part of this window. Escape stops.' : picking ? 'Click an element in the main window. Escape there stops.' : pickCopied ? 'Marker added to the text and copied to the clipboard.' : 'Internal Developers: Dev View and Pick work on the main window.'}</span>
          </div>
        ) : null}

        {/* Microphone and wand (web patch 696): the note editors' own, on the text below */}
        <div className={LAYOUT_STYLES.textTools} role="toolbar" aria-label="Dictate or tidy the request" data-kr-element="feedback-text-tools">
          <DictationButton buttonClassName={STYLES.textTool} control={dictation} disabled={sending} editorRef={textRef} line={dictationLine} lineClassName={STYLES.textToolLine} onInserted={() => setSentCode('')} />
          <NoteTidyButton
            buttonClassName={STYLES.textTool}
            control={tidy}
            disabled={sending}
            editorRef={textRef}
            filled={body.trim() !== ''}
            keep={FEEDBACK_TIDY_KEEP}
            line={tidyLine}
            noteClassName={STYLES.textToolNote}
            onApplied={() => setSentCode('')}
            onBeforeTidy={() => {
              const was = dictation.current?.active() ?? false
              dictation.current?.stop()
              return was
            }}
            tone="page"
          />
        </div>

        {/* The request text: a tall field, so its label is the placeholder and the chips above */}
        <textarea
          ref={textRef}
          aria-label="Request"
          className={`${LAYOUT_STYLES.text} ${STYLES.text}`}
          data-kr-element="feedback-request-text"
          maxLength={20000}
          placeholder={isDeveloper ? PLACEHOLDER : PLACEHOLDER_STAFF}
          value={body}
          disabled={sending}
          onChange={(event) => {
            setBody(event.target.value)
            setSentCode('')
          }}
          onKeyDown={(event) => {
            // Escape stops dictation, as in a note editor.
            if (event.key === 'Escape' && dictation.current?.active()) {
              event.preventDefault()
              dictation.current.stop()
            }
          }}
        />
        {/* Dictation's words not yet final, and the tidied text with Accept and Keep mine (web patch 696) */}
        <div ref={setDictationLine} />
        <div ref={setTidyLine} />

        {/* The screenshots (stage F3): take up to five, mark each up, remove */}
        <FeedbackScreenshotRow
          screenshots={screenshots}
          max={HOMEBASE_FEEDBACK_MAX_IMAGES}
          capturing={capturing}
          error={captureError}
          disabled={sending || Boolean(disabledReason)}
          onTake={() => void takeScreenshot()}
          onMarkUp={(index) => setEditing(index)}
          onRemove={(index) => setScreenshots((list) => list.filter((_, at) => at !== index))}
        />

        {/* The captured page, read-only and live until Send */}
        <CapturedContextCard context={context} />

        {/* Footer: status line on the left, Clear and Send on the right */}
        <div className={LAYOUT_STYLES.footer} data-kr-element="feedback-request-footer">
          {sending ? (
            <RainbowBusySpinner busy label="Sending..." size={14} />
          ) : error ? (
            <span className={STYLES.statusError} role="alert">
              {error}
            </span>
          ) : sentCode ? (
            <span className={STYLES.statusSent} role="status" data-kr-element="feedback-sent-code">
              Sent as {sentCode}. Thank you.
            </span>
          ) : (
            <span className={disabledReason ? STYLES.statusError : STYLES.status}>{disabledReason ?? 'Everyone signed in may send feedback.'}</span>
          )}
          <div className={LAYOUT_STYLES.footerActions}>
            <button
              type="button"
              className={`${STYLES.button} ${STYLES.secondary}`}
              disabled={sending || !dirty}
              data-kr-action="clear-feedback"
              onClick={() => (dirty ? setClearOpen(true) : startOver())}
            >
              Clear
            </button>
            <button type="submit" className={`${STYLES.button} ${STYLES.primary}`} disabled={!canSend} data-kr-action="send-feedback">
              <KRHomebaseIcons.Send className={LAYOUT_STYLES.buttonIcon} />
              Send
            </button>
          </div>
        </div>
      </form>

      {/* Pick here: Dev View's Pick on this window, loaded when pressed */}
      {isDeveloper && pickingHere && ownWindow ? (
        <Suspense fallback={null}>
          <FeedbackWindowPicker onExit={() => onPickingHereChange?.(false)} onPick={pickedHere} targetWindow={ownWindow} />
        </Suspense>
      ) : null}

      {/* The annotation editor, over the whole pop-out */}
      {editing !== null && screenshots[editing] ? (
        <ScreenshotEditor
          key={editing}
          screenshot={screenshots[editing].shot}
          shapes={screenshots[editing].shapes}
          onCancel={() => setEditing(null)}
          onDone={(next) => {
            setScreenshots((list) => list.map((item, at) => (at === editing ? { ...item, shapes: next } : item)))
            setEditing(null)
          }}
        />
      ) : null}

      {/* Clear asks first when there is text */}
      <U6ConfirmationDialog
        open={clearOpen}
        title="Clear this request?"
        description="The title, the text and the screenshots will be removed. Nothing has been sent."
        confirmLabel="Clear"
        onCancel={() => setClearOpen(false)}
        onConfirm={() => {
          setClearOpen(false)
          startOver()
        }}
      />
    </>
  )
}
