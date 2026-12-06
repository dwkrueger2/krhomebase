'use client'
// file: apps/web/features/homebase-feedback/components/HomebaseFeedbackButton.client.tsx
/**
 * The Feedback button in the top bar (plan `docs/12_Homebase_Feedback_Plan.md`, stage F2; decision 4: everyone signed
 * in may send feedback). `app/page.tsx` passes it to the frame as `topBarFeedback`, so `components/shell` stays free
 * of feature code; the top bar only gives it a place before the sync light.
 *
 * A click opens the Feedback pop-out: its own browser window beside the main window, opened inside the click
 * (`openPopoutBrowserWindow`, or the browser blocks it) and drawn by this window's React (`PopOutBrowserWindow`), so the panel can read and outline
 * this window's page. A second click while it is open brings it to the front. When the browser blocks pop-ups, the
 * panel opens in the in-page `PopOutWindow` instead. Closing the window ends it; the main window closing or
 * reloading closes it too (`PopOutBrowserWindow`). In development the pop-out's Dev View button drives the main
 * window's Dev View (`devViewFor="opener"`), so the overlays appear on the page the request is about.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import PopOutBrowserWindow, { openPopoutBrowserWindow } from '@/components/shell/PopOutBrowserWindow.client'
import PopOutWindow from '@/components/shell/PopOutWindow.client'
import { useUnloadWarning } from '@/components/shell/useUnloadWarning.client'
import DevViewLoader from '@/components/dev-view/DevViewLoader.client'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { sendDevViewCommand } from '@/components/dev-view/devViewRemote'
import { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import { useTrainer } from '@/components/trainer/trainerContext'
import { L } from '@/lib/KRUtilities'
import { clearMarkerHighlight } from '../markerHighlight'
import { FEEDBACK_TOUR_ID } from '../trainer/feedbackTour'
import HomebaseFeedbackPanel from './HomebaseFeedbackPanel.client'

/**
 * The Feedback window opens beside the main window (the requester, Nov 14, 2026), as tall as it and 640px wide, so it
 * does not cover the page it describes (`openPopoutBrowserWindow`, `side: 'beside'`).
 */
const FEEDBACK_PLACEMENT = { width: 640, height: 'match', side: 'beside' } as const

/** Where the panel is open: its own browser window, inside this page (pop-ups blocked), or nowhere. */
type FeedbackPlace = { kind: 'window'; popup: Window } | { kind: 'in-page' } | null

const LAYOUT_STYLES = {
  // The top bar's icon button size (TopTitleBar's `iconButton`, as the clock and the bell): a word beside the icon
  // squeezed the page title at desktop widths near 1024px, so the word is in the tooltip and for screen readers.
  button: 'min-h-[32px] w-[34px] p-0 inline-flex items-center justify-center',
  icon: 'size-[16px] shrink-0',
  label: 'sr-only',
} as const

const STYLES = {
  // The top bar's button look (TopTitleBar's `button`).
  button:
    'rounded-[2px] border border-white/[.12] bg-(--kr-theme-brand-secondary)/[.34] text-[12px] font-bold text-white cursor-pointer hover:bg-white/[.12] focus-visible:outline-2 focus-visible:outline-white/70',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/**
 * Renders the button and, while open, the Feedback pop-out.
 *
 * @param props - `submitterName`: the signed-in person's name, for the new request's starting text (FB-0006).
 * @returns The button (`data-kr-element="homebase-feedback-button"`) and the open pop-out.
 */
export default function HomebaseFeedbackButton({ submitterName }: { submitterName?: string } = {}) {
  const [place, setPlace] = useState<FeedbackPlace>(null)
  // Unsent work in New request (the requester, Nov 15, 2026): closing asks "Discard changes without saving?" first.
  const [dirty, setDirty] = useState(false)
  const [askDiscard, setAskDiscard] = useState(false)
  const onDirtyChange = useCallback((value: boolean) => setDirty(value), [])

  // The pop-out in its own browser window is closed with the window's own X, which no page can stop with a dialog of
  // its own: while there is unsent work, the browser asks with its "Leave site?" prompt instead. The main window asks
  // too, because closing or reloading it closes the pop-out. The shared hook stays quiet during a forced sign-out
  // (maintenance, idle limit) and tells the Log out button there is unsent work (web patch 566).
  useUnloadWarning('homebase-feedback', dirty && place !== null, () => (place?.kind === 'window' ? [place.popup, window] : [window]), place)

  // Web patch 665: the header's X closes the window. Once the work is discarded (or there was none), the warning above
  // is off first, then the window closes, so the browser's own "Leave site?" box does not show as well.
  const [closingWindow, setClosingWindow] = useState(false)
  useEffect(() => {
    if (!closingWindow || dirty) return
    setClosingWindow(false)
    if (place?.kind === 'window' && !place.popup.closed) place.popup.close()
  }, [closingWindow, dirty, place])

  function open(): void {
    if (place?.kind === 'window' && !place.popup.closed) {
      place.popup.focus()
      return
    }
    if (place?.kind === 'in-page') return
    const popup = openPopoutBrowserWindow(0, FEEDBACK_PLACEMENT)
    L(`[HOMEBASE_FEEDBACK_BUTTON:62] open place=${popup ? 'window' : 'in-page'}`)
    setPlace(popup ? { kind: 'window', popup } : { kind: 'in-page' })
  }

  // Preferences opens Feedback for its help tour, inside the same click, so the pop-out is not blocked (web patch 622).
  // A help tour's Report (Internal Developers) opens Feedback the same way, with the step's marker for the text.
  const { registerOpener, registerReporter } = useTrainer()
  const [pendingMarker, setPendingMarker] = useState<{ label: string; key: number } | null>(null)
  const reportCount = useRef(0)
  const onPendingMarkerTaken = useCallback(() => setPendingMarker(null), [])
  const openRef = useRef(open)
  useEffect(() => {
    openRef.current = open
  })
  useEffect(() => registerOpener(FEEDBACK_TOUR_ID, () => openRef.current()), [registerOpener])
  useEffect(
    () =>
      registerReporter((label) => {
        openRef.current()
        reportCount.current += 1
        setPendingMarker({ label, key: reportCount.current })
      }),
    [registerReporter],
  )

  function close(): void {
    clearMarkerHighlight(window)
    // In the deployed app Dev View has no button of its own on the main window: it ends with Feedback (Nov 15, 2026).
    if (process.env.NODE_ENV !== 'development') sendDevViewCommand(window, { action: 'off' })
    setAskDiscard(false)
    setDirty(false)
    setPendingMarker(null)
    setPlace(null)
  }

  /** The in-page pop-out's X (or Escape), or the window's header X: ask first when New request holds unsent work. */
  function requestClose(): void {
    if (dirty) setAskDiscard(true)
    else finishClose()
  }

  /** Closes for good: the window by its own close (the work discarded first), or the in-page pop-out at once. */
  function finishClose(): void {
    if (place?.kind !== 'window') {
      close()
      return
    }
    setAskDiscard(false)
    setDirty(false)
    setClosingWindow(true)
  }

  // Made only once open (after a click, in the browser): `window` does not exist while the server draws the page.
  const panel = place ? <HomebaseFeedbackPanel sourceWindow={window} onDirtyChange={onDirtyChange} submitterName={submitterName} onPendingMarkerTaken={onPendingMarkerTaken} pendingMarker={pendingMarker} tourCover={place.kind === 'window' ? 'window' : 'host'} onClose={place.kind === 'window' ? requestClose : undefined} /> : null

  // Closing with unsent work: discard it, or keep writing. Drawn where the person is looking: the Feedback window, or
  // this page when the pop-out is inside it.
  const discardDialog = (
    <U6ConfirmationDialog
      open={askDiscard}
      title="Discard changes without saving?"
      description="The request has not been sent. Closing removes its title, text and screenshots."
      confirmLabel="Discard"
      onCancel={() => setAskDiscard(false)}
      onConfirm={finishClose}
    />
  )

  return (
    <>
      {/* The top-bar button: an icon button beside the clock and the bell */}
      <button
        type="button"
        className={`${LAYOUT_STYLES.button} ${STYLES.button}`}
        aria-label="Send feedback about KR Homebase"
        aria-expanded={place !== null}
        data-kr-element="homebase-feedback-button"
        title="Feedback about KR Homebase: a feature, an issue or a question"
        onClick={open}
      >
        <KRHomebaseIcons.Feedback className={LAYOUT_STYLES.icon} />
        <span className={LAYOUT_STYLES.label}>Feedback</span>
      </button>

      {/* The Feedback pop-out: its own window, or inside this page when pop-ups are blocked */}
      {place?.kind === 'window' ? (
        <PopOutBrowserWindow popupWindow={place.popup} title="Feedback" onClose={close} devViewFor="opener">
          {panel}
          {/* The header's X with unsent work asks here, in the Feedback window (web patch 665) */}
          {discardDialog}
        </PopOutBrowserWindow>
      ) : null}
      {place?.kind === 'in-page' ? (
        <PopOutWindow title="Feedback" onClose={requestClose}>
          {panel}
          {/* Deployed app, pop-ups blocked: the Feedback window's Dev View button (the main window has none there) */}
          {process.env.NODE_ENV !== 'development' ? <DevViewLoader controlWindow={window} /> : null}
        </PopOutWindow>
      ) : null}

      {/* Closing the in-page pop-out with unsent work: discard it, or keep writing */}
      {place?.kind !== 'window' ? discardDialog : null}
    </>
  )
}
